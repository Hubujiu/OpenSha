import OpenSha.Intent

namespace OpenSha.Chen

def version := "msgs-3338-classic"
def key := version ++ "/sk-3339"
def family (id : Nat) := (["基本","锦囊","锦囊","装备"][(Deck.card id).family]?).getD ""
def owner (s : Frame) := (s.people[s.owner]?).any (fun p => p.general == version && p.life == 0)
def costs (s : Frame) := (s.people[s.owner]?.map Person.hand).getD [] |>.filter (fun id => !s.flags.contains (key ++ "/" ++ family id))
def targets (s : Frame) := s.people.zipIdx.filterMap fun (p,i) =>
  if p.life == 0 && p.hp < (p.cap : Int) && !s.flags.contains (key ++ "/done/" ++ toString i) then some i else none

def retrialSkill (s : Frame) : List String :=
  ((s.people[s.actor]?.bind (fun p => Roster.lookup p.general)).map (·.skills)).getD []

def replacement (s : Frame) (p : Person) (id : Nat) :=
  let zone := if p.hand.contains id then "hand" else "equipment"
  let color := if (Deck.card id).suit % 2 == 0 then "black" else "red"
  (Query.run Query.book (retrialSkill s) "retrial" [("zone",zone),("color",color)]).head?

def retrials (s : Frame) : List Nat :=
  match s.people[s.actor]? with
  | none => []
  | some p =>
    let skills := retrialSkill s
    if p.life != 0 then [] else
    let ids := (p.hand++p.equipment).filter fun id => (replacement s p id).isSome
    if !ids.isEmpty then ids.map (·+1)
    else if skills.contains "鬼道" then (p.hand++p.equipment).filter (fun id => (Deck.card id).suit % 2 == 0) |>.map (·+1)
    else []

def same (j : ChenDingEntry) (a : ChenDingState) :=
  j.owner == a.owner && j.target == a.target && j.paid == a.paid

def inTable (s t : Frame) (j : ChenDingEntry) :=
  match ((t.transfers.take j.start).filter (fun m => m.id == j.card-1)).getLast? with
  | some m => m.dst == 2
  | none => s.resolving.contains (j.card-1)

structure Cursor where
  pending : Option ChenDingState
  reward : Option ChenReward
  pos : Nat
  swapped : Bool := false

def advance (s t : Frame) (swap : Nat) (a : Cursor) (j : ChenDingEntry) : Option Cursor := do
  if !(a.pos <= j.start && j.start <= j.«end» && j.«end» <= t.transfers.length) then none else
  let slice := (t.transfers.drop j.start).take (j.«end»-j.start)
  if j.kind == 3 then
    let r ← a.reward
    let actual := (slice.filter (fun m => m.src == 0 && m.dst == 3+4*j.target)).length
    if j.owner == r.owner && j.target == r.target && j.paid == r.paid && j.card == r.card &&
      j.old == r.card && j.actor == r.target && j.draw == actual && actual <= r.wanted &&
      (actual == r.wanted || (t.people[j.target]?.map Person.life) == some 2 || t.draw.length+t.discard.length == 0)
      then some {a with reward := none, pos := j.«end»} else none
  else
    let p ← a.pending
    if !(same j p && j.card > 0 && j.card-1 < Deck.size) then none else
    if j.kind == 0 then
      if p.card == 0 && j.old == 0 && j.actor == p.owner && j.draw == 0 &&
          slice == [⟨j.card-1,0,2,false⟩] then
        some {a with pending := some {p with card := j.card}, pos := j.«end»} else none
    else if j.kind == 1 then
      let old ← slice[0]?
      let replacement ← slice[1]?
      let p1 ← s.people[s.actor]?
      let discardOld := (OpenSha.Chen.replacement s p1 (j.card-1)).any (·.value == "discard")
      let src := if p1.hand.contains (j.card-1) then 3+4*s.actor else 4+4*s.actor
      if !a.swapped && p.card > 0 && j.old == p.card && j.card == swap && j.card != j.old && j.actor == s.actor && j.draw == 0 &&
        slice.length == 2 && old.id == j.old-1 && old.src == 2 && old.dst == (if discardOld then 1 else 3+4*s.actor) && !old.bottom &&
        replacement.id == j.card-1 && replacement.src == src && replacement.dst == 2 && !replacement.bottom then
        some {a with pending := some {p with card := j.card}, pos := j.«end», swapped := true} else none
    else if j.kind == 2 then
      let target ← s.people[j.target]?
      let red := (Deck.card (j.card-1)).suit % 2 == 1
      let wounds := ((target.cap : Int)-target.hp).toNat
      if p.card > 0 && j.old == p.card && j.card == p.card && j.actor == p.owner &&
        slice.isEmpty && inTable s t j && j.draw == (if red then 0 else wounds) &&
        (red || s.turn != t.turn || t.flags.contains (key ++ "/done/" ++ toString j.target)) &&
        (j.draw == 0 || a.reward.isNone) then
          some {a with pending := none, pos := j.«end», reward :=
            if j.draw == 0 then a.reward else some ⟨p.owner,p.target,p.paid,p.card,j.draw⟩}
      else none
    else none

