import OpenSha.Intent
import OpenSha.NativeBlade
import OpenSha.NativeLord

namespace OpenSha.Zuoding

def version := "msgs-2593-classic"
def mark := version ++ "/sk-2659/seen/"
def flag (seq : Nat) := mark ++ toString seq

def sourceOf (w : ZhongChecked) : ZhongSource := ⟨w.owner,w.source,w.payer,w.card,w.targets,w.token,w.turn,w.face,w.form,w.suit⟩
def offerOf (w : ZhongChecked) : ZhongOffer := ⟨w.owner,w.source,w.payer,w.card,w.targets,w.token,w.turn,w.face,w.form,w.suit,w.sourceSeq,w.eligible⟩
def journalOffer (w : ZhongJournal) : ZhongOffer := ⟨w.owner,w.source,w.payer,w.card,w.targets,w.token,w.turn,w.face,w.form,w.suit,w.sourceSeq,w.eligible⟩
def sourceKey (w : ZhongSource) := (w.token,w.source,w.card)

def sameSet (a b : List Nat) : Bool :=
  decide a.Nodup && decide b.Nodup && a.length == b.length && a.all (fun i => b.contains i)

def phase (c : Schedule.Clock) : Nat := c.cursor-1

def clockAt (s t : Frame) (atN : Nat) : Option (Schedule.Clock × Nat) :=
  (t.ticks.take atN).zipIdx.foldlM (fun (prev,reset) (tick,i) =>
    (Schedule.step s.first prev tick).map fun next =>
      (next,if next.turn != prev.turn || tick.kind == 2 then i+1 else reset)) (s.clock,0)

def appendUnique (xs : List Nat) (x : Nat) := if xs.contains x then xs else xs ++ [x]

def hurtAt (s t : Frame) (atN n : Nat) : Option (List Nat) := do
  let (c,reset) ← clockAt s t atN
  if phase c != 3 then some [] else
  let old := if reset == 0 then s.pilot.zhongHurt else []
  let hits := ((t.pilot.zhongDamage.take n).filter (fun d => reset <= d.«at» && d.«at» <= atN && d.turn == c.turn && d.phase == 3)).map (·.target)
  some (hits.foldl appendUnique old)

def damageKey (d : ZhongDamage) := (d.target,d.index)
def actualDamage (t : Frame) : List (Nat × Nat) :=
  t.people.zipIdx.flatMap (fun (p,i) => p.changes.zipIdx.filterMap (fun (d,j) => if d.kind == 0 then some (i,j) else none))

def damageOK (s t : Frame) : Bool :=
  let ds := t.pilot.zhongDamage
  if !t.generals.contains version then
    ds.isEmpty && s.pilot.zhongHurt.isEmpty && t.pilot.zhongHurt.isEmpty
  else
    let keys := ds.map damageKey
    let expected := actualDamage t
    decide keys.Nodup && keys.length == expected.length && expected.all (fun k => keys.contains k) &&
    decide ((ds.map (·.«at»)).Pairwise (· ≤ ·)) &&
    ds.all (fun d => d.«at» <= t.ticks.length && d.amount > 0 &&
      (t.people[d.target]?.bind (fun p => p.changes[d.index]?)).any (fun v => v.kind == 0 && v.amount == d.amount) &&
      (clockAt s t d.«at»).any (fun (c,_) => c.turn == d.turn && phase c == d.phase)) &&
    hurtAt s t t.ticks.length ds.length == some t.pilot.zhongHurt

def targets (s : Frame) (c : Command) (id : Nat) : List Nat :=
  let living := s.people.zipIdx.filterMap (fun (p,i) => if p.life != 2 then some i else none)
  let face := if c.name == "" then Deck.face id else c.name
  if face == "五谷丰登" then living
  else if face == "桃园结义" then living.filter (fun i => (s.people[i]?).any (fun p => p.hp < (p.cap : Int)))
  else if face == "南蛮入侵" || face == "万箭齐发" then living.filter (· != c.actor)
  else if face == "借刀杀人" then c.targets.take 1
  else if c.targets.isEmpty then [c.actor] else c.targets

def sourceForm (s : Frame) (c : Command) : Option (String × String) :=
  match s.people[c.actor]?,c.costs with
  | some p,[id] =>
    if c.kind != 2 || c.choice != 0 || id >= Deck.size then none
    else if c.name == "" then some ("printed",Deck.face id)
    else if c.name == "过河拆桥" && Deck.face id != c.name && p.general == "甘宁" &&
      (p.hand.contains id || p.equipment.contains id || (p.storage.contains id && p.equipment.any (fun i => Deck.face i == "木牛流马"))) &&
      Intent.aliasOf s p id == Deck.face id && Intent.has p "奇袭" then some ("qixi",c.name)
    else if c.name == "火杀" && Deck.face id == "杀" && (p.hand.contains id || (p.storage.contains id && p.equipment.any (fun i => Deck.face i == "木牛流马"))) &&
      p.equipment.any (fun i => Deck.face i == "朱雀羽扇") && Intent.aliasOf s p id == Deck.face id then some ("fan",c.name)
    else none
  | _,_ => none

