import OpenSha.Ruleset.Language

/-!
The kernel is a finite, possibly interactive computation. Continuations
are lazy in the executable. They are strict subtrees in the logic. No
assumption about the user's choices is needed to prove normalization.
-/
namespace OpenSha.Ruleset

inductive Note where
  | opened (event : Signal) (anchor : Nat) (keys : List Key)
  | entered (key : Key)
  | omitted (key : Key)
  | execute (key : Key) (effect : Operation)
  | returned (key : Key)
  | closed (event : Signal)
  deriving DecidableEq, Repr, Lean.ToJson, Lean.FromJson

inductive Process (σ : Type) where
  | done (s : σ)
  | tick (s : σ) (note : Note) (resume : Unit → Process σ)
  | ask (s : σ) (key : Key) (resume : Bool → Process σ)

namespace Process
variable {σ : Type}

def state : Process σ → σ
  | .done s | .tick s .. | .ask s .. => s

def bind : Process σ → (σ → Process σ) → Process σ
  | .done s, f => f s
  | .tick s n p, f => .tick s n (fun u => bind (p u) f)
  | .ask s k p, f => .ask s k (fun answer => bind (p answer) f)

theorem bind_assoc (p : Process σ) (f g : σ → Process σ) :
    (p.bind f).bind g = p.bind (fun s => (f s).bind g) := by
  induction p with
  | done => rfl
  | tick s n next ih => simp only [bind]; congr; funext u; exact ih u
  | ask s k next ih => simp only [bind]; congr; funext b; exact ih b

theorem bind_done (p : Process σ) : p.bind done = p := by
  induction p with
  | done => rfl
  | tick s n next ih => simp only [bind]; congr; funext u; exact ih u
  | ask s k next ih => simp only [bind]; congr; funext b; exact ih b

/-- Every intermediate state is covered, including blocked prompts and
both continuations, not just the result of a successful simulation. -/
def Throughout (I : σ → Prop) : Process σ → Prop
  | .done s => I s
  | .tick s _ p => I s ∧ ∀ u, Throughout I (p u)
  | .ask s _ p => I s ∧ ∀ b, Throughout I (p b)

theorem bind_safe {I : σ → Prop} {p : Process σ} {f : σ → Process σ}
    (safe : p.Throughout I) (step : ∀ s, I s → (f s).Throughout I) :
    (p.bind f).Throughout I := by
  induction p with
  | done s => exact step _ safe
  | tick s n next ih =>
    rw [Throughout] at safe
    exact ⟨safe.1,fun u => ih u (safe.2 u)⟩
  | ask s k next ih =>
    rw [Throughout] at safe
    exact ⟨safe.1,fun b => ih b (safe.2 b)⟩

inductive Label where
  | automatic (note : Note)
  | answer (key : Key) (yes : Bool)
  deriving DecidableEq, Repr, Lean.FromJson, Lean.ToJson

inductive Runs : Process σ → List Label → σ → Prop where
  | done (s : σ) : Runs (.done s) [] s
  | tick {s n p xs t} : Runs (p ()) xs t → Runs (.tick s n p) (.automatic n :: xs) t
  | ask {s k p xs t b} : Runs (p b) xs t → Runs (.ask s k p) (.answer k b :: xs) t

/-- Exact concatenation on ALL successful paths. This is the insertion
rule. The parent cannot run while a child is awaiting a response, and the
child's final state is the one passed to the single continuation. -/
theorem runs_bind {p : Process σ} {f : σ → Process σ} {xs : List Label} {t : σ} :
    Runs (p.bind f) xs t ↔
      ∃ (before after : List Label) (m : σ),
        xs = before ++ after ∧ Runs p before m ∧ Runs (f m) after t := by
  induction p generalizing xs t with
  | done s =>
    constructor
    · intro h; exact ⟨[],xs,s,rfl,.done s,h⟩
    · rintro ⟨_,after,m,rfl,h,rest⟩
      cases h
      exact rest
  | tick s n p ih =>
    constructor
    · rw [bind]
      intro h
      cases h with
      | tick tail =>
        obtain ⟨before,after,m,rfl,left,right⟩ := (ih ()).mp tail
        exact ⟨_,after,m,rfl,.tick left,right⟩
    · rintro ⟨_,after,m,rfl,h,rest⟩
      cases h with
      | tick tail =>
        rw [bind,List.cons_append]
        exact .tick ((ih ()).mpr ⟨_,_,_,rfl,tail,rest⟩)
  | ask s k p ih =>
    constructor
    · rw [bind]
      intro h
      cases h with
      | @ask _ _ _ _ _ b tail =>
        obtain ⟨before,after,m,rfl,left,right⟩ := (ih b).mp tail
        exact ⟨_,after,m,rfl,.ask left,right⟩
    · rintro ⟨_,after,m,rfl,h,rest⟩
      cases h with
      | @ask _ _ _ _ _ b tail =>
        rw [bind,List.cons_append]
        exact .ask ((ih b).mpr ⟨_,_,_,rfl,tail,rest⟩)

theorem deterministic {p : Process σ} {xs : List Label} {s t : σ}
    (a : Runs p xs s) (b : Runs p xs t) : s = t := by
  induction a with
  | done => cases b; rfl
  | tick _ ih => cases b with | tick h => exact ih h
  | ask _ ih => cases b with | ask h => exact ih h

def height : Process σ → Nat
  | .done _ => 0
  | .tick _ _ p => height (p ()) + 1
  | .ask _ _ p => max (height (p true)) (height (p false)) + 1

theorem finite {p : Process σ} {xs : List Label} {s : σ}
    (path : Runs p xs s) : xs.length ≤ p.height := by
  induction path with
  | done => simp
  | tick _ ih => simp [height,ih]
  | @ask _ _ _ _ _ b _ ih => cases b <;> simp only [List.length_cons,height] <;> omega

theorem completion (p : Process σ) : ∃ xs s, Runs p xs s := by
  induction p with
  | done s => exact ⟨[],s,.done s⟩
  | tick s n p ih =>
    obtain ⟨xs,t,path⟩ := ih ()
    exact ⟨_,t,.tick path⟩
  | ask s k p ih =>
    obtain ⟨xs,t,path⟩ := ih false
    exact ⟨_,t,.ask path⟩

end Process
end OpenSha.Ruleset
