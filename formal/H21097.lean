namespace H21097
def virtualArmor (equipped : Option Nat) (ignored : Bool) :=
  equipped = none ∧ ignored = false
theorem suppressed (id : Nat) (b : Bool) : ¬ virtualArmor (some id) b := by simp [virtualArmor]
theorem bypassed (id : Option Nat) : ¬ virtualArmor id true := by simp [virtualArmor]

def fire (hand : List Nat) (id : Nat) (red play : Bool) :=
  id ∈ hand ∧ red = true ∧ play = true
def counter (hand : List Nat) (id : Nat) (red window : Bool) :=
  id ∈ hand ∧ red = false ∧ window = true
theorem exclusive {h : List Nat} {i : Nat} {red p : Bool} (f : fire h i red p)
    (w : Bool) : ¬ counter h i red w := by simp [counter,f.2.1]
theorem not_in_hand {h : List Nat} {i : Nat} (out : i ∉ h) (r w : Bool) :
    ¬ fire h i r w ∧ ¬ counter h i r w := by simp [fire,counter,out]
end H21097
