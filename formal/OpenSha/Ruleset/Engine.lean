import OpenSha.Ruleset.Agenda
import OpenSha.Ruleset.Process

namespace OpenSha.Ruleset
open Process

/-- Trusted primitive interface. A pack supplies neither of these functions.
A primitive may report any finite number of reactions. Only the bus chooses
who may run for them. A direct signal is handled by the kernel itself. -/
structure Host (σ : Type) where
  view : σ → View
  apply : σ → Signal → Key → Operation → σ × List Signal

variable {σ : Type}

def Host.perform (h : Host σ) (s : σ) (e : Signal) (key : Key) : Operation → σ × List Signal
  | .signal name => (s,[{e with point := "signal/" ++ name, actor := key.owner}])
  | op => h.apply s e key op

def Host.Preserves (h : Host σ) (I : σ → Prop) :=
  ∀ s, I s → ∀ e k op, I (h.apply s e k op).1

def serial {α : Type} (action : α → σ → Process σ) : List α → σ → Process σ
  | [], s => .done s
  | x :: xs, s => (action x s).bind (serial action xs)

theorem serial_safe {α : Type} (I : σ → Prop) {action : α → σ → Process σ}
    (ok : ∀ a s, I s → (action a s).Throughout I) (xs : List α) (s : σ) (start : I s) :
    (serial action xs s).Throughout I := by
  induction xs generalizing s with
  | nil => exact start
  | cons x xs ih => exact bind_safe (ok x s start) ih

/-- The structural interpreter for every authored program. A test reads the
live public view. Owners that die or cease to exist cannot be asked to act.
The host does not see the program or the parent continuation. -/
def eval (h : Host σ) (child : Signal → σ → Process σ) (e : Signal) (k : Key) :
    Program → σ → Process σ
  | .skip, s => .done s
  | .seq x y, s => (eval h child e k x s).bind (eval h child e k y)
  | .branch g yes no, s => if g.test (h.view s) e k
      then eval h child e k yes s else eval h child e k no s
  | .ask yes no, s => if eligible (h.view s) k then
      .ask s k (fun b => if b then eval h child e k yes s else eval h child e k no s)
    else .done s
  | .act op, s => if eligible (h.view s) k then
      .tick s (.execute k op) (fun _ =>
        let out := h.perform s e k op
        serial child out.2 out.1)
    else .done s

theorem eval_safe {h : Host σ} {child : Signal → σ → Process σ} {I : σ → Prop}
    (primitive : h.Preserves I) (nested : ∀ e s, I s → (child e s).Throughout I)
    (e : Signal) (k : Key) (body : Program) (s : σ) (start : I s) :
    (eval h child e k body s).Throughout I := by
  induction body generalizing s with
  | skip => exact start
  | seq _ _ ih jh => exact bind_safe (ih s start) jh
  | branch g y n ih jh =>
    rw [eval]
    split
    · exact ih s start
    · exact jh s start
  | ask y n ih jh =>
    rw [eval]
    split
    · refine ⟨start,?_⟩
      intro b; cases b
      · exact jh s start
      · exact ih s start
    · exact start
  | act op =>
    rw [eval]
    split
    · have next : I (h.perform s e k op).1 := by
        cases op <;> first | exact start | exact primitive s start e k _
      exact ⟨start,fun _ => serial_safe I nested _ _ next⟩
    · exact start

def handler (h : Host σ) (book : Library) (e : Signal) (k : Key)
    (child : Signal → σ → Process σ) (s : σ) : Process σ :=
  if enabled book (h.view s) e false k then
    .tick s (.entered k) (fun _ =>
      (eval h child e k (bodyOf book k) s).bind
        (fun final => .tick final (.returned k) (fun _ => .done final)))
  else .tick s (.omitted k) (fun _ => .done s)

/-- A new event removes just the active binding from the parent pool.
The rest of the parent queue retains the original pool. No arbitrary depth
limit or user-supplied termination witness is used. -/
def dispatch (h : Host σ) (book : Library) (available : List Key) (e : Signal) (s : σ) :
    Process σ :=
  let todo := queue book available (h.view s) e
  .tick s (.opened e (h.view s).anchor todo) (fun _ =>
    (serial (fun k : { k // k ∈ todo } =>
      handler h book e k.val (dispatch h book (available.erase k.val)))
      todo.attach s).bind (fun t => .tick t (.closed e) (fun _ => .done t)))
termination_by available.length
decreasing_by exact smaller_pool k.property

def start (h : Host σ) (book : Library) (e : Signal) (s : σ) :=
  dispatch h book (pool book (h.view s).people.length) e s

theorem handler_safe {h : Host σ} {child : Signal → σ → Process σ} {I : σ → Prop}
    (primitive : h.Preserves I) (nested : ∀ e s, I s → (child e s).Throughout I)
    (b : Library) (e : Signal) (k : Key) (s : σ) (initial : I s) :
    (handler h b e k child s).Throughout I := by
  rw [handler]
  split
  · refine ⟨initial,?_⟩
    intro u
    exact bind_safe (eval_safe primitive nested e k _ s initial) (fun _ i => ⟨i,fun _ => i⟩)
  · exact ⟨initial,fun _ => initial⟩

theorem dispatch_safe {h : Host σ} {I : σ → Prop} (primitive : h.Preserves I)
    (b : Library) (xs : List Key) (e : Signal) (s : σ) (initial : I s) :
    (dispatch h b xs e s).Throughout I := by
  rw [dispatch]
  refine ⟨initial,?_⟩
  intro u
  refine bind_safe (serial_safe I ?_ _ s initial) (fun _ i => ⟨i,fun _ => i⟩)
  intro k t good
  exact handler_safe primitive (dispatch_safe primitive b (xs.erase k.val)) _ _ _ _ good
termination_by xs.length
decreasing_by exact smaller_pool k.property

/-- The modular extension theorem. The premise on primitives is paid once
by the host, not once per skill. No postcondition on the output of a pack
and no enumeration of sample games occurs in this statement. -/
theorem extension_safe {h : Host σ} {I : σ → Prop} (primitive : h.Preserves I)
    (book : Library) (event : Signal) (s : σ) (initial : I s) :
    (start h book event s).Throughout I :=
  dispatch_safe primitive _ _ _ _ initial

end OpenSha.Ruleset
