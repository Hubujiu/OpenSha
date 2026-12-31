import OpenSha.Extension

/-!
A decision's siblings all start at the same checked prefix. The replay
reader uses *future* journal observations to instantiate a native return,
so caching a Replay.State for a truncated journal would freeze the wrong
continuations. Here native continuations wait for the actual output. The
proof relates that online representation to the reader for every suffix.
-/

namespace OpenSha.Kernel.Sibling
open Ruleset Ruleset.Process Ruleset.Replay

namespace Online

/-- A native tick receives its next view when the host returns, possibly
after several nested calls and decisions. Other ticks keep the same view. -/
inductive Script where
  | done
  | tick (note : Note) (go : View → Script)
  | ask (key : Key) (go : Bool → Script)

def result (t : Tape) := (returned 0 t.future).getD t

def Script.run : Script → Tape → Process Tape
  | .done,t => .done t
  | .tick note go,t => .tick t note fun _ =>
      let u := if startsNative (.automatic note) then result t else t
      (go u.view).run u
  | .ask k go,t => .ask t k fun b => (go b).run t

def Script.bind : Script → (View → Script) → View → Script
  | .done,f,v => f v
  | .tick note go,f,_ => .tick note fun v => (go v).bind f v
  | .ask k go,f,v => .ask k fun b => (go b).bind f v

theorem run_bind (a : Script) (f : View → Script) (t : Tape) :
    (a.bind f t.view).run t = (a.run t).bind (fun u => (f u.view).run u) := by
  induction a generalizing t with
  | done => rfl
  | tick n go ih =>
    simp only [Script.bind,Script.run,Process.bind]
    congr; funext u; exact ih _ _
  | ask k go ih =>
    simp only [Script.bind,Script.run,Process.bind]
    congr; funext b; exact ih _ _

def series {α : Type} (action : α → View → Script) : List α → View → Script
  | [], _ => .done
  | x :: xs, v => (action x v).bind (series action xs) v

theorem run_series {α : Type} {f : α → View → Script} {g : α → Tape → Process Tape}
    (ok : ∀ a (t : Tape), (f a t.view).run t = g a t) (xs : List α) (t : Tape) :
    (series f xs t.view).run t = serial g xs t := by
  induction xs generalizing t with
  | nil => rfl
  | cons x xs ih => simp only [series,serial,run_bind,ok,ih]

def program (child : Signal → View → Script) (e : Signal) (k : Key) : Program → View → Script
  | .skip, _ => .done
  | .seq x y,v => (program child e k x v).bind (program child e k y) v
  | .branch g yes no,v => if g.test v e k then program child e k yes v else program child e k no v
  | .ask yes no,v => if eligible v k then
      .ask k (fun b => if b then program child e k yes v else program child e k no v)
    else .done
  | .act op,v => if eligible v k then
      .tick (.execute k op) (fun u => match op with
        | .signal name => child {e with point := "signal/" ++ name,actor := k.owner} u
        | _ => .done)
    else .done

theorem run_program {f : Signal → View → Script} {g : Signal → Tape → Process Tape}
    (ok : ∀ a (t : Tape), (f a t.view).run t = g a t) (e : Signal) (k : Key)
    (p : Program) (t : Tape) : (program f e k p t.view).run t = eval reader g e k p t := by
  induction p generalizing t with
  | skip => rfl
  | seq _ _ ih jh => simp only [program,eval,run_bind,ih,jh]
  | branch guard y n ih jh =>
    rw [program,eval]
    change _ = if guard.test t.view e k then _ else _
    split <;> first | exact ih t | exact jh t
  | ask y n ih jh =>
    rw [program,eval]
    change _ = if eligible t.view k then _ else _
    split
    · rw [Script.run]
      congr; funext b; cases b <;> first | exact ih t | exact jh t
    · rfl
  | act op =>
    rw [program,eval]
    change _ = if eligible t.view k then _ else _
    split
    · rw [Script.run]
      congr; funext u
      cases op <;> try rfl
      simpa only [Host.perform,serial,Process.bind_done] using ok _ t
    · rfl

def handle (b : Library) (e : Signal) (k : Key) (child : Signal → View → Script) (v : View) :=
  if enabled b v e false k then
    Script.tick (.entered k) (fun u =>
      (program child e k (bodyOf b k) u).bind (fun _ => .tick (.returned k) (fun _ => .done)) u)
  else .tick (.omitted k) (fun _ => .done)

