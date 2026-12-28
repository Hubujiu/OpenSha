import OpenSha.Kernel
import OpenSha.Msgs2217

namespace OpenSha.Msgs2217

def gains (t : Frame) :=
  (t.transfers.filter fun m => m.src == 0 && Routing.kind m.dst == 3).map fun m => (m.dst - 3) / 4

def settle (t : Frame) (p : Plan) :=
  let moves := (p.top.reverse.map fun id => Routing.Move.mk id 2 0 false) ++
               (p.bottom.map fun id => Routing.Move.mk id 2 0 true)
  p.top.length == 2 && p.bottom.length == 2 && t.transfers.take 4 == moves

def sortStep (s : Frame) (e : Entry) (p : Plan) : Option (Option Plan) := do
  let opts := choices p
  guard (s.count == opts.length)
  let next ← opts[e.action.choice]?
  if next.rest.isEmpty then
    guard (settle e.next next && e.next.pilot.tag != "dian/sort")
    return none
  guard (e.next.transfers.isEmpty && e.next.pilot.tag == "dian/sort" && e.next.actor == s.actor)
  return some next

def advance (s : Frame) (e : Entry) (pending : Option Plan) : Option (Option Plan) := do
  let tag := s.pilot.tag
  let t := e.next
  let a := s.actor
  let accept := e.action.choice == 0
  if !tag.startsWith "dian/" then
    guard (pending.isNone && t.pilot.tag != "dian/sort")
    return none
  let p ← s.people[a]?
  guard (p.general == key && p.life == 0 && s.prompt == 2 && e.action.kind == 0)
  if tag == "dian/sort" then
    guard (s.phase == 2 && a == s.owner)
    sortStep s e (← pending)
  else
    guard (pending.isNone && s.count == 2)
    if tag == "dian/order" then
      guard (s.phase == 2 && a == s.owner && s.draw.length + s.discard.length >= 4)
      if !accept then
        guard (t.pilot.tag != "dian/sort" && (gains t).take 2 == [a,a])
        return none
      let ids := (t.transfers.filter fun m => m.src == 0 && m.dst == 2).map (·.id)
      guard (ids.length == 4 && ids.take (min 4 s.draw.length) == s.draw.reverse.take 4 &&
        t.pilot.tag == "dian/sort" && t.actor == a && t.count == 8)
      return some ⟨ids,[],[]⟩
    guard (tag == "dian/dealt" || tag == "dian/received")
    let other := s.pilot.range - 1
    guard (s.pilot.range > 0 && a != other && s.people[other]?.any (·.life == 0))
    let n := min 2 (s.draw.length + s.discard.length)
    let pair := (order s.people.length s.owner a other).take n
    if accept then
      guard ((gains t).take n == pair)
    else if n == 2 then
      guard ((gains t).take n != pair)
    return none

/-- A dying seat may have several rescue answers before the post-damage
    window. Only a real damage delta can create the per-point entitlement. -/
def credit (s : Frame) (prior : List Nat) :=
  s.people.zipIdx.map fun (p,i) =>
    let fresh := (p.changes.filter (fun (d : Health.Delta) => d.kind == 0)).map Health.Delta.amount
    fresh.headD (prior[i]?.getD 0)

def walk (s : Frame) (pending : Option Plan) (prior : List Nat) : List Entry → Bool
  | [] => true
  | e :: es =>
    let amounts := credit s prior
    let hit := s.pilot.tag == "dian/dealt" || s.pilot.tag == "dian/received"
    let victim := if s.pilot.tag == "dian/dealt" then s.pilot.range-1 else s.actor
    let due := amounts[victim]?.getD 0
    let next := s.people.zipIdx.map fun (p,i) =>
      if hit && i == victim then due-1 else if p.life == 1 then amounts[i]?.getD 0 else 0
    (!hit || (due > 0 && (due == 1 || (e.next.pilot.tag == s.pilot.tag &&
      e.next.actor == s.actor && e.next.pilot.range == s.pilot.range)))) &&
    match advance s e pending with
    | none => false
    | some p => walk e.next p next es
end OpenSha.Msgs2217
