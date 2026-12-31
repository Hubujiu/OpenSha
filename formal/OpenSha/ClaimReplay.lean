import OpenSha.DamageLedger
import OpenSha.Impact

namespace OpenSha.Claim

def ledger (s : Frame) : ClaimLedger := s.pilot.claimLedger?.getD ⟨[],[],[],[],none,none⟩
def menu (s : Frame) := (ledger s).window
def balance (s : Frame) (owner : Nat) : ClaimBalance :=
  ((ledger s).seats.find? (·.owner == owner)).getD ⟨owner,none,0⟩
def hand (i : Nat) := 3+4*i
def cards (s : Frame) (i : Nat) := (s.people[i]?.map Person.hand).getD []
def suitOf (id : Nat) := (Deck.card id).suit
def suits (s : Frame) (i : Nat) := (cards s i).map suitOf
def live (s : Frame) := s.people.zipIdx.filterMap fun (p,i) => if p.life == 0 then some i else none
def targets (s : Frame) (i : Nat) := (live s).filter fun k => k != i && !(cards s k).isEmpty
def factions (s : Frame) := s.people.map fun p => ((Roster.lookup p.general).map (·.faction)).getD ""
def owners (s : Frame) := s.people.zipIdx.filterMap fun (p,i) => if registered p.general then some i else none
def seatOK (s : Frame) (r : ClaimBalance) :=
  (s.people[r.owner]?).any fun p =>
    r.meter.all (fun n => (forOwner p.general "reclaim").any (fun a => n ≤ a.cap)) &&
    r.round ≤ s.round && (r.round == 0 || (forOwner p.general "redirect").isSome)
def coherent (w : ClaimWindow) :=
  (w.stage == "reclaim" || w.cards.isEmpty && w.ticket.isNone) &&
  (w.stage == "suit" || w.target.isNone) &&
  (w.stage == "suit" || w.stage == "inspect" || w.paid.isEmpty) &&
  (w.stage == "redirect" || w.hit.isNone)

def validWindow (s : Frame) (w : ClaimWindow) (a : Program) (p : Person) :=
  let h := w.owner
  let b := balance s h
  let n := b.meter.getD 0
  let matchesMenu := fun (xs : List Nat) (extra : Nat) => w.choices == xs && s.count == xs.length+extra
  p.general == a.version && Intent.has s h p a.key && p.life == 0 && !w.choices.isEmpty &&
    s.actor == h && s.prompt == 2 && s.pilot.tag == "claim-" ++ w.stage && coherent w &&
    (w.stage == "initial" || b.meter.isSome || (forOwner p.general "reclaim").isNone) &&
    if a.kind == "reclaim" then
      if w.stage == "initial" then s.turn == 1 && s.phase == 0 && b.meter.isNone && matchesMenu (opening a) 0
      else if w.stage == "debit" then (debit a n).isSome && matchesMenu [0] 1
      else w.stage == "reclaim" && (ledger s).pending.any fun t =>
        t.owner == h && w.ticket == some t.id && w.cards == recover t.cards s.resolving &&
          matchesMenu (draws n w.cards.length) 1
    else if a.kind == "redirect" then
      let seats := delegates a h (live s) (factions s)
      w.stage == "redirect" && p.role == 0 && available b.round s.round &&
        (w.hit.any fun hit => hit.target == h && hit.amount > 0 && hit.source.all (· < s.people.length) &&
          s.pilot.interruptions.any (fun r => r.route == "redirect" && r.index == 0 &&
            r.target == hit.target && r.source == hit.source && r.amount == hit.amount)) &&
        !seats.isEmpty && matchesMenu (seats.map Nat.succ ++ [0]) 0
    else s.owner == h && s.phase == 3 && b.meter.isSome &&
      if w.stage == "credit" then (credit a n).isSome &&
        ((forOwner p.general "reclaim").any (fun m => Intent.has s h p m.key)) && matchesMenu [0] 1
      else if w.stage == "pay" then !(targets s h).isEmpty && matchesMenu (masks a n (suits s h)) 1
      else !w.paid.isEmpty && decide w.paid.Nodup && w.paid.all (· < 162) &&
        if w.stage == "inspect" then matchesMenu (targets s h) 0
        else w.stage == "suit" && w.target.any fun i =>
          (targets s h).contains i && matchesMenu (present (suits s i)) 0

