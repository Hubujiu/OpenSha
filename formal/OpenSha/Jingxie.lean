import OpenSha.Intent
namespace OpenSha.Jingxie

-- Real projected transition, not the earlier abstract host contract.
-- Version 1 upgrades only the two physical crossbow copies; version 2
-- additionally permits the exact shield ID, v3 adds the two Bagua IDs.
-- Mode is immutable in replay.
def activation (c : Command) := c.kind == 1 && c.name == "msgs-2457-classic/sk-2458"
def quiet (s t : Frame) := t.jingxie.shieldEnabled == s.jingxie.shieldEnabled && t.jingxie.baguaEnabled == s.jingxie.baguaEnabled && t.jingxie.lionEnabled == s.jingxie.lionEnabled && t.jingxie.vineEnabled == s.jingxie.vineEnabled && t.jingxie.rescueEnabled == s.jingxie.rescueEnabled && t.turn == s.turn && t.phase == 3 && t.owner == s.owner && t.actor == s.actor &&
  t.result == s.result && t.transfers.isEmpty && t.ticks.isEmpty && t.usage == s.usage && t.flags == s.flags &&
  t.draw == s.draw && t.discard == s.discard && t.people == s.people.map (fun p => {p with changes := [], edits := []})

def opened (s t : Frame) := s.prompt == 3 && s.jingxie.offer.isEmpty && !s.jingxieChoices.isEmpty && quiet s t &&
  t.prompt == 2 && t.count == s.jingxieChoices.length+1 && t.jingxie.offer == s.jingxieChoices && t.jingxie.issued == s.jingxie.issued

def addIssue : List JingxieIssue → JingxieIssue → List JingxieIssue
  | [], e => [e]
  | p :: ps, e => if e.card < p.card then e :: p :: ps else p :: addIssue ps e

def answered (s t : Frame) (c : Command) := c.kind == 0 && c.choice <= s.jingxie.offer.length && quiet s t &&
  t.prompt == 3 && t.jingxie.offer.isEmpty &&
  if c.choice == s.jingxie.offer.length then t.jingxie.issued == s.jingxie.issued
  else match s.jingxie.offer[c.choice]? with
    | some id => t.jingxie.issued == addIssue s.jingxie.issued ⟨id,s.actor,t.revision⟩
    | none => false

def equipmentLedger (x : JingxieState) : JingxieState := {x with rescueOffer := []}

private def ledgerCheck (s t : Frame) (c : Command) := s.jingxieValid && t.jingxieValid &&
  if activation c then opened s t
  else if !s.jingxie.offer.isEmpty then answered s t c else equipmentLedger s.jingxie == equipmentLedger t.jingxie

/-- Entry prohibition is checked independently of the generic Iron Chain
receipt parser. Same-action armor movement is intentionally not inferred
from unordered edits; the live reducer owns that boundary. -/
def stableVine (s t : Frame) (p q : Person) : Bool :=
  s.jingxie.vineEnabled && (s.jingxie.issued.any fun e =>
    (e.card == 151 || e.card == 152) && p.equipment.contains e.card &&
    q.equipment.contains e.card && !(t.transfers.any fun m => m.id == e.card))

def vineSafeEdits : Bool → List Status.Change → Bool
  | _, [] => true
  | linked, m :: ms =>
    if m.kind == 0 then linked && vineSafeEdits false ms
    else if m.kind == 1 then vineSafeEdits false ms else vineSafeEdits linked ms

def vineEntryCheck (s t : Frame) : Bool :=
  (s.people.zip t.people).all fun pair =>
    !(stableVine s t pair.1 pair.2) || vineSafeEdits pair.1.status.linked pair.2.edits

/-- Exact physical payment precedes the recast draw. Transfers are the
actual private ledger, not a claimed event or visual label. -/
def recastCost (id src : Nat) (m : Routing.Move) : Bool :=
  m.id == id && m.src == src && m.dst == 1
def recastDraw (seat : Nat) (m : Routing.Move) : Bool :=
  m.src == 0 && m.dst == 3+4*seat
