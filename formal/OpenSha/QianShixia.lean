import OpenSha.EventBook
import OpenSha.Intent
namespace OpenSha.QianShixia
def version := ((Challenge.channel 2).map Challenge.Plan.versionKey).getD ""
def key := ((Challenge.channel 2).map Challenge.Plan.key).getD ""
def tags := ["qianTarget","qianOwner","qianPeer"]
def targets (s : Frame) : List Nat :=
  s.people.zipIdx.filterMap fun (p,i) => if i != s.owner && p.life == 0 && !p.hand.isEmpty &&
    !(((Roster.lookup p.general).map (·.skills)).getD []).contains "谦节" then some i else none
def ownsComparison (s : Frame) :=
  (s.people[s.owner]?).any (fun p => p.general == version && p.life == 0 && !p.hand.isEmpty) && s.phase == 3
def quiet (s t : Frame) :=
  t.transfers.isEmpty && (s.people.zip t.people).all (fun (p,q) => p.hand == q.hand && p.hp == q.hp)
def empty (s : Frame) :=
  s.pilot.qianTargets.isEmpty && s.pilot.qianCards.isEmpty && s.pilot.qianPending.isEmpty && s.pilot.qianResults.isEmpty
def noCompare (s : Frame) := !tags.contains s.pilot.tag && empty s && s.pilot.qianRng == 0
def scope (s : Frame) :=
  (s.revision != 0 && s.people.any (fun p => p.general == version)) ||
  (noCompare s && s.pilot.qianWards.isEmpty && s.pilot.qianPrevented.isEmpty && s.pilot.qianExpired.isEmpty &&
    s.pilot.qianLoss.isEmpty && s.pilot.qianDiscard.isEmpty && s.pilot.qianShieldTargets.isEmpty &&
    s.pilot.qianShieldReceipt.isEmpty && s.pilot.qianAskedTurn == 0 && s.pilot.qianDoneTurn == 0 && s.pilot.tag != "qianShield")
structure WardClock where
  turn : Nat
  owner : Nat
  live : List Bool
  active : List QianWard
  expired : List QianExpire
def ends (owner turn : Nat) (w : QianWard) := Challenge.expires w.source w.opened owner turn
def walk : WardClock → List Schedule.Tick → WardClock
  | s, [] => s
  | s, x::xs =>
    let t :=
      if x.kind == 4 then {s with live := s.live.set x.value false}
      else if x.kind == 0 || x.kind == 1 then
        let expiry := (s.active.filter (ends s.owner s.turn)).map (fun w => (⟨w.owner,w.source,w.opened,s.turn⟩ : QianExpire))
        let next := {s with active := s.active.filter (fun w => !ends s.owner s.turn w), expired := s.expired ++ expiry}
        if x.kind == 0 || s.live[x.value]?.getD false then {next with owner := x.value,turn := s.turn+1} else next
      else s
    walk t xs
def wards (s t : Frame) (added : Option QianWard) : Bool :=
  let active := match added with
    | none => s.pilot.qianWards
    | some a => (s.pilot.qianWards.filter (fun w => w.owner != a.owner || w.source != a.source)) ++ [a]
  let last := walk ⟨s.turn,s.owner,s.people.map (fun p => p.life != 2),active,[]⟩ t.ticks
  last.active == t.pilot.qianWards && last.expired == t.pilot.qianExpired &&
  t.pilot.qianPrevented.all (fun hit => hit.amount > 0 && hit.turn >= s.turn && hit.turn <= t.turn &&
    (t.people[hit.owner]?).any (fun p => p.general == version) &&
    active.any (fun w => w.owner == hit.owner && w.source == hit.source && w.opened <= hit.turn &&
      !last.expired.any (fun x => x.owner == w.owner && x.source == w.source && x.opened == w.opened && x.closed < hit.turn)))
def ownerAt (want : Nat) (turn owner : Nat) (live : List Bool) (ticks : List Schedule.Tick) : Option Nat :=
  if turn == want then some owner else
  match ticks with
  | [] => none
  | tick::rest =>
    if tick.kind == 4 then ownerAt want turn owner (live.set tick.value false) rest
    else if tick.kind == 0 || (tick.kind == 1 && live[tick.value]?.getD false) then ownerAt want (turn+1) tick.value live rest
    else ownerAt want turn owner live rest