def valid (s : Frame) :=
  let l := ledger s
  (l.seats.map ClaimBalance.owner) == owners s &&
    s.pilot.claimLedger?.isSome == !l.seats.isEmpty && l.seats.all (seatOK s) &&
    match l.window with
    | none => !s.pilot.tag.startsWith "claim-"
    | some w => (lookup w.id).any fun a => s.people[w.owner]?.any (validWindow s w a)

def update (s : Frame) (c : Command) (owner : Nat) :=
  let b := balance s owner
  let n := b.meter.getD 0
  match menu s with
  | none => b
  | some w =>
    if w.owner != owner then b else
    match lookup w.id,w.choices[c.choice]? with
    | some a,some choice =>
      if w.stage == "initial" then {b with meter := some choice}
      else if w.stage == "debit" then {b with meter := debit a n}
      else if w.stage == "credit" then {b with meter := credit a n}
      else if w.stage == "redirect" then {b with round := lock b.round s.round choice}
      else b
    | _,_ => b

def balances (s t : Frame) (c : Command) :=
  (owners s).all (owners t).contains &&
  decide ((ledger t).seats = (owners t).map (update s c))

/-- Direct attacks paid by the issuer, with no earlier processing cards.
    A later cardless injury must not inherit unrelated processing cards. -/
def direct (s t : Frame) (c : Command) (d : TurnHit) :=
  let name := if c.name.isEmpty then Deck.face (c.costs.headD 162) else c.name
  c.kind == 2 && s.prompt == 3 && s.resolving.isEmpty && d.source == some c.actor &&
    c.targets.head? == some d.target && !c.costs.isEmpty && c.costs.all t.resolving.contains &&
    ["杀","雷杀","火杀","决斗"].contains name

def issueOK (s t : Frame) (c : Command) :=
  let taken := (DamageLedger.debits t).filter fun r =>
    (t.people[r.target]?).any fun p => (forOwner p.general "reclaim").isSome
  let active := s.resolving ++ (t.transfers.filter (·.dst == 2)).map (·.id)
  let created := (ledger t).created
  taken.length == created.length && (taken.zip created).all (fun (d,r) => issued t.revision active d r) &&
    (match taken, created with
    | d::_, r::_ => !direct s t c d || c.costs == r.cards
    | _,_ => true)

def canSpend (s t : Frame) (c : Command) (ticket : DamageTicket) (reason : String) :=
  let h := ticket.owner
  if reason == "accept" || reason == "decline" then
    (menu s).any fun w => w.stage == "reclaim" && w.owner == h &&
      w.ticket == some ticket.id && (reason == "accept") == w.choices[c.choice]?.isSome
  else if reason == "dead" then t.people[h]?.any (·.life != 0)
  else if reason == "suppressed" then s.pilot.silenced.contains h || t.pilot.silenced.contains h
  else reason == "empty" && (balance s h).meter == some 0 && !(ticket.cards.any t.resolving.contains)

def consume (s t : Frame) (c : Command) (pending : List DamageTicket) :
    List TicketUse → Option (List DamageTicket)
  | [] => some pending
  | r::rs => do
    let ticket ← pending.find? (atKey r.owner r.id)
    guard (canSpend s t c ticket r.reason)
    consume s t c (spend pending r.owner r.id) rs

