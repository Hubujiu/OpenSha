namespace ZongYu

def lostHP (mine theirs : Nat) := if mine > theirs then 0 else 1

theorem noWin (mine theirs : Nat) (h : mine ≤ theirs) :
    lostHP mine theirs = 1 := by simp [lostHP, Nat.not_lt.mpr h]

def guard (source owner : Nat) (converted virtual : Bool) :=
  source > owner ∧ converted = false ∧ virtual = false

theorem excluded (source owner : Nat) (c v : Bool)
    (h : source ≤ owner ∨ c = true ∨ v = true) : ¬ guard source owner c v := by
  intro g
  rcases h with le | hc | hv
  · exact Nat.not_lt.mpr le g.1
  · simp [guard, hc] at g
  · simp [guard, hv] at g

def canPay (rank slash : Nat) := rank > slash
theorem equalRank (n : Nat) : ¬ canPay n n := by simp [canPay]
theorem king (n : Nat) (max : n ≤ 13) : ¬ canPay n 13 := Nat.not_lt.mpr max

end ZongYu