theorem run_handle {f : Signal → View → Script} {g : Signal → Tape → Process Tape}
    (ok : ∀ a (t : Tape), (f a t.view).run t = g a t) (b : Library) (e : Signal) (k : Key)
    (t : Tape) : (handle b e k f t.view).run t = handler reader b e k g t := by
  rw [handle,handler]
  change _ = if enabled b t.view e false k then _ else _
  split
  · simp only [Script.run,startsNative,Bool.false_eq_true,if_false,run_bind,run_program ok]
  · rfl

def schedule (b : Library) (xs : List Key) (e : Signal) (v : View) : Script :=
  let todo := queue b xs v e
  .tick (.opened e v.anchor todo) (fun u =>
    (series (fun k : { k // k ∈ todo } =>
      handle b e k.val (schedule b (xs.erase k.val))) todo.attach u).bind
        (fun _ => .tick (.closed e) (fun _ => .done)) u)
termination_by xs.length
decreasing_by exact smaller_pool k.property

theorem run_schedule (b : Library) (xs : List Key) (e : Signal) (t : Tape) :
    (schedule b xs e t.view).run t = dispatch reader b xs e t := by
  rw [schedule,dispatch]
  simp only [Script.run,startsNative,Bool.false_eq_true,if_false,run_bind]
  congr; funext u
  congr 1
  apply run_series
  intro k w
  exact run_handle (run_schedule b (xs.erase k.val)) b e k.val w
termination_by xs.length
decreasing_by exact smaller_pool k.property

inductive Job where
  | run (script : Script)
  | wait (go : View → Script)

structure Task where
  serial : Nat
  view : View
  job : Job
  parent : Stack
  required : Option View
  notice : Option Signal

structure Context where
  tasks : List Task := []
  stack : Stack := []

def Task.read (a : Task) (future : List Observation) : Call :=
  let t : Tape := ⟨a.view,future⟩
  match a.job with
  | .run f => ⟨⟨a.serial,f.run t⟩,false,a.parent,a.required,a.notice⟩
  | .wait go =>
    let u := result t
    ⟨⟨a.serial,(go u.view).run u⟩,true,a.parent,a.required,a.notice⟩

/-- The reader consults only the next output at this level. A nested call
increases the skip depth of its parent, and a finish decreases it. -/
inductive Related : Nat → List Observation → List Task → List Call → Prop where
  | nil {d r} : Related d r [] []
  | cons {a : Task} {future d r as cs}
      (look : returned 0 future = returned d r) (tail : Related (d+1) r as cs) :
      Related d r (a :: as) (a.read future :: cs)

def Matches (r : List Observation) (s : Context) (p : State) :=
  s.stack = p.stack ∧ Related 0 r s.tasks p.calls

theorem shift {d n : Nat} {xs ys : List Observation} {as : List Task} {cs : List Call}
    (h : Related d xs as cs) (eq : ∀ k, returned (d+k) xs = returned (n+k) ys) :
    Related n ys as cs := by
  induction h generalizing n with
  | nil => exact .nil
  | cons look _ ih =>
    refine .cons (look.trans (eq 0)) (ih ?_)
    intro k
    simpa only [Nat.add_assoc,Nat.add_comm 1] using eq (k+1)

def Task.peek (a : Task) : Call :=
  match a.job with
  | .run _ => a.read []
  | .wait _ => ⟨⟨a.serial,.done ⟨a.view,[]⟩⟩,true,a.parent,a.required,a.notice⟩

def Context.shadow (s : Context) : State := ⟨s.tasks.map Task.peek,s.stack⟩

def next (a : Task) (b : Library) (st : Stack) (l : Label) (job : Job) : Task :=
  let req := expected a.view st l
  ⟨a.serial+1,a.view,job,a.parent,req,notice b a.view st l req⟩

def advanceJob (a : Task) (b : Library) (st : Stack) (l : Label) : Option Task :=
  match a.job,l with
  | .run (.tick n go),.automatic m =>
    if n = m then
      some (next a b st l (if startsNative l then .wait go else .run (go a.view)))
    else none
  | .run (.ask k go),.answer j yes =>
    if k = j then some (next a b st l (.run (go yes))) else none
  | _,_ => none

def deliverTo (v : View) : List Task → List Task
  | [] => []
  | a :: as => if a.notice.isSome then {a with required := some v,notice := none} :: as else a :: as

def readOne (b : Library) (n : Nat) (s : Context) : Observation → Option Context
  | .begin v e =>
    if (s.shadow.atHost || callback s.shadow v e) && v.people.length == n && timings.contains e.point &&
        b.any (fun r => r.point == e.point) then
      let f := schedule b (available b s.stack n) e v
      some {s with tasks := ⟨0,v,.run f,s.stack,none,none⟩ :: s.tasks}
    else none
  | .step l => do
    let a :: as := s.tasks | none
    let d ← advanceJob a b s.stack l
    let st ← scanOne b s.stack l
    return ⟨d :: as,st⟩
  | .output v =>
    match s.tasks with
    | a :: as =>
      match a.job with
      | .wait go =>
        if v.people.length == n && a.notice.isNone && (a.required.isNone || a.required == some v) then
          some {s with tasks := {a with view := v,job := .run (go v),required := none} :: as}
        else none
      | _ => none
    | [] => none
  | .finish =>
    match s.tasks with
    | a :: as =>
      match a.job with
      | .run .done => if s.stack == a.parent then some {s with tasks := deliverTo a.view as} else none
      | _ => none
    | [] => none
  | .query v e lo hi value =>
    if s.shadow.atHost && v.people.length == n && domain Deck.size e.point lo hi &&
        askQuery b v e lo hi == value then some s else none

theorem run_state (f : Script) (t : Tape) : (f.run t).state = t := by
  cases f <;> rfl

theorem advance_exact (b : Library) (a : Task) (cs : List Call) (st : Stack)
    (future : List Observation) (l : Label) :
    advance b ⟨a.read future :: cs,st⟩ l =
      (advanceJob a b st l).map (fun d => d.read future :: cs) := by
  cases ha : a.job with
  | wait => simp [advance,Task.read,ha,advanceJob]
  | run script =>
    cases script with
    | done => cases l <;> simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input]
    | tick n go =>
      cases l with
      | answer => simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input]
      | automatic m =>
        by_cases ok : n = m
        · subst m
          cases gate : startsNative (.automatic n) <;>
            simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input,next,gate,Process.state]
        · simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input,ok]
    | ask k go =>
      cases l with
      | automatic => simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input]
      | answer j yes =>
        by_cases ok : k = j
        · subst j
          simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input,next,startsNative,Process.state]
        · by_cases owner : j.owner = k.owner <;>
            simp [advance,Task.read,ha,advanceJob,acceptLabel,Script.run,Ruleset.Cursor.move,input,ok,owner]

