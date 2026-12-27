-- Isolated obligations for the stage-2 Ma Mian adapter.
namespace H1Ma

def feedback (amount : Nat) := if amount > 0 then 1 else 0

theorem feedback_once (amount : Nat) (hit : 0 < amount) : feedback amount = 1 := by
  simp [feedback, hit]

theorem absorbed : feedback 0 = 0 := by decide

def inferno (actor : Nat) (living : List Nat) :=
  living.filter (fun seat => seat != actor)

theorem targets_exact (actor seat : Nat) (living : List Nat) :
    seat ∈ inferno actor living ↔ seat ∈ living ∧ seat ≠ actor := by
  simp [inferno]

theorem once_each (actor : Nat) (living : List Nat) (h : living.Nodup) :
    (inferno actor living).Nodup := by
  exact h.filter _

theorem judgment_cost (before after : List Nat) (card : Nat) :
    (before ++ card :: after).length = (before ++ after).length + 1 := by
  simp [Nat.add_assoc]

end H1Ma
