-- Local decision boundaries only. No change to shared checker/exports.
namespace H21107

def virtualArmor (realArmor suppressed bypass : Bool) :=
  !realArmor && !suppressed && !bypass

theorem real_first (suppressed bypass : Bool) :
    virtualArmor true suppressed bypass = false := by simp [virtualArmor]

theorem usable (realArmor suppressed bypass : Bool) :
    virtualArmor realArmor suppressed bypass = true ↔
      realArmor = false ∧ suppressed = false ∧ bypass = false := by
  simp [virtualArmor, and_assoc]

def eligible (owned red wantFire : Bool) := owned && (red == wantFire)

theorem disjoint (owned red : Bool) :
    ¬ (eligible owned red true = true ∧ eligible owned red false = true) := by
  cases red <;> simp [eligible]

def canReveal (hand paymentFromHand : Nat) := paymentFromHand < hand

theorem payment_leaves_reveal (hand payment : Nat) :
    canReveal hand payment ↔ 0 < hand - payment := by
  unfold canReveal
  omega
end H21107