def tickets (s t : Frame) (c : Command) :=
  let z := ledger t
  let pending := (ledger s).pending ++ z.created
  issueOK s t c && decide (pending.map fun r => (r.owner,r.id)).Nodup &&
    decide (consume s t c pending z.consumed = some z.pending) &&
    (menu s).any (·.stage == "reclaim") ==
      z.consumed.any (fun r => r.reason == "accept" || r.reason == "decline")

def paid (t : Frame) (ids : List Nat) (src dst : Nat) :=
  (t.transfers.take ids.length).map (·.id) == ids &&
  (t.transfers.take ids.length).all fun m => m.src == src && m.dst == dst && !m.bottom

def debitAmount (s : Frame) (target proposed actual : Nat) :=
  s.people[target]?.any fun p =>
    let n := min 255 proposed - p.status.shield
    s.book.any (·.point == "@damage") ||
    (n > 0 && (actual == n || p.equipment.any fun id =>
      (Deck.face id == "藤甲" && actual == n+1) || (Deck.face id == "白银狮子" && actual == 1)))

def recovered (t : Frame) (w : ClaimWindow) :=
  paid t w.cards 2 (hand w.owner) &&
    !(t.transfers[w.cards.length]?.any (fun m => m.src == 2 && m.dst == hand w.owner))

def checkedCue (s t : Frame) (w : ClaimWindow) (a : Program) (choice : Nat) : Option String := do
  let h := w.owner
  let hits := DamageLedger.debits t
  if a.kind == "reclaim" then
    if w.stage == "initial" then return if choice == 0 then "" else a.cues[0]?.getD ""
    if w.stage == "debit" then return ← a.cues[2]?
    guard (recovered t w)
    let drawn := (t.transfers.filter fun m => m.src == 0 && m.dst == hand h).length
    guard (choice == 0 || drawn == min choice (s.draw.length+s.discard.length))
    return ← a.cues[1]?
  if a.kind == "redirect" then
    let hit := redirect (← w.hit) choice
    guard (hits.head?.any (fun r => r.target == hit.target && r.source == hit.source &&
      debitAmount s hit.target hit.amount r.amount) ||
      t.intervened hit.source hit.target hit.amount)
    return if choice == 0 then "" else a.cues[0]?.getD ""
  if w.stage == "pay" then
    let ids := group (cards s h) suitOf (bits choice)
    let q ← menu t
    guard (paid t ids (hand h) 1 && q.id == a.id && q.stage == "inspect" && q.paid == ids)
    return ← a.cues[0]?
  if w.stage == "inspect" then
    let q ← menu t
    guard (t.transfers.isEmpty && q.id == a.id && q.stage == "suit" && q.target == some choice && q.paid == w.paid)
    return ""
  if w.stage == "suit" then
    let i ← w.target
    let ids := group (cards s i) suitOf [choice]
    let hit := comparison a w.paid.length ids.length > 0
    guard (paid t ids (hand i) 1)
    guard ((hits.any (fun r => r.source == some h && r.target == i && r.amount == a.damage) ||
      t.intervened (some h) i a.damage) == decide hit)
    return if hit then a.cues[1]?.getD "" else ""
  guard (w.stage == "credit")
  return ← a.cues[2]?

def expected (s t : Frame) (c : Command) : Option (Option ClaimReceipt) := do
  let some w := menu s | return none
  let some choice := w.choices[c.choice]? | return none
  let a ← lookup w.id
  let cue ← checkedCue s t w a choice
  return some ⟨a.id,w.owner,w.stage,choice,cue⟩

