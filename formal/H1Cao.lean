-- Isolated obligations for msgs-13959-classic; these are not kernel registrations.
namespace H1Cao
def targetCap (harm : Nat) := if harm = 0 then 2 else 1

theorem harmed_one {harm : Nat} (hit : 0 < harm) : targetCap harm = 1 := by
  unfold targetCap
  split <;> omega

theorem awakening_exact (marked : Nat) : 2 < marked ↔ 3 ≤ marked := by omega

def shadow (owner src dst base : Nat) : Nat :=
  if src ≠ dst ∧ dst = owner then base + 1 else base

theorem no_outgoing_bonus (owner dst base : Nat) :
    shadow owner owner dst base = base := by
  unfold shadow
  split <;> omega

theorem other_extra_not_charged (slot above : Nat) :
    slot ≠ slot + 1 + above := by omega

end H1Cao
