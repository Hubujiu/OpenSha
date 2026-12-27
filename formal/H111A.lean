namespace H111A

def bonus (hand hp : Nat) := hand = hp
def gain (marks damage : Nat) := marks + if damage > 0 then 1 else 0
def cap (spent current seats : Nat) := min (spent + current) seats

theorem draw_equal (n : Nat) : bonus (n+1) (n+1) := rfl
theorem discard_equal (n : Nat) : bonus (n+1-1) n := by unfold bonus; omega
theorem no_bonus (n h : Nat) (ne : n ≠ h) : ¬ bonus n h := ne
theorem nonempty_after_remove (n : Nat) (guard : n ≥ 2) : n - 1 ≥ 1 := by omega
theorem one_mark (m d : Nat) (h : d > 0) : gain m d = m + 1 := by simp [gain,h]
theorem no_mark (m : Nat) : gain m 0 = m := by simp [gain]
theorem paid_total (m spent : Nat) (h : 0 < m) :
    (m-1) + (spent+1) = m+spent := by omega
theorem cap_bound (s m n : Nat) : cap s m n ≤ n := Nat.min_le_right _ _
theorem previously_spent (s n : Nat) (h : s ≤ n) : cap s 0 n = s := by
  simp [cap,Nat.min_eq_left h]

end H111A
