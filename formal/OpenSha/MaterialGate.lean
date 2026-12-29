import OpenSha.Intent

namespace OpenSha.MaterialGate

def gate (s : Frame) := s.people[s.owner]?.bind fun p => Intercept.gate p.general
def active (version : String) := (Intercept.gate version).isSome
def menus : List String := ["gateOffer","gatePay","gateTarget"]
def person (s : Frame) (i : Nat) : Option Person := s.people[i]?
def owner (s : Frame) : Bool :=
  s.turn > 0 && (person s s.owner).any (fun p => active p.general && p.life == 0)

def costs (s : Frame) : List Nat :=
  (person s s.owner).map (fun p => if (gate s).any (·.handOnly) then p.hand else p.hand ++ p.equipment) |>.getD []

def targets (s : Frame) : List Nat :=
  let live := (List.range s.people.length).filter (fun i => (person s i).any (fun p => p.life != 2))
  ((person s s.owner).map (fun p =>
    (List.range s.people.length).filter fun i =>
      i != s.owner && (person s i).any (fun q =>
        let a := live.idxOf s.owner
        let b := live.idxOf i
        let z := max a b - min a b
        let gap := min z (live.length-z)
        let base := max 1 (gap + (q.slots.contains "defensive").toNat - (p.slots.contains "offensive").toNat)
        let d := Intercept.distance base p.general (!(s.pilot.silenced.contains s.owner)) p.hp p.cap
        q.life == 0 && (gate s).any (fun g => d == (g.distance : Int))))).getD []

def frame (s : Frame) : Bool :=
  let p := s.pilot
  if !(s.people.any (fun x => active x.general)) then
    p.gateTurn == 0 && p.gatePaid == 0 && p.materialBan.isEmpty && p.gateMenu.isEmpty && !menus.contains p.tag
  else
    let turnOK := p.gateTurn == 0 || (p.gateTurn == s.turn && (person s s.owner).any (fun x => active x.general))
    let banOK := match p.materialBan with
      | [] => true
      | [target,colour] => p.gateTurn == s.turn && target != s.owner && target < s.people.length && [0,1].contains colour
      | _ => false
    turnOK && banOK &&
    (if !menus.contains p.tag then p.gatePaid == 0 && p.gateMenu.isEmpty else
      owner s && s.actor == s.owner && s.phase == 0 && s.prompt == 2 &&
      if p.tag == "gateOffer" then s.count == 2 && p.gateTurn == 0 && p.gatePaid == 0 && p.materialBan.isEmpty && p.gateMenu.isEmpty
      else p.gateTurn == s.turn && p.materialBan.isEmpty &&
        if p.tag == "gatePay" then
          p.gatePaid == 0 && p.gateMenu == costs s && s.count == p.gateMenu.length && s.count > 0
        else p.gatePaid > 0 && p.gatePaid <= 162 && s.discard.contains (p.gatePaid-1) &&
          p.gateMenu == targets s && s.count == p.gateMenu.length && s.count > 0)

def accepts (s t : Frame) (c : Command) : Bool :=
  let a := s.pilot
  let b := t.pilot
  let same := s.turn == t.turn
  let expectedTurn := if same then a.gateTurn else 0
  let oldBan := if same then a.materialBan else []
  frame s && frame t &&
  if a.tag == "gateOffer" then
    c.kind == 0 && c.choice <= 1 && b.gateTurn == (if same then s.turn else 0) && b.materialBan.isEmpty &&
    (if c.choice == 1 then b.tag != "gatePay" && b.tag != "gateTarget" && b.gatePaid == 0 else
      (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*s.owner)).length == min ((gate s).map (·.draw) |>.getD 0) (s.draw.length+s.discard.length) &&
      if !same then b.tag != "gateTarget" && b.tag != "gatePay"
      else b.tag == "gatePay" || (costs t).isEmpty && b.tag != "gateTarget")
  else if a.tag == "gatePay" then
    c.kind == 0 && (match a.gateMenu[c.choice]? with
    | none => false
    | some id =>
      (t.transfers.filter (fun m => m.id == id && m.dst == 1 && [3+4*s.owner,4+4*s.owner].contains m.src)).length == 1 &&
      b.gateTurn == expectedTurn && b.materialBan.isEmpty &&
      if b.tag == "gateTarget" then same && b.gatePaid == id+1
      else b.tag != "gatePay" && b.gatePaid == 0 && (!same || (targets t).isEmpty))
  else if a.tag == "gateTarget" then
    c.kind == 0 && (match a.gateMenu[c.choice]? with
      | none => false
      | some selected =>
        b.gateTurn == expectedTurn && b.gatePaid == 0 && b.tag != "gatePay" && b.tag != "gateTarget" &&
        b.materialBan == (if same then [selected,(Deck.card (a.gatePaid-1)).suit % 2] else []))
  else b.gateTurn == expectedTurn && b.materialBan == oldBan && b.gatePaid == 0 && b.tag != "gatePay" && b.tag != "gateTarget" &&
    (b.tag != "gateOffer" || t.ticks.any (fun k => k.kind == 2 && k.value == 0) ||
      s.turn == t.turn && s.phase == 0 && s.owner == t.owner && a.awaitingPrepare && !b.awaitingPrepare)

end OpenSha.MaterialGate
