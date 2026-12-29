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

def view : Observation → Option View
  | .begin v _ | .output v | .query v .. => some v
  | _ => none

def views (t : Frame) := t.journal.filterMap view

/-- A dead extra-turn recipient consumes a queue entry but starts no
    phase. Each real turn has exactly one phase-zero tick, even when
    face down. The checked scheduler supplies the ordinary/extra flag. -/
def starts (owner : Nat × Bool) : List Schedule.Tick → List (Nat × Bool)
  | [] => []
  | e :: es =>
    let next := if e.kind ≤ 1 then (e.value,e.kind == 1) else owner
    if e.kind == 2 && e.value == 0 then next :: starts next es else starts next es

def turns (s t : Frame) := (s.owner,s.extra) :: starts (s.owner,s.extra) t.ticks

def dated (s t : Frame) (v : View) :=
  v.turn ≤ t.turn && v.people.length == t.people.length &&
    (turns s t)[v.turn - s.turn]? == some (v.anchor,v.extra)

def ordered (prior : Nat) : List View → Bool
  | [] => true
  | v :: vs => prior ≤ v.turn && ordered v.turn vs

/-- Phase signals and the draw-count query are issued by the turn
    owner during that phase, including when resumed after a choice. -/
def phaseBound (s t : Frame) : Observation → Bool
  | .begin v e | .query v e .. =>
    let point := if e.point == "@drawCount" then "draw" else e.point
    let phase := Flow.phases.idxOf point
    phase ≥ Flow.phases.length || (e.actor == v.anchor &&
      (v.turn != s.turn || s.phase ≤ phase) && (v.turn != t.turn || phase ≤ t.phase))
  | _ => true

def visits (s t : Frame) (i : Nat) :=
  (List.range (turns s t).length).filter fun j =>
    j > 0 && ((turns s t)[j]?).any (·.1 == i)

/-- With an unchanged injured patient, growth is compulsory on the first
    preparation. Otherwise a single visit must explain every snapshot. -/
def candidates (s t : Frame) (i : Nat) :=
  if t.pilot.awakeningProof.any (·.prefix > 0) then visits s t i else (visits s t i).take 1

def suppressed (s t : Frame) (i turn : Nat) :=
  (if turn == s.turn && s.turn != t.turn then s else t).pilot.silenced.contains i

/-- Answering a threshold choice earns its grant immediately. Growth
    instead waits for the owner's preparation. Skills are reconstructed
    from receipts and the roster, never from a submitted skill name. -/
def matchesSeat (s t : Frame) (i : Nat) (p q : Person) (since : Nat) (v : View) :=
  v.people[i]?.any fun r =>
    !r.silenced && r.partner.isEmpty && r.general == q.general &&
    (p.returned || !q.returned || r.cap == if since ≤ v.turn then q.cap else p.cap) &&
    r.skills == Roster.publicSkills q.general q.awakened (q.returned && since ≤ v.turn)
      (suppressed s t i v.turn)

def bearer (s t : Frame) (i : Nat) (p q : Person) :=
  let agrees := fun n => (views t).all (matchesSeat s t i p q n)
  if !p.returned && q.returned then
    (candidates s t i).any fun j => agrees (s.turn+j)
  else agrees s.turn

def check (s t : Frame) :=
  t.journal.isEmpty || (ordered s.turn (views t) && (views t).all (dated s t) &&
    t.journal.all (phaseBound s t) && (List.range t.people.length).all fun i =>
      match s.people[i]?, t.people[i]? with
      | some p, some q => bearer s t i p q
      | _, _ => false)

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => check s e.next && walk e.next es

theorem first_checked {s : Frame} {e : Entry} {es : List Entry} (ok : walk s (e::es)) :
    check s e.next ∧ walk e.next es := by
  simpa [walk] using ok

