import OpenSha.PhysicalCost
import OpenSha.RecordReplay
import OpenSha.Impact

namespace OpenSha.ComparisonReplay
open Challenge

inductive Stage where
  | idle | target | owner | peer
  deriving Repr, DecidableEq

structure View where
  stage : Stage
  targets : List Nat
  cards : List Nat
  pending : List ComparePending
  results : List CompareResult
  rng : Nat

structure Effects where
  wards : List SourceWard
  prevented : List Prevention
  expired : List WardExpiry
  discard : List RandomDiscard

-- Decode the two historical slots without assigning either slot a rule.
def view (p : Pilot) (slot : Nat) : View :=
  if slot == 1 then
    let stage := if p.tag == "compareTarget" then Stage.target else if p.tag == "compareOwner" then Stage.owner
      else if p.tag == "comparePeer" then Stage.peer else Stage.idle
    ⟨stage,p.compareTargets,p.compareCards,p.comparePending,p.compareResults,0⟩
  else
    let stage := if p.tag == "compareTarget2" then Stage.target else if p.tag == "compareOwner2" then Stage.owner
      else if p.tag == "comparePeer2" then Stage.peer else Stage.idle
    ⟨stage,p.comparison2Targets,p.comparison2Cards,p.comparison2Pending,p.comparison2Results,p.comparisonSeed⟩

def effects (p : Pilot) : Effects :=
  ⟨p.sourceWards,p.prevented,p.expiredWards,p.sampledDiscards⟩

def quiet (s t : Frame) :=
  t.transfers.isEmpty && s.turn == t.turn && s.owner == t.owner && t.phase == 3 &&
  (s.people.zip t.people).all (fun (p,q) =>
    p.hand == q.hand && p.equipment == q.equipment && p.hp == q.hp && p.life == q.life)

theorem private_stability {s t : Frame} (h : quiet s t = true) :
    t.transfers = [] ∧ s.turn = t.turn ∧ s.owner = t.owner := by
  simp only [quiet,Bool.and_eq_true,List.isEmpty_iff,beq_iff_eq] at h
  exact ⟨h.1.1.1.1,h.1.1.1.2,h.1.1.2⟩

def clear (p : View) := p.stage == .idle && p.targets.isEmpty && p.cards.isEmpty && p.pending.isEmpty && p.rng == 0
def empty (p : View) := clear p && p.results.isEmpty
def present (s : Frame) (a : Plan) := s.revision != 0 && s.people.any (fun p => p.general == a.versionKey)
def containsOp (a : Plan) (name : String) := a.branches.any (fun b => b.2.any (·.name == name))

/-- Reconstruct the original exposure, undoing the selected reservation
    only for eligibility. All other quota marks survive the projection. -/
def seats (s : Frame) (a : Plan) (reserved : Option Nat := none) :=
  if s.result != 0 then [] else
  let state := match reserved with
    | some target => {s with actor := s.owner, flags := s.flags.filter (· != mark a target)}
    | none => s
  match s.people[s.owner]? with
  | none => []
  | some owner => (Intent.challengeOffers state owner a).map (·.2.2)

def stage (s : Frame) (a : Plan) (p : View) : Bool :=
  if !present s a then empty p else
  if p.stage == .idle then clear p else
  s.prompt == 2 && p.results.isEmpty &&
    (if p.stage == .target then
      let ts := seats s a
      s.actor == s.owner && !ts.isEmpty && p.targets == ts && s.count == ts.length+1 &&
        p.pending.isEmpty && p.cards.isEmpty && p.rng == 0
    else match p.pending with
      | [pair] =>
        let first := p.stage == .owner
        pair.owner == s.owner && s.flags.contains (mark a pair.target) &&
        (seats s a (some pair.target)).contains pair.target && p.targets.isEmpty &&
        s.actor == (if first then s.owner else pair.target) &&
        (s.people[s.actor]?).any (fun viewer => viewer.hand == p.cards) && s.count == p.cards.length &&
        (if first then pair.first == 0 && p.rng == 0
         else pair.first > 0 && (s.people[s.owner]?).any (fun who => who.hand.contains (pair.first-1)) &&
           (if containsOp a "discardRandom" then p.rng < 4294967296 else p.rng == 0))
      | _ => false)

