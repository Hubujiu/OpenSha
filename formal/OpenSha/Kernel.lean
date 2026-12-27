import OpenSha.TrialDeck
import OpenSha.Verdict
import OpenSha.Closing
import OpenSha.Selection
import OpenSha.Inventory
import OpenSha.Piles

/-!
A command has a revision and a seat. The expansion layer proposes the next
decision boundary. The kernel certifies the transition or keeps the old
frame. Neither the proof nor the checker assumes that proposals are correct.
-/
namespace OpenSha
open Checks

structure Entry where
  action : Command
  next : Frame
  deriving Lean.FromJson, Lean.ToJson, Repr

namespace Kernel

def possessions (s : Frame) (c : Command) : List Nat :=
  if c.kind = 5 then s.choices
  else (s.people[s.actor]?.map Person.privateCards).getD []

def charge (c : Command) : Bool :=
  if c.kind = 5 ∨ c.kind = 3 then c.costs.length == 1
  else if c.kind = 2 ∨ c.kind = 6 then !c.costs.isEmpty
  else c.costs.isEmpty

def targetable (s : Frame) (i : Nat) : Bool :=
  (s.people[i]?.map Person.life) == some 0

def authorizes (s : Frame) (c : Command) : Bool :=
  decide (command.code.eval [s.result,s.revision,s.actor,s.prompt,s.count,
    c.stamp,c.actor,c.kind,c.choice] = 1) &&
  charge c && decide c.costs.Nodup && c.costs.all (fun i => (possessions s c).contains i) &&
  (c.kind == 2 || c.targets.isEmpty) && decide c.targets.Nodup && c.targets.all (targetable s) && Intent.check s c

structure Admissible (s : Frame) (c : Command) : Prop where
  control : CommandOK s.result s.revision s.actor s.prompt s.count c.stamp c.actor c.kind c.choice
  quantity : charge c = true
  distinct : c.costs.Nodup
  owned : ∀ i ∈ c.costs, i ∈ possessions s c
  playTargets : c.kind = 2 ∨ c.targets = []
  different : c.targets.Nodup
  living : ∀ i ∈ c.targets, (s.people[i]?.map Person.life) = some 0
  intent : Intent.check s c = true

theorem authorizes_iff (s : Frame) (c : Command) :
    authorizes s c = true ↔ Admissible s c := by
  simp only [authorizes, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, command_iff,
    List.all_eq_true, List.contains_iff, beq_iff_eq, List.isEmpty_iff, targetable, and_assoc]
  constructor
  · rintro ⟨a,b,d,e,f,g,h,i⟩
    exact ⟨a,b,d,e,f,g,h,i⟩
  · rintro ⟨a,b,d,e,f,g,h,i⟩
    exact ⟨a,b,d,e,f,g,h,i⟩

theorem right_seat {s : Frame} {c : Command} (accepted : authorizes s c) :
    c.actor = s.actor ∧ c.stamp = s.revision ∧ s.result = 0 := by
  have h := ((authorizes_iff s c).mp accepted).control
  unfold CommandOK at h
  omega

theorem discard_hand_only {s : Frame} {c : Command} (accepted : authorizes s c) (d : s.prompt = 4) :
    c.kind = 5 ∧ c.costs.length = 1 ∧ ∀ i ∈ c.costs, i ∈ s.activeHand := by
  have h := (authorizes_iff s c).mp accepted
  have k : c.kind = 5 := by have := only_discard h.control (by omega); omega
  refine ⟨k, by simpa [charge,k] using h.quantity, ?_⟩
  intro i paid
  have selected : i ∈ s.choices := by simpa [possessions,k] using h.owned i paid
  exact (List.mem_filter.mp selected).1

theorem discard_not_protected {s : Frame} {c : Command} (accepted : authorizes s c) (d : s.prompt = 4) :
    ∀ i ∈ c.costs, s.exempt i = false ∧ s.handGate "@discardable" i true = true := by
  intro i paid
  have k := (discard_hand_only accepted d).1
  have selected : i ∈ s.choices := by
    simpa [possessions,k] using ((authorizes_iff s c).mp accepted).owned i paid
  have h := (Bool.and_eq_true _ _).mp (List.mem_filter.mp selected).2
  simpa using h.1

def dealing (s t : Frame) := s.prompt == 1 && t.prompt != 1

