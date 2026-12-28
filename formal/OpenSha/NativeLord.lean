import OpenSha.Intent

namespace OpenSha.NativeLord

structure Pair where
  stage : String
  before : Frame
  after : Frame
  command : Command
  bv : LordView
  av : LordView
  events : List LordEvent

def scope (s : OpenSha.Frame) (lord turn : Nat) : Bool :=
  (s.people[lord]?).any (fun p => p.general == "刘备" && p.role == 0 && p.life == 0) &&
  s.owner == lord && s.phase == 3 && s.turn == turn &&
  !(s.book.any (fun r => r.point.startsWith "@" && r.point != "@drawCount" && r.point != "@distance"))

def allies (s : OpenSha.Frame) (lord : Nat) : List Nat :=
  ((List.range s.people.length).map (fun i => (lord+i)%s.people.length)).filter (fun i => i != lord &&
    (s.people[i]?).any (fun p => p.life != 2 &&
      (Roster.roster.find? (fun hero => hero.name == p.general)).any (fun hero => hero.faction == "蜀")))

def declaredTargets (s : OpenSha.Frame) : List Nat :=
  let c : OpenSha.Command := {stamp:=s.revision,actor:=s.owner,kind:=2,choice:=0,costs:=[],targets:=[],name:="杀"}
  match s.people[s.owner]? with
  | some p => if Intent.ordinary s p [] then
      ((s.people.zipIdx).filter (fun (q,i) => q.life == 0 && Intent.allows s {c with targets := [i]} 1 s.owner i)).map Prod.snd
    else []
  | none => []

def menuOK (s : OpenSha.Frame) (m : LordMenu) : Bool :=
  scope s m.lord m.turn && s.prompt == 2 && s.actor == m.lord && !m.targets.isEmpty && !m.allies.isEmpty &&
  m.targets == declaredTargets s && m.allies == allies s m.lord && s.count == m.targets.length+1

def askOK (s : OpenSha.Frame) (a : LordAsk) : Bool :=
  let eligible := allies s a.lord
  let i := eligible.idxOf a.payer
  scope s a.lord a.turn && s.prompt == 5 && s.demand == 2 && s.slashReply == 1 && s.aidedTarget == a.target &&
  s.actor == a.payer && a.payer != a.lord && (s.people[a.target]?).any (fun p => p.life == 0) &&
  i < eligible.length && a.rest == eligible.drop (i+1)

def sameClock (p : Pair) : Bool :=
  p.before.turn == p.after.turn && p.before.phase == p.after.phase && p.before.owner == p.after.owner &&
  p.after.ticks.isEmpty && p.after.people.all (fun x => x.changes.isEmpty)

def empty (v : LordView) := v.menu.isEmpty && v.ask.isEmpty
def noMoves (p : Pair) := p.after.transfers.isEmpty && p.after.pilot.zhongQueued.isEmpty

def publicSkill (p : Pair) (actor : Nat) : Bool :=
  match p.events with
  | [e] => e.«type» == "skill" && e.actor == actor && e.name == "激将" && e.turn == p.before.turn && e.seq > 0
  | _ => false

