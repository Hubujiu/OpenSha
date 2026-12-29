import OpenSha.CounterBook
import OpenSha.Intent
import OpenSha.Impact

namespace OpenSha.Counter

abbrev Ticket := CounterTicket
abbrev Step := CounterTrace
def inMenu (s : Frame) := !s.counterWindow.menu.isEmpty
def active (s : Frame) := s.people.any fun p => (forOwner p.general).isSome
def ballot (q : Ticket) := ["choose","pay","extra"].contains q.stage
def live (s : Frame) (q : Ticket) :=
  q.source > 0 && s.people[q.source-1]?.any (·.life == 0)
def eligible (s : Frame) (q : Ticket) (a : Program) :=
  s.people[q.owner]?.any fun p =>
    p.life == 0 && p.general == a.version && Intent.has s q.owner p a.key

def choices (s : Frame) (q : Ticket) (a : Program) :=
  let cards := s.people.zipIdx.flatMap fun (p,i) =>
    if p.life == 0 && permitted a q.owner q.source i then
      handMenu (q.owner == i) i p.hand ++ p.equipment.map (fun id => code i (id+1))
    else []
  if q.stage == "choose" || q.stage == "wait" then menu a (!cards.isEmpty) (live s q) else cards

def shape (s : Frame) : Bool :=
  let w := s.counterWindow
  if !active s then w == CounterWindow.empty
  else w.rng < 4294967296 && (s.result == 0 || w.pending.isEmpty) &&
    w.pending.length ≤ s.depth+1 && inMenu s == w.pending.head?.any ballot &&
    w.pending.zipIdx.all fun (q,i) =>
      (s.people[q.owner]?.bind (fun p => forOwner p.general)).any fun a =>
        q.program == a.id && q.source ≤ s.people.length && q.amount > 0 && q.seq > 0 &&
        q.seq ≤ w.clock && q.turn == s.turn &&
        (i == 0 || w.pending[i-1]?.any (·.seq > q.seq)) &&
        if ballot q then
          i == 0 && eligible s q a && w.menu == choices s q a && !w.menu.isEmpty &&
          s.prompt == 2 && s.actor == q.owner && s.count == w.menu.length
        else ["wait","afterPay","afterHit"].contains q.stage && s.depth > 0

def drawCard (s : Frame) (r : Step) (p : Person) :=
  if r.value % 163 == 0 then Challenge.sample p.hand s.counterWindow.rng
  else some (r.value % 163 - 1,0)

def price (i id : Nat) (p : Person) : List Routing.Move :=
  let src := if p.hand.contains id then 3+4*i else 4+4*i
  let cargo := if p.equipment[p.slots.idxOf "treasure"]? == some id then p.storage else []
  cargo.map (fun c => ⟨c,6+4*i,1,false⟩) ++ [⟨id,src,1,false⟩]

def payment (s t : Frame) (r : Step) :=
  let i := r.value / 163
  s.people[i]?.any fun p =>
    (drawCard s r p).any fun (id,seed) =>
      id+1 == r.card && seed == r.roll && t.transfers.take (price i id p).length == price i id p

theorem exact_payment {s t : Frame} {r : Step} (h : payment s t r) :
    ∃ p id, s.people[r.value / 163]? = some p ∧ drawCard s r p = some (id,r.roll) ∧
      id+1 = r.card ∧ t.transfers.take (price (r.value / 163) id p).length = price (r.value / 163) id p := by
  simp only [payment] at h
  cases p : s.people[r.value / 163]? with
  | none => simp [p] at h
  | some player =>
    cases d : drawCard s r player with
    | none => simp [p,d] at h
    | some pair =>
      obtain ⟨id,seed⟩ := pair
      simp [p,d] at h
      exact ⟨player,id,rfl,by rw [d,h.1.2],h.1.1,h.2⟩

def held (s t : Frame) (i pos : Nat) :=
  let moves := t.transfers.take pos
  let zone := 3+4*i
  ((s.people[i]?.map (·.hand.length)).getD 0 + (moves.filter (·.dst == zone)).length)
    - (moves.filter (·.src == zone)).length

def directed (t : Frame) (q : Ticket) (a : Program) :=
  q.source != 0 && (((t.pilot.applied?.getD []).head?.any fun r =>
    r.source == some q.owner && r.target == q.source-1 && r.amount == a.damage) ||
    t.intervened (some q.owner) (q.source-1) a.damage)

theorem source_obligation {t : Frame} {q : Ticket} {a : Program}
    (ok : directed t q a) (clear : t.intervened (some q.owner) (q.source-1) a.damage = false) :
    q.source ≠ 0 ∧ ((t.pilot.applied?.getD []).head?.any fun r =>
      r.source == some q.owner && r.target == q.source-1 && r.amount == a.damage) := by
  simpa [directed,clear] using ok

def fields (r : Step) :=
  (r.op == "discard" || (r.card == 0 && r.roll == 0)) &&
  (r.op == "discard" || r.value == (if r.op == "hit" then 2 else if r.op == "pay" then 1 else 0)) &&
  (r.stamp != 0) == ["issue","hit","bonus","discard","extra","exhausted"].contains r.op