def result (s : Frame) (a : ComparePending) (card : Nat) : CompareResult :=
  let first := a.first-1
  let ar := Intent.comparisonRank s a.owner first
  let br := Intent.comparisonRank s a.target card
  ⟨a.owner,a.target,[first,card],[ar,br],if ar == br then 0 else (if ar > br then a.owner else a.target)+1,
    if ar == br then 0 else (if ar > br then a.target else a.owner)+1⟩

def moves (a : ComparePending) (card : Nat) : List Routing.Move :=
  [⟨a.first-1,3+4*a.owner,2,false⟩,⟨card,3+4*a.target,2,false⟩,⟨a.first-1,2,1,false⟩,⟨card,2,1,false⟩]

def transition (s t : Frame) (c : Command) (a : Plan) (p q : View) : Bool :=
  stage s a p && stage t a q &&
  (if c.kind == 1 && c.name == a.key then
    clear p && s.prompt == 3 && s.actor == s.owner && quiet s t && s.flags == t.flags &&
      q.stage == .target && q.targets == seats s a
   else if p.stage == .idle then
    empty q && (s.turn != t.turn || (List.range s.people.length).all fun i =>
      s.flags.contains (mark a i) == t.flags.contains (mark a i))
   else c.kind == 0 && c.choice < s.count &&
    (if p.stage == .target then
      quiet s t &&
      (if c.choice+1 == s.count then empty q && s.flags == t.flags
       else p.targets[c.choice]?.any fun target =>
        q.stage == .owner && t.flags == s.flags ++ [mark a target] && q.pending == [⟨s.owner,target,0⟩])
     else match p.pending,p.cards[c.choice]? with
       | [pair],some card =>
        if p.stage == .owner then
          quiet s t && s.flags == t.flags && q.stage == .peer && q.pending == [{pair with first := card+1}]
        else pair.first-1 != card && clear q && (s.turn != t.turn || t.flags.contains (mark a pair.target)) &&
          q.results == [result s pair card] && t.transfers.take 4 == moves pair card
       | _,_ => false))

structure Completed where
  plan : Plan
  receipt : CompareResult
  rng : Nat

def verifySlot (s t : Frame) (c : Command) (slot : Nat) : Option (List Completed) := do
  let p := view s.pilot slot
  let q := view t.pilot slot
  match channel slot with
  | none =>
    guard (empty p && empty q)
    return []
  | some a =>
    guard (a.settle == "processing" && transition s t c a p q)
    return q.results.map fun r => ⟨a,r,p.rng⟩

structure WardClock where
  turn : Nat
  owner : Nat
  live : List Bool
  active : List SourceWard
  expired : List WardExpiry
def ends (owner turn : Nat) (w : SourceWard) := Challenge.expires w.source w.opened owner turn
def walk : WardClock → List Schedule.Tick → WardClock
  | s, [] => s
  | s, x::xs =>
    let t :=
      if x.kind == 4 then {s with live := s.live.set x.value false}
      else if x.kind == 0 || x.kind == 1 then
        let expiry := (s.active.filter (ends s.owner s.turn)).map (fun w => (⟨w.owner,w.source,w.opened,s.turn⟩ : WardExpiry))
        let next := {s with active := s.active.filter (fun w => !ends s.owner s.turn w), expired := s.expired ++ expiry}
        if x.kind == 0 || s.live[x.value]?.getD false then {next with owner := x.value,turn := s.turn+1} else next
      else s
    walk t xs
def wards (s t : Frame) (added : Option SourceWard) : Bool :=
  let active := match added with
    | none => (effects s.pilot).wards
    | some a => ((effects s.pilot).wards.filter (fun w => w.owner != a.owner || w.source != a.source)) ++ [a]
  let last := walk ⟨s.turn,s.owner,s.people.map (fun p => p.life != 2),active,[]⟩ t.ticks
  last.active == (effects t.pilot).wards && last.expired == (effects t.pilot).expired &&
  (effects t.pilot).prevented.all (fun hit => hit.amount > 0 && hit.turn >= s.turn && hit.turn <= t.turn &&
    active.any (fun w => w.owner == hit.owner && w.source == hit.source && w.opened <= hit.turn &&
      !last.expired.any (fun x => x.owner == w.owner && x.source == w.source && x.opened == w.opened && x.closed < hit.turn)))

