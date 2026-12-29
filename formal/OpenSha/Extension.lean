import OpenSha.Safety
import OpenSha.Ruleset.Replay

namespace OpenSha.Kernel
open Ruleset Ruleset.Replay

theorem library_persistent {s t : Frame} {es : List Entry} (ok : replay s es = some t) :
    t.book = s.book := by
  induction es generalizing s with
  | nil => cases ok; rfl
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i step
      exact (ih ok).trans ((accepts_iff _ _).mp step).extensions.1
    · cases ok

/-- A receipt cannot appear spontaneously in an accepted history.
    There is an actual authorized use or response with a physical cost,
    even if several prompts have intervened since it was submitted. -/
theorem receipt_origin {s t : Frame} {es : List Entry} {r : Conversions.Receipt}
    (ok : replay s es = some t) (live : r ∈ t.receipts) :
    r ∈ s.receipts ∨ ∃ e ∈ es, ∃ atFrame : Frame, accepts atFrame e = true ∧
      ((e.action.costs = [r.id] ∧ (e.action.kind = 2 ∨ e.action.kind = 6) ∧
        e.action.name ≠ "" ∧ r.kind = Conversions.code e.action.name) ∨
       (Progress.registered e.action.choice = true ∧ e.action.costs.length = 2 ∧ r ∈ Progress.receipts e.action) ∨
       (Delay.reused atFrame e.next e.action = true ∧ r.id = atFrame.pilot.delayWindow.card-1 ∧ r.kind = 1) ∨
       (declarationOK atFrame e.next e.action = true ∧ e.action.kind = 0 ∧
         ∃ m, atFrame.pilot.declaration = some m ∧ m.cards[e.action.choice]? = some r.id ∧
           m.name ≠ "" ∧ r.kind = Conversions.code m.name)) := by
  induction es generalizing s with
  | nil => cases ok; exact .inl live
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i step
      rcases ih ok with first|⟨entry,h,w⟩
      · rw [((accepts_iff _ _).mp step).converts.2.1] at first
        unfold receiptsB at first
        split at first
        · rename_i yes
          rcases Conversions.origin first with prev|issued
          · exact .inl prev
          · have id := List.cons.inj issued.2
            have code := Delay.receipt_code yes
            exact .inr ⟨e,List.mem_cons_self,s,step,.inr (.inr (.inl ⟨yes,id.1.symm,(Conversions.single_cost issued.1).2.2.2.trans code⟩))⟩
        · rcases Conversions.origin first with prev|issued
          · rcases List.mem_append.mp prev with prev|menu
            case inr =>
              unfold menuReceipts at menu
              split at menu
              · contradiction
              · rename_i m present
                split at menu
                · rename_i triggered
                  obtain ⟨card,_,name,face⟩ := Conversions.single_cost menu
                  have selected : m.cards[e.action.choice]? = some r.id := by
                    cases equation : m.cards[e.action.choice]? <;> simp_all only [Option.toList, List.cons.injEq,
                      reduceCtorEq, false_and, and_true, Option.some.injEq, not_false_eq_true]
                  exact .inr ⟨e,List.mem_cons_self,s,step,.inr (.inr (.inr
                    ⟨((accepts_iff _ _).mp step).converts.1, beq_iff_eq.mp triggered, m, present, selected, name, face⟩))⟩
                · contradiction
            rcases List.mem_append.mp prev with old|pair
            · exact .inl old
            · unfold extraReceipts at pair
              split at pair
              · rename_i h
                simp only [Bool.and_eq_true, beq_iff_eq] at h
                exact .inr ⟨e,List.mem_cons_self,s,step,.inr (.inl ⟨h.1.2,h.2,pair⟩)⟩
              · contradiction
          · exact .inr ⟨e,List.mem_cons_self,s,step,.inl (Conversions.single_cost issued.1)⟩
      · exact .inr ⟨entry,List.mem_cons_of_mem _ h,w⟩
    · cases ok

theorem used_stays_used {s t : Frame} {es : List Entry} (safe : s.Safe)
    (ok : replay s es = some t) (turn : s.turn = t.turn)
    {name : String} (active : name.startsWith "rule#") (used : name ∈ s.flags) :
    name ∈ t.flags := by
  induction es generalizing s with
  | nil => cases ok; exact used
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i h
      have step := (accepts_iff _ _).mp h
      have later := (replay_safe step.valid ok).forward
      have clock := step.clock
      unfold Checks.AdvanceOK at clock
      have same : s.turn = e.next.turn := by omega
      exact ih step.valid ok (same.symm.trans turn) ((step.extensions.2.1 same).1 name used active)
    · cases ok