def startingVitals (deal : Bool) (size : Nat) (p q : Person) : Health.Vitals :=
  if deal then
    let cap := (q.base : Int) + Identity.lordBonus.eval [q.role,size]
    ⟨cap,cap,0⟩
  else p.vitals

def awakenedOK (p q : Person) :=
  if p.awakened then q.awakened && q.general == "msgs-263-classic"
  else !q.awakened || (q.general == "msgs-263-classic" && p.general == q.general &&
    decide (3 ≤ p.fields.length) && q.changes.any (fun d => d.kind == 3 && d.amount == 1))

def balanced (deal : Bool) (size : Nat) (p q : Person) : Bool :=
  awakenedOK p q && (!deal || (p.life == 0 && (q.base == 3 || q.base == 4))) &&
  (Health.run (startingVitals deal size p q) q.changes == some q.vitals)

theorem ledger_exact {deal : Bool} {size : Nat} {p q : Person} (ok : balanced deal size p q) :
    Health.run (startingVitals deal size p q) q.changes = some q.vitals :=
  by
    simp only [balanced, Bool.and_eq_true, beq_iff_eq] at ok
    exact ok.2

theorem unchanged_without_delta {size : Nat} {p q : Person} (ok : balanced false size p q)
    (quiet : q.changes = []) : q.vitals = p.vitals := by
  have h := ledger_exact ok
  rw [quiet] at h
  exact (Option.some.inj h).symm

theorem no_revival {deal : Bool} {size : Nat} {p q : Person} (ok : balanced deal size p q)
    (dead : p.life = 2) : q.life = 2 := by
  cases deal with
  | true => simp [balanced,dead] at ok
  | false =>
    have h : Health.run p.vitals q.changes = some q.vitals := ledger_exact ok
    have life := congrArg Health.Vitals.life (Health.death_stable (v := p.vitals)
      (by simp [Person.vitals,dead]) h).2
    unfold Person.vitals at life
    dsimp only at life
    omega

/-- The entry accounts for the old turn *before* resetting. No card use
can occur on a new turn before the first player decision in this pack. -/
def usageMatches (s t : Frame) : Bool :=
  match Usage.run 1 s.usage t.modes with
  | none => false
  | some (u,b) => b == t.bonuses && t.usage == if s.turn = t.turn then u else Usage.fresh

def finishClock (result : Nat) (c : Schedule.Clock) :=
  if result = 0 then c else {c with queue := []}

def scheduled (s t : Frame) : Bool :=
  (Schedule.run s.first s.clock t.ticks).map (finishClock t.result) == some t.clock

def activeCards (s t : Frame) :=
  s.resolving ++ (t.transfers.filter (fun m => m.dst == 2)).map Routing.Move.id

def inUse (s : Frame) (c : Command) :=
  s.receipts ++ Conversions.issue c.kind c.name c.costs

def statusMatches (rs : List Conversions.Receipt) (cards : List Nat) (p q : Person) :=
  (Status.run rs cards p.status q.edits).map (Status.final q.life) == some q.status

theorem status_stable {rs : List Conversions.Receipt} {cards : List Nat} {p q : Person} (ok : statusMatches rs cards p q)
    (quiet : q.edits = []) (alive : q.life ≠ 2) : q.status = p.status := by
  simpa [statusMatches,quiet,Status.run,Status.final,alive] using Eq.symm (beq_iff_eq.mp ok)

def supplyRoute (s t : Frame) : Bool :=
  let id := s.pilot.range - 1
  let h := 3 + 4*s.actor
  s.pilot.tag == "shenduan" && s.pilot.range > 0 && s.prompt == 2 &&
    s.generals[s.actor]? == some "msgs-2731-classic" &&
    (s.people[s.actor]?.map Person.life) == some 0 &&
    s.discard.contains id && (Deck.card id).family == 0 && (Deck.card id).suit % 2 == 0 &&
    s.flags.contains ("supplyB/" ++ toString s.actor ++ "/" ++ toString id) &&
    t.transfers.take 2 == [⟨id,1,h,false⟩,⟨id,h,2,false⟩] &&
    (t.transfers.drop 2).all (fun m => m.src != 1 || m.dst == 0) &&
    t.transfers.all (fun m => !m.bottom || (m.src == 2 && m.dst == 0)) &&
    TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩

