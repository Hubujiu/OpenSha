import OpenSha.State

namespace OpenSha.PhysicalCost

/-- Discarding an installed treasure first disposes of the storage it
    carried. Charging the physical card in hand never disposes of storage. -/
def route (p : Person) (seat id : Nat) : List Routing.Move :=
  let held := p.hand.contains id
  if !held && !p.equipment.contains id then [] else
  let stored := if !held && Deck.gear id == "treasure" then p.storage else []
  (stored.map fun card => Routing.Move.mk card (6+4*seat) 1 false) ++
    [⟨id,(if held then 3 else 4)+4*seat,1,false⟩]

theorem from_hand {p : Person} {seat id : Nat} (h : id ∈ p.hand) :
    route p seat id = [⟨id,3+4*seat,1,false⟩] := by simp [route,h]

theorem absent {p : Person} {seat id : Nat} (h : id ∉ p.hand) (g : id ∉ p.equipment) :
    route p seat id = [] := by simp [route,h,g]

theorem installed_last {p : Person} {seat id : Nat} (h : id ∉ p.hand) (g : id ∈ p.equipment) :
    (route p seat id).getLast? = some ⟨id,4+4*seat,1,false⟩ := by simp [route,h,g]

end OpenSha.PhysicalCost
