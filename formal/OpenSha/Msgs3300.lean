namespace OpenSha.Msgs3300

inductive Family where
  | basic | trick | delay | gear
  deriving DecidableEq

def group : Family → Family
  | .delay => .trick
  | f => f

def payable (shown : List Family) (card : Family) := group card ∉ shown.map group

theorem every_cost (xs : List Family) (a : Family) (h : a ∈ xs) :
    ¬ payable xs a := by
  exact fun deny => deny (List.mem_map.mpr ⟨a,h,rfl⟩)

theorem no_delayed (xs : List Family) : ¬payable (.trick :: xs) .delay := by
  simp [payable,group]

theorem allowed : payable [.trick,.basic] .gear := by simp [payable,group]

def penalty (face : Bool) (hand paid : Nat) := (!face,hand+paid)
theorem exact_draw (face : Bool) (n k : Nat) : (penalty face n k).2 - n = k := by
  simp [penalty]; omega

end OpenSha.Msgs3300
