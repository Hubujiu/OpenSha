-- Standalone arithmetic obligations for the unregistered H1 adapters.
-- These do not assert acceptance of custom actions by the identity kernel.
namespace H1Pilot

def grantRank (n : Nat) := if n % 13 = 0 then 13 else n % 13

theorem grant_range (n : Nat) : 1 ≤ grantRank n ∧ grantRank n ≤ 13 := by
  unfold grantRank
  split <;> omega

theorem grant_wrap (n : Nat) : grantRank (n + 13) = grantRank n := by
  unfold grantRank
  have h : (n + 13) % 13 = n % 13 := by omega
  rw [h]

theorem scale_equal (n : Nat) : n % n = 0 := Nat.mod_self n

theorem comparison_reward (n : Nat) (h : 1 ≤ n) :
    2 ≤ min 13 (n + 2) - 1 ∧ min 13 (n + 2) - 1 ≤ 12 := by omega

theorem reset_before_fire (chosen linked : List Nat) (i : Nat) (h : i ∈ chosen) :
    i ∉ linked.filter (fun s => !(chosen.contains s)) := by simp [h]

end H1Pilot
