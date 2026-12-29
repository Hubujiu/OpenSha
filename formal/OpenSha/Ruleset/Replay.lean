import OpenSha.UnifiedTransfer
import OpenSha.Ruleset.Prefix
import OpenSha.Ruleset.Observation
import OpenSha.Ruleset.Transfer
import OpenSha.Ruleset.Contract
import OpenSha.Ruleset.MarkLedger

/-!
The live host is allowed to implement its own physical effects. For this
refinement check the input of a primitive is a public view; its return
value is the next public view recorded by the host. All OTHER steps must
be generated exactly by the Lean interpreter, including nested user
signals, eligibility checks, choices, and continuations.

During a native operation (e.g. rescue), nested native transactions run
with the active ancestors excluded. The parent cannot emit a label before
receiving its own output. Open transactions may be suspended at a real
question or at a native call. An empty journal cannot close an open call.
-/
namespace OpenSha.Ruleset.Replay
open Process

structure Tape where
  view : View
  future : List Observation

/-- Skip nested host transactions. No result is guessed when auditing an
unfinished prefix: the output gate remains closed until the host returns. -/
def returned (depth : Nat) : List Observation → Option Tape
  | [] => none
  | .begin .. :: tail => returned (depth+1) tail
  | .finish :: tail => match depth with
    | 0 => none
    | n+1 => returned n tail
  | .output v :: tail => if depth = 0 then some ⟨v,tail⟩ else returned depth tail
  | _ :: tail => returned depth tail

def reader : Host Tape :=
  ⟨Tape.view,fun s _ _ _ => ((returned 0 s.future).getD s,[])⟩

def startsNative : Label → Bool
  | .automatic (.execute _ (.signal _)) => false
  | .automatic (.execute ..) => true
  | _ => false

def input (c : Cursor Tape) : Label → Input
  | .automatic _ => .advance
  | .answer k b => .reply ⟨c.serial,k.owner,b⟩

def acceptLabel (c : Cursor Tape) (l : Label) : Option (Cursor Tape) :=
  match c.move (input c l) with
  | none => none
  | some (actual,next) => if actual = l then some next else none

theorem acceptLabel_iff (c d : Cursor Tape) (l : Label) :
    acceptLabel c l = some d ↔ c.move (input c l) = some (l,d) := by
  rw [acceptLabel]
  cases c.move (input c l) with
  | none => simp
  | some pair =>
    obtain ⟨a,b⟩ := pair
    by_cases eq : a = l <;> simp [eq]

theorem accepted_step {c d : Cursor Tape} {l : Label} (ok : acceptLabel c l = some d) :
    d.serial = c.serial+1 ∧ d.work.height < c.work.height ∧
    ∀ xs t, Runs d.work xs t → Runs c.work (l :: xs) t := by
  have actual := (acceptLabel_iff c d l).mp ok
  have step := Cursor.one_step actual
  exact ⟨step.1,step.2.1,fun _ _ => Cursor.move_prefix actual⟩

structure Call where
  cursor : Cursor Tape
  outside : Bool
  parent : Stack
  required : Option View
  notice : Option Signal

structure State where
  calls : List Call := []
  stack : Stack := []

def State.atHost (s : State) : Bool := (s.calls.head?.map (fun c => c.outside && c.required.isNone)).getD true

def State.closed (s : State) : Bool := s.calls.isEmpty && s.stack.isEmpty

def State.paused (s : State) : Bool :=
  match s.calls with
  | [] => s.stack.isEmpty
  | c :: _ => if c.outside then c.required.isNone else match c.cursor.work with
    | .ask .. => true
    | _ => false

def State.awaiting (s : State) : Option (Key × View) := do
  let c ← s.calls.head?
  if c.outside then none else
  match c.cursor.work with
  | .ask t k _ => some (k,t.view)
  | _ => none

def available (b : Library) (st : Stack) (n : Nat) :=
  (pool b n).filter fun k => !st.contains (.active k)