def relevantSingle (s : Frame) (c : Command) : Bool :=
  s.phase == 3 && s.owner == c.actor && c.actor == s.actor && c.kind == 2 &&
  (match c.costs with
   | [id] => id < Deck.size &&
      s.people.zipIdx.any (fun (p,i) => p.general == version && p.life == 0 && i != c.actor) &&
      !(targets s c id).isEmpty
   | _ => false)

def queueRequired (s : Frame) (c : Command) : Bool :=
  relevantSingle s c && (sourceForm s c).isSome &&
    ((Deck.card (c.costs.headD Deck.size)).suit == 0) && Intent.suit s (c.costs.headD Deck.size) == 0

def sourceZone (s : Frame) (z : ZhongSource) : Option Nat :=
  match s.people[z.source]? with
  | none => none
  | some p =>
    if p.hand.contains z.card then some (3+4*z.source)
    else if p.equipment.contains z.card then some (4+4*z.source)
    else if (z.form == "printed" || z.form == "qixi" || z.form == "fan") && p.storage.contains z.card && p.equipment.any (fun id => Deck.gear id == "treasure") then some (6+4*z.source)
    else none

def queueOK (s t : Frame) (c : Command) (z : ZhongSource) : Bool :=
  z.payer == z.source && queueRequired s c && sourceForm s c == some (z.form,z.face) && z.suit == 0 &&
  z.turn == s.turn && s.phase == 3 && s.owner == c.actor && z.source == c.actor && z.owner != z.source &&
  (s.people[z.owner]?).any (fun p => p.general == version && p.life == 0) &&
  z.token == c.stamp && c.costs == [z.card] &&
  t.transfers.any (fun m => m.id == z.card && some m.src == sourceZone s z && m.dst == 2 && !m.bottom) &&
  !z.targets.isEmpty && sameSet z.targets (targets s c z.card)

def lordQueueOK (s t : Frame) (c : Command) (z : ZhongSource) : Bool :=
  match s.pilot.lordAsk.head? with
  | some a => NativeLord.sourceRequired s c && z.form == "lord" && z.face == "杀" && z.suit == 0 &&
    z.source == a.lord && z.payer == a.payer && z.owner != a.lord &&
    (s.people[z.owner]?).any (fun p => p.general == version && p.life == 0) &&
    z.token == c.stamp && z.turn == s.turn && c.costs == [z.card] && sameSet z.targets [a.target] &&
    t.transfers.any (fun m => m.id == z.card && m.src == 3+4*z.payer && m.dst == 2 && !m.bottom)
  | none => false

def lifeAt (s t : Frame) (target n : Nat) : Option Int := do
  let p ← s.people[target]?
  let q ← t.people[target]?
  if n > q.changes.length then none else
  (Health.run ⟨p.hp,p.cap,p.life⟩ (q.changes.take n)).map (·.life)

def tableAt (s t : Frame) (id atN : Nat) : Bool :=
  match ((t.transfers.take atN).reverse.find? (fun m => m.id == id)) with
  | some m => m.dst == 2
  | none => s.resolving.contains id

def stockAt (s t : Frame) (atN : Nat) : Int :=
  (t.transfers.take atN).foldl (fun n m => n + (if m.dst <= 1 then 1 else 0) - (if m.src <= 1 then 1 else 0))
    ((s.draw.length+s.discard.length : Nat) : Int)

def checkWindow (s t : Frame) (used : ZhongSource) (w : ZhongChecked) : Bool :=
  sourceOf w == used && w.«at» <= t.ticks.length && w.damageCount <= t.pilot.zhongDamage.length &&
  w.moveCount <= t.transfers.length && w.vitals.length == t.people.length &&
  (w.vitals.zipIdx).all (fun (n,i) => (t.people[i]?).any (fun p => n <= p.changes.length)) &&
  w.sourceSeq > 0 && w.checkedSeq >= w.sourceSeq && !s.flags.contains (flag w.sourceSeq) &&
  tableAt s t w.card w.moveCount &&
  (clockAt s t w.«at»).any (fun (c,_) => phase c == 3 && c.turn == w.turn && c.owner == w.source) &&
  lifeAt s t w.owner (w.vitals[w.owner]?.getD (t.people.length+162)) == some 0 &&
  t.pilot.zhongDamage.zipIdx.all (fun (d,i) =>
    let n := w.vitals[d.target]?.getD 0
    if i < w.damageCount then d.«at» <= w.«at» && d.index < n else d.«at» >= w.«at» && d.index >= n) &&
  (hurtAt s t w.«at» w.damageCount).any (fun h =>
    let alive := w.targets.filter (fun i => lifeAt s t i (w.vitals[i]?.getD (t.people.length+162)) == some 0)
    let eligible := w.targets.filter (fun i => alive.contains i && (!h.contains w.owner || !h.contains i))
    w.hurt == h && w.alive == alive && w.eligible == eligible && w.offered == !eligible.isEmpty)

