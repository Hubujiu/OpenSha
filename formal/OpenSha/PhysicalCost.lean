import OpenSha.State

namespace OpenSha.PhysicalCost

/-- Removing an installed treasure first disposes of the storage it
    carried. Only the selected item can go to the requested destination. -/
def detach (p : Person) (seat id dst : Nat) : List Routing.Move :=
  let held := p.hand.contains id
  if !held && !p.equipment.contains id then [] else
  let stored := if !held && Deck.gear id == "treasure" then p.storage else []
  (stored.map fun card => Routing.Move.mk card (6+4*seat) 1 false) ++
    [⟨id,(if held then 3 else 4)+4*seat,dst,false⟩]

def route (p : Person) (seat id : Nat) := detach p seat id 1

def deliver (p : Person) (giver target id : Nat) := detach p giver id (3 + 4*target)

theorem deliver_hand {p : Person} {giver target id : Nat} (h : id ∈ p.hand) :
    deliver p giver target id = [⟨id,3+4*giver,3+4*target,false⟩] := by
  simp [deliver,detach,h]

theorem deliver_loaded {p : Person} {giver target id : Nat}
    (h : id ∉ p.hand) (g : id ∈ p.equipment) (treasure : Deck.gear id = "treasure") :
    deliver p giver target id =
      (p.storage.map fun card => Routing.Move.mk card (6+4*giver) 1 false) ++
      [⟨id,4+4*giver,3+4*target,false⟩] := by
  simp [deliver,detach,h,g,treasure]

theorem from_hand {p : Person} {seat id : Nat} (h : id ∈ p.hand) :
    route p seat id = [⟨id,3+4*seat,1,false⟩] := by simp [route,detach,h]

theorem absent {p : Person} {seat id : Nat} (h : id ∉ p.hand) (g : id ∉ p.equipment) :
    route p seat id = [] := by simp [route,detach,h,g]

theorem installed_last {p : Person} {seat id : Nat} (h : id ∉ p.hand) (g : id ∈ p.equipment) :
    (route p seat id).getLast? = some ⟨id,4+4*seat,1,false⟩ := by simp [route,detach,h,g]

/-- Ignore only discard-to-deck replenishment. Every requested recipient
    receives the next physical top card in the declared order. -/
def draws (t : Frame) (owners : List Nat) (skip : Nat := 0) :=
  let moves := ((t.transfers.drop skip).filter (fun m => m.src != 1 || m.dst != 0)).take owners.length
  moves.map (fun m => (m.src,m.dst,m.bottom)) == owners.map (fun i => (0,3+4*i,false))

end OpenSha.PhysicalCost
