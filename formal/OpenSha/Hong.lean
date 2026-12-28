import OpenSha.Kernel
import OpenSha.Msgs1983

namespace OpenSha.Msgs1983

/-- Deck order is bottom to top. Skipped cards must not become gains. -/
def splitGains (s : Frame) (n choice : Nat) :=
  [choice, 1-choice].zipIdx.filterMap fun (family,i) =>
    (s.draw.reverse.find? fun id => (Deck.card id).family == family).map fun id =>
      Routing.Move.mk id 0 (3+4*(if i == 0 then s.actor else n)) false

def check (s : Frame) (e : Entry) : Bool :=
  let tag := s.pilot.tag
  let t := e.next
  let actor := toString s.actor
  if !tag.startsWith "hong/" then true else
  match s.people[s.actor]?, s.pilot.hongOptions[e.action.choice]? with
  | some p, some n =>
    p.general == key && p.life == 0 && s.actor == s.owner && s.prompt == 2 &&
    e.action.kind == 0 && s.count == s.pilot.hongOptions.length &&
    if tag == "hong/pay" then
      s.phase == 3 && !s.flags.contains ("hong/used/" ++ actor) &&
      if n == 999 then !t.flags.contains ("hong/used/" ++ actor)
      else
        let slot := if n == 0 then "offensive" else "defensive"
        let closed := "hong/closed/" ++ actor ++ "/" ++ slot
        n < 2 && !s.flags.contains closed && t.flags.contains closed &&
          t.flags.contains ("hong/used/" ++ actor) && t.pilot.tag == "hong/grant" && t.actor == s.actor
    else if tag == "hong/grant" then
      s.phase == 3 && s.flags.contains ("hong/used/" ++ actor) &&
      s.people[n]?.any (·.life == 0) && t.flags.contains ("hong/fly/" ++ toString n) &&
      t.people[n]?.any (·.delays.isEmpty)
    else if tag == "hong/card" || tag == "hong/place" then
      window p.general s.owner s.actor s.phase (s.flags.contains (key ++ "/sk-15408"))
        (s.flags.contains "hong/end") (s.flags.contains "hong/repeated") &&
      if n == 999 then
        if s.phase == 3 then t.transfers.isEmpty && t.flags == s.flags
        else t.turn > s.turn && !t.transfers.any (fun m => Routing.kind m.dst == 4) &&
          t.people[s.actor]?.any (fun q => q.equipment == p.equipment)
      else
      let id := if tag == "hong/card" then n else s.pilot.range - 1
      (p.hand.contains id || p.equipment.contains id) && (Deck.card id).family == 3 &&
      if tag == "hong/card" then t.pilot.tag == "hong/place" && t.pilot.range == id+1 && t.actor == s.actor
      else
        let slot := Deck.gear id
        s.people[n]?.any (fun q => q.life == 0 && !q.slots.contains slot) &&
        !s.flags.contains ("hong/closed/" ++ toString n ++ "/" ++ slot) &&
        t.people[n]?.any (·.equipment.contains id)
    else if tag == "hong/split" then
      let gains := splitGains s n e.action.choice
      s.count == 2 && s.people[n]?.any (fun q => q.life == 0 && q.slots.contains "treasure") &&
      (t.transfers.filter fun m => m.src == 0 && Routing.kind m.dst == 3).take gains.length == gains
    else tag == "hong/zone" && s.people[n]?.any (·.life == 0)
  | _, _ => false
end OpenSha.Msgs1983
