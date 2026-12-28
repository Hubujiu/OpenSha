import OpenSha.Intent
namespace OpenSha.PrivateCompare
def version := ((Challenge.channel 1).map Challenge.Plan.versionKey).getD ""
def key := ((Challenge.channel 1).map Challenge.Plan.key).getD ""
def ownsComparison (s : Frame) :=
  (s.people[s.owner]?).any (fun p => p.general == version && p.life == 0 && !p.hand.isEmpty) && s.phase == 3
def targets (s : Frame) : List Nat :=
  s.people.zipIdx.filterMap fun (p,i) =>
    if i != s.owner && p.life == 0 && !p.hand.isEmpty && !(((Roster.lookup p.general).map (·.skills)).getD []).contains "谦节" then some i else none
def tags := ["compareTarget","compareOwner","comparePeer"]
def quiet (s t : Frame) :=
  t.transfers.isEmpty && (s.people.zip t.people).all (fun (a,b) => a.hand == b.hand && a.hp == b.hp)
def empty (t : Frame) :=
  t.pilot.compareTargets.isEmpty && t.pilot.compareCards.isEmpty && t.pilot.comparePending.isEmpty && t.pilot.compareResults.isEmpty
def noCompare (t : Frame) := !tags.contains t.pilot.tag && empty t
def sameTurn (s t : Frame) := s.turn == t.turn && s.owner == t.owner && t.phase == 3
def selected (s : Frame) (c : Command) :=
  (s.pilot.compareCards[c.choice]?)
def result (s : Frame) (a : ComparePending) (card : Nat) : CompareResult :=
  let first := a.first-1
  let ar := Intent.comparisonRank s a.owner first
  let br := Intent.comparisonRank s a.target card
  ⟨a.owner,a.target,[first,card],[ar,br],if ar == br then 0 else (if ar > br then a.owner else a.target)+1,
    if ar == br then 0 else (if ar > br then a.target else a.owner)+1⟩
def moves (a : ComparePending) (card : Nat) : List Routing.Move :=
  [⟨a.first-1,3+4*a.owner,2,false⟩,⟨card,3+4*a.target,2,false⟩,⟨a.first-1,2,1,false⟩,⟨card,2,1,false⟩]
def accepts (s t : Frame) (c : Command) : Bool :=
  let p := s.pilot
  let q := t.pilot
  if c.kind == 1 && c.name == key then
    ownsComparison s && s.actor == s.owner && !s.flags.contains key && !(targets s).isEmpty &&
    p.comparePending.isEmpty && quiet s t && sameTurn s t && q.tag == "compareTarget" && t.actor == s.owner && t.prompt == 2 &&
    q.compareTargets == targets s && t.count == q.compareTargets.length+1 && q.compareCards.isEmpty &&
    q.comparePending.isEmpty && q.compareResults.isEmpty && !t.flags.contains key
  else if p.tag == "compareTarget" then
    ownsComparison s && s.actor == s.owner && s.prompt == 2 && !s.flags.contains key && c.kind == 0 &&
    p.compareTargets == targets s && s.count == p.compareTargets.length+1 && p.comparePending.isEmpty && quiet s t && sameTurn s t &&
    (if c.choice+1 == s.count then noCompare t && !t.flags.contains key
     else (p.compareTargets[c.choice]?).any (fun target =>
       (targets s).contains target && q.tag == "compareOwner" && t.actor == s.owner && t.prompt == 2 &&
       t.flags.contains key && q.comparePending == [⟨s.owner,target,0⟩] && q.compareTargets.isEmpty &&
       (s.people[s.owner]?).any (fun owner => q.compareCards == owner.hand) && t.count == q.compareCards.length && q.compareResults.isEmpty))
  else if p.tag == "compareOwner" || p.tag == "comparePeer" then
    match p.comparePending with
    | [a] =>
      ownsComparison s && a.owner == s.owner && (targets s).contains a.target && s.flags.contains key && s.prompt == 2 &&
      c.kind == 0 && s.actor == (if p.tag == "compareOwner" then s.owner else a.target) &&
      (s.people[s.actor]?).any (fun viewer => p.compareCards == viewer.hand) && s.count == p.compareCards.length &&
      (selected s c).any (fun card =>
        if p.tag == "compareOwner" then
          a.first == 0 && quiet s t && sameTurn s t && q.tag == "comparePeer" && t.actor == a.target && t.prompt == 2 &&
          t.flags.contains key && q.comparePending == [{a with first := card+1}] && q.compareTargets.isEmpty &&
          (s.people[a.target]?).any (fun peer => q.compareCards == peer.hand) && t.count == q.compareCards.length && q.compareResults.isEmpty
        else a.first > 0 && a.first-1 != card && (s.people[s.owner]?).any (fun owner => owner.hand.contains (a.first-1)) &&
          !tags.contains q.tag && q.comparePending.isEmpty && q.compareTargets.isEmpty && q.compareCards.isEmpty &&
          q.compareResults == [result s a card] && t.transfers.take 4 == moves a card &&
          (s.turn != t.turn || t.flags.contains key))
    | _ => false
  else p.comparePending.isEmpty && p.compareTargets.isEmpty && p.compareCards.isEmpty && noCompare t &&
    (s.turn != t.turn || s.flags.contains key == t.flags.contains key)
end OpenSha.PrivateCompare
