import OpenSha.Health
import OpenSha.Routing
import OpenSha.Usage
import OpenSha.Ruleset.Port

namespace OpenSha.Unified
open Ruleset

def join : Program → Program → Program
  | .skip, rest => rest
  | first, .skip => first
  | first, rest => .seq first rest

theorem join_semantics {σ : Type} (host : Host σ)
    (child : Signal → σ → Process σ) (event : Signal) (key : Key)
    (first rest : Program) (state : σ) :
    eval host child event key (join first rest) state =
      (eval host child event key first state).bind (eval host child event key rest) := by
  cases first <;> cases rest <;> first | rfl | exact (Process.bind_done _).symm

def sequence : List Program → Program
  | [] => .skip
  | p :: ps => join p (sequence ps)

def repeatProgram (count : Nat) (body : Program) : Program :=
  sequence (List.replicate count body)

theorem sequence_semantics {σ : Type} (host : Host σ)
    (child : Signal → σ → Process σ) (event : Signal) (key : Key)
    (programs : List Program) (state : σ) :
    eval host child event key (sequence programs) state =
      serial (fun p => eval host child event key p) programs state := by
  induction programs generalizing state with
  | nil => rfl
  | cons p ps ih =>
    simp only [sequence, join_semantics, serial]
    congr 1
    funext next
    exact ih next

theorem repeat_semantics {σ : Type} (host : Host σ)
    (child : Signal → σ → Process σ) (event : Signal) (key : Key)
    (count : Nat) (body : Program) (state : σ) :
    eval host child event key (repeatProgram count body) state =
      serial (fun p => eval host child event key p) (List.replicate count body) state :=
  sequence_semantics host child event key _ state

theorem empty_repeat (body : Program) : repeatProgram 0 body = .skip := rfl

theorem health_preserves {before after : Health.Vitals} {changes : List Health.Delta}
    (initial : Health.Valid before) (accepted : Health.run before changes = some after) :
    Health.Valid after := Health.run_preserves initial accepted

theorem no_revival {before after : Health.Vitals} {changes : List Health.Delta}
    (dead : before.life = 2) (accepted : Health.run before changes = some after) :
    changes = [] ∧ after = before := Health.death_stable dead accepted

theorem routing_conserves_card_count {seats : Nat} {before after : Array Nat}
    {changes : List Routing.Move} (accepted : Routing.run seats before changes = some after) :
    after.size = before.size := by
  induction changes generalizing before with
  | nil => simp [Routing.run] at accepted; subst after; rfl
  | cons m ms ih =>
    rw [Routing.run] at accepted
    split at accepted
    · simpa using ih accepted
    · contradiction

theorem routing_no_double_spend {seats : Nat} {before after : Array Nat}
    {move : Routing.Move} {rest : List Routing.Move}
    (accepted : Routing.run seats before (move :: move :: rest) = some after) : False :=
  Routing.no_double_spend (Routing.run_iff.mp accepted)

theorem turn_budget {modes : List Nat} {after : Usage.State} {bonus : Nat}
    (accepted : Usage.run 1 Usage.fresh modes = some (after, bonus)) :
    modes.count 0 ≤ 1 ∧ bonus ≤ 1 ∧ (2 ∉ modes → after.attacks ≤ 1) :=
  Usage.one_turn accepted

theorem stale_reply {σ : Type} (cursor : Cursor σ) (reply : Reply)
    (stale : reply.serial ≠ cursor.serial) :
    cursor.move (.reply reply) = none := by
  cases cursor with
  | mk serial work => cases work <;> simp [Cursor.move] at * <;> simp_all

theorem compiled_program_preserves {σ : Type} {host : Host σ} {I : σ → Prop}
    (primitive : host.Preserves I) (book : Library) (event : Signal)
    (state : σ) (initial : I state) :
    (start host book event state).Throughout I :=
  extension_safe primitive book event state initial

theorem all_replies_preserve {σ : Type} {host : Host σ} {I : σ → Prop}
    (primitive : host.Preserves I) (book : Library) (event : Signal)
    (state : σ) (initial : I state) (inputs : List Input) :
    let process := start host book event state
    let result := inputs.foldl Cursor.commit (⟨0, process⟩ : Cursor σ)
    I result.work.state ∧ result.serial + result.work.height ≤ process.height :=
  all_inputs primitive book event initial inputs

end OpenSha.Unified