def nextWindow (s t : Frame) (c : Command) : Bool := Id.run do
  let next := menu t
  let stage := (next.map ClaimWindow.stage).getD ""
  let before := menu s
  let linked := before.any fun w => next.any fun v =>
    w.owner == v.owner && w.id == v.id && s.turn == t.turn && w.choices[c.choice]?.isSome
  if stage == "inspect" then return linked && before.any (·.stage == "pay")
  if stage == "suit" then return linked && before.any (·.stage == "inspect")
  if stage == "debit" then return linked && before.any (·.stage == "reclaim")
  if before.any (fun w => w.stage == "reclaim" && w.choices[c.choice]?.isSome &&
    (lookup w.id).any (fun a => a.kind == "reclaim" && (balance s w.owner).meter.any (fun n =>
      (debit a n).isSome))) then return false
  if stage == "credit" then return s.owner == t.owner && s.turn == t.turn && s.phase == 3 &&
    (s.prompt == 2 || s.prompt == 5) && before.all fun w =>
      ["suit","redirect","reclaim","debit"].contains w.stage
  if stage == "pay" then return t.turn > s.turn || s.phase < 3 ||
    (s.phase == 3 && s.prompt == 2 && before.isNone && s.owner == t.owner)
  return true

/-- Reconstruct the suspended credit from the earlier suit choice. The
    runtime observes the stack. The replay deliberately has no such field. -/
def opens (s : Frame) := (menu s).any (·.stage == "suit")
def grants (t : Frame) := (menu t).any (·.stage == "credit")
def activeId (pending : Nat) (s : Frame) :=
  if opens s then ((menu s).map ClaimWindow.id).getD 0 else pending
def activePhase (s t : Frame) :=
  t.turn == s.turn && t.owner == s.owner && t.phase == 3 && t.result == 0

def due (id : Nat) (t : Frame) :=
  t.people[t.owner]?.any fun p => (lookup id).any fun a =>
    a.kind == "contrast" && (forOwner p.general "reclaim").any fun m =>
      (balance t t.owner).meter.any fun n =>
        p.life == 0 && Intent.has t t.owner p m.key && Intent.has t t.owner p a.key && (credit a n).isSome

def creditStep (pending : Nat) (s t : Frame) : Option Nat :=
  let id := activeId pending s
  if opens s && pending != 0 then none
  else if grants t then
    if activePhase s t && id != 0 && (menu t).any (·.id == id) then some 0 else none
  else if id == 0 || !activePhase s t then some 0
  else if t.prompt == 2 || t.prompt == 5 then some id
  else if due id t then none
  else some 0

def credits (pending : Nat) (s : Frame) : List Entry → Bool
  | [] => true
  | e::es => (creditStep pending s e.next).any fun n => credits n e.next es

def step (s : Frame) (e : Entry) :=
  let t := e.next
  let c := e.action
  valid s && valid t && ((menu s).isNone || c.kind == 0 && c.actor == s.actor && c.choice < s.count) &&
    balances s t c && nextWindow s t c && tickets s t c && decide (expected s t c = some (ledger t).note)

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e::es => step s e && walk e.next es

def check (s : Frame) (es : List Entry) :=
  s.pilot.claimLedger?.isNone && walk s es && credits 0 s es

theorem first_step {s : Frame} {e : Entry} {es : List Entry} (h : walk s (e::es)) :
    step s e ∧ walk e.next es := by simpa [walk] using h
theorem step_receipt {s : Frame} {e : Entry} (h : step s e) :
    expected s e.next e.action = some (ledger e.next).note := by
  exact of_decide_eq_true (Bool.and_eq_true _ _ |>.mp h).2
theorem step_tickets {s : Frame} {e : Entry} (h : step s e) :
    tickets s e.next e.action := by
  exact (Bool.and_eq_true _ _ |>.mp (Bool.and_eq_true _ _ |>.mp h).1).2

theorem step_window {s : Frame} {e : Entry} (h : step s e) :
    nextWindow s e.next e.action := by
  simp only [step,Bool.and_eq_true] at h
  exact h.1.1.2

