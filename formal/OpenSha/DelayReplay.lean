import OpenSha.Intent
import OpenSha.DelayBook
import OpenSha.TrialDeck

namespace OpenSha.Delay

def reuseMenu (s : Frame) := s.pilot.tag == "delayReuse"
def clearMenu (s : Frame) := s.pilot.tag == "delayClear"
def inMenu (s : Frame) := reuseMenu s || clearMenu s
def programAt (s : Frame) (i : Nat) (k : String) :=
  s.people[i]?.bind fun p => forOwner p.general k
def plays (s : Frame) (i : Nat) (a : Program) :=
  s.people[i]?.any fun p => p.life == 0 && p.general == a.version && Intent.has s i p a.key

def seats (s : Frame) (a : Program) (owner id : Nat) : List Nat :=
  if !(plays s owner a && s.discard.contains id && Intent.gateFor s owner "@canUse" a.face) then [] else
  s.people.zipIdx.filterMap fun (p,i) =>
    if p.life == 0 && available a owner i p.delayKinds && !Intent.has s i p "谦节" &&
      !(Intent.has s i p "帷幕" && Intent.suit {s with actor := owner} id % 2 == 0) then some i else none

def cards (s : Frame) (a : Program) : List Nat :=
  match s.people[s.actor]?, s.people[s.owner]? with
  | some p, some q =>
    if !(q.life == 0 && plays s s.actor a && opening a s.actor s.owner s.flags s.phase s.pilot.delayWindow.skipped &&
        inReach (Intent.distance s s.actor s.owner p q []) (Intent.reach s s.actor p [])) then []
    else if !(s.book.any (·.point == "@canDiscard")) then q.delays else
      q.delays.filter fun id =>
        let n := Deck.face id
        let e := Ruleset.Signal.mk "@canDiscard" s.actor (some s.owner) n (Intent.family n) 1 none
        decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) s.rulesView e ⟨0,1⟩ 1 = 1)
  | _, _ => []

def validTicket (s : Frame) (r : ReuseTicket) :=
  (programAt s r.owner "reuse").any fun a =>
    a.id == r.program && r.turn == s.turn && r.seq > 0 && r.seq ≤ s.pilot.delayWindow.clock &&
    r.card < Deck.size && origin a r.owner r.owner (Deck.card r.card).family (Deck.card r.card).suit
      (s.discard.contains r.card) &&
    s.flags.contains (issuedMark a r.seq) && s.flags.contains (ticketMark a r.owner r.card)

def shape (s : Frame) : Bool :=
  let w := s.pilot.delayWindow
  ((w.clock == 0 && !w.skipped) || s.people.any (fun p => book.any (·.version == p.general))) &&
    decide (w.waiting.map ReuseTicket.card).Nodup && decide (w.waiting.map ReuseTicket.seq).Nodup &&
    w.waiting.all (validTicket s) &&
    (s.flags.all fun f => !f.startsWith "reuse/" || w.waiting.any fun r =>
      (programAt s r.owner "reuse").any fun a => ticketMark a r.owner r.card == f) &&
    if !inMenu s then w.menu.isEmpty && w.program == 0 && w.current == 0 && w.card == 0 else
    s.prompt == 2 && 2 ≤ s.count && w.menu.length+1 == s.count && decide w.menu.Nodup &&
    (lookup w.program).any fun a =>
      if clearMenu s then a.kind == "clear" && w.current == 0 && w.card == 0 && w.menu == cards s a
      else a.kind == "reuse" && w.card > 0 &&
        (w.waiting.any fun r => r.program == a.id && r.seq == w.current &&
          r.owner == s.actor && r.card == w.card-1) && w.menu == seats s a s.actor (w.card-1)

def issued (s t : Frame) (prev : Nat) (r : ReuseTicket) : Bool :=
  (programAt s r.owner "reuse").any fun a =>
    a.id == r.program && r.card < Deck.size && prev < r.seq && r.seq ≤ t.pilot.delayWindow.clock &&
    s.turn ≤ r.turn && r.turn ≤ t.turn && (r.turn != t.turn || t.flags.contains (issuedMark a r.seq)) &&
    (t.transfers[r.move]?).any fun m =>
      m == ⟨r.card,3+4*r.owner,1,false⟩ &&
      origin a r.owner ((m.src-3)/4) (Deck.card r.card).family (Deck.card r.card).suit (m.dst == 1)

def ordered (s t : Frame) (prev : Nat) : List ReuseTicket → Bool
  | [] => true
  | r::rs => issued s t prev r && ordered s t r.seq rs

