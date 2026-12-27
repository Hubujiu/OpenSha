namespace H22872

inductive Mode where
  | use | playOut | recast
  deriving DecidableEq

def permits (sameTurn owner locked : Bool) (mode : Mode) : Prop :=
  mode ≠ .use ∨ owner = false ∨ sameTurn = false ∨ locked = false

theorem banAllTargets : ¬ permits true true true .use := by
  simp [permits]

theorem keepPlay : permits true true true .playOut ∧ permits true true true .recast := by
  simp [permits]

theorem expired (owner locked : Bool) : permits false owner locked .use := by
  simp [permits]

def firstRange (opening played : Nat) : Prop := played = opening

theorem spent (opening played : Nat) (h : opening ≤ played) :
    ¬ firstRange opening (played + 1) := by
  unfold firstRange
  omega

end H22872
