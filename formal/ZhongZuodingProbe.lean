import OpenSha.Kernel
open Lean OpenSha

structure ZhongPair where
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving Lean.FromJson

structure ZhongWindow where
  owner : Nat
  source : Nat
  card : Nat
  targets : List Nat
  sourceSeq : Nat
  turn : Nat
  eligible : List Nat
  hurt : List Nat
  alive : List Nat
  checkedSeq : Nat
  offered : Bool
  deriving Lean.FromJson

structure ZhongJournal where
  owner : Nat
  source : Nat
  card : Nat
  targets : List Nat
  sourceSeq : Nat
  turn : Nat
  eligible : List Nat
  target : Option Nat
  draw : Nat
  start : Nat
  «end» : Nat
  deriving Lean.FromJson

structure ZhongSample where
  seed : Nat
  window : ZhongWindow
  «prefix» : List ZhongPair
  sourcePair : ZhongPair
  choicePair : Option ZhongPair
  journal : Option ZhongJournal
  deriving Lean.FromJson

def zSetSame (a b : List Nat) :=
  decide a.Nodup && decide b.Nodup && a.length == b.length && a.all (fun i => b.contains i)

def zDamage (f : OpenSha.Frame) : List Nat :=
  f.people.zipIdx.filterMap fun (p,i) =>
    if p.changes.any (fun c => c.kind == 0 && c.amount > 0) then some i else none

def zPlay (f : OpenSha.Frame) (w : ZhongWindow) :=
  f.turn == w.turn && f.owner == w.source && f.phase == 3

def zPhaseTick (f : OpenSha.Frame) := f.ticks.any (fun t => t.kind == 2 && t.value == 3)

def zPairOK (p : ZhongPair) := OpenSha.Kernel.accepts p.before p.entry

def zHurt (sample : ZhongSample) : Option (List Nat) := do
  let first ← sample.«prefix».head?
  let w := sample.window
  if !(zPlay first.entry.next w && zPhaseTick first.entry.next && (zDamage first.entry.next).isEmpty) then none else
  let (last,hurt) ← sample.«prefix».tail.foldlM (fun (prev,hurt) p =>
    if decide (prev = p.before) && zPlay p.before w && zPlay p.entry.next w && !zPhaseTick p.entry.next then
      some (p.entry.next,(zDamage p.entry.next).foldl (fun h i => if h.contains i then h else h++[i]) hurt)
    else none) (first.entry.next,([] : List Nat))
  if decide (last = sample.sourcePair.before) && zPlay sample.sourcePair.before w then some hurt else none

def zTargets (s : OpenSha.Frame) (c : OpenSha.Command) (id actor : Nat) : List Nat :=
  let living := s.people.zipIdx.filterMap (fun (p,i) => if p.life != 2 then some i else none)
  let face := Deck.face id
  if face == "五谷丰登" then living
  else if face == "桃园结义" then living.filter (fun i => (s.people[i]?).any (fun p => p.hp < (p.cap : Int)))
  else if face == "南蛮入侵" || face == "万箭齐发" then living.filter (· != actor)
  else if face == "借刀杀人" then c.targets.take 1
  else if c.targets.isEmpty then [actor] else c.targets

def zSource (sample : ZhongSample) : Bool :=
  let w := sample.window
  let p := sample.sourcePair
  let c := p.entry.action
  let t := p.entry.next
  w.card < Deck.size && (Deck.card w.card).suit == 0 &&
    (p.before.people[w.owner]?).any (fun h => h.general == "msgs-2593-classic" && h.life == 0) &&
    w.source != w.owner && w.sourceSeq > 0 && w.checkedSeq >= w.sourceSeq &&
    c.kind == 2 && c.actor == w.source && c.name == "" && c.costs == [w.card] &&
    t.transfers.any (fun m => m.id == w.card && (m.src == 3+4*w.source || m.src == 4+4*w.source) && m.dst == 2 && !m.bottom) &&
    zSetSame w.targets (zTargets p.before c w.card w.source) &&
    zSetSame w.alive (w.targets.filter (fun i => (t.people[i]?).any (fun h => h.life == 0)))

def zChoice (sample : ZhongSample) : Bool :=
  let w := sample.window
  if !w.offered then sample.choicePair.isNone && sample.journal.isNone else
  match sample.choicePair,sample.journal with
  | some q,some j =>
    let t := q.entry.next
    let a := q.entry.action
    let flag := "msgs-2593-classic/sk-2659/seen/" ++ toString w.sourceSeq
    j.owner == w.owner && j.source == w.source && j.card == w.card && j.sourceSeq == w.sourceSeq &&
    j.turn == w.turn && j.targets == w.targets && j.eligible == w.eligible &&
    decide (sample.sourcePair.entry.next = q.before) && zPairOK q &&
    q.before.prompt == 2 && q.before.actor == w.owner && q.before.count == w.eligible.length+1 &&
    a.actor == w.owner && a.kind == 0 && a.choice < q.before.count &&
    !q.before.flags.contains flag && (t.turn != w.turn || t.flags.contains flag) &&
    j.start <= j.«end» && j.«end» <= t.transfers.length &&
    (if a.choice == w.eligible.length then j.target.isNone && j.draw == 0 && j.start == j.«end» else
      match w.eligible[a.choice]? with
      | none => false
      | some chosen =>
        let moves := (t.transfers.drop j.start).take (j.«end»-j.start)
        let expected := min 1 (q.before.draw.length+q.before.discard.length)
        j.target == some chosen && j.draw == expected &&
        (moves.filter (fun m => m.src == 0 && m.dst == 3+4*chosen && !m.bottom)).length == expected &&
        moves.all (fun m => (m.src == 0 && m.dst == 3+4*chosen && !m.bottom) || (m.src == 1 && m.dst == 0)))
  | _,_ => false

def zAudit (sample : ZhongSample) : Bool :=
  let w := sample.window
  (zHurt sample).any (fun hurt =>
    let eligible := w.targets.filter (fun i => w.alive.contains i && (!hurt.contains w.owner || !hurt.contains i))
    zSetSame hurt w.hurt && sample.«prefix».all zPairOK && zPairOK sample.sourcePair &&
      zSource sample && eligible == w.eligible && w.offered == !eligible.isEmpty && zChoice sample)

structure ZhongNegative where
  label : String
  sample : ZhongSample
  deriving Lean.FromJson

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array ZhongSample ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array ZhongNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  unless !cases.isEmpty && negatives.size == 7 do throw (IO.userError "actual witness set incomplete")
  for sample in cases do
    unless zAudit sample do throw (IO.userError ("actual Zhong witness failed seed=" ++ toString sample.seed ++
      " seq=" ++ toString sample.window.sourceSeq ++ " phase=" ++ toString (zHurt sample).isSome ++
      " source=" ++ toString (zSource sample) ++ " choice=" ++ toString (zChoice sample)))
    IO.println ("ZHONG_LEAN_ACCEPT seed=" ++ toString sample.seed ++ " seq=" ++ toString sample.window.sourceSeq ++
      " source=" ++ toString sample.window.source ++ " owner=" ++ toString sample.window.owner ++
      " targets=" ++ toString sample.window.targets ++ " hurt=" ++ toString sample.window.hurt ++
      " eligible=" ++ toString sample.window.eligible)
  for n in negatives do
    if zAudit n.sample then throw (IO.userError ("negative accepted " ++ n.label))
    IO.println ("ZHONG_LEAN_REJECT " ++ n.label)
  IO.println ("ZHONG_LEAN_NARROW actual=" ++ toString cases.size ++ " negatives=" ++ toString negatives.size)
