import OpenSha.ActionReplay
import OpenSha.Impact

namespace OpenSha.Challenge

/-- Private prompts in the payment channel contain no trusted menu
    coordinates. Track the printed program and accepted offsets instead.
    Processing channels carry their historical, separately checked receipts. -/
inductive Pending where
  | offer (a : Plan)
  | first (a : Plan) (peer : Nat)
  | second (a : Plan) (peer card : Nat)
  | resume (a : Plan) (peer : Nat) (outcome : String)
  | reuse (a : Plan) (peer card : Nat) (outcome : String)
  | placing (a : Plan) (aim : DelayAim) (outcome : String)
  | choose (a : Plan) (peer : Nat) (range : List Nat) (amount : Nat)
  deriving Repr

def hasQuota (a : Plan) (s t : Frame) (target : Nat) :=
  s.turn != t.turn || t.flags.contains (mark a target)

def chosenSeats (s : Frame) (i : Nat) :=
  match s.people[i]? with
  | some p => if p.life != 0 then [] else
    recipients i (s.people.zipIdx.map (fun r : Person × Nat =>
      (r.2,r.1.life == 0,Intent.threatensAfter s i r.2 p r.1 [])))
  | none => []

def hit (t : Frame) (source target amount : Nat) :=
  (t.people[target]?).any (fun p => p.changes.head? == some ⟨0,amount⟩) ||
    t.intervened (some source) target amount

def privateStep (s t : Frame) (seat count : Nat) :=
  ActionProgram.unchanged s t && t.actor == seat && t.prompt == 2 && t.count == count

theorem private_hand_stable {s t : Frame} {seat count : Nat}
    (ok : privateStep s t seat count) : t.transfers = [] ∧ t.flags = s.flags := by
  simp only [privateStep,Bool.and_eq_true] at ok
  have h := ActionProgram.private_step_no_payment ok.1.1.1
  exact ⟨h.1,h.2.1⟩

def pairPayment (t : Frame) (owner peer first second : Nat) :=
  t.transfers.take 2 == [⟨first,3+4*owner,1,false⟩,⟨second,3+4*peer,1,false⟩]

theorem first_charge {t : Frame} {owner peer first second : Nat}
    (ok : pairPayment t owner peer first second) :
    t.transfers.head? = some ⟨first,3+4*owner,1,false⟩ := by
  simp [pairPayment] at ok
  have h := congrArg List.head? ok
  cases k : t.transfers <;> simp [k] at h ⊢
  exact h

def debit (s t : Frame) (p : Person) (price : Price) (paid : List Nat) :=
  if price.kind == "hp" then
    paid.isEmpty && (t.people[s.owner]?).any (fun x => x.changes.head? == some ⟨1,price.hp⟩)
  else match paid, t.transfers.head? with
  | [card], some m => m.id == card && m.dst == 1 && m.src == (if p.hand.contains card then 3 else 4) + 4*s.owner
  | _, _ => false

-- After both sealed cards have been paid, the last-hand rule can interrupt
-- before the comparison result is applied. Retain the original rank result.
def lossWindow (s t : Frame) (peer first second : Nat) :=
  t.turn == s.turn && t.owner == s.owner && t.phase == 3 && t.prompt == 2 && t.count == 2 &&
    t.transfers.length == 2 && (t.actor == s.owner || t.actor == peer) &&
    (s.people[t.actor]?).any (fun p => p.hand == [if t.actor == peer then second else first]) &&
    (t.people[t.actor]?).any (fun p => p.life == 0 && p.hand.isEmpty) &&
    t.people.all (fun p => p.changes.isEmpty) && Closing.lossRule t none

-- The payment channel discards both cards directly. The peer may convert
-- its own payment, but only on the ticket issued by the second transfer.
def reuseWindow (s t : Frame) (peer second : Nat) :=
  let w := t.pilot.delayWindow
  t.turn == s.turn && t.owner == s.owner && t.phase == 3 && t.transfers.length == 2 &&
    t.ruleAnswer?.isNone && t.people.all (fun p => p.changes.isEmpty) &&
    Delay.reuseMenu t && Delay.shape t && Delay.sources s t &&
    t.actor == peer && w.card == second+1 && w.waiting == w.issued &&
    w.issued == [⟨w.program,peer,second,w.current,s.turn,1⟩]

theorem reuse_second_charge {s t peer second} (ok : reuseWindow s t peer second) :
    t.actor = peer ∧ t.pilot.delayWindow.card = second+1 ∧
    t.pilot.delayWindow.waiting = [⟨t.pilot.delayWindow.program,peer,second,
      t.pilot.delayWindow.current,s.turn,1⟩] := by
  simp only [reuseWindow,Bool.and_eq_true,beq_iff_eq] at ok
  exact ⟨ok.1.1.1.2,ok.1.1.2,ok.1.2.trans ok.2⟩

def settlePair (s t : Frame) (a : Plan) (peer : Nat) (outcome : String) : Option (Option Pending) := do
  match program a outcome with
  | [op] =>
    guard (op.name == "damage" && op.actor == "target" && op.target == "owner" && hit t peer s.owner op.amount)
    return none
  | [ask,op] =>
    guard (ask.name == "chooseInRange" && ask.actor == "target" && op.name == "damage" &&
      op.actor == "target" && op.target == "chosen")
    let seats := chosenSeats t peer
    if seats.isEmpty then return none
    guard (s.owner == t.owner && t.actor == s.owner && t.prompt == 2 && t.count == seats.length &&
      t.ruleAnswer?.isNone)
    return some (.choose a peer seats op.amount)
  | _ => failure