theorem deliver_exact {r : List Observation} {as : List Task} {cs : List Call}
    (h : Related 0 r as cs) (v : View) :
    Related 0 r (deliverTo v as) (deliver v cs) := by
  cases h with
  | nil => exact .nil
  | @cons a future d r as cs look tail =>
    unfold deliverTo deliver
    cases hj : a.job <;> cases hn : a.notice.isSome <;>
      simp only [Task.read,hj,hn,if_true,Bool.false_eq_true,if_false] <;>
      first | exact (by simpa only [Task.read,hj] using Related.cons (a := a) look tail)
            | exact (by simpa only [Task.read,hj] using
                Related.cons (a := {a with required := some v,notice := none}) look tail)

structure Sees (p q : State) : Prop where
  atHost : p.atHost = q.atHost
  callback : ∀ v e, Replay.callback p v e = Replay.callback q v e
  paused : p.paused = q.paused
  awaiting : p.awaiting = q.awaiting
  closed : p.closed = q.closed

theorem read_shadow {s : Context} {p : State} {r : List Observation}
    (ok : Matches r s p) : Sees s.shadow p := by
  obtain ⟨as,st⟩ := s
  obtain ⟨cs,st'⟩ := p
  obtain ⟨rfl,h⟩ := ok
  cases h with
  | nil => constructor <;> intros <;> rfl
  | @cons a future d r as cs look tail =>
    cases hj : a.job with
    | wait =>
      constructor <;> intros <;> simp [Context.shadow,Task.peek,Task.read,hj,State.atHost,
        State.paused,State.awaiting,State.closed,callback]
    | run f =>
      cases f <;> constructor <;> intros <;> simp [Context.shadow,Task.peek,Task.read,hj,Script.run,
        State.atHost,State.paused,State.awaiting,State.closed,callback]

