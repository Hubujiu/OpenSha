import OpenSha.Ruleset.Port

/-!
A second, executable description of the event discipline. The interpreter
uses higher-order continuations. The monitor knows only an explicit stack
and a stream of observations. Every run, including its interrupted
prefixes, is accepted by this monitor.
-/
namespace OpenSha.Ruleset
open Process

inductive Marker where
  | pending (signal : Signal) (rest : List Key)
  | active (key : Key)
  deriving Repr, DecidableEq, Lean.ToJson, Lean.FromJson

abbrev Stack := List Marker
def Free (keys : List Key) (st : Stack) := ∀ k ∈ keys, Marker.active k ∉ st
def Fresh (b : Library) (a : Nat) (keys : List Key) (st : Stack) :=
  keys.Nodup ∧ keys.Pairwise (fun x y => prior (priorities b) a false x y = true) ∧ Free keys st

instance (b : Library) (a : Nat) (ks : List Key) (st : Stack) : Decidable (Fresh b a ks st) := by
  unfold Fresh Free
  infer_instance

def scanOne (b : Library) (st : Stack) (l : Label) : Option Stack :=
  match l,st with
  | .automatic (.opened e anchor qs),_ =>
    if Fresh b anchor qs st then some (.pending e qs :: st) else none
  | .automatic (.entered k),.pending e (x::xs) :: rest =>
    if k = x then some (.active k :: .pending e xs :: rest) else none
  | .automatic (.omitted k),.pending e (x::xs) :: rest =>
    if k = x then some (.pending e xs :: rest) else none
  | .automatic (.execute k _),.active x :: _
  | .answer k _,.active x :: _ => if k = x then some st else none
  | .automatic (.returned k),.active x :: rest => if k = x then some rest else none
  | .automatic (.closed e),.pending f [] :: rest => if e = f then some rest else none
  | _,_ => none

def scan (b : Library) : Stack → List Label → Option Stack
  | st, [] => some st
  | st, x :: xs => (scanOne b st x).bind (fun next => scan b next xs)

theorem scan_append (b : Library) (st : Stack) (xs ys : List Label) :
    scan b st (xs ++ ys) = (scan b st xs).bind (fun mid => scan b mid ys) := by
  induction xs generalizing st with
  | nil => rfl
  | cons x xs ih =>
    simp only [List.cons_append,scan]
    cases scanOne b st x <;> simp [ih]

variable {σ : Type}

/-- Hoare triple for stack effects, quantified over all branches. -/
def Follows (b : Library) (p : Process σ) (st target : Stack) :=
  ∀ ⦃xs t⦄, Runs p xs t → scan b st xs = some target

theorem follows_bind {b : Library} {p : Process σ} {f : σ → Process σ} {st mid final : Stack}
    (first : Follows b p st mid) (thenDo : ∀ t, Follows b (f t) mid final) :
    Follows b (p.bind f) st final := by
  intro xs t run
  obtain ⟨pre,post,m,rfl,left,right⟩ := runs_bind.mp run
  rw [scan_append,first left]
  exact thenDo _ right

theorem follows_done (b : Library) (s : σ) (st : Stack) : Follows b (.done s) st st := by
  intro xs t run; cases run; rfl

theorem follows_tick {b : Library} {s : σ} {n : Note} {p : Unit → Process σ} {st mid last : Stack}
    (first : scanOne b st (.automatic n) = some mid) (rest : Follows b (p ()) mid last) :
    Follows b (.tick s n p) st last := by
  intro xs t run
  cases run with
  | tick tail => rw [scan,first]; exact rest tail

theorem follows_serial {α : Type} {b : Library} {action : α → σ → Process σ} {st : Stack}
    (ok : ∀ x s, Follows b (action x s) st st) (xs : List α) (s : σ) :
    Follows b (serial action xs s) st st := by
  induction xs generalizing s with
  | nil => exact follows_done _ _ _
  | cons x xs ih => exact follows_bind (ok _ _) ih