def initial (s t : Frame) (c : Command) : Option Cursor := do
  if s.pilot.chenPending.length > 1 || s.pilot.chenRewards.length > 1 then none else
  let a : Cursor := ⟨s.pilot.chenPending.head?,s.pilot.chenRewards.head?,0,false⟩
  if s.pilot.tag == "chenTarget" && c.kind == 0 && c.choice+1 < s.count then
    let target ← s.pilot.chenTargets[c.choice]?
    let paid := s.pilot.chenPaid-1
    let idx := t.transfers.findIdx (fun m => m == ⟨paid,3+4*s.owner,1,false⟩)
    if a.pending.isNone && owner s && s.actor == s.owner && s.phase == 3 &&
      (costs s).contains paid && s.pilot.chenTargets == targets s && s.count == s.pilot.chenTargets.length+1 &&
      idx < t.transfers.length && (s.turn != t.turn || t.flags.contains (key ++ "/" ++ family paid))
      then some {a with pending := some ⟨s.owner,target,paid,0⟩, pos := idx+1} else none
  else some a

def menus (s t : Frame) (c : Command) :=
  let ask := c.kind == 1 && c.name == key
  let select := s.pilot.tag == "chenPay" && c.kind == 0 && c.choice+1 < s.count
  (if ask then owner s && s.phase == 3 && s.actor == s.owner && t.pilot.tag == "chenPay" &&
    t.prompt == 2 && t.actor == s.owner && t.pilot.chenCards == costs s && t.count == t.pilot.chenCards.length+1
    else t.pilot.tag != "chenPay") &&
  (t.pilot.tag == "chenPay" || t.pilot.chenCards.isEmpty) &&
  (if select then (s.pilot.chenCards[c.choice]?).any (fun id =>
    owner s && s.actor == s.owner && s.phase == 3 && s.pilot.chenCards == costs s &&
    s.count == s.pilot.chenCards.length+1 && t.pilot.tag == "chenTarget" && t.prompt == 2 &&
    t.actor == s.owner && t.pilot.chenPaid == id+1 && t.pilot.chenTargets == targets s &&
    t.count == t.pilot.chenTargets.length+1) else t.pilot.tag != "chenTarget") &&
  (t.pilot.tag == "chenTarget" || (t.pilot.chenTargets.isEmpty && t.pilot.chenPaid == 0))

def marks (s : Frame) : List String :=
  ["基本","锦囊","装备"].filter (fun f => s.flags.contains (key ++ "/" ++ f))

def categoryName (kind : Nat) := (["基本","锦囊","锦囊","装备"][kind]?).getD ""

def categoryMatches (s t : Frame) (c : Command) : Bool :=
  if s.turn != t.turn || (t.people[t.owner]?.map Person.general) != some version ||
    (s.people[s.owner]?.map Person.general) != some version then (marks t).isEmpty else
  let played := if c.kind == 2 && c.actor == s.owner then
      if c.name == "" then (c.costs.head?).toList.map family
      else ((Deck.rows.find? (fun r => r.name == c.name)).map (fun r => categoryName r.family)).toList
    else []
  let recast := if c.kind == 3 && c.actor == s.owner && c.costs.length == 1 then c.costs.head? else none
  let settlement := fun (i : Nat) => t.deaths.any (fun d =>
    d.victim == s.owner && i >= d.stop || d.credit == some s.owner && i >= d.start && i < d.stop)
  let scrapped := t.transfers.zipIdx.filterMap fun (m,i) =>
    if m.dst == 1 && !settlement i &&
      [3+4*s.owner,4+4*s.owner,5+4*s.owner,6+4*s.owner].contains m.src &&
      !(recast == some m.id && [3+4*s.owner,6+4*s.owner].contains m.src) then some (family m.id) else none
  ["基本","锦囊","装备"].all (fun f => ((marks s ++ played ++ scrapped).contains f) == (marks t).contains f)

def ledgerMatches (s t : Frame) (c : Command) : Bool :=
  categoryMatches s t c && menus s t c && t.pilot.chenJournal.length <= 4 &&
  (let swapped := if s.pilot.tag == "chenRetrial" then s.pilot.chenRetrials[c.choice]? else some 0
   swapped.any fun card =>
    (s.pilot.tag != "chenRetrial" || (c.kind == 0 && s.pilot.chenPending.any (fun p => p.card > 0) &&
      s.pilot.chenRetrials == retrials s ++ [0] && s.pilot.chenRetrials.length == s.count)) &&
    (initial s t c >>= fun a => t.pilot.chenJournal.foldlM (advance s t card) a).any (fun a =>
      (card == 0 || a.swapped) && !(a.pending.any (fun p => p.card == 0) && (t.transfers.drop a.pos).any (fun m => m.src == 0 && m.dst == 2)) && t.pilot.chenPending == a.pending.toList && t.pilot.chenRewards == a.reward.toList &&
      (t.pilot.tag != "chenRetrial" || (a.pending.any (fun p => p.card > 0) && t.prompt == 2 &&
        t.pilot.chenRetrials == retrials t ++ [0] && t.count == t.pilot.chenRetrials.length)) &&
      (t.pilot.tag == "chenRetrial" || t.pilot.chenRetrials.isEmpty)))

def flip (s t : Frame) (p : Person) : Option Nat :=
  (t.pilot.chenJournal.find? (fun j => j.kind == 2 && s.people[j.owner]? == some p &&
    j.card > 0 && (Deck.card (j.card-1)).suit % 2 == 1)).map (fun j => j.card-1)

end OpenSha.Chen