theorem Sees.choice {p q : State} (ok : Sees p q) (e : Entry) :
    nextChoice p e = nextChoice q e := by rw [nextChoice,nextChoice,ok.awaiting]

theorem Sees.boundary {p q : State} (ok : Sees p q) (t : Frame) :
    aligned p t = aligned q t := by rw [aligned,aligned,ok.awaiting,ok.paused,ok.closed]

inductive Sync {α β : Type} (R : α → β → Prop) : Option α → Option β → Prop where
  | none : Sync R none none
  | some {a b} : R a b → Sync R (some a) (some b)

theorem readOne_exact (b : Library) (n : Nat) (o : Observation) (r : List Observation)
    {s : Context} {p : State} (ok : Matches (o :: r) s p) :
    Sync (Matches r) (readOne b n s o) (change b n Deck.size p o r) := by
  have seen := read_shadow ok
  obtain ⟨as,st⟩ := s
  obtain ⟨cs,st'⟩ := p
  change st = st' ∧ Related 0 (o :: r) as cs at ok
  obtain ⟨rfl,h⟩ := ok
  cases o with
  | query v e lo hi value =>
    rw [readOne,change,seen.atHost]
    split
    · exact .some ⟨rfl,shift h (fun k => by simp [returned])⟩
    · exact .none
  | begin v e =>
    rw [readOne,change,seen.atHost,seen.callback]
    split
    · apply Sync.some
      refine ⟨rfl,?_⟩
      rw [← run_schedule b (available b st n) e ⟨v,r⟩]
      exact Related.cons (a := ⟨0,v,.run (schedule b (available b st n) e v),st,none,none⟩)
        (future := r) rfl (shift h (fun k => by rw [returned]; simp [Nat.add_comm]))
    · exact .none
  | step l =>
    cases h with
    | nil => exact .none
    | @cons a future _ _ as cs look tail =>
      simp only [readOne,change,advance_exact]
      cases head : advanceJob a b st l with
      | none => exact .none
      | some d =>
        cases scanOne b st l with
        | none => exact .none
        | some st' =>
          exact .some ⟨rfl,.cons (look.trans (by simp [returned])) (shift tail (fun k => by simp [returned]))⟩
  | finish =>
    cases h with
    | nil => exact .none
    | @cons a future _ _ as cs look tail =>
      have lower : Related 0 r as cs := shift tail (fun k => by simp [Nat.add_comm,returned])
      cases hj : a.job with
      | wait go =>
        cases hf : go (result ⟨a.view,future⟩).view <;>
          simp [readOne,change,endCall,Task.read,hj,hf,Script.run] <;> exact .none
      | run f =>
        cases f with
        | tick | ask => simp [readOne,change,endCall,Task.read,hj,Script.run] <;> exact .none
        | done =>
          simp only [readOne,change,endCall,Task.read,hj,Script.run,Bool.not_false,Bool.true_and,
            Process.state]
          split
          · exact .some ⟨rfl,deliver_exact lower a.view⟩
          · exact .none
  | output v =>
    cases h with
    | nil =>
      simp [readOne,change,resumeCall]
      exact .none
    | @cons a future _ _ as cs look tail =>
      cases hj : a.job with
      | run f =>
        simp [readOne,change,resumeCall,Task.read,hj]
        exact .none
      | wait go =>
        have value : result ⟨a.view,future⟩ = ⟨v,r⟩ := by simp [result,look,returned]
        have later : Related 1 r as cs := shift tail (fun k => by simp [Nat.add_comm,returned])
        simp only [readOne,change,resumeCall,Task.read,hj,value,run_state,beq_self_eq_true,
          Bool.true_and,Bool.and_true,Bool.and_eq_true]
        by_cases valid : v.people.length == n
        · simp only [valid,true_and,if_true]
          split
          · apply Sync.some
            refine ⟨rfl,?_⟩
            exact Related.cons (a := {a with view := v,job := .run (go v),required := none})
              (future := r) rfl later
          · exact .none
        · simp only [valid,false_and,if_false,Bool.false_eq_true]
          exact .none

def journal (b : Library) (n : Nat) (s : Context) : List Observation → Option Context
  | [] => some s
  | o :: os => (readOne b n s o).bind (fun d => journal b n d os)