-- A weapon or cancellation may interrupt the conversion itself. Retain
-- the exact announced target and the pre-payment comparison in that case.
def awaitingPlacement (s : Frame) (aim : DelayAim) :=
  (s.prompt == 2 || (s.prompt == 5 && s.demand > 0)) && s.phase == 3 && s.depth > 0 &&
    s.pilot.delayWindow.aims.contains aim && s.resolving.contains aim.card

def afterReuse (s t : Frame) (a : Plan) (aim : DelayAim) (outcome : String) : Option (Option Pending) := do
  if t.pilot.delayWindow.aims.contains aim then
    guard (s.turn == t.turn && s.owner == t.owner && t.result == 0 && awaitingPlacement t aim)
    return some (.placing a aim outcome)
  guard (t.transfers.any fun m => m.id == aim.card && m.src == 2 &&
    (m.dst == 1 || m.dst == 5+4*aim.target))
  settlePair s t a aim.owner outcome

def step (s : Frame) (e : Entry) (pending : Option Pending) : Option (Option Pending) := do
  let c := e.action
  let t := e.next
  match pending with
  | none =>
    if c.kind != 1 then return none
    let some a := book.find? (fun r => r.key == c.name && r.channel == 0) | return none
    let p ← s.people[s.owner]?
    let offers := Intent.challengeOffers s p a
    guard (!offers.isEmpty && privateStep s t s.owner (offers.length+1))
    return some (.offer a)
  | some (.offer a) =>
    let p ← s.people[s.owner]?
    let offers := Intent.challengeOffers s p a
    guard (s.actor == s.owner && s.prompt == 2 && s.count == offers.length+1 && c.kind == 0)
    if c.choice == offers.length then
      guard (ActionProgram.unchanged s t && t.actor == s.owner && t.prompt == 3)
      return none
    let (price,paid,peer) ← offers[c.choice]?
    if a.settle == "payment" then
      guard (privateStep s t s.owner p.hand.length)
      return some (.first a peer)
    guard (hasQuota a s t peer && debit s t p price paid)
    -- A lethal price opens a rescue window before the pending effect.
    if p.hp > (price.hp : Int) then
      let op ← (program a "paid").head?
      guard (op.name == "damage" && op.actor == "owner" && op.target == "target" && hit t s.owner peer op.amount)
    return none
  | some (.first a peer) =>
    let p ← s.people[s.owner]?
    let q ← s.people[peer]?
    let card ← p.hand[c.choice]?
    guard (s.actor == s.owner && s.prompt == 2 && s.count == p.hand.length && c.kind == 0 &&
      privateStep s t peer q.hand.length)
    return some (.second a peer card)
  | some (.second a peer card) =>
    let p ← s.people[s.owner]?
    let q ← s.people[peer]?
    let second ← q.hand[c.choice]?
    guard (s.actor == peer && s.prompt == 2 && s.count == q.hand.length && c.kind == 0 &&
      sealedCards p.hand q.hand card second && hasQuota a s t peer &&
      pairPayment t s.owner peer card second)
    let outcome := rank (Intent.comparisonRank s s.owner card) (Intent.comparisonRank s peer second)
    if Delay.reuseMenu t then
      guard (reuseWindow s t peer second)
      return some (.reuse a peer second outcome)
    if lossWindow s t peer card second then return some (.resume a peer outcome)
    settlePair s t a peer outcome
  | some (.resume a peer outcome) =>
    let key ← s.ruleAnswer?
    guard (c.kind == 0 && c.actor == key.owner && c.choice < 2 &&
      t.journal.head? == some (.step (.answer key (c.choice == 0))) &&
      s.flags.contains (mark a peer) && hasQuota a s t peer)
    settlePair s t a peer outcome
  | some (.reuse a peer card outcome) =>
    guard (s.actor == peer && c.actor == peer && Delay.reuseMenu s &&
      s.pilot.delayWindow.card == card+1 && Delay.accepts s t c &&
      s.flags.contains (mark a peer) && hasQuota a s t peer)
    if Delay.selected s c then return ← afterReuse s t a (Delay.aim s c) outcome
    guard (c.choice == s.pilot.delayWindow.menu.length)
    settlePair s t a peer outcome
  | some (.placing a aim outcome) =>
    guard (awaitingPlacement s aim && Delay.accepts s t c &&
      s.flags.contains (mark a aim.owner) && hasQuota a s t aim.owner)
    afterReuse s t a aim outcome
  | some (.choose a peer seats amount) =>
    let target ← seats[c.choice]?
    guard (s.owner == s.actor && s.prompt == 2 && s.count == seats.length && c.kind == 0 &&
      seats == chosenSeats s peer && s.flags.contains (mark a peer) && hit t peer target amount)
    return none

def walk (s : Frame) (p : Option Pending) : List Entry → Bool
  | [] => p.isNone || (s.result == 0 && match p with
      | some (.placing _ aim _) => awaitingPlacement s aim
      | _ => s.prompt == 2)
  | e::es =>
    match step s e p with
    | none => false
    | some next => walk e.next next es

theorem completed_no_choice {s : Frame} {p : Option Pending}
    (endGame : s.result ≠ 0) (ok : walk s p []) : p = none := by
  simp [walk,endGame] at ok
  exact ok

theorem held_placement {s a aim outcome} (ok : walk s (some (.placing a aim outcome)) []) :
    aim ∈ s.pilot.delayWindow.aims ∧ aim.card ∈ s.resolving := by
  simp [walk,awaitingPlacement] at ok
  exact ⟨ok.2.1.2,ok.2.2⟩

end OpenSha.Challenge