def checkChoice (s t : Frame) (c : Command) (menu : ZhongOffer) (j : ZhongJournal) : Bool :=
  journalOffer j == menu && s.prompt == 2 && s.actor == j.owner && c.kind == 0 && c.actor == j.owner &&
  s.count == j.eligible.length+1 && c.choice < s.count && j.turn == s.turn && !s.flags.contains (flag j.sourceSeq) &&
  j.start <= j.«end» && j.«end» <= t.transfers.length && s.resolving.contains j.card &&
  (if c.choice == j.eligible.length then j.target.isNone && j.draw == 0 && j.start == j.«end» else
    match j.eligible[c.choice]? with
    | none => false
    | some target =>
      let ms := (t.transfers.drop j.start).take (j.«end»-j.start)
      let n := stockAt s t j.start
      let draw := min 1 n.toNat
      n >= 0 && j.target == some target && j.draw == draw &&
      (ms.filter (fun m => m.src == 0 && m.dst == 3+4*target && !m.bottom)).length == draw &&
      ms.all (fun m => (m.src == 0 && m.dst == 3+4*target && !m.bottom) || (m.src == 1 && m.dst == 0 && !m.bottom)))

def markers (s t : Frame) (added : Option String) : Bool :=
  let old := s.flags.filter (·.startsWith mark)
  let now := t.flags.filter (·.startsWith mark)
  let expected := if t.turn != s.turn then [] else old ++ added.toList
  decide old.Nodup && now == expected

def menuFinal (s t : Frame) (c : Command) (menu : Option ZhongOffer) : Bool :=
  match t.pilot.zhongJournal, s.pilot.zhongOffer, menu with
  | [], [], none => t.pilot.zhongOffer.isEmpty && markers s t none
  | [], [], some w => t.pilot.zhongOffer == [w] && t.prompt == 2 && t.actor == w.owner && t.count == w.eligible.length+1 && t.resolving.contains w.card && markers s t none
  | [j], [old], some w => old == w && checkChoice s t c w j && t.pilot.zhongOffer.isEmpty && markers s t (some (flag j.sourceSeq))
  | _, _, _ => false

def jizhiRule : Ruleset.Rule :=
  ⟨2,"使用时",.general "黄月英",⟨0,0,false⟩,[.isActor .owner,.family "锦囊"],none,
    .ask (.seq (.act .announce) (.act (.draw .owner 1))) .skip⟩

