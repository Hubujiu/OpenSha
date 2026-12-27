namespace H1JieYan

inductive Stance where
  | yin | yang

def initial (shu : Bool) := if shu then Stance.yin else Stance.yang
def flip : Stance → Stance
  | .yin => .yang
  | .yang => .yin

def eligible (personal : Bool) (seen : Nat) := personal = true ∨ seen + 1 = 3
def update (side : Stance) (seen : Nat) (accepted : Bool) :=
  if accepted then (flip side, 0) else (side, seen + 1)

theorem shu_yin : initial true = .yin := rfl
theorem qun_yang : initial false = .yang := rfl
theorem own_always (seen : Nat) : eligible true seen := Or.inl rfl
theorem third_only (seen : Nat) : eligible false seen ↔ seen = 2 := by
  simp [eligible]
theorem declined_counts (s : Stance) (n : Nat) :
    update s n false = (s,n+1) := rfl
theorem committed_resets (s : Stance) (n : Nat) :
    update s n true = (flip s,0) := rfl
theorem two_flips (s : Stance) : flip (flip s) = s := by
  cases s <;> rfl

end H1JieYan
