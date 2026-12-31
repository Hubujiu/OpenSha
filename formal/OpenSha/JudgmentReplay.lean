import OpenSha.CommittedUse
import OpenSha.SequenceBook

namespace OpenSha.Judgment

def ownerProgram (s : Frame) :=
  s.people[s.owner]?.bind fun p => forOwner p.general "paid"
def listener (s : Frame) (i : Nat) :=
  s.people[i]?.bind fun p => forOwner p.general "orientation"
def owns (s : Frame) (i : Nat) (a : Program) :=
  s.people[i]?.any fun p => p.general == a.version && p.life == 0 && Intent.has s i p a.key
def costs (s : Frame) (a : Program) :=
  (s.people[s.owner]?.map Person.hand).getD [] |>.filter (fun id => fresh a s.flags (family id))
def targets (s : Frame) (a : Program) :=
  s.people.zipIdx.filterMap fun (p,i) =>
    if p.life == 0 && allowed a s.flags s.owner i p.hp p.cap then some i else none

def replacement (s : Frame) (p : Person) (id : Nat) :=
  let zone := if p.hand.contains id then "hand" else "equipment"
  let color := if Intent.suit s id % 2 == 0 then "black" else "red"
  (Query.run Query.book (Intent.ownedKeys s s.actor p) "retrial" [("zone",zone),("color",color)]).head?

def retrials (s : Frame) : List Nat :=
  match s.people[s.actor]? with
  | none => []
  | some p =>
    if p.life != 0 then [] else
    let pool := p.hand ++ p.equipment
    match pool.findSome? (replacement s p) with
    | some r => (pool.filter fun id => (replacement s p id).any (·.id == r.id)).map (·+1)
    | none => if Intent.has s s.actor p "鬼道" then
        (pool.filter (fun id => Intent.suit s id % 2 == 0)).map (·+1)
      else []

def won (s : Frame) (a : Program) (j : JudgmentEntry) :=
  j.card > 0 && j.card-1 < Deck.size && j.target < s.people.length &&
    wins a (Intent.suit {s with actor := j.target} (j.card-1)).toNat

def same (j : JudgmentEntry) (a : PendingJudgment) :=
  j.program == a.program && j.owner == a.owner && j.target == a.target && j.paid == a.paid

def inTable (s t : Frame) (j : JudgmentEntry) :=
  match ((t.transfers.take j.start).filter (fun m => m.id == j.card-1)).getLast? with
  | some m => m.dst == 2
  | none => s.resolving.contains (j.card-1)

structure Cursor where
  pending : Option PendingJudgment
  reward : Option JudgmentReward
  pos : Nat
  swapped : Bool := false

def advance (prog : Program) (s t : Frame) (swap : Nat) (a : Cursor) (j : JudgmentEntry) : Option Cursor := do
  if j.program != prog.id || !(a.pos <= j.start && j.start <= j.«end» && j.«end» <= t.transfers.length) then none else
  let slice := (t.transfers.drop j.start).take (j.«end»-j.start)
  if j.kind == 3 then
    let r ← a.reward
    let actual := (slice.filter (fun m => m.src == 0 && m.dst == 3+4*j.target)).length
    if j.program == r.program && j.owner == r.owner && j.target == r.target && j.paid == r.paid && j.card == r.card &&
      j.old == r.card && j.actor == r.target && j.draw == actual && actual <= r.wanted &&
      (actual == r.wanted || (t.people[j.target]?.map Person.life) == some 2 || t.draw.length+t.discard.length == 0)
      then some {a with reward := none, pos := j.«end»} else none
  else
    let p ← a.pending
    if !(same j p && j.card > 0 && j.card-1 < Deck.size) then none else
    if j.kind == 0 then
      if p.card == 0 && j.old == 0 && j.actor == p.owner && j.draw == 0 &&
          slice == [⟨j.card-1,0,2,false⟩] then
        some {a with pending := some (replace p (j.card-1)), pos := j.«end»} else none
    else if j.kind == 1 then
      let old ← slice[0]?
      let replacement ← slice[1]?
      let p1 ← s.people[s.actor]?
      let discardOld := (OpenSha.Judgment.replacement s p1 (j.card-1)).any (·.value == "discard")
      let src := if p1.hand.contains (j.card-1) then 3+4*s.actor else 4+4*s.actor
      if !a.swapped && p.card > 0 && j.old == p.card && j.card == swap && j.card != j.old && j.actor == s.actor && j.draw == 0 &&
        slice.length == 2 && old.id == j.old-1 && old.src == 2 && old.dst == (if discardOld then 1 else 3+4*s.actor) && !old.bottom &&
        replacement.id == j.card-1 && replacement.src == src && replacement.dst == 2 && !replacement.bottom then
        some {a with pending := some (replace p (j.card-1)), pos := j.«end», swapped := true} else none
    else if j.kind == 2 then
      let target ← s.people[j.target]?
      let win := won s prog j
      let wounds := draws prog target.hp target.cap
      if p.card > 0 && j.old == p.card && j.card == p.card && j.actor == p.owner &&
        slice.isEmpty && inTable s t j && j.draw == (if win then wounds else 0) &&
        (!win || s.turn != t.turn || t.flags.contains (exclude prog j.target)) &&
        (j.draw == 0 || a.reward.isNone) then
          some {a with pending := none, pos := j.«end», reward :=
            if j.draw == 0 then a.reward else some ⟨p.program,p.owner,p.target,p.paid,p.card,j.draw⟩}
      else none
    else none