theorem follows_program {b : Library} {h : Host σ} {child : Signal → σ → Process σ}
    {k : Key} {st : Stack}
    (nested : ∀ e s, Follows b (child e s) (.active k :: st) (.active k :: st))
    (e : Signal) (code : Program) (s : σ) :
    Follows b (eval h child e k code s) (.active k :: st) (.active k :: st) := by
  induction code generalizing s with
  | skip => exact follows_done _ _ _
  | seq _ _ ih jh => exact follows_bind (ih s) jh
  | branch c y n ih jh =>
    rw [eval]; split
    · exact ih _
    · exact jh _
  | ask y n ih jh =>
    rw [eval]; split
    · intro xs t run
      cases run with
      | @ask _ _ _ _ _ answer tail =>
        rw [scan]
        simp only [scanOne,if_true,Option.bind_some]
        cases answer
        · exact jh _ tail
        · exact ih _ tail
    · exact follows_done _ _ _
  | act op =>
    rw [eval]; split
    · refine follows_tick (mid:=.active k :: st) (by simp [scanOne]) ?_
      exact follows_serial nested _ _
    · exact follows_done _ _ _

theorem handler_consumes_head {b : Library} {h : Host σ} {child : Signal → σ → Process σ}
    {k : Key} {st : Stack} {e : Signal} {todo : List Key}
    (nested : ∀ ev s, Follows b (child ev s) (.active k :: .pending e todo :: st)
      (.active k :: .pending e todo :: st)) (s : σ) :
    Follows b (handler h b e k child s) (.pending e (k :: todo) :: st) (.pending e todo :: st) := by
  rw [handler]
  split
  · refine follows_tick (mid:=.active k :: .pending e todo :: st) (by simp [scanOne]) ?_
    refine follows_bind (follows_program nested _ _ _) ?_
    intro t
    refine follows_tick (mid:=.pending e todo :: st) (by simp [scanOne]) (follows_done _ _ _)
  · refine follows_tick (mid:=.pending e todo :: st) (by simp [scanOne]) (follows_done _ _ _)

theorem free_child {xs : List Key} {st : Stack} (ok : xs.Nodup) (free : Free xs st)
    (k : Key) (e : Signal) (qs : List Key) :
    Free (xs.erase k) (.active k :: .pending e qs :: st) := by
  intro y mem
  have absent := free y (List.mem_of_mem_erase mem)
  have ne : y ≠ k := fun eq => ok.not_mem_erase (eq ▸ mem)
  simp [ne,absent]

theorem fresh_queue {xs : List Key} {st : Stack} (ok : xs.Nodup) (free : Free xs st)
    (b : Library) (v : View) (e : Signal) :
    Fresh b v.anchor (queue b xs v e) st :=
  ⟨queue_unique ok,ordered _ _ _ _,fun k mem => free k (queue_exact.mp mem).1⟩

theorem consume_queue {q : List Key} {b : Library} {e : Signal} {st : Stack}
    {action : { k // k ∈ q } → σ → Process σ}
    (one : ∀ k s rest, Follows b (action k s)
      (.pending e (k.val :: rest) :: st) (.pending e rest :: st))
    (items : List { k // k ∈ q }) (s : σ) :
    Follows b (serial action items s)
      (.pending e (items.map Subtype.val) :: st) (.pending e [] :: st) := by
  induction items generalizing s with
  | nil => exact follows_done _ _ _
  | cons k todo ih => exact follows_bind (one k s _) ih

theorem balanced (h : Host σ) (b : Library) (xs : List Key) (ok : xs.Nodup)
    (st : Stack) (free : Free xs st) (e : Signal) (s : σ) :
    Follows b (dispatch h b xs e s) st st := by
  rw [dispatch]
  let q := queue b xs (h.view s) e
  refine follows_tick (mid:=.pending e q :: st) (by
    simp only [scanOne,if_pos (fresh_queue ok free b (h.view s) e),q]) ?_
  refine follows_bind (mid:=.pending e [] :: st) ?_ ?_
  case refine_2 =>
    intro t
    refine follows_tick (mid:=st) (by simp [scanOne]) (follows_done _ _ _)
  have same : q.attach.map Subtype.val = q := by simp
  conv => arg 3; rw [same.symm]
  apply consume_queue
  intro k t rest
  exact handler_consumes_head
    (balanced h b (xs.erase k.val) (ok.erase _) _ (free_child ok free k.val e rest)) t
termination_by xs.length
decreasing_by exact smaller_pool k.property

theorem well_bracketed {h : Host σ} {b : Library} (ok : Unique b)
    {e : Signal} {s t : σ} {labels : List Label} (path : Runs (start h b e s) labels t) :
    scan b [] labels = some [] :=
  balanced h b _ (pool_unique ok _) [] (by simp [Free]) e s path

end OpenSha.Ruleset
