import OpenSha.Intent

namespace OpenSha.MaterialGate

def gate (s : Frame) := s.people[s.owner]?.bind fun p => Intercept.gate p.general
def active (version : String) := (Intercept.gate version).isSome
def menus : List String := ["daiOffer","daiPay","daiTarget"]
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
    p.daiTurn == 0 && p.daiPaid == 0 && p.daiBan.isEmpty && p.daiMenu.isEmpty && !menus.contains p.tag
  else
    let turnOK := p.daiTurn == 0 || (p.daiTurn == s.turn && (person s s.owner).any (fun x => active x.general))
    let banOK := match p.daiBan with
      | [] => true
      | [target,colour] => p.daiTurn == s.turn && target != s.owner && target < s.people.length && [0,1].contains colour
      | _ => false
    turnOK && banOK &&
    (if !menus.contains p.tag then p.daiPaid == 0 && p.daiMenu.isEmpty else
      owner s && s.actor == s.owner && s.phase == 0 && s.prompt == 2 &&
      if p.tag == "daiOffer" then s.count == 2 && p.daiTurn == 0 && p.daiPaid == 0 && p.daiBan.isEmpty && p.daiMenu.isEmpty
      else p.daiTurn == s.turn && p.daiBan.isEmpty &&
        if p.tag == "daiPay" then
          p.daiPaid == 0 && p.daiMenu == costs s && s.count == p.daiMenu.length && s.count > 0
        else p.daiPaid > 0 && p.daiPaid <= 162 && s.discard.contains (p.daiPaid-1) &&
          p.daiMenu == targets s && s.count == p.daiMenu.length && s.count > 0)

def accepts (s t : Frame) (c : Command) : Bool :=
  let a := s.pilot
  let b := t.pilot
  let same := s.turn == t.turn
  let expectedTurn := if same then a.daiTurn else 0
  let oldBan := if same then a.daiBan else []
  frame s && frame t &&
  if a.tag == "daiOffer" then
    c.kind == 0 && c.choice <= 1 && b.daiTurn == (if same then s.turn else 0) && b.daiBan.isEmpty &&
    (if c.choice == 1 then b.tag != "daiPay" && b.tag != "daiTarget" && b.daiPaid == 0 else
      (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*s.owner)).length == min ((gate s).map (·.draw) |>.getD 0) (s.draw.length+s.discard.length) &&
      if !same then b.tag != "daiTarget" && b.tag != "daiPay"
      else b.tag == "daiPay" || (costs t).isEmpty && b.tag != "daiTarget")
  else if a.tag == "daiPay" then
    c.kind == 0 && (match a.daiMenu[c.choice]? with
    | none => false
    | some id =>
      (t.transfers.filter (fun m => m.id == id && m.dst == 1 && [3+4*s.owner,4+4*s.owner].contains m.src)).length == 1 &&
      b.daiTurn == expectedTurn && b.daiBan.isEmpty &&
      if b.tag == "daiTarget" then same && b.daiPaid == id+1
      else b.tag != "daiPay" && b.daiPaid == 0 && (!same || (targets t).isEmpty))
  else if a.tag == "daiTarget" then
    c.kind == 0 && (match a.daiMenu[c.choice]? with
      | none => false
      | some selected =>
        b.daiTurn == expectedTurn && b.daiPaid == 0 && b.tag != "daiPay" && b.tag != "daiTarget" &&
        b.daiBan == (if same then [selected,(Deck.card (a.daiPaid-1)).suit % 2] else []))
  else b.daiTurn == expectedTurn && b.daiBan == oldBan && b.daiPaid == 0 && b.tag != "daiPay" && b.tag != "daiTarget" &&
    (b.tag != "daiOffer" || t.ticks.any (fun k => k.kind == 2 && k.value == 0) ||
      s.turn == t.turn && s.phase == 0 && s.owner == t.owner && a.awaitingPrepare && !b.awaitingPrepare)

end OpenSha.MaterialGate