def supplySources (s t : Frame) :=
  t.flags.all fun f => !f.startsWith "supplyB/" ||
    t.discard.any fun id => (List.range s.people.length).any fun actor =>
      s.generals[actor]? == some "msgs-2731-classic" &&
      f == ("supplyB/" ++ toString actor ++ "/" ++ toString id) &&
      ((s.turn == t.turn && s.flags.contains f && !t.transfers.any (·.id == id)) ||
       t.transfers.contains ⟨id,3+4*actor,1,false⟩)

def supplyUse (s : Frame) (e : Entry) :=
  supplyRoute s e.next && e.action.kind == 0 && e.action.choice + 1 < s.count

def receiptsB (s : Frame) (e : Entry) :=
  if supplyUse s e then
    Conversions.advance s.receipts 2 "兵粮寸断" [s.pilot.range-1] (e.next.transfers.drop 1)
  else Conversions.advance s.receipts e.action.kind e.action.name e.action.costs e.next.transfers

def fifthRoute (s t : Frame) : Bool :=
  let xs := t.transfers.filter (fun m => m.src == 1 && Routing.kind m.dst == 3)
  let n := s.pilot.range
  let h := 3 + 4*s.actor
  let gifts := ([("无中生有",3),("无懈可击",5),("五谷丰登",7)] : List (String × Nat)).filterMap fun (name,k) =>
    if n < k then none else s.discard.find? (fun i => (Deck.card i).name == name)
  let hearts := (s.discard.filter fun i => !gifts.contains i && (Deck.card i).suit == 1)
  let rest := xs.drop gifts.length
  !xs.isEmpty && s.prompt == 2 && (s.people[s.actor]?.map Person.life) == some 0 &&
  xs.all (fun m => !m.bottom) &&
  TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers == some ⟨t.draw.reverse,t.discard.reverse,false⟩ &&
  (if s.pilot.tag == "miaolue" then
    s.generals[s.actor]? == some "msgs-14304-classic" && xs.length == 1 && xs.all fun m =>
      m.dst == h && ["过河拆桥","无懈可击","无中生有"].contains (Deck.card m.id).name &&
      s.discard.reverse.find? (fun i => (Deck.card i).name == (Deck.card m.id).name) == some m.id
   else s.pilot.tag == "tuntian" && n > 0 && s.actor == s.owner && s.phase == 3 &&
     s.generals[s.actor]? == some "msgs-16130-classic" && s.flags.contains ("charge/" ++ toString s.actor) &&
     t.flags.contains "msgs-16130-classic/sk-16132" &&
     xs.take gifts.length == gifts.map (fun i => ⟨i,1,h,false⟩) &&
     rest.length <= n && rest.map Routing.Move.id == hearts.take rest.length &&
     (rest.map Routing.Move.dst).eraseDups.length == rest.length &&
     (rest.isEmpty || !t.draw.any (fun i => (Deck.card i).suit == 1)))

def grantOrder (s t : Frame) : Bool :=
  if s.prompt == 1 && t.prompt != 1 then
    let issued := t.transfers.filter (fun m => m.id >= 162)
    match t.people.findIdx? (fun p => p.general == "msgs-14304-classic") with
    | none => issued.isEmpty
    | some i =>
      let expected : List Routing.Move := [⟨162,2,3+4*i,false⟩,⟨163,2,3+4*i,false⟩]
      issued == expected && (t.transfers.drop (4*s.people.length)).take 2 == expected
  else !s.reserve.isEmpty == false || t.transfers.all (fun m => m.id < 162)

def fifthChoice (s t : Frame) (c : Command) : Bool :=
  grantOrder s t && (
  !fifthRoute s t || (c.kind == 0 && c.choice + 1 < s.count &&
    (s.pilot.tag != "miaolue" || (c.choice >= 4 &&
      (t.transfers.filter (fun m => m.src == 1 && Routing.kind m.dst == 3)).all (fun m =>
        ["过河拆桥","无懈可击","无中生有"][c.choice - 4]? == some (Deck.card m.id).name)))))

def reclaim (s t : Frame) : Bool :=
  if supplyRoute s t || fifthRoute s t then true else
  let xs := t.transfers.filter (fun m => m.src == 1)
  s.pilot.tag == "loyalty" && s.generals[s.actor]? == some "msgs-2973-classic" &&
    s.prompt == 2 && s.actor == s.owner && s.phase == 3 && !xs.isEmpty &&
    xs.map Routing.Move.id == s.pilot.dodges &&
    xs.all (fun m => Routing.kind m.dst == 3 && !m.bottom) &&
    t.transfers.all (fun m => m.src != 0 && m.dst != 0) &&
    TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩

