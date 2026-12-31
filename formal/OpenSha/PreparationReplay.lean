import OpenSha.Intent
import OpenSha.PhysicalCost

namespace OpenSha.PreparationReplay

open Intercept

inductive Stage where
  | idle | ask | pay | choose
  deriving DecidableEq, Repr

def stage (s : Frame) :=
  match s.pilot.tag with
  | "gateOffer" => Stage.ask
  | "gatePay" => Stage.pay
  | "gateTarget" => Stage.choose
  | _ => Stage.idle

def plan (s : Frame) := s.people[s.owner]?.bind fun p => preparation p.general

def costs (s : Frame) (a : Gate) : List Nat :=
  let cards := (s.people[s.owner]?.map fun p => if a.handOnly then p.hand else p.hand ++ p.equipment).getD []
  Intent.discardableCards s s.owner s.owner cards

def targets (s : Frame) (a : Gate) : List Nat :=
  (List.range s.people.length).filter fun i => i != s.owner && s.people[s.owner]?.any fun p =>
    s.people[i]?.any fun q => q.life == 0 && Intent.distance s s.owner i p q [] == (a.distance : Int)

def ready (s : Frame) (p : Plan) :=
  s.turn != 0 && s.result == 0 && s.people[s.owner]?.any (fun owner =>
    owner.life == 0 && Intent.has s s.owner owner p.key) &&
    s.actor == s.owner && s.phase == 0 && s.prompt == 2 && !s.pilot.awaitingPrepare

def menu (s : Frame) (a : Gate) :=
  let w := s.pilot
  if stage s == .ask then
    w.gateTurn == 0 && w.gatePaid.isEmpty && w.gateMenu.isEmpty && s.count == 2
  else w.gateTurn == s.turn && s.count != 0 && s.count == w.gateMenu.length &&
    if stage s == .pay then w.gatePaid.isEmpty && w.gateMenu == costs s a
    else match w.gatePaid with
      | [id,colour] => id < Deck.size && s.discard.contains id && colour <= 1 && w.gateMenu == targets s a
      | _ => false

def valid (s : Frame) :=
  let w := s.pilot
  let ban := match w.materialBan with
    | [] => true
    | [target,colour] => w.gateTurn != 0 && target != s.owner && target < s.people.length && colour <= 1
    | _ => false
  (w.gateTurn == 0 || (w.gateTurn == s.turn && (plan s).isSome)) && ban &&
    if stage s == .idle then w.gatePaid.isEmpty && w.gateMenu.isEmpty
    else w.materialBan.isEmpty && (plan s).any fun (p,a) => ready s p && menu s a

theorem menu_authority {s : Frame} (ok : valid s) (active : stage s ≠ .idle) :
    ∃ p a, plan s = some (p,a) ∧ ready s p ∧ menu s a := by
  simp [valid, active, Option.any] at ok
  have granted := ok.2.2
  cases eq : plan s with
  | none => simp [eq] at granted
  | some a =>
    simp [eq] at granted
    exact ⟨a.1,a.2,rfl,granted⟩

def draw (s t : Frame) (a : Gate) :=
  let n := min a.draw (s.draw.length+s.discard.length)
  (t.transfers.filter fun m => m.src == 0 && m.dst == 3+4*s.owner).length == n &&
    PhysicalCost.draws t (List.replicate n s.owner)

def charged (s t : Frame) (id : Nat) :=
  let route := (s.people[s.owner]?.map fun p => PhysicalCost.route p s.owner id).getD []
  !route.isEmpty && t.transfers.take route.length == route &&
    (t.transfers.filter fun m => m.id == id && m.dst == 1 && [3+4*s.owner,4+4*s.owner].contains m.src).length == 1

theorem ordered_charge {s t : Frame} {id : Nat} {p : Person}
    (owner : s.people[s.owner]? = some p) (ok : charged s t id) :
    let route := PhysicalCost.route p s.owner id
    route ≠ [] ∧ t.transfers.take route.length = route := by
  simp [charged, owner] at ok
  exact ok.1

def settled (t : Frame) := stage t != .pay && stage t != .choose

/-- The charged card and effective suit belong to the pre-payment frame.
    Target selection is computed from the next frame, after equipment loss. -/
def payment (s t : Frame) (a : Gate) (id : Nat) :=
  charged s t id && t.pilot.materialBan.isEmpty &&
    if stage t == .choose then s.turn == t.turn && t.pilot.gatePaid == [id,(Intent.suit s id).toNat % 2]
    else settled t && (s.turn != t.turn || (targets t a).isEmpty)

theorem prepayment_colour {s t : Frame} {a : Gate} {id : Nat}
    (ok : payment s t a id) (choice : stage t = .choose) :
    charged s t id ∧ s.turn = t.turn ∧ t.pilot.gatePaid = [id,(Intent.suit s id).toNat % 2] := by
  simp [payment, choice] at ok
  exact ⟨ok.1.1,ok.2⟩

def select (s t : Frame) (target : Nat) :=
  settled t && match s.pilot.gatePaid with
    | [_,colour] => t.pilot.materialBan == (if s.turn == t.turn then [target,colour] else [])
    | _ => false

def resume (s t : Frame) (c : Command) (a : Gate) :=
  if stage s == .ask then
    t.pilot.materialBan.isEmpty &&
    if c.choice == 1 then settled t else
      draw s t a && if s.turn != t.turn then settled t
      else stage t == .pay || settled t && (costs t a).isEmpty
  else s.pilot.gateMenu[c.choice]?.any fun item =>
    if stage s == .pay then payment s t a item else select s t item

theorem selected_target {s t : Frame} {c : Command} {a : Gate} {id colour : Nat}
    (ok : resume s t c a) (choice : stage s = .choose) (turn : s.turn = t.turn)
    (receipt : s.pilot.gatePaid = [id,colour]) :
    ∃ target, s.pilot.gateMenu[c.choice]? = some target ∧ t.pilot.materialBan = [target,colour] := by
  simp [resume, choice, select, receipt, turn, Option.any] at ok
  split at ok
  · rename_i x eq
    simp only [Bool.and_eq_true,beq_iff_eq] at ok
    exact ⟨x,eq,ok.2⟩
  · simp at ok

def enters (s t : Frame) :=
  let opened := t.ticks.any (fun k => k.kind == 2 && k.value == 0) ||
    s.turn == t.turn && s.phase == 0 && s.pilot.awaitingPrepare && !t.pilot.awaitingPrepare
  t.pilot.materialBan == (if s.turn == t.turn then s.pilot.materialBan else []) &&
    (stage t == .idle || stage t == .ask && opened)

def clock (s t : Frame) :=
  (s.turn != t.turn || s.owner == t.owner) &&
    t.pilot.gateTurn == (if s.turn == t.turn then
      (if stage s == .ask then s.turn else s.pilot.gateTurn) else 0)

def accepts (s t : Frame) (c : Command) :=
  valid s && valid t && clock s t &&
  if stage s == .idle then enters s t
  else c.kind == 0 && c.choice < s.count && (plan s).any fun (_,a) => resume s t c a

theorem expiry {s t : Frame} {c : Command} (ok : accepts s t c) (turn : s.turn ≠ t.turn) :
    t.pilot.gateTurn = 0 ∧ t.pilot.materialBan = [] := by
  simp only [accepts, Bool.and_eq_true] at ok
  have closed := ok.1.2
  simp [clock,turn] at closed
  have safe := ok.1.1.2
  unfold valid at safe
  simp [closed] at safe
  exact ⟨closed,by split at safe <;> simp_all⟩

end OpenSha.PreparationReplay