def initial (prog : Program) (s t : Frame) (c : Command) : Option Cursor := do
  if s.pilot.judgment.pending.length > 1 || s.pilot.judgment.rewards.length > 1 then none else
  let a : Cursor := ⟨s.pilot.judgment.pending.head?,s.pilot.judgment.rewards.head?,0,false⟩
  if s.pilot.tag == "judgmentTarget" && c.kind == 0 && c.choice+1 < s.count then
    let target ← s.pilot.judgment.targets[c.choice]?
    let paid := s.pilot.judgment.paid-1
    let idx := t.transfers.findIdx (fun m => m == ⟨paid,3+4*s.owner,1,false⟩)
    if a.pending.isNone && owns s s.owner prog && s.actor == s.owner && s.phase == 3 &&
      (costs s prog).contains paid && s.pilot.judgment.targets == targets s prog && s.count == s.pilot.judgment.targets.length+1 &&
      idx < t.transfers.length && (s.turn != t.turn || t.flags.contains (mark prog (family paid)))
      then some {a with pending := some (opening prog s.owner target paid), pos := idx+1} else none
  else some a

def marks (a : Program) (s : Frame) : List String :=
  ["基本","锦囊","装备"].filter (fun f => s.flags.contains (mark a f))

/-- Only the turn owner's plays issue family marks. Rescues and borrowed
    attacks are plays. A counter emits only a response. Follow-up attacks
    can have no physical material, so use their effective family. -/
def playedFamily (s t : Frame) (c : Command) : Option String := do
  guard (c.actor == s.owner && !(c.kind == 6 && s.demand == 3))
  guard (!(c.kind == 6 && s.demand == 4 && s.patient == c.actor && s.ruleEdition != 1))
  -- A paid intervention can commit a virtual play. The Sequence ledger
  -- independently authenticates the branch, selection, suits and transfers.
  if c.kind == 0 then
    if let some w := s.series?.bind (·.menu?) then
      if let some r := t.series?.bind (·.notice?) then
        if let some a := Sequence.lookup w.id then
          if w.stage == "pay" && w.helper == c.actor && r.id == w.id && r.helper == c.actor &&
              a.kind == "intervention" && r.face == a.face && some r.branch == a.cues[2]? then
            if let some row := Deck.rows.find? (fun (x : Deck.Row) => x.name == r.face) then
              return category row.family
  let costs ← Kernel.committedCosts s t c
  if c.kind == 0 && s.followUps.contains c.choice then return "基本"
  if c.kind != 0 && c.name != "" then
    let row ← Deck.rows.find? (fun r => r.name == c.name)
    return category row.family
  return family (← costs.head?)

theorem rescue_family {s t : Frame} {c : Command} {id : Nat} {rest : List Nat}
    (reply : c.kind = 6) (rescue : s.demand = 4) (owner : c.actor = s.owner)
    (current : s.ruleEdition = 1)
    (printed : c.name = "") (paid : c.costs = id :: rest) :
    playedFamily s t c = some (family id) := by
  simp [playedFamily, Kernel.committedCosts, Kernel.directUse, reply, rescue, owner, current, printed, paid, guard]

