import OpenSha.Kernel
import OpenSha.Msgs2224

namespace OpenSha.Msgs2224

def gear (p : Person) := p.hand.filter (fun id => (Deck.card id).family == 3) ++ p.equipment

def paid (t : Frame) (seat card zone : Nat) :=
  t.transfers.head? == some ⟨card,zone+4*seat,1,false⟩

/-- Detaching an equipped treasure empties storage in order before its
    own discard. A treasure paid from hand never empties another one. -/
def paidGear (p : Person) (t : Frame) (seat id : Nat) :=
  let inHand := p.hand.contains id
  let stored := if !inHand && Deck.gear id == "treasure" then p.storage else []
  let prior := stored.map fun card => Routing.Move.mk card (6+4*seat) 1 false
  t.transfers.take (stored.length+1) ==
    prior ++ [⟨id,(if inHand then 3 else 4)+4*seat,1,false⟩]

def hurt (t : Frame) (target : Nat) :=
  t.people[target]?.any fun p => p.changes.head? == some ⟨0,(outcome false).2⟩

/-- Verify the submitted private index against physical zones in the prior frame.
    Choosing damage is distinct from cancelling the initial cost. -/
def check (s : Frame) (e : Entry) : Bool :=
  let a := e.action
  let t := e.next
  let ask := s.pilot.tag == "xiaoguo"
  let reply := s.pilot.tag == "xiaoguo-reply"
  if !ask && !reply then t.pilot.tag != "xiaoguo-reply" else
  let source := if ask then s.actor else s.generals.idxOf key
  match s.people[source]?, s.people[s.owner]? with
  | some y, some p =>
    window y.general s.phase s.owner source && s.prompt == 2 && a.kind == 0 &&
    y.life == 0 && p.life == 0 &&
    if ask then
      let basic := y.hand.filter fun id => (Deck.card id).family == 0
      !basic.isEmpty && s.count == basic.length+1 &&
      match basic[a.choice]? with
      | none => t.pilot.tag != "xiaoguo-reply" &&
          !(t.transfers.head?.any fun m => m.src == 3+4*source && m.dst == 1)
      | some id => paid t source id 3 &&
          if (gear p).isEmpty then hurt t s.owner
          else t.pilot.tag == "xiaoguo-reply" && t.actor == s.owner && t.owner == s.owner &&
            t.turn == s.turn && t.phase == 5 && t.count == (gear p).length+1 &&
            t.transfers.length == 1
    else
      s.actor == s.owner && !(gear p).isEmpty && s.count == (gear p).length+1 &&
      match (gear p)[a.choice]? with
      | none => hurt t s.owner
      | some id => paidGear p t s.owner id &&
          (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*source)).length >= (outcome true).1
  | _,_ => false

end OpenSha.Msgs2224