/-- Opening the compulsory card selector is a pure private operation.
It cannot spend the price or consume randomness before a card is chosen. -/
def quiet (s t : Frame) :=
  t.counterWindow.steps.length == 1 && t.counterWindow.rng == s.counterWindow.rng &&
  t.counterWindow.clock == s.counterWindow.clock && t.transfers.isEmpty &&
  t.turn == s.turn && t.depth == s.depth && t.result == 0 && (t.pilot.applied?.getD []).isEmpty &&
  t.people.all (fun p => p.changes.isEmpty && p.edits.isEmpty)

theorem no_early_payment {s t : Frame} (h : quiet s t) :
    t.counterWindow.rng = s.counterWindow.rng ∧ t.counterWindow.clock = s.counterWindow.clock ∧
      t.transfers = [] ∧ t.depth = s.depth := by
  simp [quiet] at h
  exact ⟨h.1.1.1.1.1.1.1.2,h.1.1.1.1.1.1.2,h.1.1.1.1.1.2,h.1.1.1.2⟩

def answering (s t : Frame) (q : Ticket) (r : Step) (a : Program) : Option String := do
  guard (inMenu s && r.pos == 0 && (r.stamp == 0 || r.stamp == s.counterWindow.clock+1))
  if q.stage == "choose" then
    if r.op == "pay" then
      guard (quiet s t)
      return "pay"
    if r.op == "hit" then
      guard (directed t q a)
      return if a.hands.isEmpty then "" else "afterHit"
    guard (r.op == "pass")
    return ""
  guard (r.op == "discard" && payment s t r)
  let black := !Intent.red {s with actor := r.value / 163} (r.card - 1)
  return if continueAfter q.stage q.source (byColour a black) then "afterPay" else ""

def automatic (s t : Frame) (q : Ticket) (r : Step) (a : Program) : Option String := do
  if r.op == "expire" then
    guard (!eligible t q a)
    return ""
  if q.stage == "wait" then
    if r.op == "open" then return "choose"
    guard (r.op == "empty" && (choices t q a).isEmpty)
    return ""
  if q.stage == "afterPay" then
    if r.op == "bonus" then guard (directed t q a)
    else guard (r.op == "stop" && !live t q)
    return ""
  let more := live t q && byHands a (held s t q.owner r.pos) (held s t (q.source-1) r.pos)
  if more then
    if r.op == "extra" then return "extra"
    guard (r.op == "exhausted" && (choices t q a).isEmpty)
  else guard (r.op == "stop")
  return ""

structure Cursor where
  stack : List Ticket
  hits : List TurnHit
  stamp : Nat
  pos : Nat
  first : Bool

def bindHit (t : Frame) (h : TurnHit) (seq : Nat) : Option Ticket := do
  let p ← t.people[h.target]?
  let a ← forOwner p.general
  return ⟨a.id,h.target,(h.source.map (·+1)).getD 0,h.amount,h.turn,h.index,seq,"wait"⟩
theorem bound_debit {t : Frame} {h : TurnHit} {seq : Nat} {q : Ticket}
    (ok : bindHit t h seq = some q) :
    q.owner = h.target ∧ q.index = h.index ∧ q.turn = h.turn ∧ q.amount = h.amount ∧
      q.source = (h.source.map (·+1)).getD 0 ∧ q.seq = seq ∧ q.stage = "wait" := by
  cases p : t.people[h.target]? with
  | none => simp [bindHit,p] at ok
  | some owner =>
    cases a : forOwner owner.general with
    | none => simp [bindHit,p,a] at ok
    | some skill =>
      simp [bindHit,p,a] at ok
      subst q
      exact ⟨rfl,rfl,rfl,rfl,rfl,rfl,rfl⟩

def replace (q : Ticket) (rest : List Ticket) (stage : String) :=
  if stage == "" then rest else {q with stage} :: rest
theorem carried (q : Ticket) (rest : List Ticket) (stage : String) :
    rest <:+ replace q rest stage := by
  unfold replace
  split
  · exact List.suffix_refl _
  · exact List.suffix_cons _ _

def resume (s t : Frame) (x : Cursor) (r : Step) : Option (List Ticket) := do
  let q ← x.stack.head?
  guard (q.seq == r.seq)
  let a ← lookup q.program
  let stage ← if ballot q then
      if x.first then answering s t q r a else none
    else automatic s t q r a
  return replace q x.stack.tail stage

theorem only_top {s t : Frame} {x : Cursor} {r : Step} {qs : List Ticket}
    (ok : resume s t x r = some qs) : ∃ q, x.stack.head? = some q ∧ q.seq = r.seq := by
  cases h : x.stack.head? with
  | none => simp [resume,h] at ok
  | some q =>
    refine ⟨q,rfl,?_⟩
    by_cases e : q.seq = r.seq
    · exact e
    · simp [resume,h,e,guard] at ok
      contradiction

