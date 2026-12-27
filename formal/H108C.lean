namespace H108C

-- Local projections of accepted choices, independent of the host scheduler.
def gift (paid red elemental : Bool) : Nat × Nat × Nat :=
  if paid then (1, if red then 1 else 0, if elemental then 2 else 1) else (0,0,0)

theorem red_elemental : gift true true true = (1,1,2) := rfl
theorem plain : gift true false false = (1,0,1) := rfl
theorem decline (r e : Bool) : gift false r e = (0,0,0) := rfl

def prevent (hp cap : Nat) (slash : Bool) := decide (hp < cap) && slash
theorem unwounded (cap : Nat) (s : Bool) : prevent cap cap s = false := by simp [prevent]
theorem wounded (hp cap : Nat) (h : hp < cap) : prevent hp cap true = true := by simp [prevent,h]

def restore (skipped rest : List Nat) := skipped.reverse.reverse ++ rest
theorem prayer_order (skipped rest : List Nat) :
    restore skipped rest = skipped ++ rest := by simp [restore]

def edges (top middle bottom : List Nat) := bottom ++ middle ++ top.reverse
theorem feather_count (t m b : List Nat) :
    (edges t m b).length = b.length + m.length + t.length := by simp [edges,Nat.add_assoc]

def cost (awake : Bool) (n basic : Nat) : Prop :=
  n = (if awake then 1 else 2) ∧ 0 < basic ∧ basic ≤ n
theorem no_basic (a : Bool) (n : Nat) : ¬ cost a n 0 := by simp [cost]
theorem after_awake (n b : Nat) (h : cost true n b) : n = 1 ∧ b = 1 := by
  simp [cost] at h
  omega
theorem before_awake (n b : Nat) (h : cost false n b) : n = 2 := h.1

def wake (prepare awake : Bool) (count : Nat) := prepare && !awake && decide (3 ≤ count)
theorem no_early_wake (p a : Bool) (n : Nat) (h : n < 3) :
    wake p a n = false := by simp [wake, Nat.not_le.mpr h]
theorem once (p : Bool) (n : Nat) : wake p true n = false := by simp [wake]
theorem threshold : wake true false 3 = true := rfl

end H108C