private theorem forward {prior : Nat} {vs : List View} (ok : ordered prior vs) :
    (∀ v ∈ vs, prior ≤ v.turn) ∧ vs.Pairwise (fun a b => a.turn ≤ b.turn) := by
  induction vs generalizing prior with
  | nil => simp
  | cons v vs ih =>
    simp only [ordered,Bool.and_eq_true,decide_eq_true_eq] at ok
    obtain ⟨later,sorted⟩ := ih ok.2
    refine ⟨?_,List.pairwise_cons.mpr ⟨later,sorted⟩⟩
    intro w mem
    rcases List.mem_cons.mp mem with same|rest
    · exact same ▸ ok.1
    · exact Nat.le_trans ok.1 (later w rest)

/-- Every observed active seat and extra-turn flag comes from the
    timeline. In particular, the query after a grant cannot be dated
    back to a previously valid skill list. -/
theorem chronology {s t : Frame} (ok : check s t) :
    (views t).Pairwise (fun a b => a.turn ≤ b.turn) ∧
    ∀ v ∈ views t, s.turn ≤ v.turn ∧ v.turn ≤ t.turn ∧
      (turns s t)[v.turn-s.turn]? = some (v.anchor,v.extra) := by
  simp only [check,Bool.or_eq_true,Bool.and_eq_true,List.isEmpty_iff] at ok
  rcases ok with empty | ⟨⟨⟨sorted,valid⟩,_⟩,_⟩
  · simp [views,empty]
  obtain ⟨start,pairs⟩ := forward sorted
  refine ⟨pairs,?_⟩
  intro v mem
  have found := List.all_eq_true.mp valid v mem
  simp only [dated,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at found
  exact ⟨start v mem,found.1.1,found.2⟩

/-- There is ONE owner preparation, strictly after the submitting
    turn, which separates the old and new ordered skills and caps for
    all public observations of an acquired growth receipt. -/
theorem growth_window {s t : Frame} {i : Nat} {p q : Person} (ok : check s t)
    (seen : views t ≠ []) (old : s.people[i]? = some p) (now : t.people[i]? = some q)
    (before : p.returned = false) (after : q.returned = true) :
    ∃ j, 0 < j ∧ ((turns s t)[j]?).map Prod.fst = some i ∧
      ∀ v ∈ views t, ∃ r, v.people[i]? = some r ∧ r.general = q.general ∧
        r.cap = (if s.turn+j ≤ v.turn then q.cap else p.cap) ∧
        r.skills = Roster.publicSkills q.general q.awakened (decide (s.turn+j ≤ v.turn))
          (suppressed s t i v.turn) := by
  simp only [check,Bool.or_eq_true,Bool.and_eq_true,List.isEmpty_iff] at ok
  rcases ok with empty | ⟨_,all⟩
  · exact (seen (by simp [views,empty])).elim
  have h := List.all_eq_true.mp all i (List.mem_range.mpr (List.getElem?_eq_some_iff.mp now).choose)
  simp only [old,now,bearer,before,after,Bool.not_false,Bool.true_and,if_true,List.any_eq_true] at h
  obtain ⟨j,atGrant,allViews⟩ := h
  have mem : j ∈ visits s t i := by
    unfold candidates at atGrant
    split at atGrant
    · exact atGrant
    · exact List.mem_of_mem_take atGrant
  have visit := (List.mem_filter.mp mem).2
  simp only [Bool.and_eq_true,decide_eq_true_eq] at visit
  refine ⟨j,visit.1,?_,?_⟩
  · have owner := visit.2
    cases hd : (turns s t)[j]? with
    | none => simp [hd] at owner
    | some y => simpa [hd] using owner
  intro v hv
  have entry := List.all_eq_true.mp allViews v hv
  unfold matchesSeat at entry
  cases hr : v.people[i]? with
  | none => simp [hr] at entry
  | some r =>
    simp only [hr,Option.any_some,before,after,Bool.not_true,Bool.false_or,Bool.true_and,
      Bool.and_eq_true,beq_iff_eq] at entry
    exact ⟨r,rfl,entry.1.1.2,entry.1.2,entry.2⟩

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