theorem archived_self_rescue {s t : Frame} {c : Command} (reply : c.kind = 6)
    (rescue : s.demand = 4) (self : s.patient = c.actor) (archived : s.ruleEdition ≠ 1) :
    playedFamily s t c = none := by
  by_cases own : c.actor = s.owner <;> simp [playedFamily,reply,rescue,self,archived,own,guard]

theorem response_only {s t : Frame} {c : Command} (reply : c.kind = 6) (counter : s.demand = 3) :
    playedFamily s t c = none := by
  simp [playedFamily,reply,counter,guard]

def categoryMatches (a : Program) (s t : Frame) (c : Command) : Bool :=
  if s.turn != t.turn || (t.people[t.owner]?.map Person.general) != some a.version ||
    (s.people[s.owner]?.map Person.general) != some a.version then (marks a t).isEmpty else
  if !(s.people[s.owner]?.any fun p => Intent.has s s.owner p a.key) then marks a s == marks a t else
  let played := (playedFamily s t c).toList
  let recast := if c.kind == 3 && c.actor == s.owner && c.costs.length == 1 then c.costs.head? else none
  let settlement := fun (i : Nat) => t.deaths.any (fun d =>
    d.victim == s.owner && i >= d.stop || d.credit == some s.owner && i >= d.start && i < d.stop)
  let scrapped := t.transfers.zipIdx.filterMap fun (m,i) =>
    if m.dst == 1 && !settlement i &&
      [3+4*s.owner,4+4*s.owner,5+4*s.owner,6+4*s.owner].contains m.src &&
      !(recast == some m.id && [3+4*s.owner,6+4*s.owner].contains m.src) then some (family m.id) else none
  ["基本","锦囊","装备"].all (fun f => ((marks a s ++ played ++ scrapped).contains f) == (marks a t).contains f)

theorem suppressed_keeps_families {a s t c} (checked : categoryMatches a s t c)
    (turn : s.turn = t.turn) (before : s.people[s.owner]?.map Person.general = some a.version)
    (after : t.people[t.owner]?.map Person.general = some a.version)
    (disabled : (s.people[s.owner]?.any fun p => Intent.has s s.owner p a.key) = false) :
    marks a s = marks a t := by
  simpa [categoryMatches,turn,before,after,disabled] using checked

theorem played_spends_family {a s t c f} (checked : categoryMatches a s t c)
    (turn : s.turn = t.turn) (before : s.people[s.owner]?.map Person.general = some a.version)
    (after : t.people[t.owner]?.map Person.general = some a.version)
    (enabled : (s.people[s.owner]?.any fun p => Intent.has s s.owner p a.key) = true)
    (recorded : playedFamily s t c = some f) (known : f ∈ ["基本","锦囊","装备"]) :
    fresh a t.flags f = false := by
  simp only [categoryMatches,turn,before,after,bne_self_eq_false,Bool.or_self,if_false,enabled,
    Bool.not_true, Bool.false_eq_true] at checked
  have h := List.all_eq_true.mp checked f known
  simp [recorded,marks,known] at h
  simpa [fresh] using h

def live (s : Frame) (r : OrientationTicket) :=
  (listener s r.owner).any fun a =>
    a.id == r.program && owns s r.owner a && s.people[r.actor]?.any (·.life == 0) &&
    s.turn == r.turn && !s.flags.contains (mark a (toString r.seq)) && (branch a r.kind r.active).isSome

def inMenu (s : Frame) := s.pilot.judgment.program != 0
def paidMenu (s : Frame) :=
  ["judgmentPay","judgmentTarget","judgmentRetrial"].contains s.pilot.tag
def ticketShape (s : Frame) (id i j cost card : Nat) :=
  (ownerProgram s).any (·.id == id) && i == s.owner && j < s.people.length &&
    cost < Deck.size && card ≤ Deck.size

