import OpenSha.Intent

namespace OpenSha.Kernel

def directUse (s : Frame) (c : Command) :=
  c.kind == 2 || (c.kind == 6 && (s.demand == 4 || s.demand == 3 || s.borrowUse))

def committedUse (s : Frame) (c : Command) :=
  directUse s c || (c.kind == 0 && (s.followUps.contains c.choice ||
    (Gift.Recovery.physicalChoice s c).isSome ||
    (s.pilot.transfer?.any fun w => w.stage == "equip" && w.target == s.actor &&
      c.actor == s.actor && c.choice == 0)))

theorem recipient_use {s : Frame} {c : Command} {w : TransferTicket}
    (offered : s.pilot.transfer? = some w) (equip : w.stage = "equip")
    (target : w.target = s.actor) (recipient : c.actor = s.actor)
    (choose : c.kind = 0) (answer : c.choice = 0) : committedUse s c := by
  simp [committedUse, offered, equip, target, recipient, choose, answer]

/-- A forced launch is chosen by menu index. Reconstruct its physical
materials from hand-to-processing transfers, never from a chooser payload. -/
def committedCosts (s t : Frame) (c : Command) : Option (List Nat) :=
  if directUse s c then some c.costs
  else if committedUse s c then
    some ((t.transfers.filter fun m => m.src == 3 + 4*s.actor && m.dst == 2).map (·.id))
  else none

theorem costs_iff (s t : Frame) (c : Command) :
    (committedCosts s t c).isSome = committedUse s c := by
  unfold committedCosts
  cases h : directUse s c <;> cases ch : committedUse s c <;> try rfl
  simp [committedUse, h] at ch

theorem selected_costs {s t : Frame} {c : Command} (choice : c.kind = 0)
    (selected : c.choice ∈ s.followUps) :
    committedCosts s t c = some ((t.transfers.filter fun m =>
      m.src == 3 + 4*s.actor && m.dst == 2).map (·.id)) := by
  simp [committedCosts, directUse, committedUse, choice, List.contains_iff_mem, selected]

/-- An accepted immediate use of a returned card counts independently of
    whether that card spends an attack allowance. A pass has no row. -/
theorem returned_use {s : Frame} {c : Command} {id : Nat}
    (choice : c.kind = 0) (use : Gift.Recovery.physicalChoice s c = some id) :
    committedUse s c := by
  simp [committedUse,choice,use]

end OpenSha.Kernel