def deckOrder (s t : Frame) :=
  Piles.check (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers || reclaim s t

theorem deckOrder_iff (s t : Frame) :
    deckOrder s t = true ↔ Piles.Valid (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers ∨
      reclaim s t = true := by simp only [deckOrder,Bool.or_eq_true,Piles.check_iff]

def skillFlips (s t : Frame) : Bool :=
  t.people.zipIdx.all fun (p,i) => p.edits.all fun m =>
    let v := m.value
    if m.kind == 4 then p.general == "msgs-3338-classic" && (activeCards s t).contains v &&
      [1,3].contains (Deck.card v).suit
    else if m.kind == 5 then (s.people[v]?.map Person.general == some "msgs-3300-classic") &&
      i != v && v == s.owner && s.flags.contains "msgs-3300-classic/sk-3301"
    else if m.kind == 6 then p.general == "msgs-1532-classic" && (Deck.card v).suit == 0 &&
      t.transfers.any (fun a => a.id == v && a.dst == 1 && a.src >= 3 && a.src < 3+4*s.people.length && (a.src-3)%4 == 0)
    else true

def advances (s t : Frame) (c : Command) : Bool :=
  decide (advance.code.eval [s.revision,t.revision,s.turn,t.turn,s.phase,t.phase,s.owner,t.owner] = 1) &&
  (s.roles == t.roles) && (s.first == t.first) && usageMatches s t && scheduled s t && (deckOrder s t && fifthChoice s t c) &&
  skillFlips s t && (s.people.zip t.people).all (fun pair => statusMatches (inUse s c) (activeCards s t) pair.1 pair.2) &&
  (s.people.zip t.people).all (fun pair => balanced (dealing s t) s.people.length pair.1 pair.2)

/-- Content remains immutable across commits. A once-per-turn active
ability cannot be re-enabled by a nested event or a new prompt. -/
def Extends (s : Frame) (e : Entry) :=
  e.next.book = s.book ∧ (s.turn = e.next.turn →
    (∀ f ∈ s.flags, f.startsWith "rule#" = true → f ∈ e.next.flags) ∧
    (e.action.kind = 1 → e.action.name.startsWith "rule#" = true → e.action.name ∈ e.next.flags) ∧
    ∀ m ∈ s.ruleMarks, m ∈ e.next.ruleMarks)

instance (s : Frame) (e : Entry) : Decidable (Extends s e) := by
  unfold Extends; infer_instance

def Issued (s : Frame) (e : Entry) :=
  e.action.kind = 1 → e.action.name.startsWith "rule#" = true →
    ∃ r ∈ s.book, e.action.name = Intent.activatedName r.id ∧ Intent.canInvoke s r.id = true ∧
      e.next.journal.head? = some (.begin s.rulesView ⟨"主动发动",s.actor,none,"","",r.id,none⟩)

instance (s : Frame) (e : Entry) : Decidable (Issued s e) := by unfold Issued; infer_instance

def accepts (s : Frame) (e : Entry) : Bool :=
  authorizes s e.action && Selection.check s e.next e.action.choice &&
  Intent.debitOK s e.next e.action && Inventory.paid s e.next e.action && advances s e.next e.action &&
  decide (Closing.Required s e.next e.action) && decide (Closing.Remembers s e.next e.action) &&
  Verdict.check s e.next && e.next.check && decide (Extends s e) && decide (Issued s e) &&
  decide (e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true))

def commit (s : Frame) (e : Entry) : Frame := if accepts s e then e.next else s

structure Transition (s : Frame) (e : Entry) : Prop where
  action : Admissible s e.action
  selection : Selection.Valid s e.next e.action.choice
  debited : Intent.debitOK s e.next e.action = true
  transfers : Inventory.Paid s e.next e.action
  clock : AdvanceOK s.revision e.next.revision s.turn e.next.turn s.phase e.next.phase s.owner e.next.owner
  roles : s.roles = e.next.roles
  lord : s.first = e.next.first
  usage : usageMatches s e.next = true
  scheduler : scheduled s e.next = true
  piles : Piles.Valid (dealing s e.next) e.next.initialOrder s.draw s.discard
    e.next.draw e.next.discard e.next.transfers ∨ reclaim s e.next = true
  fifthChoiceOK : fifthChoice s e.next e.action = true
  skillFlipsOK : skillFlips s e.next = true
  status : ∀ pair ∈ s.people.zip e.next.people,
    statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2 = true
  ledger : ∀ pair ∈ s.people.zip e.next.people,
    balanced (dealing s e.next) s.people.length pair.1 pair.2 = true
  closing : Closing.Required s e.next e.action
  remembers : Closing.Remembers s e.next e.action
  timely : Verdict.BeforeEnd s.first s.roles s.clock.alive e.next.ticks
  deaths : Verdict.Accounted s e.next
  valid : e.next.Safe
  extensions : Extends s e
  issued : Issued s e
  converts : e.next.receipts = receiptsB s e ∧ supplySources s e.next = true ∧ (supplyRoute s e.next = true → supplyUse s e = true)

theorem accepts_iff (s : Frame) (e : Entry) : accepts s e = true ↔ Transition s e := by
  simp only [accepts, advances, Bool.and_eq_true, authorizes_iff, Selection.check_iff, Inventory.paid_iff,deckOrder_iff, decide_eq_true_eq, advance_iff,
    beq_iff_eq, Verdict.check_iff, Frame.check_iff, List.all_eq_true, and_assoc]
  constructor
  · rintro ⟨a,p,q,f,b,c,d,u,w,l,ft,fl,x,i,m,n,j,k,h,r,y,z⟩; exact ⟨a,p,q,f,b,c,d,u,w,l,ft,fl,x,i,m,n,j,k,h,r,y,z⟩
  · rintro ⟨a,p,q,f,b,c,d,u,w,l,ft,fl,x,i,m,n,j,k,h,r,y,z⟩; exact ⟨a,p,q,f,b,c,d,u,w,l,ft,fl,x,i,m,n,j,k,h,r,y,z⟩

theorem no_phase_holes {s : Frame} {e : Entry} (ok : accepts s e)
    (same : s.turn = e.next.turn) :
    Schedule.stages e.next.ticks =
      List.range' s.clock.cursor (e.next.clock.cursor - s.clock.cursor) := by
  have h := ((accepts_iff _ _).mp ok).scheduler
  have found : ∃ last, Schedule.run s.first s.clock e.next.ticks = some last ∧
      finishClock e.next.result last = e.next.clock := by
    cases run : Schedule.run s.first s.clock e.next.ticks with
    | none => simp [scheduled,run] at h
    | some last => exact ⟨last,rfl,by simpa [scheduled,run] using h⟩
  obtain ⟨last,path,done⟩ := found
  have turn : last.turn = e.next.turn := by
    have t := congrArg Schedule.Clock.turn done
    unfold finishClock at t
    split at t <;> exact t
  have cursor : last.cursor = e.next.clock.cursor := by
    have t := congrArg Schedule.Clock.cursor done
    unfold finishClock at t
    split at t <;> exact t
  rw [← cursor]
  exact ((Schedule.forward path).2 (same.trans turn.symm)).2.2

theorem no_teleport {s : Frame} {e : Entry} {i a b : Nat} (safe : s.Safe)
    (ok : accepts s e) (before : (i,a) ∈ Inventory.zones s)
    (after : (i,b) ∈ Inventory.zones e.next) (moved : a ≠ b) :
    i ∈ e.next.transfers.map Routing.Move.id := by
  have step := (accepts_iff _ _).mp ok
  apply Classical.byContradiction
  intro none
  have h := Routing.untouched step.transfers.moves none
  rw [Inventory.correct safe before,Inventory.correct step.valid after] at h
  exact moved (Option.some.inj h.symm)

theorem charged_cards_move {s : Frame} {e : Entry} {i : Nat}
    (ok : accepts s e) (cost : i ∈ e.action.costs) :
    ∃ m ∈ e.next.transfers, m.id = i ∧
      m.dst = if e.action.kind = 2 ∨ e.action.kind = 6 then 2 else 1 :=
  Inventory.payment_found ((accepts_iff _ _).mp ok).transfers cost

theorem reject_preserves (s : Frame) (e : Entry) (invalid : ¬Transition s e) :
    commit s e = s := by simp [commit, accepts_iff, invalid]

theorem reject_wrong_seat (s : Frame) (e : Entry) (wrong : e.action.actor ≠ s.actor) :
    commit s e = s := by
  apply reject_preserves
  intro h
  exact wrong (right_seat ((authorizes_iff _ _).mpr h.action)).1

theorem reject_stale (s : Frame) (e : Entry) (stale : e.action.stamp ≠ s.revision) :
    commit s e = s := by
  apply reject_preserves
  intro h
  exact stale (right_seat ((authorizes_iff _ _).mpr h.action)).2.1

theorem terminal_fixed (s : Frame) (e : Entry) (ended : s.result ≠ 0) :
    commit s e = s := by
  apply reject_preserves
  intro h
  exact ended (right_seat ((authorizes_iff _ _).mpr h.action)).2.2

theorem step_safe {s : Frame} (valid : s.Safe) (e : Entry) : (commit s e).Safe := by
  unfold commit
  split
  · exact ((accepts_iff _ _).mp (by assumption)).valid
  · exact valid

theorem all_proposals_safe (s : Frame) (valid : s.Safe) (es : List Entry) :
    (es.foldl commit s).Safe := by
  induction es generalizing s with
  | nil => exact valid
  | cons e es ih => exact ih _ (step_safe valid e)

theorem terminal_forever (s : Frame) (ended : s.result ≠ 0) (es : List Entry) :
    es.foldl commit s = s := by
  induction es with
  | nil => rfl
  | cons e es ih => rw [List.foldl_cons, terminal_fixed s e ended]; exact ih

def replay (s : Frame) : List Entry → Option Frame
  | [] => some s
  | e :: es => if accepts s e then replay e.next es else none

structure History (s t : Frame) (steps : Nat) : Prop where
  safe : t.Safe
  revision : t.revision = s.revision + steps
  roles : s.roles = t.roles
  lord : s.first = t.first
  forward : s.turn < t.turn ∨ (s.turn = t.turn ∧ s.phase ≤ t.phase ∧ s.owner = t.owner)

/-- Unbounded induction on the actual command stream, not a bound on match length. -/
theorem replay_safe {s t : Frame} {es : List Entry}
    (h : s.Safe) (accepted : replay s es = some t) : History s t es.length := by
  induction es generalizing s with
  | nil =>
    simp [replay] at accepted
    subst t
    exact ⟨h,rfl,rfl,rfl,.inr ⟨rfl,Nat.le_refl _,rfl⟩⟩
  | cons e es ih =>
    rw [replay] at accepted
    split at accepted
    · rename_i yes
      have step := (accepts_iff _ _).mp yes
      obtain ⟨valid,rev,roles,first,forward⟩ := ih step.valid accepted
      have clock := step.clock
      unfold AdvanceOK at clock
      exact ⟨valid,by rw [List.length_cons]; omega,step.roles.trans roles,
         step.lord.trans first,by omega⟩
    · contradiction

theorem generals_fixed {s t : Frame} {es : List Entry}
    (play : s.prompt ≠ 1) (ok : replay s es = some t) :
    t.prompt ≠ 1 ∧ t.generals = s.generals := by
  induction es generalizing s with
  | nil => simp [replay] at ok; subst s; exact ⟨play,rfl⟩
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i yes
      have h := ((accepts_iff _ _).mp yes).selection
      rw [Selection.Valid,if_neg play] at h
      have rest := ih h.1 ok
      exact ⟨rest.1,rest.2.trans h.2⟩
    · contradiction

theorem cards_after_replay {s t : Frame} {es : List Entry}
    (h : s.check = true) (accepted : replay s es = some t) :
    ∀ i < 162, t.cards.count i = 1 := by
  have r := replay_safe ((Frame.check_iff _).mp h) accepted
  exact Cards.exactly_once r.safe.deck

/-- Each prefix has its own valid boundary. Invalid intermediate states cannot
be hidden by a later action restoring a missing card. -/
theorem prefix_safe {s t : Frame} {xs ys : List Entry} (h : s.Safe)
    (accepted : replay s (xs ++ ys) = some t) :
    ∃ middle, replay s xs = some middle ∧ middle.Safe ∧ replay middle ys = some t := by
  induction xs generalizing s with
  | nil => exact ⟨s,rfl,h,accepted⟩
  | cons e xs ih =>
    rw [List.cons_append, replay] at accepted
    split at accepted
    · rename_i yes
      obtain ⟨m,run,safe,tail⟩ := ih ((accepts_iff _ _).mp yes).valid accepted
      exact ⟨m,by rw [replay,if_pos yes]; exact run,safe,tail⟩
    · contradiction
end Kernel
end OpenSha