def shape (s : Frame) : Bool :=
  let p := s.pilot.judgment
  let tag := s.pilot.tag
  p.pending.length ≤ 1 && p.rewards.length ≤ 1 && p.journal.length ≤ 4 &&
  p.pending.all (fun x => ticketShape s x.program x.owner x.target x.paid x.card) &&
  p.rewards.all (fun x => ticketShape s x.program x.owner x.target x.paid x.card) &&
  (tag == "judgmentPay" || p.cards.isEmpty) && (tag == "judgmentTarget" || (p.targets.isEmpty && p.paid == 0)) &&
  (tag == "judgmentRetrial" || p.retrials.isEmpty) && (tag == "judgmentStatus" || p.current == 0) &&
  if tag == "judgmentStatus" then
    (listener s s.actor).any fun a => p.program == a.id && s.prompt == 2 && s.count == 2 && p.current > 0 &&
      p.waiting.any (fun r => r.owner == s.actor && r.seq == p.current && live s r)
  else if !paidMenu s then p.program == 0
  else (ownerProgram s).any fun a =>
    p.program == a.id && s.prompt == 2 &&
    if tag == "judgmentRetrial" then p.pending.any (·.card > 0) && s.count == p.retrials.length &&
      s.count > 1 && p.retrials == retrials s ++ [0]
    else owns s s.owner a && s.phase == 3 && s.actor == s.owner && !(targets s a).isEmpty &&
      !(costs s a).isEmpty &&
      if tag == "judgmentPay" then p.cards == costs s a && s.count == p.cards.length+1
      else (costs s a).contains (p.paid-1) && p.paid > 0 && p.targets == targets s a && s.count == p.targets.length+1

def seatMarks (s t : Frame) (prog : Program) (a : Cursor) :=
  s.turn != t.turn || t.people.zipIdx.all fun (_,i) =>
    let old := s.flags.contains (exclude prog i)
    let done := t.pilot.judgment.journal.any fun j => j.kind == 2 && j.target == i && won s prog j
    (old || done) == t.flags.contains (exclude prog i) &&
      a.pending.any (·.target == i) == t.flags.contains (mark prog ("judge/" ++ toString i))

def paidMatches (s t : Frame) (c : Command) : Bool :=
  let p := s.pilot.judgment
  let q := t.pilot.judgment
  let ask := if c.kind == 1 then action c.name else none
  match ownerProgram s with
  | none => ask.isNone && q.journal.isEmpty && q.rewards.isEmpty && q.pending.isEmpty && !paidMenu t
  | some prog =>
    let select := s.pilot.tag == "judgmentPay" && c.kind == 0 && c.choice+1 < s.count
    let swap := if s.pilot.tag == "judgmentRetrial" then p.retrials[c.choice]? else some 0
    (ask.isNone || ask == some prog) && ask.isSome == (t.pilot.tag == "judgmentPay") &&
    (ask.isNone || (owns s s.owner prog && s.phase == 3 && s.actor == s.owner && t.actor == s.owner &&
      q.cards == costs s prog)) &&
    select == (t.pilot.tag == "judgmentTarget") && (!select || (t.actor == s.owner &&
      (p.cards[c.choice]?).any (fun x => q.paid == x+1) && q.targets == targets s prog)) &&
    (s.pilot.tag != "judgmentRetrial" || c.kind == 0) && swap.any fun card =>
      (initial prog s t c >>= fun a => q.journal.foldlM (advance prog s t card) a).any (fun a =>
        (card == 0 || a.swapped) && !(a.pending.any (·.card == 0) &&
          (t.transfers.drop a.pos).any (fun m => m.src == 0 && m.dst == 2)) &&
        q.pending == a.pending.toList && q.rewards == a.reward.toList && seatMarks s t prog a)

def flip (s t : Frame) (p : Person) : Option Nat := do
  let a ← forOwner p.general "paid"
  let j ← t.pilot.judgment.journal.find? (fun j => j.program == a.id && j.kind == 2 &&
    s.people[j.owner]? == some p && j.card > 0 && !won s a j)
  return j.card-1

/-- Reconstruct the directions from actual status edits, including the two
changes of a compound restoration. The kernel authenticates the edits. -/
structure Change where
  actor : Nat
  edit : Nat
  kind : String
  active : Bool
  deriving DecidableEq, Repr

def changeOf (r : OrientationTicket) : Change := ⟨r.actor,r.edit,r.kind,r.active⟩
def editChanges (actor : Nat) (flags : Bool × Bool × List Change) (item : Status.Change × Nat) :=
  let (down,linked,out) := flags
  let (x,i) := item
  let d := if x.kind == 2 || x.kind == 6 then false else if [4,5,7,8,9].contains x.kind then !down else down
  let l := if x.kind == 1 || x.kind == 6 then false else if x.kind == 0 then !linked else linked
  let out := if d == down then out else (⟨actor,i,"flip",d⟩ : Change) :: out
  (d,l,if l == linked then out else ⟨actor,i,"link",l⟩ :: out)