def delayedJournalOK (s t : Frame) (z : ZhongSource) (yesChoice : Bool) : Bool :=
  let key : Ruleset.Key := ⟨z.source,2⟩
  let target := if z.face == "顺手牵羊" && z.targets.length == 1 then z.targets.head? else none
  let event : Ruleset.Signal := ⟨"使用时",z.source,target,Deck.face z.card,"锦囊",0,some z.card⟩
  s.book.contains jizhiRule &&
  (match s.journal with
  | [.begin _ e, .step (.automatic (.opened e' a keys)), .step (.automatic (.entered k))] =>
    e == event && e' == event && a == z.source && keys == [key] && k == key
  | _ => false) &&
  (if !yesChoice then
    match t.journal with
    | [.step (.answer k yes), .step (.automatic (.returned k1)), .step (.automatic (.closed e)), .finish] =>
      !yes && k == key && k1 == key && e == event
    | _ => false
   else
    match t.journal with
    | [.step (.answer k yes), .step (.automatic (.execute k1 .announce)), .output _,
      .step (.automatic (.execute k2 (.draw .owner 1))), .output _,
      .step (.automatic (.returned k3)), .step (.automatic (.closed e)), .finish] =>
      yes && k == key && k1 == key && k2 == key && k3 == key && e == event
    | _ => false)

def delayedOK (s t : Frame) (c : Command) (w : ZhongChecked) : Bool :=
  let z := sourceOf w
  z.token+1 == c.stamp && s.prompt == 2 && s.count == 2 && c.kind == 0 && c.choice <= 1 &&
  c.actor == z.source && s.actor == z.source && s.owner == z.source &&
  (s.people[z.source]?.map Person.general) == some "黄月英" && z.card < Deck.size && z.payer == z.source && z.form == "printed" && z.face == Deck.face z.card && z.suit == 0 &&
  (Deck.card z.card).family == 1 && (Deck.card z.card).suit == 0 &&
  z.turn == s.turn && t.turn == s.turn && s.phase == 3 && t.phase == 3 && t.owner == z.source && t.ticks.isEmpty &&
  s.resolving.contains z.card && t.resolving.contains z.card && s.pilot.zhongSources == [z] &&
  t.pilot.zhongConsumed == [z] && t.pilot.zhongQueued.isEmpty && t.pilot.zhongChecked.length == 1 &&
  w.offered && t.people.all (fun p => p.changes.isEmpty) && t.pilot.zhongDamage.isEmpty &&
  w.«at» == 0 && w.damageCount == 0 && w.vitals.all (· == 0) &&
  (s.draw.reverse.head?).any (fun id => if c.choice == 0 then w.moveCount == 1 && t.transfers == [⟨id,0,3+4*z.source,false⟩]
    else w.moveCount == 0 && t.transfers.isEmpty) &&
  delayedJournalOK s t z (c.choice == 0)

-- These codes identify unproved legal interaction classes. The gate does
-- not infer the order of damage and phase markers when the order matters.
def deadQuiescent (s t : Frame) : Bool :=
  match s.people.zipIdx.filter (fun (p,_) => p.general == version),
    t.people.zipIdx.filter (fun (p,_) => p.general == version) with
  | [(p,i)], [(q,j)] => i == j && p.life == 2 && q.life == 2 && p.hp == 0 && q.hp == 0 &&
    q.changes.isEmpty && s.pilot.lordMenu.isEmpty && s.pilot.lordAsk.isEmpty && t.pilot.lordMenu.isEmpty && t.pilot.lordAsk.isEmpty && s.pilot.bladeEvade.isEmpty && s.pilot.bladeOffer.isEmpty && t.pilot.bladeEvade.isEmpty && t.pilot.bladeOffer.isEmpty && s.pilot.zhongSources.isEmpty && s.pilot.zhongOffer.isEmpty &&
    t.pilot.zhongSources.isEmpty && t.pilot.zhongOffer.isEmpty && t.pilot.zhongQueued.isEmpty &&
    t.pilot.zhongConsumed.isEmpty && t.pilot.zhongChecked.isEmpty && t.pilot.zhongJournal.isEmpty
  | _, _ => false

def holdCode (s t : Frame) (c : Command) : Nat :=
  let p := t.pilot
  let use := NativeBlade.sourceCommand s c
  let id := use.costs.headD Deck.size
  let raw := (Deck.card id).suit
  let eff := Intent.suit s id
  if !NativeLord.ledger s t c then 9
  else if !NativeBlade.ledger s t c then 8
  else if !t.generals.contains version then 0
  else if relevantSingle s use && ((raw : Int) != eff) && (raw == 0 || eff == 0) then 6
  else if relevantSingle s use && eff == 0 && use.name != "" && (sourceForm s use).isNone then 7
  else if t.phase == 3 && (s.phase != 3 || s.turn != t.turn) && !p.zhongDamage.isEmpty && !deadQuiescent s t then 1
  else if p.zhongChecked.any (fun w => w.token != c.stamp && !delayedOK s t c w) then 2
  else if p.zhongChecked.any (fun w => w.damageCount > 0 || w.vitals.any (· > 0)) then 3
  else if !p.zhongQueued.isEmpty && (sourceForm s use).isNone && !NativeLord.sourceRequired s c then 4
  else if p.zhongConsumed.length > p.zhongChecked.length then 5
  else 0

def ledgerMatches (s t : Frame) (c : Command) : Bool :=
  let use := NativeBlade.sourceCommand s c
  holdCode s t c == 0 && damageOK s t && s.pilot.zhongOffer.length <= 1 &&
  t.pilot.zhongQueued.length == (queueRequired s use || NativeLord.sourceRequired s c).toNat && t.pilot.zhongQueued.all (fun z => if z.form == "lord" then lordQueueOK s t c z else queueOK s t use z) &&
  (let pending := s.pilot.zhongSources ++ t.pilot.zhongQueued
   decide (pending.map sourceKey).Nodup && t.pilot.zhongSources.all (fun z => t.resolving.contains z.card) &&
   (match t.pilot.zhongConsumed, t.pilot.zhongChecked with
    | [], [] => pending == t.pilot.zhongSources && menuFinal s t c s.pilot.zhongOffer.head?
    | [used], [w] => pending.contains used && pending.erase used == t.pilot.zhongSources &&
      s.pilot.zhongOffer.isEmpty && checkWindow s t used w &&
      menuFinal s t c (if w.offered then some (offerOf w) else none)
    | _, _ => false))

end OpenSha.Zuoding
