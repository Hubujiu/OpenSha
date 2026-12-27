import OpenSha.Health
import OpenSha.Physical
import OpenSha.Attachments

/-! Only the special lab loadout can remain active at non-positive HP.
A waiver records its exact prefix of the physical ledger. An end-of-move
snapshot alone would miss an invalid waiver followed by a real heal. -/
namespace OpenSha.Defiance
open Health

structure Evidence where
  seats : Nat
  seat : Nat
  start : Array Nat
  moves : List Routing.Move
  enabled : Bool
  revoked : Bool

def ranks (loc : Array Nat) (i : Nat) :=
  loc.toList.zipIdx.filterMap fun (zone,id) =>
    if zone == Attachments.slot i then some (Deck.card id).rank else none

def support (loc : Array Nat) (i : Nat) (hp : Int) :=
  let xs := ranks loc i
  decide (hp ≤ 0 ∧ hp + xs.length = 1 ∧ xs.Nodup)

def waive (c : Evidence) (v : Vitals) (k : Nat) :=
  c.enabled && v.life == 1 && 0 < v.cap && k ≤ c.moves.length &&
    (Attachments.run c.seats c.start (c.moves.take k)).any fun loc => support loc c.seat v.hp

theorem evidence {c : Evidence} {v : Vitals} {k : Nat} (ok : waive c v k) :
    c.enabled = true ∧ v.life = 1 ∧ 0 < v.cap ∧ k ≤ c.moves.length ∧
    ∃ loc, Attachments.run c.seats c.start (c.moves.take k) = some loc ∧
      v.hp ≤ 0 ∧ v.hp + (ranks loc c.seat).length = 1 ∧ (ranks loc c.seat).Nodup := by
  cases h : Attachments.run c.seats c.start (c.moves.take k) with
  | none => simp [waive,h] at ok
  | some loc => simpa [waive,h,support,and_assoc] using ok

def step (c : Evidence) (v : Vitals) (d : Delta) : Option Vitals :=
  if d.kind = 6 then
    if waive c v d.amount then some {v with life := 0} else none
  else if d.kind = 7 then
    if c.revoked && v.life == 0 && v.hp ≤ 0 && d.amount == 0 then some {v with life := 1} else none
  else if permitted.code.eval (args v d) = 1 then some (applyDelta v d)
  else none

def run (c : Evidence) : Vitals → List Delta → Option Vitals
  | v, [] => some v
  | v, d :: ds => (step c v d).bind fun w => run c w ds

theorem payment {c : Evidence} {v w : Vitals} {k : Nat} {ds : List Delta}
    (ok : run c v (⟨6,k⟩ :: ds) = some w) :
    waive c v k ∧ run c {v with life := 0} ds = some w := by
  by_cases valid : waive c v k
  · exact ⟨valid,by simpa [run,step,valid] using ok⟩
  · simp [run,step,valid] at ok

theorem no_revival {c : Evidence} {v w : Vitals} {ds : List Delta}
    (dead : v.life = 2) (ok : run c v ds = some w) : w = v := by
  cases ds with
  | nil => simpa [run,eq_comm] using ok
  | cons d ds =>
    have impossible : permitted.code.eval (args v d) ≠ 1 := by
      rw [Ne,allowed_iff]
      simp [Allowed,dead]
    simp [run,step,waive,dead,impossible] at ok

end OpenSha.Defiance