theorem journal_exact (b : Library) (n : Nat) (xs rest : List Observation)
    {s : Context} {p : State} (ok : Matches (xs ++ rest) s p) :
    Sync (Matches rest) (journal b n s xs) (Replay.walk b n Deck.size p xs (xs ++ rest)) := by
  induction xs generalizing s p with
  | nil => exact .some ok
  | cons o xs ih =>
    rw [journal,Replay.walk,List.cons_append,List.tail_cons]
    have pair := readOne_exact b n o (xs ++ rest) ok
    generalize readOne b n s o = a at pair ⊢
    generalize change b n Deck.size p o (xs ++ rest) = d at pair ⊢
    cases pair with
    | none => exact .none
    | some h => exact ih h

def segment (b : Library) (n : Nat) (s : Context) (e : Entry) : Option Context :=
  if nextChoice s.shadow e then
    (journal b n s e.next.journal).bind fun d => if aligned d.shadow e.next then some d else none
  else none

def inspect (b : Library) (n : Nat) (s : Context) : List Entry → Option Context
  | [] => some s
  | e :: es => (segment b n s e).bind (fun d => inspect b n d es)

theorem inspect_exact (b : Library) (n : Nat) (es : List Entry)
    {s : Context} {p : State} (ok : Matches (observations es) s p) :
    Sync (Matches []) (inspect b n s es) (inspectMoves b n p es) := by
  induction es generalizing s p with
  | nil => exact .some ok
  | cons e es ih =>
    have flatten : observations (e :: es) = e.next.journal ++ observations es := List.flatMap_cons
    rw [inspect,segment,(read_shadow ok).choice,inspectMoves,flatten,inspectSegments]
    rw [flatten] at ok
    split
    · rw [List.drop_left]
      have pair := journal_exact b n e.next.journal (observations es) ok
      generalize journal b n s e.next.journal = x at pair ⊢
      generalize Replay.walk b n Deck.size p e.next.journal (e.next.journal ++ observations es) = y at pair ⊢
      cases pair with
      | none => exact .none
      | some h =>
        simp only [Option.some_bind,(read_shadow h).boundary]
        split
        · exact ih h
        · exact .none
    · exact .none

end Online

/-- No command history is kept in a checkpoint. Only the live decision
frame, the opening library and seat count, and suspended calls survive. -/
structure Cursor where
  private mk ::
  book : Library
  seats : Nat
  frame : Frame
  context : Online.Context

def start (initial : Frame) : Option Cursor :=
  if initial.journal.isEmpty && opening initial then
    some ⟨initial.book,initial.people.length,initial,{}⟩
  else none

def step (c : Cursor) (e : Entry) : Option Cursor :=
  if JournalLoadout.check c.frame e.next && accepts c.frame e then
    (Online.segment c.book c.seats c.context e).map (fun d => ⟨c.book,c.seats,e.next,d⟩)
  else none

def finish (c : Cursor) : Option Frame :=
  if aligned c.context.shadow c.frame then some c.frame else none

def fork (c : Cursor) (alternative : Entry) : Option Frame := (step c alternative).bind finish

def advance (c : Cursor) : List Entry → Option Cursor
  | [] => some c
  | e :: es => (step c e).bind (fun d => advance d es)

def scan (initial : Frame) (es : List Entry) : Option Cursor :=
  (start initial).bind (fun c => advance c es)

theorem advance_append (c : Cursor) (xs ys : List Entry) :
    advance c (xs ++ ys) = (advance c xs).bind (fun d => advance d ys) := by
  induction xs generalizing c with
  | nil => rfl
  | cons e xs ih =>
    rw [List.cons_append,advance,advance]
    cases step c e with
    | none => rfl
    | some d => exact ih d

theorem scan_step (initial : Frame) (xs : List Entry) (e : Entry) :
    scan initial (xs ++ [e]) = (scan initial xs).bind (fun c => step c e) := by
  unfold scan
  cases start initial with
  | none => rfl
  | some c => simp only [Option.some_bind,advance_append,advance,Option.bind_some]