def pairOK (p : Pair) : Bool :=
  let s := p.before
  let t := p.after
  let c := p.command
  let m := p.bv.menu.head?
  let a := p.bv.ask.head?
  let n := p.av.menu.head?
  let b := p.av.ask.head?
  if c.stamp != s.revision || t.revision != s.revision+1 || c.actor != s.actor || p.bv.menu.length > 1 ||
    p.bv.ask.length > 1 || p.av.menu.length > 1 || p.av.ask.length > 1 then false
  else if p.stage == "activate" then
    match n with
    | some v => sameClock p && empty p.bv && b.isNone && scope s c.actor v.turn && s.prompt == 3 &&
      s.callAllowed && c.kind == 1 && c.name == "激将" && c.costs.isEmpty && c.targets.isEmpty && menuOK t v &&
      v.targets == declaredTargets s && v.allies == allies s c.actor && noMoves p && p.events.isEmpty
    | none => false
  else if p.stage == "choose" then
    match m,b with
    | some v,some x => sameClock p && a.isNone && n.isNone && menuOK s v && c.kind == 0 &&
      c.choice < v.targets.length && c.costs.isEmpty && c.targets.isEmpty && x.lord == v.lord && x.turn == v.turn &&
      some x.target == v.targets[c.choice]? && some x.payer == v.allies.head? && x.rest == v.allies.drop 1 && askOK t x &&
      noMoves p && publicSkill p v.lord
    | _,_ => false
  else if p.stage == "menu-decline" then
    match m with
    | some v => sameClock p && a.isNone && empty p.av && menuOK s v && c.kind == 0 &&
      c.choice == v.targets.length && c.costs.isEmpty && c.targets.isEmpty && noMoves p && p.events.isEmpty && t.prompt == 3 && t.actor == v.lord && t.slashReply == 0
    | none => false
  else if p.stage == "nonspade-immediate" then
    match a,c.costs,p.events with
    | some v,[id],[r,e,d] =>
      m.isNone && empty p.av && askOK s v && c.kind == 6 && c.choice == 0 && c.name == "" && c.targets.isEmpty &&
      s.turn == t.turn && s.phase == t.phase && s.owner == t.owner && t.ticks.isEmpty &&
      s.usage.attacks+1 == t.usage.attacks && !s.usage.drank && !s.usage.wine && !s.usage.pending && !t.usage.drank && !t.usage.wine && !t.usage.pending &&
      t.prompt == 3 && t.actor == v.lord && t.demand == 0 && t.slashReply == 0 &&
      Deck.face id == "杀" && (Deck.card id).suit != 0 &&
      (s.people[v.payer]?).any (fun payer => payer.hand.contains id) &&
      (s.people[v.lord]?).any (fun user => !user.hand.contains id) &&
      t.transfers == [⟨id,3+4*v.payer,2,false⟩,⟨id,2,1,false⟩] &&
      t.discard.contains id && !t.resolving.contains id && !(t.people.any (fun x => x.hand.contains id)) &&
      r.«type» == "respond" && r.actor == v.payer && r.card == id && r.«as» == "" &&
      e.«type» == "play" && e.actor == v.lord && e.card == id && e.target == some v.target && e.«as» == "" &&
      d.«type» == "damage" && d.actor == v.target && d.source == v.lord && d.amount == 1 && d.nature == "normal" &&
      r.seq+1 == e.seq && e.seq+1 == d.seq && p.events.all (fun x => x.turn == s.turn) &&
      (match s.pilot.lordEvents with
       | [k] => k.«type» == "skill" && k.actor == v.lord && k.name == "激将" && k.turn == s.turn && k.seq+1 == r.seq
       | _ => false) &&
      t.pilot.zhongQueued.isEmpty && t.pilot.zhongChecked.isEmpty && t.pilot.zhongOffer.isEmpty && t.pilot.zhongConsumed.isEmpty &&
      t.pilot.zhongDamage == [⟨v.target,0,1,s.turn,s.phase,0⟩] &&
      s.people.length == t.people.length &&
      (s.people.zipIdx).all (fun (x,i) => (t.people[i]?).any (fun y =>
        x.cap == y.cap && x.life == y.life && x.hp == y.hp + (if i == v.target then 1 else 0) &&
        y.changes == (if i == v.target then [⟨0,1⟩] else []) &&
        y.hand == (if i == v.payer then x.hand.filter (fun h => h != id) else x.hand) &&
        x.equipment == y.equipment && x.storage == y.storage))
    | _,_,_ => false
  else if p.stage == "pass-more" || p.stage == "pass-last" then
    match a with
    | some v =>
      if !(sameClock p && m.isNone && n.isNone && askOK s v && c.kind == 7 && c.costs.isEmpty &&
        c.targets.isEmpty && noMoves p && p.events.isEmpty) then false
      else if p.stage == "pass-more" then
        match b with
        | some x => !v.rest.isEmpty && x.lord == v.lord && x.turn == v.turn && x.target == v.target &&
          some x.payer == v.rest.head? && x.rest == v.rest.drop 1 && askOK t x
        | none => false
      else v.rest.isEmpty && b.isNone && t.prompt == 3 && t.actor == v.lord && t.slashReply == 0
    | none => false
  else if p.stage == "spade" || p.stage == "nonspade" then
    match a,c.costs,p.events with
    | some v,[id],[r,e] =>
      if !(sameClock p && m.isNone && empty p.av && askOK s v && c.kind == 6 && c.choice == 0 && c.name == "" &&
        c.targets.isEmpty && Deck.face id == "杀" && (s.people[v.payer]?).any (fun payer => payer.hand.contains id) &&
        (s.people[v.lord]?).any (fun user => !user.hand.contains id) &&
        t.transfers == [⟨id,3+4*v.payer,2,false⟩] && r.«type» == "respond" && r.actor == v.payer && r.card == id &&
        r.«as» == "" && e.«type» == "play" && e.actor == v.lord && e.card == id && e.target == some v.target &&
        e.«as» == "" && r.seq < e.seq && r.turn == s.turn && e.turn == s.turn && t.resolving.contains id) then false
      else if p.stage == "nonspade" then (Deck.card id).suit != 0 && t.pilot.zhongQueued.isEmpty && t.prompt == 5 && t.actor == v.target && t.demand == 1
      else
        match t.pilot.zhongQueued,t.pilot.zhongChecked.head?,t.pilot.zhongOffer.head? with
        | [z],some w,some o => (Deck.card id).suit == 0 && z.source == v.lord && z.payer == v.payer && z.form == "lord" && z.card == id && z.token == c.stamp &&
          z.turn == s.turn && z.targets == [v.target] &&
          (s.people[z.owner]?).any (fun q => q.general == "msgs-2593-classic") && z.owner != v.lord &&
          w.sourceSeq == e.seq && o.sourceSeq == e.seq && w.eligible.contains v.target
        | _,_,_ => false
    | _,_,_ => false
  else if p.stage == "reward" then
    match s.pilot.zhongOffer.head?,t.pilot.zhongJournal.head? with
    | some z,some j => match j.target,t.transfers[j.start]? with
      | some target,some move => empty p.bv && empty p.av && c.kind == 0 && c.actor == z.owner &&
        s.turn == t.turn && s.phase == t.phase && z.sourceSeq == j.sourceSeq && z.token == j.token && z.card == j.card && j.draw == 1 &&
        ((t.transfers.drop j.start).take (j.end-j.start)).length == 1 && move.src == 0 && move.dst == 3+4*target
      | _,_ => false
    | _,_ => false
  else false

