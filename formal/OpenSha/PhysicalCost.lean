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

/-- Ignore only discard-to-deck replenishment. Every requested recipient
    receives the next physical top card in the declared order. -/
def draws (t : Frame) (owners : List Nat) (skip : Nat := 0) :=
  let moves := ((t.transfers.drop skip).filter (fun m => m.src != 1 || m.dst != 0)).take owners.length
  moves.map (fun m => (m.src,m.dst,m.bottom)) == owners.map (fun i => (0,3+4*i,false))

end OpenSha.PhysicalCost