def advance (s t : Frame) (x : Cursor) (r : Step) : Option Cursor := do
  guard (fields r && x.pos ≤ r.pos && r.pos ≤ t.transfers.length &&
    (r.stamp == 0 || (x.stamp < r.stamp && r.stamp ≤ t.counterWindow.clock)))
  if r.op == "issue" then
    guard (r.seq == r.stamp && !(x.first && inMenu s))
    let hit ← x.hits.head?
    let q ← bindHit t hit r.seq
    return ⟨q :: x.stack,x.hits.tail,r.stamp,r.pos,false⟩
  let stack ← resume s t x r
  return ⟨stack,x.hits,if r.stamp == 0 then x.stamp else r.stamp,r.pos,false⟩

def issued (t : Frame) := (t.pilot.applied?.getD []).filter fun h =>
  t.people[h.target]?.any fun p => (forOwner p.general).isSome

def accepts (s t : Frame) (c : Command) : Bool :=
  let p := s.counterWindow
  let w := t.counterWindow
  shape s && shape t && p.clock ≤ w.clock &&
  if !active t then p.pending.isEmpty
  else
    (!inMenu s || (c.kind == 0 && c.actor == s.actor &&
      w.steps.head?.any fun r => p.menu[c.choice]? == some r.value)) &&
    (w.steps.foldlM (advance s t) ⟨p.pending,issued t,p.clock,0,true⟩).any fun x =>
      x.hits.isEmpty && (t.result != 0 || x.stack == w.pending)
def weight (x : Cursor) := x.stack.length + x.hits.length

theorem replace_bounded (q : Ticket) (qs : List Ticket) (stage : String) :
    (replace q qs stage).length ≤ qs.length + 1 := by
  unfold replace
  split <;> simp

theorem resume_bounded {s t : Frame} {x : Cursor} {r : Step} {qs : List Ticket}
    (ok : resume s t x r = some qs) : qs.length ≤ x.stack.length := by
  obtain ⟨q,hq,hs⟩ := only_top ok
  have len : x.stack.length = x.stack.tail.length + 1 := by
    cases he : x.stack <;> simp_all
  simp [resume,hq,hs,guard] at ok
  cases eq : lookup q.program with
  | none => simp [eq] at ok
  | some a =>
    cases ans : answering s t q r a <;> cases auto : automatic s t q r a <;>
      cases active : ballot q <;> cases first : x.first <;>
      simp [eq,ans,auto,active,first] at ok <;> subst qs <;>
      rw [len] <;> exact replace_bounded _ _ _

theorem step_bounded {s t : Frame} {x y : Cursor} {r : Step}
    (ok : advance s t x r = some y) : weight y ≤ weight x := by
  unfold advance at ok
  simp only [guard] at ok
  split at ok
  · by_cases issue : r.op == "issue"
    · simp [issue,guard] at ok
      split at ok
      · cases he : x.hits with
        | nil => simp [he] at ok
        | cons h hs =>
          cases eq : bindHit t h r.seq <;> simp [he,eq] at ok
          subst y
          simp [weight,he,Nat.add_right_comm,Nat.add_assoc]
      · contradiction
    · cases h : resume s t x r with
      | none => simp [issue,h] at ok
      | some qs =>
        simp [issue,h] at ok
        subst y
        exact Nat.add_le_add_right (resume_bounded h) _
  · contradiction

theorem ledger_bounded (s t : Frame) (xs : List Step) {x y : Cursor}
    (ok : xs.foldlM (advance s t) x = some y) : weight y ≤ weight x := by
  induction xs generalizing x with
  | nil => simp at ok; subst y; exact Nat.le_refl _
  | cons r rs ih =>
    cases h : advance s t x r with
    | none => simp [List.foldlM,h] at ok
    | some z =>
      simp [List.foldlM,h] at ok
      exact Nat.le_trans (ih ok) (step_bounded h)

end OpenSha.Counter

namespace OpenSha.Counter
/-- A committed decision cannot manufacture a reaction by replaying an old
reply. Every additional live ticket needs a fresh debit at the watched seat. -/
theorem pending_bounded {s t : Frame} {c : Command} (ok : accepts s t c) :
    t.counterWindow.pending.length ≤ s.counterWindow.pending.length + (issued t).length := by
  cases watch : active t with
  | false =>
    have ht : shape t := by
      simp only [accepts,Bool.and_eq_true] at ok
      exact ok.1.1.2
    have empty : t.counterWindow = CounterWindow.empty := by simpa [shape,watch] using ht
    simp [empty,CounterWindow.empty]
  | true =>
    cases trace : t.counterWindow.steps.foldlM (advance s t)
        ⟨s.counterWindow.pending,issued t,s.counterWindow.clock,0,true⟩ with
    | none => simp [accepts,watch,trace] at ok
    | some y =>
      have ht : shape t := by
        simp only [accepts,Bool.and_eq_true] at ok
        exact ok.1.1.2
      by_cases done : t.result = 0
      · have hend : y.stack = t.counterWindow.pending := by
          simp [accepts,watch,trace,done] at ok
          exact ok.2.2.2
        have bound := ledger_bounded _ _ _ trace
        rw [← hend]
        exact Nat.le_trans (Nat.le_add_right _ _) bound
      · simp [shape,watch,done] at ht
        have empty := ht.1.1.1.2
        simp [empty]
end OpenSha.Counter