def lossOrder (xs : List QianLoss) (last : Nat) : Bool :=
  match xs with
  | [] => true
  | x::rest => x.seq > last && lossOrder rest x.seq
def losses (s t : Frame) : Bool :=
  let p := s.pilot.qianLoss
  let q := t.pilot.qianLoss
  let added := q.drop p.length
  q.take p.length == p && decide (added.map (·.index)).Nodup &&
  lossOrder added ((p.getLast?).map (·.seq) |>.getD 0) &&
  added.all (fun r => r.revision == t.revision && r.turn >= s.turn && r.turn <= t.turn &&
    ownerAt r.turn s.turn s.owner (s.people.map (fun p => p.life != 2)) t.ticks == some r.owner &&
    (t.people[r.owner]?).any (fun p => p.general == version) && r.actor < t.people.length &&
    ((r.kind == "discard" && r.actor == r.owner) || r.kind == "take") &&
    (t.transfers[r.index]?).any (fun m => m.id == r.card && m.dst == 1 && [3+4*r.owner,4+4*r.owner,5+4*r.owner].contains m.src))
def result (s : Frame) (a : ComparePending) (card : Nat) : CompareResult :=
  let first := a.first-1
  let ar := Intent.comparisonRank s a.owner first
  let br := Intent.comparisonRank s a.target card
  ⟨a.owner,a.target,[first,card],[ar,br],if ar == br then 0 else (if ar > br then a.owner else a.target)+1,
    if ar == br then 0 else (if ar > br then a.target else a.owner)+1⟩
def moves (a : ComparePending) (card : Nat) : List Routing.Move :=
  [⟨a.first-1,3+4*a.owner,2,false⟩,⟨card,3+4*a.target,2,false⟩,⟨a.first-1,2,1,false⟩,⟨card,2,1,false⟩]
def stable (s t : Frame) := wards s t none && t.pilot.qianDiscard.isEmpty
def settled (s t : Frame) (a : ComparePending) (card : Nat) : Bool :=
  let p := s.pilot
  let q := t.pilot
  let ar := Intent.comparisonRank s a.owner (a.first-1)
  let br := Intent.comparisonRank s a.target card
  if ar > br then wards s t (some ⟨a.owner,a.target,s.turn⟩) && q.qianDiscard.isEmpty
  else
    wards s t none && !(s.book.any (fun r => r.point == "@discardable")) &&
    (s.people[a.owner]?).any (fun owner =>
      let pool := owner.hand.filter (· != a.first-1) ++ owner.equipment
      if pool.isEmpty then q.qianDiscard.isEmpty else
      (Challenge.sample pool p.qianRng).any (fun (chosen,rng) =>
        match q.qianDiscard with
        | [r] => r.owner == a.owner && r.card == chosen && r.rngBefore == p.qianRng && r.rngAfter == rng &&
          (q.qianLoss.drop p.qianLoss.length).any (fun x => x.owner == a.owner && x.card == chosen && x.turn == s.turn && x.kind == "discard")
        | _ => false))
def lossRecord := EventProgram.subscription "discardLoss"
def shieldTargets (s : Frame) : List Nat :=
  s.people.zipIdx.filterMap (fun (p,i) => if i != s.owner && p.life == 0 then some (i+1) else none)
def shieldMenu (s : Frame) : Bool :=
  let p := s.pilot
  if p.tag != "qianShield" then p.qianShieldTargets.isEmpty
  else s.phase == 5 && s.actor == s.owner && s.prompt == 2 &&
    (s.people[s.owner]?).any (fun p => p.general == version && p.life == 0 &&
      lossRecord.any (fun a => p.general == a.versionKey && a.credit == 1)) &&
    p.qianAskedTurn == s.turn && p.qianDoneTurn != s.turn &&
    p.qianLoss.any (fun x => x.owner == s.owner && x.turn == s.turn) && !(shieldTargets s).isEmpty &&
    p.qianShieldTargets == shieldTargets s ++ [0] && s.count == p.qianShieldTargets.length