theorem available_exact (b : Library) (st : Stack) (n : Nat) (k : Key) :
    k ∈ available b st n ↔ k ∈ pool b n ∧ Marker.active k ∉ st := by
  simp [available]

theorem root_balanced {b : Library} (unique : Unique b) (st : Stack)
    (e : Signal) (t : Tape) :
    Follows b (dispatch reader b (available b st t.view.people.length) e t) st st :=
  balanced reader b _ ((pool_unique unique _).sublist List.filter_sublist) st
    (fun k h => ((available_exact _ _ _ k).mp h).2) _ _

def askQuery (b : Library) (v : View) (e : Signal) (lo hi : Int) : Int :=
  Modifiers.query b (pool b v.people.length) v e ⟨lo,hi⟩ e.amount

def domain (cards : Nat) (point : String) (lo hi : Int) :=
  ((point == "@attackDistance" || point == "@distance" || point == "@reach" || point == "@handLimit") && lo == 1 && hi == 65535) ||
  ((point == "@maxCharge" || point == "@damage" || point == "@aiOrder" || point == "@aiValue" || point == "@aiUseful") &&
    lo == 0 && hi == 255) ||
  (point == "@cardName" && lo == 0 && hi == 21) ||
  (point == "@nature" && lo == 0 && hi == 2) ||
  (gates.contains point && lo == 0 && hi == 1) ||
  (point == "@suit" && lo == 0 && hi == 3) ||
  (point == "@rank" && lo == 1 && hi == 13) ||
  (point == "@cardUsable" && lo == 0 && hi == 65535) ||
  (point == "@selectTarget" && lo == 1 && hi == 3) ||
  (point == "@drawCount" && lo == 0 && hi == cards)

def resumeCall (s : State) (v : View) : Option State :=
  match s.calls with
  | c :: cs => if c.outside && c.notice.isNone && c.cursor.work.state.view == v && (c.required.isNone || c.required == some v) then
      some {s with calls := {c with outside := false,required := none} :: cs}
    else none
  | [] => none

/-- An exact draw, judgement claim or heal may have one post-effect
window. Its *input* must already equal the verified primitive result.
Only that window's final state may be returned to the suspended caller. -/
def callback (s : State) (v : View) (e : Signal) : Bool :=
  match s.calls with
  | c :: _ => c.outside && c.required == some v && c.notice == some e
  | [] => false

theorem callback_exact {c : Call} {cs : List Call} {st : Stack} {v : View} {e : Signal}
    (ok : callback ⟨c :: cs,st⟩ v e) :
    c.outside = true ∧ c.required = some v ∧ c.notice = some e := by
  simpa [callback,and_assoc] using ok

def deliver (v : View) : List Call → List Call
  | [] => []
  | c :: cs => if c.notice.isSome then {c with required := some v, notice := none} :: cs else c :: cs

theorem one_delivery {c : Call} {cs : List Call} {st : Stack} {v t : View} {e : Signal}
    (ok : callback ⟨c :: cs,st⟩ v e) :
    deliver t (c :: cs) = {c with required := some t, notice := none} :: cs ∧
    ∀ x y, callback ⟨deliver t (c :: cs),st⟩ x y = false := by
  simp [deliver,(callback_exact ok).2.2,callback]

def endCall (s : State) : Option State :=
  match s.calls with
  | c :: cs =>
    match c.cursor.work with
    | .done _ => if !c.outside && s.stack == c.parent then some {s with calls := deliver c.cursor.work.state.view cs} else none
    | _ => none
  | [] => none

def expected (v : View) (st : Stack) (l : Label) : Option View :=
  match st,l with
  | .active _ :: .pending e _ :: _, .automatic (.execute k op) =>
    UnifiedTransfer.project v (UnifiedLowering.lower v e k "" op)
  | _, _ => none

