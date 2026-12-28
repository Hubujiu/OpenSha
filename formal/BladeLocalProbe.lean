import OpenSha.State
import OpenSha.Intent
open Lean OpenSha

namespace BladeLocal
structure Origin where
  source : Nat
  target : Nat
  card : Nat
  weapon : Nat
  turn : Nat
  seq : Nat
  deriving FromJson, DecidableEq
structure Defense where
  actor : Nat
  card : Nat
  seq : Nat
  deriving FromJson, DecidableEq
structure Offer where
  source : Nat
  target : Nat
  card : Nat
  weapon : Nat
  turn : Nat
  seq : Nat
  defense : Defense
  cards : List Nat
  deriving FromJson, DecidableEq
def origin (o : Offer) : Origin := ⟨o.source,o.target,o.card,o.weapon,o.turn,o.seq⟩
structure View where
  evade : List Origin
  offer : List Offer
  deriving FromJson, DecidableEq
structure Event where
  «type» : String
  actor : Nat
  target : Option Nat
  card : Nat
  «as» : String
  seq : Nat
  turn : Nat
  deriving FromJson
structure Pair where
  stage : String
  before : OpenSha.Frame
  after : OpenSha.Frame
  command : OpenSha.Command
  bv : View
  av : View
  events : List Event
  deriving FromJson
structure Chain where
  declining : Bool
  nonspade : Bool
  pairs : List Pair
  deriving FromJson
structure Negative where
  label : String
  pair : Pair
  deriving FromJson

def base (s : OpenSha.Frame) (a : Origin) : Bool :=
  match s.people[a.source]?,s.people[a.target]? with
  | some p,some t =>
    s.phase == 3 && s.owner == a.source && s.turn == a.turn && a.source != a.target &&
    p.life == 0 && t.life == 0 && p.equipment.contains a.weapon && Deck.face a.weapon == "青龙偃月刀" &&
    Deck.face a.card == "杀" && s.resolving.contains a.card && a.seq > 0
  | _,_ => false

def witnessed (p : Pair) (kind : String) (actor card seq : Nat) (target : Option Nat := none) : Bool :=
  p.events.any (fun e => e.«type» == kind && e.actor == actor && e.card == card && e.seq == seq &&
    e.turn == p.before.turn && e.«as» == "" && (target.isNone || e.target == target))

def sameClock (p : Pair) : Bool :=
  p.before.turn == p.after.turn && p.before.phase == p.after.phase && p.before.owner == p.after.owner &&
    p.after.ticks.isEmpty && p.after.people.all (fun x => x.changes.isEmpty)

def exactPay (p : Pair) (card src dst : Nat) : Bool :=
  p.after.transfers == [⟨card,src,dst,false⟩]

def menuOK (s : OpenSha.Frame) (o : Offer) : Bool :=
  match s.people[o.source]? with
  | none => false
  | some p =>
    base s (origin o) && s.prompt == 2 && s.actor == o.source && o.defense.actor == o.target &&
    Deck.face o.defense.card == "闪" && o.defense.seq > o.seq && p.storage.isEmpty &&
    !Intent.has p "武圣" && !Intent.has p "龙胆" &&
    !(s.book.any (fun r => r.point.startsWith "@" && r.point != "@drawCount" && r.point != "@distance")) &&
    !o.cards.isEmpty && decide o.cards.Nodup &&
    o.cards.all (fun id => id != o.card && Deck.face id == "杀" && p.hand.contains id) &&
    o.cards == (p.hand.filter (fun id => ["杀","火杀","雷杀"].contains (Deck.face id))) &&
    s.count == o.cards.length+1 && s.followUps == List.range o.cards.length