-- An intervening exit consumes the old right even if the very same card
-- returns to the discard pile during the same transition.
def keep (s t : Frame) (r : ReuseTicket) :=
  let w := s.pilot.delayWindow
  r.seq != w.current && r.turn == t.turn &&
    !t.transfers.zipIdx.any (fun (m,i) => m.src == 1 && m.id == r.card && (r.seq ≤ w.clock || i > r.move))

def sources (s t : Frame) : Bool :=
  let p := s.pilot.delayWindow
  let q := t.pilot.delayWindow
  let todo := (p.waiting ++ q.issued).filter (keep s t)
  p.clock ≤ q.clock && decide q.expired.Nodup && ordered s t p.clock q.issued &&
    (q.expired.all fun n => todo.any fun r => r.seq == n &&
      (programAt t r.owner "reuse").any fun a => (seats t a r.owner r.card).isEmpty) &&
    todo.filter (fun r => !q.expired.contains r.seq) == q.waiting

def proper (s : Frame) := (lookup s.pilot.delayWindow.program).any (·.kind == "reuse")

def route (s t : Frame) : Bool :=
  let w := s.pilot.delayWindow
  reuseMenu s && shape s && s.generals[s.actor]? == (s.people[s.actor]?.map Person.general) &&
    t.transfers.take 2 == routes s.actor (w.card-1) &&
    (t.transfers.drop 2).all (fun m => m.src != 1 || m.dst == 0) &&
    t.transfers.all (fun m => !m.bottom || (m.src == 2 && m.dst == 0)) &&
    TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩ && proper s

def selected (s : Frame) (c : Command) :=
  c.kind == 0 && c.choice < s.pilot.delayWindow.menu.length

def aim (s : Frame) (c : Command) : DelayAim :=
  let w := s.pilot.delayWindow
  ⟨w.program,s.actor,w.card-1,w.menu[c.choice]?.getD 0⟩

def reused (s t : Frame) (c : Command) :=
  route s t && selected s c && (t.transfers.drop 2).all (aimed (aim s c))

theorem receipt_code {s t : Frame} {c : Command} (h : reused s t c) :
    Conversions.code (face s.pilot.delayWindow.program) = 1 := by
  have ok := (Bool.and_eq_true _ _ |>.mp ((Bool.and_eq_true _ _).mp h).1).1
  have good : proper s := ((Bool.and_eq_true _ _).mp ok).2
  unfold proper at good
  cases f : lookup s.pilot.delayWindow.program with
  | none => simp [f] at good
  | some a =>
    simp [f] at good
    have found : a ∈ book := List.mem_of_find?_eq_some f
    simpa [face,f,kind] using reuse_code a found good

def placement (s t : Frame) (c : Command) : Bool :=
  let p := s.pilot.delayWindow
  let active := p.aims ++ if reused s t c then [aim s c] else []
  let next := active.filter (fun r => t.resolving.contains r.card &&
    !t.transfers.any (fun m => m.id == r.card && m.src == 2 && m.dst != 2))
  reused s t c == (reuseMenu s && selected s c) && (!route s t || reused s t c) &&
    t.pilot.delayWindow.declared == (if reused s t c then some (aim s c) else none) &&
    (!reuseMenu s || reused s t c || t.transfers.all (fun m => m.src != 1 || m.dst == 0)) &&
    decide (active.map DelayAim.card).Nodup &&
    active.all (fun r => (programAt s r.owner "reuse").any (·.id == r.program) &&
      t.transfers.all (aimed r)) && next == t.pilot.delayWindow.aims

def mayLaunch (s : Frame) (a : Program) :=
  Intent.gateFor s s.actor "@canUse" a.face && (s.people[s.owner]?).any (fun q =>
    !Intent.blockedBySkill s s.owner q 7 "决斗" q.hand.length)

def start (s t : Frame) (c : Command) : Option DelayAttack := do
  let w := s.pilot.delayWindow
  let a ← programAt s s.actor "clear"
  let id ← w.menu[c.choice]?
  guard (w.pending.isNone && t.transfers.head? == some (cleared s.owner id) &&
    (s.turn != t.turn || t.flags.contains (startMark a s.actor)))
  return ⟨a.id,s.actor,s.owner,id,w.clock,s.turn,s.depth,0,mayLaunch s a⟩

def stock (s t : Frame) (n : Nat) :=
  let pile := t.transfers.take n
  s.draw.length + s.discard.length + (pile.filter (·.dst ≤ 1)).length - (pile.filter (·.src ≤ 1)).length