theorem expected_exact (v : View) (st : Stack) (e : Signal) (k holder : Key)
    (pending : List Key) (op : Operation) :
    expected v (.active holder :: .pending e pending :: st) (.automatic (.execute k op)) =
      Transfer.exactResult v e k op :=
  UnifiedTransfer.exact v e k "" op

def notice (b : Library) (v : View) (st : Stack) (l : Label) (result : Option View) :
    Option Signal := do
  let t ← result
  let (.active _ :: .pending e _ :: _) := st | none
  let .automatic (.execute k op) := l | none
  let (w,point) ← match op with
    | .draw w _ | .takeJudgement w => some (w,"获得牌后")
    | .heal w _ => some (w,"回复体力后")
    | .loseHp w _ => some (w,"体力流失后")
    | _ => none
  let i ← w.resolve v e k
  let old ← v.people[i]?
  let next ← t.people[i]?
  let amount := if point = "回复体力后" then (next.hp - old.hp).toNat
    else if point = "体力流失后" then (old.hp - next.hp).toNat else next.hand - old.hand
  if 0 < amount && b.any (fun r => r.point == point) then
    some ⟨point,i,none,"","",amount,none⟩
  else none

theorem simple_result {v : View} {c : Call} {cs : List Call} {st : Stack} {out : State}
    {observed : View} (expectedResult : c.required = some v)
    (ok : resumeCall ⟨c :: cs,st⟩ observed = some out) : observed = v := by
  simp [resumeCall,expectedResult] at ok
  exact ok.1.2.symm

theorem no_interruption {v : View} {c : Call} {cs : List Call} {st : Stack}
    (result : c.required = some v) : (State.mk (c :: cs) st).atHost = false := by
  simp [State.atHost,result]

def advance (b : Library) (s : State) (l : Label) : Option (List Call) :=
  match s.calls with
  | [] => none
  | c :: cs =>
    if c.outside then none else
      let v := c.cursor.work.state.view
      let req := expected v s.stack l
      (acceptLabel c.cursor l).map fun d => ⟨d,startsNative l,c.parent,req,notice b v s.stack l req⟩ :: cs

def change (b : Library) (seats cards : Nat) (s : State)
    (o : Observation) (tail : List Observation) : Option State :=
  match o with
  | .begin v e =>
    if (s.atHost || callback s v e) && v.people.length == seats && timings.contains e.point &&
        b.any (fun r => r.point == e.point) then
      let p := dispatch reader b (available b s.stack seats) e ⟨v,tail⟩
      some {s with calls := ⟨⟨0,p⟩,false,s.stack,none,none⟩ :: s.calls}
    else none
  | .step l => do
    let cs ← advance b s l
    let st ← scanOne b s.stack l
    return ⟨cs,st⟩
  | .output v => if v.people.length == seats then resumeCall s v else none
  | .finish => endCall s
  | .query v e lo hi result =>
    if s.atHost && v.people.length == seats && domain cards e.point lo hi &&
        askQuery b v e lo hi == result then some s else none

/-- External actions can cause nested calls, but may never continue the
suspended program until after the action has finished. -/
theorem outside_blocks (b : Library) (n m : Nat) (c : Call) (cs : List Call)
    (st : Stack) (h : c.outside) (l : Label) (tail : List Observation) :
    change b n m ⟨c::cs,st⟩ (.step l) tail = none := by
  simp [change,advance,h]

theorem query_exact {b : Library} {n m : Nat} {s t : State} {v : View}
    {e : Signal} {lo hi value : Int} {tail : List Observation}
    (ok : change b n m s (.query v e lo hi value) tail = some t) :
    s = t ∧ domain m e.point lo hi ∧ askQuery b v e lo hi = value := by
  rw [change] at ok
  split at ok
  · rename_i yes
    simp only [Bool.and_eq_true,beq_iff_eq] at yes
    exact ⟨Option.some.inj ok,yes.1.2,yes.2⟩
  · contradiction

def label : Observation → Option Label
  | .step l => some l
  | _ => none

