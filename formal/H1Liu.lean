-- Standalone H1 obligations for the native adapter. No identity registration.
namespace H1Liu

inductive Verdict where
  | tie | red | black
  deriving DecidableEq

def verdict (red voters : Nat) :=
  if 2 * red = voters then Verdict.tie
  else if 2 * red > voters then Verdict.red else Verdict.black

theorem red_majority (r b : Nat) (h : b < r) :
    verdict r (r+b) = .red := by
  unfold verdict
  split <;> first | omega | (split <;> first | rfl | omega)

theorem black_majority (r b : Nat) (h : r < b) :
    verdict r (r+b) = .black := by
  unfold verdict
  split <;> first | omega | (split <;> first | rfl | omega)

theorem tie (n : Nat) : verdict n (n+n) = .tie := by
  unfold verdict
  rw [if_pos (by omega)]

def levy (count seq own : Nat) :=
  if count < 2 ∧ seq ≠ own then count + 1 else count

theorem no_recursion (n seq : Nat) : levy n seq seq = n := by simp [levy]
theorem per_turn (n seq own : Nat) (h : n ≤ 2) : levy n seq own ≤ 2 := by
  unfold levy
  split <;> omega

end H1Liu