def changes (s t : Frame) : List Change :=
  (s.people.zip t.people).zipIdx.flatMap fun ((p,q),i) =>
    (q.edits.zipIdx.foldl (editChanges i) (p.status.faceDown,p.status.linked,[])).2.2

def ordered (u r : OrientationTicket) :=
  u.seq ≤ r.seq && u.turn ≤ r.turn && (changeOf u == changeOf r) == (u.seq == r.seq) &&
    (u.seq != r.seq || u.owner < r.owner)

theorem distinct_issues (r : OrientationTicket) : ordered r r = false := by simp [ordered]

def issueMatches (s t : Frame) : Bool :=
  let p := s.pilot.judgment
  let q := t.pilot.judgment
  if q.clock < p.clock then false
  else if !t.people.any (fun x => (forOwner x.general "orientation").isSome) then
    q.clock == 0 && q.issued.isEmpty && p.waiting.isEmpty
  else
    let edits := changes s t
    (q.issued.zipIdx.all fun (r,i) =>
      (listener t r.owner).any fun a =>
        r.program == a.id && p.clock < r.seq && r.seq ≤ q.clock && s.turn ≤ r.turn && r.turn ≤ t.turn &&
        (branch a r.kind r.active).isSome && edits.contains (changeOf r) &&
        (owns s r.owner a || owns t r.owner a) && (q.issued.take i).all (ordered · r)) &&
    (t.people.zipIdx.all fun (x,i) =>
      !(forOwner x.general "orientation").any fun a => owns s i a && owns t i a &&
        edits.any (fun e => (branch a e.kind e.active).isSome &&
          !q.issued.any (fun r => r.owner == i && changeOf r == e)))

def payout (s t : Frame) (a : Program) (r : OrientationTicket) (x : OrientationResult) :=
  let moves := t.transfers.take x.stop
  x.result == "accept" && moves.all (fun m => !m.bottom &&
    ((m.src == 1 && m.dst == 0) || (m.src == 0 && m.dst == 3+4*r.actor))) &&
    (moves.filter (·.src == 0)).length == min (grant a true) (s.draw.length+s.discard.length)

def settle (s t : Frame) (c : Command) (input : List OrientationTicket × Bool)
    (x : OrientationResult) : Option (List OrientationTicket × Bool) := do
  let (tickets,used) := input
  let r ← tickets.find? (fun u => u.owner == x.owner && u.seq == x.seq)
  guard (x.start ≤ x.stop && x.stop ≤ t.transfers.length)
  let rest := consume tickets x.owner x.seq
  let current := s.pilot.judgment.current
  if x.result == "expired" then
    guard (!live t r && x.start == x.stop && !(r.owner == s.actor && x.seq == current))
    return (rest,used)
  let a ← listener s s.actor
  guard (!used && s.pilot.tag == "judgmentStatus" && current == r.seq && s.actor == r.owner && live s r &&
    c.kind == 0 && c.choice ≤ 1 && x.start == 0 &&
    (s.turn != t.turn || t.flags.contains (mark a (toString r.seq))))
  guard (if c.choice == 1 then x.result == "decline" && x.stop == 0 else payout s t a r x)
  return (rest,true)

def statusMatches (s t : Frame) (c : Command) :=
  let p := s.pilot.judgment
  let q := t.pilot.judgment
  issueMatches s t &&
    q.answered.foldlM (settle s t c) (p.waiting ++ q.issued,false) ==
      some (q.waiting,s.pilot.tag == "judgmentStatus")

def categories (s t : Frame) (c : Command) :=
  book.all fun a => a.kind != "paid" || categoryMatches a s t c

def accepts (s t : Frame) (c : Command) : Bool :=
  shape s && shape t && categories s t c && paidMatches s t c && statusMatches s t c

theorem accepted {s t : Frame} {c : Command} (ok : accepts s t c) :
    shape s ∧ shape t ∧ categories s t c ∧ paidMatches s t c ∧ statusMatches s t c := by
  simp [accepts, and_assoc] at ok
  exact ok

theorem accounted {s t : Frame} {c : Command} (ok : accepts s t c) :
    t.pilot.judgment.answered.foldlM (settle s t c)
      (s.pilot.judgment.waiting ++ t.pilot.judgment.issued,false) =
        some (t.pilot.judgment.waiting,s.pilot.tag == "judgmentStatus") := by
  have h := (accepted ok).2.2.2.2
  simp [statusMatches] at h
  exact h.2

end OpenSha.Judgment