def walk (b : Library) (n m : Nat) (s : State) :
    List Observation → List Observation → Option State
  | [], _ => some s
  | x :: xs, future => (change b n m s x future.tail).bind fun d => walk b n m d xs future.tail

theorem change_scan {b : Library} {n m : Nat} {s t : State} {x : Observation}
    {tail : List Observation} (ok : change b n m s x tail = some t) :
    scan b s.stack (label x).toList = some t.stack := by
  cases x with
  | step l =>
    obtain ⟨cs,_,st,h,eq⟩ := (show ∃ cs, advance b s l = some cs ∧
        ∃ st, scanOne b s.stack l = some st ∧ (⟨cs,st⟩ : State) = t by
      simpa [change,Option.bind_eq_some] using ok)
    subst t
    simp [label,scan,h]
  | begin =>
    rw [change] at ok
    split at ok
    · cases ok; rfl
    · contradiction
  | query => rw [← (query_exact ok).1]; rfl
  | output =>
    simp only [change,resumeCall] at ok
    split at ok <;> try contradiction
    split at ok <;> try contradiction
    split at ok <;> try contradiction
    cases ok; rfl
  | finish =>
    simp only [change,endCall] at ok
    split at ok <;> try contradiction
    split at ok <;> try contradiction
    split at ok <;> try contradiction
    cases ok; rfl

theorem walk_scan {b : Library} {n m : Nat} {s t : State} {xs future : List Observation}
    (ok : walk b n m s xs future = some t) :
    scan b s.stack (xs.filterMap label) = some t.stack := by
  induction xs generalizing s future with
  | nil => cases ok; rfl
  | cons x xs ih =>
    rw [walk,Option.bind_eq_some] at ok
    obtain ⟨mid,left,right⟩ := ok
    have head := change_scan left
    have decomp : (x :: xs).filterMap label = (label x).toList ++ xs.filterMap label := by
      cases x <;> rfl
    rw [decomp,scan_append,head]
    exact ih right

/-- A self-contained public journal for a custom table. For an identity
match use Kernel.audited, which additionally certifies the private ledgers. -/
structure Bundle where
  pack : Pack
  seats : Nat
  cards : Nat
  journal : List Observation
  deriving Lean.FromJson, Lean.ToJson

def check (x : Bundle) : Bool :=
  x.pack.ok && 0 < x.seats &&
  ((walk x.pack.rules x.seats x.cards {} x.journal x.journal).map State.closed).getD false &&
  (MarkLedger.walk x.pack.rules x.seats [] x.journal).isSome

/-- A self-contained journal starts with no persistent marks. Every observed
    public view must agree with the preceding writes across all root calls. -/
theorem check_marks {x : Bundle} (ok : check x) :
    ∃ held, MarkLedger.walk x.pack.rules x.seats [] x.journal = some held ∧
      ∀ k, MarkLedger.persistent x.pack.rules k = true →
        (k ∈ held ↔ MarkLedger.issued k ∈ x.journal) := by
  have seen := (Bool.and_eq_true _ _).mp ok |>.2
  cases result : MarkLedger.walk x.pack.rules x.seats [] x.journal with
  | none => simp [result] at seen
  | some held =>
    refine ⟨held,rfl,?_⟩
    intro k keep
    simpa using MarkLedger.walk_iff result keep

theorem check_sound {x : Bundle} (ok : check x) :
    Unique x.pack.rules ∧ scan x.pack.rules [] (x.journal.filterMap label) = some [] := by
  simp only [check,Bool.and_eq_true] at ok
  have pack := ok.1.1.1
  simp only [Pack.ok,Bool.and_eq_true] at pack
  refine ⟨approved_unique pack.1.1.2,?_⟩
  cases h : walk x.pack.rules x.seats x.cards {} x.journal x.journal with
  | none => simp [h] at ok
  | some st =>
    have closed := ok.1.2
    simp [h,State.closed] at closed
    have balanced := walk_scan h
    rw [closed.2] at balanced
    exact balanced

end OpenSha.Ruleset.Replay