def pairOK (p : Pair) : Bool :=
  let s := p.before
  let t := p.after
  let c := p.command
  let a := p.bv.evade.head?
  let b := p.av.evade.head?
  let o := p.bv.offer.head?
  let n := p.av.offer.head?
  if c.stamp != s.revision || t.revision != s.revision+1 || c.actor != s.actor ||
    p.bv.evade.length > 1 || p.bv.offer.length > 1 || p.av.evade.length > 1 || p.av.offer.length > 1 then false
  else if p.stage == "direct" then
    match t.pilot.zhongOffer.head?,t.pilot.zhongChecked.head?,c.costs,c.targets,s.people[c.actor]? with
    | some z,some w,[id],[target],some person =>
      sameClock p && a.isNone && b.isNone && o.isNone && n.isNone && s.prompt == 3 &&
      c.kind == 2 && c.choice == 0 && c.name == "" && Deck.face id == "杀" && (Deck.card id).suit == 0 &&
      person.hand.contains id && exactPay p id (3+4*c.actor) 2 && z.card == id && z.source == c.actor &&
      z.token == c.stamp && z.form == "printed" && z.targets == [target] && z.sourceSeq == w.sourceSeq &&
      witnessed p "play" z.source id z.sourceSeq (some target)
    | _,_,_,_,_ => false
  else if p.stage == "evade" then
    match b,s.pilot.zhongOffer.head?,t.pilot.zhongJournal.head?,t.transfers with
    | some x,some z,some j,[m] =>
      sameClock p && a.isNone && o.isNone && n.isNone && base t x && t.prompt == 5 && t.actor == x.target &&
      t.demand == 1 && z.form == "printed" && z.card == x.card && z.source == x.source && z.targets == [x.target] &&
      z.sourceSeq == x.seq && z.turn == x.turn && c.kind == 0 && c.actor == z.owner && j.sourceSeq == z.sourceSeq &&
      j.target == some x.target && j.draw == 1 && s.resolving.contains x.card &&
      m.src == 0 && m.dst == 3+4*x.target
    | _,_,_,_ => false
  else if p.stage == "menu" then
    match a,n,c.costs,s.people[c.actor]? with
    | some x,some v,[id],some defender =>
      sameClock p && b.isNone && o.isNone && base s x && s.prompt == 5 && s.actor == x.target && s.demand == 1 &&
      origin v == x && menuOK t v && c.kind == 6 && c.choice == 0 && c.name == "" && c.actor == x.target &&
      c.targets.isEmpty && Deck.face id == "闪" && defender.hand.contains id &&
      v.defense.card == id && v.defense.actor == c.actor && witnessed p "respond" c.actor id v.defense.seq &&
      t.transfers == [⟨id,3+4*c.actor,2,false⟩,⟨id,2,1,false⟩]
    | _,_,_,_ => false
  else if p.stage == "launch" then
    match o,t.pilot.zhongQueued.head?,t.pilot.zhongChecked.head?,t.pilot.zhongOffer.head? with
    | some v,some z,some w,some q =>
      match v.cards[c.choice]? with
      | none => false
      | some id => sameClock p && a.isNone && b.isNone && n.isNone && menuOK s v && c.kind == 0 &&
        c.actor == v.source && c.costs.isEmpty && c.targets.isEmpty && (Deck.card id).suit == 0 &&
        exactPay p id (3+4*v.source) 2 && t.resolving.contains v.card && t.resolving.contains id &&
        t.pilot.zhongQueued.length == 1 && z.card == id && z.source == v.source && z.token == c.stamp &&
        z.form == "printed" && z.face == "杀" && z.suit == 0 && z.targets == [v.target] &&
        w.sourceSeq > v.defense.seq && q.sourceSeq == w.sourceSeq && w.eligible.contains v.target &&
        witnessed p "play" v.source id w.sourceSeq (some v.target)
    | _,_,_,_ => false
  else if p.stage == "nonspade" then
    match o,t.pilot.zhongDamage,p.events with
    | some v,[d],[ev] =>
      match v.cards[c.choice]? with
      | none => false
      | some id => a.isNone && b.isNone && n.isNone && menuOK s v && c.kind == 0 &&
        c.actor == v.source && c.costs.isEmpty && c.targets.isEmpty && (Deck.card id).suit != 0 &&
        s.turn == t.turn && s.owner == t.owner && s.phase == t.phase && t.ticks.isEmpty && t.prompt == 3 &&
        t.transfers == [⟨id,3+4*v.source,2,false⟩,⟨id,2,1,false⟩,⟨v.card,2,1,false⟩] &&
        !t.resolving.contains id && !t.resolving.contains v.card &&
        (t.people.zipIdx).all (fun (person,i) => person.changes == (if i == v.target then [⟨0,1⟩] else [])) &&
        d.target == v.target && d.amount == 1 && d.index == 0 && d.turn == s.turn && d.phase == 3 && d.«at» == 0 &&
        t.pilot.zhongQueued.isEmpty && t.pilot.zhongOffer.isEmpty && ev.seq > v.defense.seq &&
        witnessed p "play" v.source id ev.seq (some v.target)
    | _,_,_ => false
  else if p.stage == "decline" then
    match o with
    | some v => sameClock p && a.isNone && b.isNone && n.isNone && menuOK s v && c.kind == 0 &&
      c.choice == v.cards.length && c.actor == v.source && c.costs.isEmpty && c.targets.isEmpty &&
      exactPay p v.card 2 1 && !t.resolving.contains v.card &&
      (t.people[v.source]?).any (fun owner => v.cards.all owner.hand.contains) &&
      t.pilot.zhongQueued.isEmpty && p.events.isEmpty
    | none => false
  else if p.stage == "reward" then
    match s.pilot.zhongOffer.head?,t.pilot.zhongJournal.head? with
    | some z,some j => match j.target,t.transfers[j.start]? with
      | some target,some m => a.isNone && b.isNone && o.isNone && n.isNone && c.kind == 0 && c.actor == z.owner &&
        s.turn == t.turn && s.phase == t.phase && z.sourceSeq == j.sourceSeq && z.token == j.token &&
        z.card == j.card && j.draw == 1 && ((t.transfers.drop j.start).take (j.end-j.start)).length == 1 &&
        m.src == 0 && m.dst == 3+4*target
      | _,_ => false
    | _,_ => false
  else false

def chainOK (pairs : List Pair) : Bool :=
  let stages := pairs.map (·.stage)
  (stages == ["direct","evade","menu","launch","reward"] || stages == ["direct","evade","menu","decline"] || stages == ["direct","evade","menu","nonspade"]) &&
  pairs.all pairOK && (pairs.zip (pairs.drop 1)).all (fun (prev,p) => prev.after == p.before && prev.av == p.bv)
end BladeLocal

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected actual Blade source fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let chains : Array BladeLocal.Chain ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "chains")))
  let negative : Array BladeLocal.Negative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let cross : List BladeLocal.Pair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cross")))
  unless chains.size == 3 && negative.size == 25 do throw (IO.userError "incomplete actual small proof")
  for chain in chains do
    for pair in chain.pairs do
      unless BladeLocal.pairOK pair do throw (IO.userError ("actual local pair rejected " ++ pair.stage))
    unless BladeLocal.chainOK chain.pairs do throw (IO.userError "actual cross-revision chain rejected")
  for n in negative do
    if BladeLocal.pairOK n.pair then throw (IO.userError ("invalid local pair accepted " ++ n.label))
    IO.println ("BLADE_LOCAL_LEAN_REJECT " ++ n.label)
  if BladeLocal.chainOK cross then throw (IO.userError "forged cross-revision chain accepted")
  IO.println "BLADE_LOCAL_LEAN actual=13 negative=25 crossRejected=1"
