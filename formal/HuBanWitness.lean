import Lean
namespace HuBanWitness
/-- Local arithmetic contract only. Raw effect origin and full Frame integration pending. -/
def wardChoices (owner : Nat) (living : List Nat) := living.filter (· != owner)
def select (owner actor rev stamp index : Nat) (living : List Nat) : Option Nat :=
  if owner == actor && rev == stamp then (wardChoices owner living)[index]? else none
def absorbed (damage shield : Nat) := min damage shield
def afterShield (damage shield : Nat) := damage - absorbed damage shield
def afterArmor (damage : Nat) (lion fireVine : Bool) : Nat :=
  if fireVine then damage + 1 else if lion then min damage 1 else damage
def accrue (marks hit : Nat) (isWard : Bool) : Nat :=
  if isWard && marks == 0 then hit else marks
theorem wrongActor (owner actor rev stamp index : Nat) (living : List Nat) (h : owner ≠ actor) :
  select owner actor rev stamp index living = none := by simp [select,h]
theorem stale (owner actor rev stamp index : Nat) (living : List Nat) (h : rev ≠ stamp) :
  select owner actor rev stamp index living = none := by simp [select,h]
theorem noShield (damage : Nat) : afterShield damage 0 = damage := by simp [afterShield,absorbed]
theorem noDuplicate (marks hit : Nat) (b : Bool) (h : marks ≠ 0) :
    accrue marks hit b = marks := by simp [accrue,h]
example : select 3 3 5 5 3 [0,1,2,3,4] = some 4 := by decide
example : select 3 4 5 5 3 [0,1,2,3,4] = none := by decide
example : afterShield 1 1 = 0 := by decide
example : afterShield 3 1 = 2 := by decide
example : afterArmor (afterShield 4 1) true false = 1 := by decide
end HuBanWitness