def canIssue (s : Frame) (name : String) (owner : Nat) :=
  (s.people[owner]?).any fun p => s.revision != 0 && book.any fun a =>
    a.settle == "processing" && a.versionKey == p.general && containsOp a name

def effectsAllowed (s : Frame) :=
  let e := effects s.pilot
  e.wards.all (fun w => canIssue s "preventFrom" w.owner) &&
  e.expired.all (fun w => canIssue s "preventFrom" w.owner) &&
  e.prevented.all (fun w => canIssue s "preventFrom" w.owner) &&
  e.discard.all (fun r => canIssue s "discardRandom" r.owner)

def discard (s t : Frame) (r : CompareResult) (rngBefore : Nat) : Bool :=
  let cost := (effects t.pilot).discard
  !(s.book.any (·.point == "@discardable")) &&
  (s.people[r.owner]?).any fun p =>
    let pool := p.hand.filter (fun i => some i != r.cards.head?) ++ p.equipment
    if pool.isEmpty then cost.isEmpty else
    (sample pool rngBefore).any fun (card,rng) =>
      let route := PhysicalCost.route p r.owner card
      !route.isEmpty && cost == [⟨r.owner,card,rngBefore,rng⟩] && (t.transfers.drop 4).take route.length == route &&
      (!(EventProgram.subscription "discardLoss").any (·.versionKey == p.general) ||
        ((RecordReplay.view t.pilot).losses.drop (RecordReplay.view s.pilot).losses.length).any fun x =>
          x.owner == r.owner && x.card == card && x.turn == s.turn && x.kind == "discard" && x.index == 4+route.length-1)

def participant (r : CompareResult) (role : String) : Option Nat :=
  match role with
  | "owner" => some r.owner
  | "target" => some r.target
  | "winner" => if r.winner == 0 then none else some (r.winner-1)
  | "loser" => if r.loser == 0 then none else some (r.loser-1)
  | _ => none

theorem tie_roles_unbound {r : CompareResult} (w : r.winner = 0) (l : r.loser = 0) :
    participant r "winner" = none ∧ participant r "loser" = none := by
  simp [participant,w,l]

def confirmsDamage (t : Frame) (source target amount : Nat) :=
  (t.people[target]?).any (fun p => p.changes.head? == some ⟨0,amount⟩) ||
    t.intervened (some source) target amount

theorem uninterrupted_damage {t : Frame} {source target amount : Nat}
    (ok : confirmsDamage t source target amount = true)
    (direct : t.intervened (some source) target amount = false) :
    (t.people[target]?).any (fun p => p.changes.head? == some ⟨0,amount⟩) = true := by
  simpa [confirmsDamage,direct] using ok

structure ResultEvidence where
  ward : Option SourceWard := none
  charged : Bool := false

def runOp (s t : Frame) (r : CompareResult) (rng : Nat) (acc : ResultEvidence) (op : Op) :
    Option ResultEvidence := do
  match op.name with
  | "preventFrom" =>
    guard (acc.ward.isNone && op.actor == "target")
    return {acc with ward := some ⟨r.owner,r.target,s.turn⟩}
  | "discardRandom" =>
    guard (!acc.charged && op.actor == "owner" && discard s t r rng)
    return {acc with charged := true}
  | "damage" =>
    let source ← participant r op.actor
    let target ← participant r op.target
    guard (confirmsDamage t source target op.amount)
    return acc
  | _ => none

def settle (s t : Frame) (acc : ResultEvidence) (closed : Completed) : Option ResultEvidence := do
  let r := closed.receipt
  let [x,y] := r.ranks | none
  (program closed.plan (rank x y)).foldlM (runOp s t r closed.rng) acc

def accepts (s t : Frame) (c : Command) : Bool :=
  effectsAllowed s && effectsAllowed t &&
  (match verifySlot s t c 1,verifySlot s t c 2 with
   | some xs,some ys =>
     ((xs ++ ys).foldlM (settle s t) {}).any fun z =>
       (z.charged || (effects t.pilot).discard.isEmpty) && wards s t z.ward
   | _,_ => false)

end OpenSha.ComparisonReplay