def afterPay (id src : Nat) : List Routing.Move → Option (List Routing.Move)
  | [] => none
  | m :: ms => if recastCost id src m then some ms else afterPay id src ms

def recastHealth (p q : Person) : Bool :=
  p.life == 1 && p.hp <= 0 && q.life == 0 && q.hp == 1 && q.cap == p.cap &&
  q.changes.all (fun d => d.kind == 2) &&
  p.hp + (Int.ofNat ((q.changes.map (·.amount)).sum)) == 1

theorem recast_to_one {p q : Person} (ok : recastHealth p q = true) :
    p.life = 1 ∧ q.life = 0 ∧ q.hp = 1 := by
  simp [recastHealth,Bool.and_eq_true,beq_iff_eq,and_assoc] at ok
  exact ⟨ok.1,ok.2.2.1,ok.2.2.2.1⟩

def recastPaid (s t : Frame) (id : Nat) : Bool :=
  match s.people[s.actor]?, t.people[s.actor]? with
  | some p, some q =>
    let hand := 3+4*s.actor
    let src := if p.hand.contains id then hand else hand+1
    let n := if id == 153 && src != hand && s.jingxie.issued.any (fun e => e.card == 153) then 3 else 1
    recastHealth p q && Frame.recastArmors.contains id &&
    (p.hand.contains id || p.equipment.contains id) &&
    (t.transfers.filter (recastCost id src)).length == 1 &&
    (t.transfers.filter (recastDraw s.actor)).length == n &&
    (match afterPay id src t.transfers with
     | some rest => (rest.filter (recastDraw s.actor)).length == n
     | none => false)
  | _, _ => false

def rescueCancelled (s t : Frame) : Bool :=
  match s.people[s.actor]?, t.people[s.actor]? with
  | some p, some q =>
    let hand := 3+4*s.actor
    p.life == 1 && q.life != 0 && !(t.transfers.any (recastDraw s.actor)) &&
    if q.life == 2 then !(q.changes.any (fun e => e.kind == 2))
    else q.life == 1 && q.hp == p.hp && q.changes.isEmpty &&
      !(t.transfers.any fun m => (m.src == hand || m.src == hand+1) &&
        m.dst == 1 && Frame.recastArmors.contains m.id)
  | _, _ => false

def rescueCheck (s t : Frame) (c : Command) : Bool :=
  s.jingxie.rescueEnabled == t.jingxie.rescueEnabled &&
  if !s.jingxie.rescueEnabled then s.jingxie.rescueOffer.isEmpty && t.jingxie.rescueOffer.isEmpty
  else if s.jingxie.rescueOffer.isEmpty then
    t.jingxie.rescueOffer.isEmpty ||
      ((s.people[t.actor]?).any fun p => p.life == 0) && ((t.people[t.actor]?).any fun p => p.life == 1)
  else t.jingxie.rescueOffer.isEmpty && c.kind == 0 && c.actor == s.actor &&
    if c.choice == s.jingxie.rescueOffer.length then rescueCancelled s t
    else match s.jingxie.rescueOffer[c.choice]? with
      | some id => recastPaid s t id
      | none => false

def check (s t : Frame) (c : Command) : Bool :=
  ledgerCheck s t c && (vineEntryCheck s t && rescueCheck s t c)

theorem vine_no_new_link (id : Nat) (rest : List Status.Change) :
    vineSafeEdits false (⟨0,id⟩ :: rest) = false := by simp [vineSafeEdits]

theorem vine_existing_unlink (id : Nat) (rest : List Status.Change) :
    vineSafeEdits true (⟨0,id⟩ :: rest) = vineSafeEdits false rest := by simp [vineSafeEdits]

theorem stable_vine_receipts {s t : Frame} {c : Command} {p q : Person}
    (ok : check s t c = true) (member : (p,q) ∈ s.people.zip t.people)
    (wear : stableVine s t p q = true) :
    vineSafeEdits p.status.linked q.edits = true := by
  have all : vineEntryCheck s t = true := by
    simp only [check, Bool.and_eq_true] at ok
    exact ok.2.1
  change (s.people.zip t.people).all (fun pair =>
    !(stableVine s t pair.1 pair.2) || vineSafeEdits pair.1.status.linked pair.2.edits) = true at all
  have each := List.all_eq_true.mp all (p,q) member
  change (!(stableVine s t p q) || vineSafeEdits p.status.linked q.edits) = true at each
  simpa [wear] using each

