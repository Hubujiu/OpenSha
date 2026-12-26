import Lean.Data.Json
import OpenSha.Logic
import OpenSha.Rules

namespace OpenSha.Health
open Expr Rules

structure Vitals where
  hp : Int
  cap : Int
  life : Int
  deriving DecidableEq, Repr

-- 0 damage, 1 direct hp loss, 2 actual recovery, 3 max hp loss, 4 death.
structure Delta where
  kind : Nat
  amount : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

-- Input order is hp, cap, life, kind, amount.
def permitted : Test :=
  .lt (arg 2) 2 ⋏
    ((.lt 0 (arg 4) ⋏
       ((.eq (arg 3) 0 ⋏ .eq (arg 2) 0) ⋎ .eq (arg 3) 1 ⋎
        (.eq (arg 3) 2 ⋏ .lt 0 (arg 1) ⋏ .le (arg 0 + arg 4) (arg 1)) ⋎ .eq (arg 3) 3)) ⋎
     (.eq (arg 3) 4 ⋏ .eq (arg 2) 1 ⋏ .le (arg 0) 0 ⋏ .eq (arg 4) 0))

def Allowed (v : Vitals) (d : Delta) : Prop :=
  v.life < 2 ∧
    ((0 < (d.amount:Int) ∧
       ((d.kind = 0 ∧ v.life = 0) ∨ d.kind = 1 ∨
        (d.kind = 2 ∧ 0 < v.cap ∧ v.hp + d.amount ≤ v.cap) ∨ d.kind = 3)) ∨
     (d.kind = 4 ∧ v.life = 1 ∧ v.hp ≤ 0 ∧ d.amount = 0))

def args (v : Vitals) (d : Delta) : List Int := [v.hp,v.cap,v.life,d.kind,d.amount]
theorem allowed_iff (v : Vitals) (d : Delta) :
    permitted.code.eval (args v d) = 1 ↔ Allowed v d := by
  rw [Test.correct]
  change (v.life < 2 ∧ ((0 < (d.amount:Int) ∧
    (((d.kind:Int) = 0 ∧ v.life = 0) ∨ (d.kind:Int) = 1 ∨
     ((d.kind:Int) = 2 ∧ 0 < v.cap ∧ v.hp + d.amount ≤ v.cap) ∨ (d.kind:Int) = 3)) ∨
    ((d.kind:Int) = 4 ∧ v.life = 1 ∧ v.hp ≤ 0 ∧ (d.amount:Int) = 0))) ↔ _
  unfold Allowed; omega

def nextCap := sel (eq (arg 3) 3) (hi 0 (arg 1 - arg 4)) (arg 1)
def nextHp := sel (eq (arg 3) 4) (arg 0)
  (sel (eq (arg 3) 3) (lo (arg 0) nextCap)
    (sel (eq (arg 3) 2) (arg 0 + arg 4) (arg 0 - arg 4)))
-- Cap loss and immediate death are consecutive deltas, with no prompt
-- between them. The intermediate hp=0 value is never offered a rescue.
def nextLife := sel (eq (arg 3) 4) 2 (sel (le nextHp 0) 1 0)
def applyDelta (v : Vitals) (d : Delta) : Vitals :=
  let a := args v d
  ⟨nextHp.eval a,nextCap.eval a,nextLife.eval a⟩

def result (v : Vitals) (d : Delta) : Vitals :=
  let cap := if d.kind = 3 then max 0 (v.cap - d.amount) else v.cap
  let hp := if d.kind = 4 then v.hp else if d.kind = 3 then min v.hp cap
    else if d.kind = 2 then v.hp + d.amount else v.hp - d.amount
  ⟨hp,cap,if d.kind = 4 then 2 else if hp ≤ 0 then 1 else 0⟩

theorem cap_formula (v : Vitals) (d : Delta) : nextCap.eval (args v d) =
    if d.kind = 3 then max 0 (v.cap - d.amount) else v.cap := by
  change (if (if (d.kind:Int) = 3 then (1:Int) else 0) = 1 then max 0 (v.cap - d.amount) else v.cap) = _
  simp; repeat' first | split | omega

theorem hp_formula (v : Vitals) (d : Delta) : nextHp.eval (args v d) =
    if d.kind = 4 then v.hp else if d.kind = 3 then min v.hp (nextCap.eval (args v d))
    else if d.kind = 2 then v.hp + d.amount else v.hp - d.amount := by
  change (if (if (d.kind:Int) = 4 then (1:Int) else 0) = 1 then v.hp
    else if (if (d.kind:Int) = 3 then (1:Int) else 0) = 1 then min v.hp (nextCap.eval (args v d))
    else if (if (d.kind:Int) = 2 then (1:Int) else 0) = 1 then v.hp + d.amount else v.hp - d.amount) = _
  simp; repeat' first | split | omega

theorem life_formula (v : Vitals) (d : Delta) : nextLife.eval (args v d) =
    if d.kind = 4 then 2 else if nextHp.eval (args v d) ≤ 0 then 1 else 0 := by
  change (if (if (d.kind:Int) = 4 then (1:Int) else 0) = 1 then (2:Int)
    else if (if nextHp.eval (args v d) ≤ 0 then (1:Int) else 0) = 1 then 1 else 0) = _
  simp; repeat' first | split | omega

theorem apply_correct (v : Vitals) (d : Delta) : applyDelta v d = result v d := by
  simp only [applyDelta, result, life_formula, hp_formula, cap_formula]

def run : Vitals → List Delta → Option Vitals
  | v, [] => some v
  | v, d :: ds => if permitted.code.eval (args v d) = 1 then run (applyDelta v d) ds else none

def Valid (v : Vitals) : Prop :=
  0 ≤ v.cap ∧ v.hp ≤ v.cap ∧ ((v.life = 0 ∧ 0 < v.hp) ∨ (1 ≤ v.life ∧ v.life ≤ 2 ∧ v.hp ≤ 0))

theorem single_preserves {v : Vitals} {d : Delta} (h : Valid v) (allowed : Allowed v d) :
    Valid (applyDelta v d) := by
  rw [apply_correct]
  unfold Valid result at *
  unfold Allowed at allowed
  dsimp only
  repeat' first | omega | split

theorem run_preserves {v w : Vitals} {ds : List Delta} (ok : Valid v) (h : run v ds = some w) :
    Valid w := by
  induction ds generalizing v with
  | nil => simp [run] at h; subst w; exact ok
  | cons d ds ih =>
    rw [run] at h
    split at h
    · exact ih (single_preserves ok ((allowed_iff _ _).mp (by assumption))) h
    · contradiction

theorem death_stable {v w : Vitals} {ds : List Delta} (dead : v.life = 2) (h : run v ds = some w) :
    ds = [] ∧ w = v := by
  cases ds with
  | nil => simp [run] at h; exact ⟨rfl,h.symm⟩
  | cons d ds =>
    rw [run] at h
    split at h
    · rename_i yes
      have := ((allowed_iff _ _).mp yes).1
      omega
    · contradiction

theorem changed_needs_reason {v w : Vitals} {ds : List Delta} (h : run v ds = some w)
    (changed : v ≠ w) : ds ≠ [] := by
  intro e
  subst ds
  exact changed (Option.some.inj h)

end OpenSha.Health
