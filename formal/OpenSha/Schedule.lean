import OpenSha.Flow
import OpenSha.SeatRing
import Lean.Data.Json

/-! The scheduler sees the real interleaved boundary events. A stage marker
consumes one of the six phase slots, including a legally skipped slot. Nested
response windows do not consume slots. A death changes the seat order at
the instant it happens. -/
namespace OpenSha.Schedule

structure Tick where
  kind : Nat      -- 0 ordinary turn, 1 extra turn, 2 phase, 3 enqueue, 4 death
  value : Nat     -- seat or phase index
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

structure Clock where
  turn : Nat
  owner : Nat
  cursor : Nat
  round : Nat
  anchor : Nat
  extra : Bool
  queue : List Nat
  alive : List Bool
  ring : List Nat := []
  deriving DecidableEq, Repr

def next (s : Clock) (first : Nat) : Option Nat :=
  if s.turn = 0 then some first
  else ((SeatRing.after s.alive.length s.ring s.anchor).filter (fun i => s.alive[i]?.getD false)).head?

def roundOf (s : Clock) (first i : Nat) :=
  let index := fun j => SeatRing.rank s.alive.length s.ring first j
  if s.turn = 0 then 1 else s.round + (if index i ≤ index s.anchor then 1 else 0)

def normal (s : Clock) (first i : Nat) :=
  {s with turn := s.turn+1, owner := i, cursor := 0, round := roundOf s first i, anchor := i, extra := false}
def inserted (s : Clock) (i : Nat) :=
  {s with turn := s.turn+1, owner := i, cursor := 0, queue := s.queue.tail, extra := true}

def step (first : Nat) (s : Clock) (e : Tick) : Option Clock :=
  let i := e.value
  if e.kind = 0 then
    if (s.turn = 0 ∨ s.cursor = 6) ∧ s.queue = [] ∧ next s first = some i ∧ s.alive[i]? = some true
    then some (normal s first i) else none
  else if e.kind = 1 then
    if s.cursor = 6 ∧ s.queue.head? = some i ∧ i < s.alive.length then
      if s.alive[i]? = some true then some (inserted s i) else some {s with queue := s.queue.tail}
    else none
  else if e.kind = 2 then
    if 0 < s.turn ∧ s.cursor = i ∧ i < 6 then some {s with cursor := i+1} else none
  else if e.kind = 3 then
    if 0 < s.turn ∧ i < s.alive.length then some {s with queue := i :: s.queue} else none
  else if e.kind = 4 then
    if s.alive[i]? = some true then some {s with alive := s.alive.set i false} else none
  else if e.kind = 5 then
    let a := i/16
    let b := i%16
    if s.cursor = 4 ∧ !s.ring.isEmpty = true ∧ a ≠ b ∧ a ≠ s.owner ∧ b ≠ s.owner ∧
      a ≠ first ∧ b ≠ first ∧ s.alive[a]? = some true ∧ s.alive[b]? = some true
    then some {s with ring := SeatRing.swap s.ring a b} else none
  else none

def run (first : Nat) : Clock → List Tick → Option Clock
  | s, [] => some s
  | s, m :: ms => (step first s m).bind (fun t => run first t ms)

theorem normal_iff (s t : Clock) (f i : Nat) :
    step f s ⟨0,i⟩ = some t ↔
     (s.turn = 0 ∨ s.cursor = 6) ∧ s.queue = [] ∧ next s f = some i ∧
      s.alive[i]? = some true ∧ t = normal s f i := by
  simp [step,and_assoc,eq_comm]

theorem insert_lifo {s : Clock} {f i : Nat}
    (ready : s.cursor = 6) (top : s.queue.head? = some i) (alive : s.alive[i]? = some true) :
    step f s ⟨1,i⟩ = some (inserted s i) ∧ (inserted s i).anchor = s.anchor ∧
    (inserted s i).round = s.round ∧ (inserted s i).queue = s.queue.tail := by
  have bound : i < s.alive.length := by
    apply Classical.byContradiction
    intro h
    simp [List.getElem?_eq_none (by omega : s.alive.length ≤ i)] at alive
  simp [step,ready,top,alive,bound,inserted]

theorem phase_iff (s t : Clock) (f i : Nat) :
    step f s ⟨2,i⟩ = some t ↔
    0 < s.turn ∧ s.cursor = i ∧ i < 6 ∧ t = {s with cursor := i+1} := by
  simp [step,and_assoc,eq_comm]

theorem no_early_turn {s t : Clock} {f : Nat} {e : Tick}
    (ok : step f s e = some t) :
    (s.turn = t.turn ∧ s.owner = t.owner ∧
      (if e.kind = 2 then s.cursor = e.value ∧ e.value < 6 ∧ t.cursor = s.cursor+1
       else t.cursor = s.cursor)) ∨
    (t.turn = s.turn+1 ∧ (s.turn = 0 ∨ s.cursor = 6) ∧ t.cursor = 0 ∧
      t.owner = e.value ∧ (e.kind = 0 ∨ e.kind = 1)) := by
  unfold step at ok
  dsimp only at ok
  repeat' first | contradiction | split at ok | (injection ok; subst t; simp_all [normal,inserted]; try omega)

/-- A real swap tick is neither an extra turn nor a round/phase/death event. -/
theorem swap_keeps_clock {s t : Clock} {f i : Nat} (ok : step f s ⟨5,i⟩ = some t) :
    t.ring = SeatRing.swap s.ring (i/16) (i%16) ∧
      t.turn = s.turn ∧ t.owner = s.owner ∧ t.cursor = s.cursor ∧ t.round = s.round ∧
      t.anchor = s.anchor ∧ t.extra = s.extra ∧ t.queue = s.queue ∧ t.alive = s.alive := by
  unfold step at ok
  dsimp only at ok
  repeat' first | contradiction | split at ok | (injection ok; subst t; simp)

def stages (ticks : List Tick) : List Nat :=
  (ticks.filter (fun e => e.kind == 2)).map Tick.value

theorem forward {s t : Clock} {f : Nat} {xs : List Tick}
    (ok : run f s xs = some t) :
    s.turn ≤ t.turn ∧
    (s.turn = t.turn →
      t.owner = s.owner ∧ s.cursor ≤ t.cursor ∧ stages xs = List.range' s.cursor (t.cursor - s.cursor)) := by
  induction xs generalizing s with
  | nil =>
    simp [run] at ok
    subst t
    simp [stages]
  | cons e es ih =>
    rw [run] at ok
    cases h : step f s e with
    | none => simp [h] at ok
    | some u =>
      have rest := ih (s:=u) (by simpa [h] using ok)
      rcases no_early_turn h with ⟨a,b,c⟩|⟨a,_⟩
      · refine ⟨by omega,?_⟩
        intro eq
        obtain ⟨o,k,list⟩ := rest.2 (by omega)
        refine ⟨o.trans b.symm,?_,?_⟩
        · split at c <;> omega
        · split at c
          · rename_i phase
            have len : t.cursor - s.cursor = t.cursor - u.cursor + 1 := by omega
            rw [len,List.range'_succ]
            change stages (e :: es) = _
            simp [stages,phase] at list ⊢
            simp only [list,c.2.2,c.1,and_self]
          · rename_i no
            simp [stages,no] at list ⊢
            rw [list,c]
      · exact ⟨by omega,by omega⟩

end OpenSha.Schedule