theorem active_once {s u : Frame} {f g : Entry} {es : List Entry}
    (first : accepts s f) (custom : f.action.name.startsWith "rule#")
    (kind : f.action.kind = 1) (path : replay f.next es = some u)
    (turn : s.turn = u.turn) (repeatAction : g.action.kind = 1)
    (sameName : g.action.name = f.action.name) : commit u g = u := by
  have step := (accepts_iff _ _).mp first
  have later := (replay_safe step.valid path).forward
  have clock := step.clock
  unfold Checks.AdvanceOK at clock
  have same : s.turn = f.next.turn := by omega
  have spent := (step.extensions.2.1 same).2.1 kind custom
  have used := used_stays_used step.valid path (same.symm.trans turn) custom spent
  apply reject_preserves
  intro next
  have ok := next.action.intent
  cases get : u.people[u.actor]? <;>
    simp [Intent.check,repeatAction,get,Intent.cardOrSkill,Intent.activate,Intent.canAsk,
      sameName,used,custom] at ok

/-- Does the publicly visible suspension match the kernel's real prompt? -/
def aligned (p : State) (s : Frame) : Bool :=
  (s.ruleAnswer?.all fun k => p.awaiting.map Prod.fst == some k) &&
  if s.result != 0 then p.closed else
  p.paused && match p.awaiting with
  | none => true
  | some (k,v) => s.prompt == 2 && s.count == 2 && s.actor == k.owner && s.rulesView == v

theorem aligned_answer {p : State} {s : Frame} {k : Key} (ok : aligned p s)
    (key : s.ruleAnswer? = some k) : ∃ v, p.awaiting = some (k,v) := by
  have same := (Bool.and_eq_true _ _).mp ok |>.1
  cases h : p.awaiting with
  | none => simp [key,h] at same
  | some pair =>
    obtain ⟨j,v⟩ := pair
    have eq : j = k := by simpa [key,h] using same
    exact ⟨v,by rw [eq]⟩

def notAnswer : Observation → Bool
  | .step (.answer ..) => false
  | _ => true

/-- The caller supplies at most one decision. No nested choice may be
    consumed in this segment, even if both arms are legitimate programs. -/
def nextChoice (p : State) (e : Entry) : Bool :=
  match p.awaiting with
  | none => e.next.journal.all notAnswer
  | some (k,_) => e.next.journal.tail.all notAnswer &&
    (e.action.kind == 0 && e.action.actor == k.owner && e.action.choice < 2 &&
     e.next.journal.head? == some (.step (.answer k (e.action.choice == 0))))

theorem reply_matches {p : State} {k : Key} {v : View} {e : Entry}
    (ask : p.awaiting = some (k,v)) (ok : nextChoice p e) :
    e.action.kind = 0 ∧ e.action.actor = k.owner ∧ e.action.choice < 2 ∧
      e.next.journal.head? = some (.step (.answer k (e.action.choice == 0))) := by
  rw [nextChoice,ask] at ok
  simpa only [Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq,and_assoc] using
    ((Bool.and_eq_true _ _).mp ok).2

theorem answer_once {p : State} {s : Frame} {k : Key} {e : Entry}
    (alignedAt : aligned p s) (key : s.ruleAnswer? = some k) (ok : nextChoice p e) :
    e.action.kind = 0 ∧ e.action.actor = k.owner ∧ e.action.choice < 2 ∧
      e.next.journal.head? = some (.step (.answer k (e.action.choice == 0))) ∧
      e.next.journal.tail.all notAnswer = true := by
  obtain ⟨v,ask⟩ := aligned_answer alignedAt key
  obtain ⟨kind,actor,bound,answer⟩ := reply_matches ask ok
  rw [nextChoice,ask] at ok
  exact ⟨kind,actor,bound,answer,((Bool.and_eq_true _ _).mp ok).1⟩

def observations (es : List Entry) := es.flatMap (fun e => e.next.journal)

/-- Match-long keys survive every accepted suffix, including extra turns.
    A previously absent key can only come from an execution by that owner. -/
theorem persistent_mark_iff {s t : Frame} {es : List Entry} {k : Key}
    (ok : replay s es = some t) (keep : MarkLedger.persistent s.book k = true) :
    k ∈ t.ruleMarks ↔ k ∈ s.ruleMarks ∨ MarkLedger.issued k ∈ observations es := by
  induction es generalizing s with
  | nil => cases ok; simp [observations]
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i accepted
      have step := ((accepts_iff _ _).mp accepted).extensions
      have next : MarkLedger.persistent e.next.book k = true := by rw [step.1]; exact keep
      rw [ih ok next, MarkLedger.exact step.2.2.2 keep]
      simp only [observations, List.flatMap_cons, List.mem_append, or_assoc]
    · contradiction

def inspectSegments (b : Library) (n : Nat) (p : State) : List Entry → List Observation → Option State
  | [],_ => some p
  | e :: es,rest =>
    if nextChoice p e then
      match walk b n Deck.size p e.next.journal rest with
      | none => none
      | some q => if aligned q e.next then inspectSegments b n q es (rest.drop e.next.journal.length) else none
    else none

