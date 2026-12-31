import OpenSha.ActionReplay
import OpenSha.Impact
import OpenSha.JudgmentReplay

namespace OpenSha.Intercept

/-- The public interruption gives the initial source and recipient. During
    collection reconstruct the private menu from zones and accepted indices.
    No selected cards from the host cursor are trusted. -/
structure Selection where
  hit : Hit
  weapon : Nat
  price : Nat
  paid : List Charge
  refused : List Charge
  chosen : List Nat := []

structure Trial where
  hit : Hit
  test : String
  amount : Nat
  card : Nat

inductive Pending where
  | selecting (q : Selection)
  | judging (j : Trial)

def discardable (s : Frame) (seat id : Nat) : Bool :=
  if s.book.any (·.point == "@canDiscard") then
    let n := Deck.face id
    let e := Ruleset.Signal.mk "@canDiscard" seat (some seat) n (Intent.family n) 1 none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,1⟩ 1 = 1)
  else true

def handPool (s : Frame) (q : Selection) :=
  (s.people[q.hit.target]?.map fun p => p.hand.filter (discardable s q.hit.target)).getD []

def available (s : Frame) (q : Selection) :=
  let hand := handPool s q
  if hand.length < q.price then [] else hand.filter (!q.chosen.contains ·)

def menu (s : Frame) (q : Selection) :=
  s.prompt == 2 && s.actor == q.hit.target && q.chosen.length <= q.price &&
    bill q.chosen.length (handPool s q) q.chosen &&
    s.count == (if q.chosen.length == q.price then 2 else (available s q).length + 1)

def advance (s t : Frame) (q : Selection) := ActionProgram.unchanged s t && menu t q

theorem private_choice_no_charge {s t q} (ok : advance s t q) :
    t.transfers = [] ∧ t.flags = s.flags := by
  simp only [advance,Bool.and_eq_true] at ok
  have h := ActionProgram.private_step_no_payment ok.1
  exact ⟨h.1,h.2.1⟩

/-- The generic health kernel checks debits and shields. A proposal may also
    suspend at a later stage. The historical interruption has no fire or
    armour-bypass bit, so the two armour reductions are checked as bounds. -/
def delivered (s t : Frame) (h : Hit) : Bool :=
  t.intervened (some h.source) h.target h.damage ||
  s.people[h.target]?.any fun before => t.people[h.target]?.any fun after =>
    let shield := min h.damage before.status.shield
    let n := h.damage - shield
    (shield == 0 || after.edits.contains ⟨3,shield⟩) && n > 0 &&
    after.changes.head?.any fun d =>
      d.kind == 0 && (d.amount == n ||
        (d.amount == 1 && before.equipment.any (fun id => Deck.face id == "白银狮子")) ||
        (d.amount == n+1 && before.equipment.any (fun id => Deck.face id == "藤甲")))

def settle (s t : Frame) (q : Selection) (accept : Bool) : Bool :=
  let h := q.hit
  let ops := charges q.paid q.refused (if accept then some q.chosen else none)
  let moves : List Routing.Move := ops.flatMap fun op => match op with
    | .discard => q.chosen.map fun id => ⟨id,3+4*h.target,1,false⟩
    | .weapon => [⟨q.weapon,4+4*h.source,1,false⟩]
    | .add _ => []
  let proposal := ops.foldl (fun hit op => match op with
    | .add n => adjust hit n
    | _ => hit) h
  (!accept || bill q.price (handPool s q) q.chosen) &&
    t.transfers.take moves.length == moves && delivered s t proposal

def finish (s t : Frame) (j : Trial) : Option (Option Pending) := do
  if t.resolving.contains j.card then
    guard (t.prompt == 2 && t.count == (Judgment.retrials t).length + 1 && !(Judgment.retrials t).isEmpty)
    return some (.judging j)
  let suit := ["♠","♥","♣","♦"][(Deck.card j.card).suit]?
  if verdict j.test suit then
    let p ← t.people[j.hit.target]?
    guard (p.changes.head? == some ⟨3,j.amount⟩)
  else guard (delivered s t j.hit)
  return none

def retrial (s t : Frame) (c : Command) (j : Trial) : Option (Option Pending) := do
  let ids := Judgment.retrials s
  guard (s.prompt == 2 && s.count == ids.length+1 && c.kind == 0 && s.resolving.contains j.card)
  if c.choice == ids.length then return ← finish s t j
  let id := (← ids[c.choice]?) - 1
  let p ← s.people[s.actor]?
  let obtain := ((Judgment.replacement s p id).map (·.value) |>.getD "obtain") == "obtain"
  let dst := if obtain then 3+4*s.actor else 1
  let src := (if p.hand.contains id then 3 else 4)+4*s.actor
  guard (t.transfers.take 2 == [⟨j.card,2,dst,false⟩,⟨id,src,2,false⟩])
  finish s t {j with card := id}

def start (s t : Frame) (c : Command) (r : Interruption) : Option (Option Pending) := do
  let source ← r.source
  let p ← s.people[source]?
  let target ← s.people[r.target]?
  let a ← book.find? fun row => row.general == p.general && timing row.body == r.route
  let h : Hit := ⟨source,r.target,r.amount⟩
  guard (s.actor == source && source != r.target && r.amount > 0 && r.index == 0 &&
    s.prompt == 2 && s.count == 2 && c.kind == 0 && c.choice < 2 &&
    p.life == 0 && target.life == 0 && Intent.has s source p a.key)
  match a.body with
  | .enhance _ price paid refused =>
    let weapon ← p.equipment.find? (fun i => Deck.gear i == "weapon")
    let cost := price.getD (Deck.weapon (Deck.face weapon))
    guard (cost > 0)
    if c.choice == 1 then
      guard (delivered s t h)
      return none
    let q : Selection := ⟨h,weapon,cost,paid,refused,[]⟩
    guard (advance s t q)
    return some (.selecting q)
  | .replace gs test amount =>
    guard ((!gs.contains "adjacent" || Intent.distance s source h.target p target [] == 1) &&
      (!gs.contains "supply" || !s.draw.isEmpty || !s.discard.isEmpty))
    if c.choice == 1 then
      guard (delivered s t h)
      return none
    let m ← t.transfers.find? (fun m => !(m.src == 1 && m.dst == 0))
    guard (m.src == 0 && m.dst == 2)
    finish s t ⟨h,test,amount,m.id⟩
  | _ => failure

def step (s : Frame) (e : Entry) (pending : Option Pending) : Option (Option Pending) := do
  let c := e.action
  let t := e.next
  match pending with
  | none =>
    let some r := s.pilot.interruptions.find? (fun r => ["enhance","replace"].contains r.route) | return none
    start s t c r
  | some (.judging j) => retrial s t c j
  | some (.selecting q) =>
    guard (menu s q && c.kind == 0 && c.choice < s.count)
    if c.choice+1 == s.count || q.chosen.length == q.price then
      guard (settle s t q (c.choice+1 != s.count))
      return none
    let id ← (available s q)[c.choice]?
    let next := {q with chosen := q.chosen ++ [id]}
    guard (advance s t next)
    return some (.selecting next)

def walk (s : Frame) (p : Option Pending) : List Entry → Bool
  | [] => p.isNone || (s.result == 0 && s.prompt == 2)
  | e::es =>
    match step s e p with
    | none => false
    | some next => walk e.next next es

theorem completed_no_choice {s : Frame} {p : Option Pending}
    (endGame : s.result ≠ 0) (ok : walk s p []) : p = none := by
  simp [walk,endGame] at ok
  exact ok

end OpenSha.Intercept