theorem ordinary_gear {s t : Frame} {c : Command} (ok : check s t c = true) (other : activation c = false)
    (empty : s.jingxie.offer = []) : equipmentLedger t.jingxie = equipmentLedger s.jingxie := by
  have ledger : ledgerCheck s t c = true := by
    simp only [check, Bool.and_eq_true] at ok
    exact ok.1
  simp [ledgerCheck,other,empty,Bool.and_eq_true,beq_iff_eq,and_assoc] at ledger
  exact ledger.2.2.symm

theorem equipmentLedger_eq (x : JingxieState) (h : x.rescueOffer = []) : equipmentLedger x = x := by
  cases x
  simp_all [equipmentLedger]

private theorem rescueState_of {s : Frame} (h : s.jingxieValid = true) : s.rescueStateValid = true := by
  cases e : s.rescueStateValid <;> simp [Frame.jingxieValid,e] at h ⊢

/-- The previous exact-frame theorem remains valid on every pre-rescue mode. -/
theorem ordinary {s t : Frame} {c : Command} (ok : check s t c = true)
    (other : activation c = false) (empty : s.jingxie.offer = [])
    (legacy : s.jingxie.rescueEnabled = false) : t.jingxie = s.jingxie := by
  have g := ordinary_gear ok other empty
  have mode : t.jingxie.rescueEnabled = false := by
    simpa [equipmentLedger,legacy] using congrArg JingxieState.rescueEnabled g
  have ledger : ledgerCheck s t c = true := by
    simp only [check,Bool.and_eq_true] at ok
    exact ok.1
  unfold ledgerCheck at ledger
  simp only [Bool.and_eq_true,and_assoc] at ledger
  have es : s.jingxie.rescueOffer = [] := by
    simpa [Frame.rescueStateValid,legacy,List.isEmpty_iff] using rescueState_of ledger.1
  have et : t.jingxie.rescueOffer = [] := by
    simpa [Frame.rescueStateValid,mode,List.isEmpty_iff] using rescueState_of ledger.2.1
  rw [equipmentLedger_eq _ et,equipmentLedger_eq _ es] at g
  exact g

theorem issued_exact {s t : Frame} {c : Command} {id : Nat} (ok : check s t c = true)
    (other : activation c = false) (pending : s.jingxie.offer.isEmpty = false)
    (selected : s.jingxie.offer[c.choice]? = some id) (notCancel : c.choice ≠ s.jingxie.offer.length) :
    t.jingxie.offer = [] ∧ t.jingxie.issued = addIssue s.jingxie.issued ⟨id,s.actor,t.revision⟩ := by
  have answer : answered s t c = true := by
    have ledger : ledgerCheck s t c = true := by
      simp only [check, Bool.and_eq_true] at ok
      exact ok.1
    simp [ledgerCheck,other,pending,Bool.and_eq_true,and_assoc] at ledger
    exact ledger.2.2
  simp [answered,notCancel,selected,Bool.and_eq_true,beq_iff_eq,List.isEmpty_iff,and_assoc] at answer
  exact ⟨answer.2.2.2.2.1,answer.2.2.2.2.2⟩

theorem upgraded_reach (s : Frame) (p : Person) (paid : List Nat) (h : Intent.exactCrossbow s p paid = true) :
    Intent.reachBase s p paid = 3 := by simp [Intent.reachBase,h]

theorem old_reach (s : Frame) (p : Person) (paid : List Nat) (empty : s.jingxie.issued = []) :
    Intent.reachBase s p paid = max 1 (Deck.weapon (Intent.weapon p paid)) := by
  unfold Intent.reachBase Intent.exactCrossbow
  cases h : p.equipment.find? (fun i => Deck.gear i == "weapon" && !paid.contains i) <;> simp [h,empty]

end OpenSha.Jingxie