def inspectMoves (b : Library) (n : Nat) (p : State) (es : List Entry) :=
  inspectSegments b n p es (observations es)

theorem moves_scan {b : Library} {n : Nat} {p q : State} {es : List Entry} {rest : List Observation}
    (ok : inspectSegments b n p es rest = some q) :
    scan b p.stack ((observations es).filterMap label) = some q.stack := by
  induction es generalizing p rest with
  | nil => cases ok; rfl
  | cons e es ih =>
    rw [inspectSegments] at ok
    split at ok <;> try contradiction
    split at ok <;> try contradiction
    rename_i next eq
    split at ok <;> try contradiction
    have part := walk_scan eq
    simp only [observations,List.flatMap_cons,List.filterMap_append,scan_append,part]
    exact ih ok

namespace JournalLoadout

/-- Intermediate observations refer to the turn in which the event
    occurred. Only the final draft step can install a new general. -/
def matchesView (s t : Frame) (v : View) :=
  let phase := if v.turn == s.turn && s.turn != t.turn then s else t
  s.turn ≤ v.turn && v.turn ≤ t.turn && v.people.length == t.people.length &&
    v.people.zipIdx.all fun (p,i) =>
      (phase.people[i]?).any fun q => !p.silenced && p.partner.isEmpty &&
        t.generals[i]? == some p.general &&
        p.skills == Roster.publicSkills p.general q.awakened q.returned (phase.pilot.silenced.contains i)

def check (s t : Frame) : Observation → Bool
  | .begin v _ | .output v | .query v .. => matchesView s t v
  | _ => true

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => e.next.journal.all (check s e.next) && walk e.next es

theorem first_checked {s : Frame} {e : Entry} {es : List Entry} (ok : walk s (e::es)) :
    (∀ o ∈ e.next.journal, check s e.next o) ∧ walk e.next es := by
  simpa [walk,List.all_eq_true] using ok

end JournalLoadout

/-- The authoritative native verifier combines identity ledgers and the
entire extension interpretation. A game prefix may legitimately be paused. -/
def audited (s : Frame) (es : List Entry) (complete : Bool) : Option Frame :=
  if s.journal.isEmpty && JournalLoadout.walk s es then
    match (if complete then validate s es else verifyPrefix s es),
        inspectMoves s.book s.people.length {} es with
    | some last, some p => if aligned p last then some last else none
    | _, _ => none
  else none

theorem JournalLoadout.accepted {s t : Frame} {es : List Entry} {complete : Bool}
    (ok : audited s es complete = some t) : JournalLoadout.walk s es := by
  unfold audited at ok
  split at ok
  · exact (Bool.and_eq_true _ _ |>.mp ‹_ && _›).2
  · contradiction

theorem audited_sound {s t : Frame} {es : List Entry} {complete : Bool}
    (ok : audited s es complete = some t) :
    (if complete then validate s es else verifyPrefix s es) = some t ∧
    ∃ p, inspectMoves s.book s.people.length {} es = some p ∧ aligned p t ∧
      scan s.book [] ((observations es).filterMap label) = some p.stack := by
  unfold audited at ok
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  rename_i last p game trace
  split at ok <;> try contradiction
  cases ok
  exact ⟨game,p,trace,by assumption,moves_scan trace⟩

/-- Complete games and paused prefixes share the same mark provenance.
    The journal is replayed by the interpreter on the checked rule book. -/
theorem audited_mark_iff {s t : Frame} {es : List Entry} {complete : Bool} {k : Key}
    (ok : audited s es complete = some t) (keep : MarkLedger.persistent s.book k = true) :
    k ∈ t.ruleMarks ↔ MarkLedger.issued k ∈ observations es := by
  have checked := (audited_sound ok).1
  have pre : verifyPrefix s es = some t := by
    split at checked
    · exact validated_prefix checked
    · exact checked
  obtain ⟨start, path⟩ := verifyPrefix_iff.mp pre
  simpa [opening_unmarked start] using persistent_mark_iff path keep

theorem complete_contract {s t : Frame} {es : List Entry}
    (ok : audited s es true = some t) :
    t.Safe ∧ t.result ≠ 0 ∧ t.revision = es.length ∧ t.book = s.book ∧
    Unique t.book ∧ (∀ i < Deck.size, t.cards.count i = 1) ∧
    scan s.book [] ((observations es).filterMap label) = some [] := by
  obtain ⟨valid,p,_,alignedEnd,balanced⟩ := audited_sound ok
  obtain ⟨safe,ended,rev,_,cards,_⟩ := validated_match valid
  have replayed := ((validate_iff _ _ _).mp valid).2.1
  have empty : p.stack = [] := by
    simp [aligned,ended,State.closed] at alignedEnd
    exact alignedEnd.2.2
  exact ⟨safe,ended,rev,library_persistent replayed,approved_unique safe.registry.1,cards,
    by rwa [empty] at balanced⟩

end OpenSha.Kernel