private theorem advance_eq (c : Cursor) (es : List Entry) :
    (advance c es).bind finish =
      if JournalLoadout.walk c.frame es then
        match replay c.frame es, Online.inspect c.book c.seats c.context es with
        | some t,some d => if aligned d.shadow t then some t else none
        | _,_ => none
      else none := by
  induction es generalizing c with
  | nil => rfl
  | cons e es ih =>
    rw [advance,step,JournalLoadout.walk,replay,Online.inspect]
    cases JournalLoadout.check c.frame e.next <;> cases accepts c.frame e <;>
      simp only [Bool.false_and,Bool.true_and,Bool.false_eq_true,if_false,if_true,Option.none_bind]
    · split <;> rfl
    · cases Online.segment c.book c.seats c.context e with
      | none =>
        cases replay e.next es <;> split <;> rfl
      | some d => exact ih ⟨c.book,c.seats,e.next,d⟩

theorem scan_eq (initial : Frame) (es : List Entry) :
    (scan initial es).bind finish = audited initial es false := by
  unfold scan start audited verifyPrefix
  cases initial.journal.isEmpty <;> cases opening initial <;>
    simp only [Bool.false_and,Bool.true_and,Bool.false_eq_true,if_false,if_true,
      Option.none_bind,Option.some_bind]
  · split <;> rfl
  rw [advance_eq]
  have same := Online.inspect_exact initial.book initial.people.length es
    (s := {}) (p := {}) ⟨rfl,.nil⟩
  dsimp only
  generalize Online.inspect initial.book initial.people.length {} es = a at same ⊢
  generalize inspectMoves initial.book initial.people.length {} es = d at same ⊢
  cases JournalLoadout.walk initial es <;> cases replay initial es <;>
    cases same with
    | none => rfl
    | some h => simp only [Bool.false_eq_true,if_false,if_true,(Online.read_shadow h).boundary]

/-- A sibling check has exactly the same result as replaying the real
opening and all its preceding commands, including on rejected branches. -/
theorem fork_eq {initial : Frame} {xs : List Entry} {c : Cursor}
    (checked : scan initial xs = some c) (alternative : Entry) :
    fork c alternative = audited initial (xs ++ [alternative]) false := by
  rw [← scan_eq,scan_step,checked]
  rfl

private theorem opening_aligned {s : Frame} (ok : opening s = true) :
    aligned {} s = true := by
  have first := (opening_iff s).mp ok
  have valid := first.1.registry.2.2.2.2.1
  have empty : s.ruleAnswer? = none := by
    cases key : s.ruleAnswer? with
    | none => rfl
    | some k => simp [Frame.validRuleAnswer,key,first.2.2.1] at valid
  rw [aligned,empty]
  simp [State.paused,State.closed,State.awaiting]

theorem step_ready {c d : Cursor} {e : Entry} (ok : step c e = some d) :
    finish d = some d.frame := by
  unfold step Online.segment at ok
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  cases h : Online.journal c.book c.seats c.context e.next.journal with
  | none => simp [h] at ok
  | some ctx =>
    rw [h,Option.some_bind] at ok
    split at ok <;> try contradiction
    rename_i ready
    cases ok
    exact if_pos ready

private theorem advance_ready {c d : Cursor} {es : List Entry} (ready : finish c = some c.frame)
    (ok : advance c es = some d) : finish d = some d.frame := by
  induction es generalizing c with
  | nil => cases ok; exact ready
  | cons e es ih =>
    rw [advance,Option.bind_eq_some] at ok
    obtain ⟨mid,first,rest⟩ := ok
    exact ih (step_ready first) rest

theorem scan_audited {initial : Frame} {xs : List Entry} {c : Cursor}
    (checked : scan initial xs = some c) : audited initial xs false = some c.frame := by
  rw [← scan_eq,checked,Option.some_bind]
  unfold scan start at checked
  split at checked
  · rename_i valid
    rw [Option.some_bind] at checked
    refine advance_ready ?_ checked
    exact if_pos (opening_aligned ((Bool.and_eq_true _ _).mp valid).2)
  · contradiction

theorem checkpoint {initial : Frame} {xs : List Entry} {c : Cursor}
    (checked : scan initial xs = some c) :
    Guarantees initial c.frame xs ∧ JournalLoadout.walk initial xs ∧
    ∃ p, inspectMoves initial.book initial.people.length {} xs = some p ∧ aligned p c.frame := by
  have ok := scan_audited checked
  obtain ⟨pre,p,seen,ready,_⟩ := audited_sound ok
  exact ⟨verified pre,JournalLoadout.accepted ok,p,seen,ready⟩

end OpenSha.Kernel.Sibling
