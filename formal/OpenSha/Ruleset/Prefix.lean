import OpenSha.Ruleset.Discipline

namespace OpenSha.Ruleset
open Process

variable {σ : Type}

namespace Cursor

/-- Replay an arbitrary input stream. A refused input adds no label. -/
def feed (c : Cursor σ) : List Input → List Label × Cursor σ
  | [] => ([],c)
  | i :: tail => match c.move i with
    | none => feed c tail
    | some (l,d) =>
      let r := feed d tail
      (l :: r.1,r.2)

theorem feed_commit (c : Cursor σ) (inputs : List Input) :
    (feed c inputs).2 = inputs.foldl commit c := by
  induction inputs generalizing c with
  | nil => rfl
  | cons i tail ih =>
    simp only [feed,List.foldl_cons,commit]
    cases c.move i <;> exact ih _

theorem move_prefix {c d : Cursor σ} {i : Input} {l : Label}
    (took : c.move i = some (l,d)) {xs : List Label} {t : σ} (rest : Runs d.work xs t) :
    Runs c.work (l :: xs) t := by
  unfold move at took
  cases h : c.work with
  | done => simp [h] at took
  | tick s n next =>
    cases i <;> simp [h] at took
    obtain ⟨rfl,rfl⟩ := took
    exact .tick rest
  | ask s k next =>
    cases i with
    | advance => simp [h] at took
    | reply a =>
      by_cases ok : a.serial = c.serial ∧ a.seat = k.owner
      · simp [h,ok] at took
        obtain ⟨rfl,rfl⟩ := took
        exact .ask rest
      · simp [h,ok] at took

theorem feed_prefix (c : Cursor σ) (inputs : List Input) {xs : List Label} {t : σ}
    (rest : Runs (c.feed inputs).2.work xs t) :
    Runs c.work ((c.feed inputs).1 ++ xs) t := by
  induction inputs generalizing c with
  | nil => exact rest
  | cons i tail ih =>
    cases h : c.move i with
    | none =>
      simp only [feed,h] at rest ⊢
      exact ih _ rest
    | some pair =>
      obtain ⟨l,d⟩ := pair
      simp only [feed,h,List.cons_append] at rest ⊢
      exact move_prefix h (ih _ rest)

theorem counted (c : Cursor σ) (inputs : List Input) :
    (c.feed inputs).2.serial = c.serial + (c.feed inputs).1.length := by
  induction inputs generalizing c with
  | nil => rfl
  | cons i tail ih =>
    cases h : c.move i with
    | none => simp only [feed,h]; exact ih _
    | some pair =>
      obtain ⟨l,d⟩ := pair
      simp only [feed,h,List.length_cons]
      have inc := (one_step h).1
      have step := ih d
      omega

end Cursor

/-- Even an interrupted input stream has a valid stack. Whatever the
future choices are, completion consumes precisely that stack. -/
theorem scan_prefix {b : Library} {p : Process σ} {st target : Stack}
    (good : Follows b p st target) (n : Nat) (inputs : List Input) :
    let result := Cursor.feed ⟨n,p⟩ inputs
    ∃ mid, scan b st result.1 = some mid ∧ Follows b result.2.work mid target := by
  let c : Cursor σ := ⟨n,p⟩
  obtain ⟨trace,last,run⟩ := completion (c.feed inputs).2.work
  have full := good (c.feed_prefix inputs run)
  rw [scan_append] at full
  cases h : scan b st (c.feed inputs).1 with
  | none => simp [h] at full
  | some mid =>
    refine ⟨mid,h,?_⟩
    intro tail t rest
    have all := good (c.feed_prefix inputs rest)
    rw [scan_append,h] at all
    exact all

/-- Joint contract at the public input port, with no hypotheses about
the number of rules, their interactions, or any choices by players. -/
theorem protected_execution {h : Host σ} {I : σ → Prop}
    (primitive : h.Preserves I) {b : Library} (unique : Unique b)
    (event : Signal) {initial : σ} (safe : I initial) (inputs : List Input) :
    let p := start h b event initial
    let out := Cursor.feed ⟨0,p⟩ inputs
    I out.2.work.state ∧ out.2.work.Throughout I ∧
    out.2.serial = out.1.length ∧ out.1.length + out.2.work.height ≤ p.height ∧
    (∃ stack, scan b [] out.1 = some stack ∧ Follows b out.2.work stack []) ∧
    ((∃ s, out.2.work = .done s) ∨ ∃ i l d, out.2.move i = some (l,d)) := by
  let c : Cursor σ := ⟨0,start h b event initial⟩
  have bound := Cursor.arbitrary_inputs c inputs I (extension_safe primitive b event initial safe)
  rw [← Cursor.feed_commit] at bound
  have count : (c.feed inputs).2.serial = (c.feed inputs).1.length := by
    simpa [c] using c.counted inputs
  exact ⟨bound.1,bound.2.1,count,by simpa [count,c] using bound.2.2.2,
    scan_prefix (p:=c.work) (fun ⦃_ _⦄ run => well_bracketed unique run) 0 inputs,Cursor.can_advance _⟩

end OpenSha.Ruleset