def payout (s t : Frame) (a : Program) (r : DelayAttack) (n : DelayResult) :=
  let moves := (t.transfers.drop n.start).take (n.stop-n.start)
  let k := reward a r.hits
  if k == 0 then moves.isEmpty && n.draw == 0 else
    n.draw == min k (stock s t n.start) && (moves.filter (·.src == 0)).length == n.draw &&
    moves.all fun m => !m.bottom && ((m.src == 0 && m.dst == 3+4*r.owner) || (m.src == 1 && m.dst == 0))

def finish (s t : Frame) (a : Program) (r : DelayAttack) (n : DelayResult) : Bool :=
  t.pilot.delayWindow.pending.isNone && r == n.attack &&
    n.start ≤ n.stop && n.stop ≤ t.transfers.length && (s.pilot.delayWindow.pending.isSome || n.start ≥ 1) &&
    if n.expired then n.start == n.stop && n.draw == 0 &&
      if t.result == 0 then !plays t r.owner a else
      t.depth == 0 && t.prompt == 0 && n.stop == t.transfers.length &&
        n.limit == (t.pilot.applied?.getD []).length && !t.flags.contains (finishMark a r.owner)
    else (s.turn != t.turn || t.flags.contains (finishMark a r.owner)) && payout s t a r n

theorem expired_no_draw {s t : Frame} {a : Program} {r : DelayAttack} {n : DelayResult}
    (h : finish s t a r n) (dead : n.expired) : n.start = n.stop ∧ n.draw = 0 := by
  simp only [finish, dead, if_true, Bool.and_eq_true, beq_iff_eq] at h
  exact h.2.1

theorem hit_no_draw {s t : Frame} {a : Program} {r : DelayAttack} {n : DelayResult}
    (h : payout s t a r n) (damage : r.hits ≠ 0) : n.draw = 0 := by
  simp [payout,reward,damage] at h
  exact h.2

def matched (s t : Frame) (r : DelayAttack) : Bool :=
  let q := t.pilot.delayWindow
  let hits := t.pilot.applied?.getD []
  let limit := (q.result.map DelayResult.limit).getD hits.length
  let sameSource := fun (h : TurnHit) => h.turn == r.turn && h.source == some r.owner
  let damage := if r.launched then (hits.take limit).filter sameSource else []
  let next := {r with hits := r.hits + credit r.owner damage}
  (programAt s r.owner "clear").any fun a =>
    a.id == r.program && r.turn == s.turn && r.target == s.owner && r.owner != r.target &&
    limit ≤ hits.length && (hits.filter sameSource).length == damage.length &&
    match q.result with
    | none => q.pending == some next && t.turn == r.turn && t.owner == r.target &&
        t.depth > r.depth && t.flags.contains (startMark a r.owner) && !t.flags.contains (finishMark a r.owner)
    | some note => finish s t a next note

def attack (s t : Frame) (c : Command) :=
  if clearMenu s && selected s c then (start s t c).any (matched s t)
  else match s.pilot.delayWindow.pending with
  | some r => matched s t r
  | none => t.pilot.delayWindow.pending.isNone && t.pilot.delayWindow.result.isNone

def accepts (s t : Frame) (c : Command) : Bool :=
  (!inMenu s || (c.kind == 0 && c.choice < s.count)) &&
  shape s && shape t && sources s t && placement s t c && attack s t c

theorem forced_choice {s t : Frame} {c : Command} (h : accepts s t c) (active : inMenu s) :
    c.kind = 0 ∧ c.choice < s.count := by
  simp only [accepts,active,Bool.not_true,Bool.false_or,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at h
  exact h.1.1.1.1.1

theorem authorized_reclaim {s t : Frame} {c : Command} (h : accepts s t c) (moved : route s t) :
    reused s t c := by
  simp only [accepts,Bool.and_eq_true] at h
  have ok := h.1.2
  simp only [placement,moved,Bool.not_true,Bool.false_or,Bool.and_eq_true] at ok
  exact ok.1.1.1.1.1.2

theorem binds_declaration {s t : Frame} {c : Command} (h : accepts s t c) (paid : reused s t c) :
    t.pilot.delayWindow.declared = some (aim s c) := by
  simp only [accepts,Bool.and_eq_true] at h
  have ok := h.1.2
  simp only [placement,paid,if_true,Bool.and_eq_true,beq_iff_eq] at ok
  exact ok.1.1.1.1.2

end OpenSha.Delay