def projected (s : Frame) : LordView := ⟨s.pilot.lordMenu,s.pilot.lordAsk⟩
def present (s : Frame) := s.people.any (fun p => p.general == "msgs-2593-classic")
def ledger (s t : Frame) (c : Command) : Bool :=
  if !present s && !present t then s.pilot.lordMenu.isEmpty && s.pilot.lordAsk.isEmpty && s.pilot.lordEvents.isEmpty &&
    t.pilot.lordMenu.isEmpty && t.pilot.lordAsk.isEmpty && t.pilot.lordEvents.isEmpty
  else
    let bv := projected s
    let av := projected t
    let pair (stage : String) : Pair := ⟨stage,s,t,c,bv,av,t.pilot.lordEvents⟩
    if bv.menu.length > 1 || bv.ask.length > 1 || av.menu.length > 1 || av.ask.length > 1 ||
      (!bv.menu.isEmpty && !bv.ask.isEmpty) || (!av.menu.isEmpty && !av.ask.isEmpty) then false
    else match bv.menu.head?,bv.ask.head? with
    | some v,_ => pairOK (pair (if c.choice == v.targets.length then "menu-decline" else "choose"))
    | none,some v =>
      if c.kind == 7 then pairOK (pair (if v.rest.isEmpty then "pass-last" else "pass-more"))
      else if c.kind == 6 then pairOK (pair (if (Deck.card (c.costs.headD Deck.size)).suit == 0 then "spade" else if t.prompt == 3 then "nonspade-immediate" else "nonspade"))
      else false
    | none,none =>
      if !av.menu.isEmpty || (c.kind == 1 && c.name == "激将" && s.phase == 3 && s.owner == s.actor && s.prompt == 3) then pairOK (pair "activate")
      else av.ask.isEmpty

def sourceRequired (s : Frame) (c : Command) : Bool :=
  match s.pilot.lordAsk.head?,c.costs with
  | some a,[id] => askOK s a && c.kind == 6 && c.choice == 0 && c.actor == a.payer && c.name == "" &&
    Deck.face id == "杀" && (Deck.card id).suit == 0 && (s.people[a.payer]?).any (fun p => p.hand.contains id)
  | _,_ => false

end OpenSha.NativeLord