theorem direct_materials {s t : Frame} {c : Command} {d : TurnHit}
    {ds : List TurnHit} {r : DamageTicket} {rs : List DamageTicket}
    (h : issueOK s t c)
    (first : (DamageLedger.debits t).filter (fun hit =>
      (t.people[hit.target]?).any fun p => (forOwner p.general "reclaim").isSome) = d :: ds)
    (issuedFirst : (ledger t).created = r :: rs) (openCard : direct s t c d) :
    r.cards = c.costs := by
  simp only [issueOK,first,issuedFirst,openCard,Bool.not_true,Bool.false_or,
    Bool.and_eq_true,beq_iff_eq] at h
  exact h.2.symm

theorem complete_recovery {t : Frame} {w : ClaimWindow} (h : recovered t w) :
    (t.transfers.take w.cards.length).map Routing.Move.id = w.cards ∧
    ∀ m, t.transfers[w.cards.length]? = some m → m.src = 2 → m.dst ≠ hand w.owner := by
  simp only [recovered,paid,Bool.and_eq_true,beq_iff_eq,Bool.not_eq_true] at h
  refine ⟨h.1.1,?_⟩
  intro m hm src dst
  simp [hm,src,dst] at h

theorem plain_debit {s : Frame} {target proposed actual : Nat} {p : Person}
    (h : debitAmount s target proposed actual) (atSeat : s.people[target]? = some p)
    (plain : s.book.any (·.point == "@damage") = false)
    (bare : p.equipment = []) :
    actual = min 255 proposed - p.status.shield := by
  simp [debitAmount,atSeat,plain,bare] at h
  exact h.2

theorem credit_origin {pending after : Nat} {s t : Frame}
    (h : creditStep pending s t = some after) (granted : grants t) :
    activePhase s t ∧ activeId pending s ≠ 0 ∧
    (menu t).any (·.id == activeId pending s) ∧ after = 0 := by
  simp only [creditStep,granted,if_true] at h
  split at h
  · contradiction
  split at h
  · rename_i authorized
    simp only [Bool.and_eq_true,bne_iff_ne] at authorized
    exact ⟨authorized.1.1,authorized.1.2,authorized.2,(Option.some.inj h).symm⟩
  · contradiction

def units (n : Nat) := if n = 0 then 0 else 1

theorem credit_budget {pending after : Nat} {s t : Frame}
    (h : creditStep pending s t = some after) :
    (grants t).toNat + units after ≤ (opens s).toNat + units pending := by
  by_cases granted : grants t = true
  · obtain ⟨_,id,_,eq⟩ := credit_origin h granted
    rw [granted,eq]
    cases op : opens s
    · simp [activeId,op] at id
      simp [units,id]
    · simp [units]
  rw [Bool.not_eq_true _ |>.mp granted]
  by_cases created : opens s = true
  · simp [created,units]
    split <;> omega
  by_cases idle : pending = 0
  · simp [creditStep,activeId,created,idle,granted] at h
    simp [h.symm,units]
  simp [units,idle]
  split <;> omega

def comparisons (s : Frame) : List Entry → Nat
  | [] => 0
  | e::es => (opens s).toNat + comparisons e.next es
def offers (es : List Entry) := (es.filter fun e => grants e.next).length

theorem credit_balance {s : Frame} {es : List Entry} {n : Nat} (h : credits n s es) :
    offers es ≤ comparisons s es + units n := by
  induction es generalizing s n with
  | nil => simp [offers]
  | cons e es ih =>
    cases move : creditStep n s e.next with
    | none => simp [credits,move] at h
    | some m =>
      have rest := ih (s := e.next) (n := m) (by simpa [credits,move] using h)
      have stepBound := credit_budget move
      have splitCount : offers (e::es) = (grants e.next).toNat + offers es := by
        cases g : grants e.next <;> simp [offers,g,Nat.add_comm]
      rw [splitCount,comparisons]
      omega

theorem no_unearned_credit {s : Frame} {es : List Entry} (h : check s es) :
    offers es ≤ comparisons s es := by
  have path : credits 0 s es := (Bool.and_eq_true _ _ |>.mp h).2
  simpa [units] using credit_balance path

end OpenSha.Claim