def shieldMatches (s t : Frame) (c : Command) : Bool :=
  let p := s.pilot
  let q := t.pilot
  shieldMenu s && shieldMenu t &&
  (if p.tag == "qianShield" then
    (p.qianShieldTargets[c.choice]?).any (fun target =>
      c.kind == 0 && q.qianDoneTurn == s.turn && q.qianShieldReceipt == [⟨s.owner,s.turn,target⟩])
   else q.qianDoneTurn == p.qianDoneTurn && q.qianShieldReceipt.isEmpty) &&
  (if q.tag == "qianShield" then q.qianAskedTurn == t.turn && p.qianAskedTurn != t.turn &&
     (p.tag != "qianShield" || t.turn > s.turn)
   else q.qianAskedTurn == p.qianAskedTurn)
def grant (s t : Frame) (c : Command) (seat : Nat) : Bool :=
  s.pilot.tag == "qianShield" && shieldMatches s t c && s.pilot.qianShieldTargets[c.choice]? == some (seat+1)
def accepts (s t : Frame) (c : Command) : Bool :=
  let p := s.pilot
  let q := t.pilot
  let sameTurn := s.turn == t.turn && s.owner == t.owner && t.phase == 3
  scope s && scope t && losses s t && shieldMatches s t c &&
  (if c.kind == 1 && c.name == key then
    stable s t && ownsComparison s && s.actor == s.owner && !s.flags.contains key && !(targets s).isEmpty &&
    p.qianPending.isEmpty && quiet s t && sameTurn && q.tag == "qianTarget" && t.actor == s.owner && t.prompt == 2 &&
    q.qianTargets == targets s && t.count == q.qianTargets.length+1 && q.qianCards.isEmpty && q.qianPending.isEmpty &&
    q.qianResults.isEmpty && q.qianRng == 0 && !t.flags.contains key
  else if p.tag == "qianTarget" then
    stable s t && ownsComparison s && s.actor == s.owner && s.prompt == 2 && !s.flags.contains key && c.kind == 0 &&
    p.qianTargets == targets s && s.count == p.qianTargets.length+1 && p.qianPending.isEmpty && quiet s t && sameTurn &&
    (if c.choice+1 == s.count then noCompare t && !t.flags.contains key
     else (p.qianTargets[c.choice]?).any (fun target =>
      (targets s).contains target && q.tag == "qianOwner" && t.actor == s.owner && t.prompt == 2 &&
      t.flags.contains key && q.qianPending == [⟨s.owner,target,0⟩] && q.qianTargets.isEmpty &&
      (s.people[s.owner]?).any (fun owner => q.qianCards == owner.hand) &&
      t.count == q.qianCards.length && q.qianResults.isEmpty && q.qianRng == 0))
  else if p.tag == "qianOwner" || p.tag == "qianPeer" then
    match p.qianPending with
    | [a] => ownsComparison s && a.owner == s.owner && (targets s).contains a.target && s.flags.contains key && s.prompt == 2 &&
      c.kind == 0 && s.actor == (if p.tag == "qianOwner" then s.owner else a.target) &&
      (s.people[s.actor]?).any (fun viewer => p.qianCards == viewer.hand) && s.count == p.qianCards.length &&
      (p.qianCards[c.choice]?).any (fun card =>
        if p.tag == "qianOwner" then stable s t && a.first == 0 && quiet s t && sameTurn &&
          q.tag == "qianPeer" && t.actor == a.target && t.prompt == 2 && t.flags.contains key &&
          q.qianPending == [{a with first := card+1}] && q.qianTargets.isEmpty &&
          (s.people[a.target]?).any (fun peer => q.qianCards == peer.hand) && t.count == q.qianCards.length &&
          q.qianResults.isEmpty && q.qianRng < 4294967296
        else a.first > 0 && a.first-1 != card && (s.people[a.owner]?).any (fun owner => owner.hand.contains (a.first-1)) &&
          !tags.contains q.tag && q.qianPending.isEmpty && q.qianTargets.isEmpty && q.qianCards.isEmpty && q.qianRng == 0 &&
          p.qianRng < 4294967296 && q.qianResults == [result s a card] && t.transfers.take 4 == moves a card &&
          (s.turn != t.turn || t.flags.contains key) && settled s t a card)
    | _ => false
  else stable s t && p.qianPending.isEmpty && p.qianTargets.isEmpty && p.qianCards.isEmpty && noCompare t &&
    (s.turn != t.turn || s.flags.contains key == t.flags.contains key))
end OpenSha.QianShixia
