import OpenSha.Ruleset.Prefix
import OpenSha.Ruleset.Contract

/-!
Syntactic authority is preserved by the whole dynamic machine. A child
can only execute operations from its own installed program. Neither a
reply, nor a signal nor any finite list of host reactions can synthesize
an instruction on behalf of another rule.
-/
namespace OpenSha.Ruleset
open Process

def Program.mentions (op : Operation) : Program → Prop
  | .skip => False
  | .act a => a = op
  | .seq x y | .ask x y | .branch _ x y => x.mentions op ∨ y.mentions op

theorem owns_mentioned {id n : Nat} {p : Program} (ok : p.ownsMarks id)
    (mentions : p.mentions (.mark n)) : n = id := by
  induction p with
  | skip => contradiction
  | act a => cases mentions; exact beq_iff_eq.mp ok
  | seq x y ih jh | ask x y ih jh | branch _ x y ih jh =>
    simp only [Program.ownsMarks,Bool.and_eq_true] at ok
    exact Or.elim mentions (ih ok.1) (jh ok.2)

def Declared (b : Library) : Label → Prop
  | .automatic (.execute k op) => (bodyOf b k).mentions op
  | _ => True

def Confined {σ : Type} (b : Library) (p : Process σ) :=
  ∀ ⦃trace t⦄, Runs p trace t → ∀ l ∈ trace, Declared b l

variable {σ : Type} {b : Library}

theorem confined_done (s : σ) : Confined b (.done s) := by
  intro xs t run
  cases run
  simp

theorem confined_tick {s : σ} {n : Note} {go : Unit → Process σ}
    (ok : Declared b (.automatic n)) (tail : Confined b (go ())) :
    Confined b (.tick s n go) := by
  intro xs t run l mem
  cases run with
  | tick rest =>
    rcases List.mem_cons.mp mem with rfl|lt
    · exact ok
    · exact tail rest _ lt

theorem confined_bind {p : Process σ} {f : σ → Process σ} (a : Confined b p)
    (z : ∀ s, Confined b (f s)) : Confined b (p.bind f) := by
  intro xs t run l mem
  obtain ⟨pre,post,mid,rfl,left,right⟩ := runs_bind.mp run
  exact Or.elim (List.mem_append.mp mem) (a left _) (z mid right _)

theorem confined_serial {α : Type} {f : α → σ → Process σ}
    (ok : ∀ a s, Confined b (f a s)) (xs : List α) (s : σ) :
    Confined b (serial f xs s) := by
  induction xs generalizing s with
  | nil => exact confined_done _
  | cons x xs ih => exact confined_bind (ok _ _) ih

theorem eval_confined {child : Signal → σ → Process σ}
    (nested : ∀ e s, Confined b (child e s)) (h : Host σ) (e : Signal) (k : Key)
    (p : Program) (s : σ) (sub : ∀ op, p.mentions op → (bodyOf b k).mentions op) :
    Confined b (eval h child e k p s) := by
  induction p generalizing s with
  | skip => exact confined_done _
  | act op =>
    rw [eval]; split
    · refine confined_tick (sub op rfl) ?_
      exact confined_serial nested _ _
    · exact confined_done _
  | seq x y ih jh =>
    exact confined_bind (ih _ (fun _ a => sub _ (.inl a)))
      (fun _ => jh _ (fun _ a => sub _ (.inr a)))
  | branch _ x y ih jh =>
    rw [eval]; split
    · exact ih _ (fun _ a => sub _ (.inl a))
    · exact jh _ (fun _ a => sub _ (.inr a))
  | ask x y ih jh =>
    rw [eval]; split
    · intro trace t run l mem
      cases run with
      | @ask _ _ _ _ _ answer rest =>
        rcases List.mem_cons.mp mem with rfl|lt
        · exact True.intro
        · cases answer
          · exact jh _ (fun _ a => sub _ (.inr a)) rest _ lt
          · exact ih _ (fun _ a => sub _ (.inl a)) rest _ lt
    · exact confined_done _

theorem handler_confined {child : Signal → σ → Process σ}
    (nested : ∀ e s, Confined b (child e s)) (h : Host σ) (e : Signal) (k : Key) (s : σ) :
    Confined b (handler h b e k child s) := by
  rw [handler]
  split
  · refine confined_tick True.intro ?_
    refine confined_bind (eval_confined nested _ _ _ _ _ (fun _ a => a)) ?_
    intro t
    refine confined_tick True.intro (confined_done _)
  · refine confined_tick True.intro (confined_done _)

theorem dispatch_confined (h : Host σ) (book : Library) (xs : List Key) (e : Signal) (s : σ) :
    Confined book (dispatch h book xs e s) := by
  rw [dispatch]
  refine confined_tick True.intro ?_
  refine confined_bind (confined_serial ?_ _ _) ?_
  · intro k t
    exact handler_confined (dispatch_confined h book (xs.erase k.val)) h e _ t
  · intro t
    refine confined_tick True.intro (confined_done _)
termination_by xs.length
decreasing_by exact smaller_pool k.property

theorem executable_authority (h : Host σ) (b : Library) (e : Signal) (s : σ)
    (inputs : List Input) (k : Key) (op : Operation)
    (issued : Label.automatic (.execute k op) ∈
      (Cursor.feed ⟨0,start h b e s⟩ inputs).1) :
    ∃ r ∈ b, r.id = k.id ∧ r.body.mentions op := by
  let c : Cursor σ := ⟨0,start h b e s⟩
  obtain ⟨xs,t,path⟩ := completion (c.feed inputs).2.work
  have found : (bodyOf b k).mentions op :=
    dispatch_confined h b _ e s (c.feed_prefix inputs path) _
      (List.mem_append_left xs issued)
  unfold bodyOf at found
  cases eq : lookup b k with
  | none => rw [eq] at found; exact False.elim found
  | some r =>
    rw [eq] at found
    have idEq := List.find?_some eq
    exact ⟨r,List.mem_of_find?_eq_some eq,beq_iff_eq.mp idEq,found⟩

theorem cannot_forge_mark (h : Host σ) {b : Library} (valid : approved b)
    (e : Signal) (s : σ) (inputs : List Input) (k : Key) (n : Nat)
    (issued : Label.automatic (.execute k (.mark n)) ∈
      (Cursor.feed ⟨0,start h b e s⟩ inputs).1) : n = k.id := by
  obtain ⟨r,mem,key,mentions⟩ := executable_authority h b e s inputs k _ issued
  have all : b.all Rule.ok := (Bool.and_eq_true _ _).mp valid |>.2
  have legal := List.all_eq_true.mp all _ mem
  cases status : r.replace with
  | some edit =>
    rw [(modifier_pure valid mem status).2.2] at mentions
    contradiction
  | none =>
    simp only [Rule.ok,status,Bool.and_eq_true] at legal
    exact (owns_mentioned legal.2.1.1.2 mentions).trans key

end OpenSha.Ruleset
