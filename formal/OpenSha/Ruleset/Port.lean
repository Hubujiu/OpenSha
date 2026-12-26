import OpenSha.Ruleset.Engine

namespace OpenSha.Ruleset

/-- Chips on the control port. Only the microkernel can advance a tick.
A player reply must include the current serial number and the owner. -/
structure Reply where
  serial : Nat
  seat : Nat
  accept : Bool
  deriving Repr, DecidableEq, Lean.ToJson, Lean.FromJson

inductive Input where
  | advance
  | reply (a : Reply)
  deriving Repr, DecidableEq, Lean.ToJson, Lean.FromJson

structure Cursor (σ : Type) where
  serial : Nat
  work : Process σ

namespace Cursor
variable {σ : Type}

def move (c : Cursor σ) (i : Input) : Option (Process.Label × Cursor σ) :=
  match c.work,i with
  | .tick _ n next, .advance => some (.automatic n,⟨c.serial+1,next ()⟩)
  | .ask _ k next, .reply a =>
    if a.serial = c.serial ∧ a.seat = k.owner then
      some (.answer k a.accept,⟨c.serial+1,next a.accept⟩) else none
  | _,_ => none

def commit (c : Cursor σ) (i : Input) : Cursor σ :=
  match c.move i with
  | none => c
  | some (_,d) => d

theorem declined (c : Cursor σ) (i : Input) (h : c.move i = none) : c.commit i = c := by
  rw [commit,h]

theorem only_owner {c : Cursor σ} {s : σ} {k : Key} {go : Bool → Process σ}
    (wait : c.work = .ask s k go) (i : Input) :
    (c.move i).isSome = true ↔
      ∃ b, i = .reply ⟨c.serial,k.owner,b⟩ := by
  cases i with
  | advance => simp [move,wait]
  | reply a =>
    cases a with
    | mk n seat b =>
      by_cases legal : n = c.serial ∧ seat = k.owner <;> simp [move,wait,legal]

theorem blocked {c : Cursor σ} {s : σ} {k : Key} {go : Bool → Process σ}
    (wait : c.work = .ask s k go) (i : Input) (wrong : ∀ b, i ≠ .reply ⟨c.serial,k.owner,b⟩) :
    c.commit i = c := by
  have h := mt (only_owner wait i).mp (by simpa using wrong)
  apply declined
  cases eq : c.move i <;> simp_all

theorem one_step {c d : Cursor σ} {i : Input} {l : Process.Label}
    (took : c.move i = some (l,d)) :
    d.serial = c.serial+1 ∧ d.work.height < c.work.height ∧
    ∀ I : σ → Prop, c.work.Throughout I → d.work.Throughout I := by
  unfold move at took
  cases eq : c.work with
  | done => simp [eq] at took
  | tick s n p =>
    cases i <;> simp [eq] at took
    obtain ⟨_,rfl⟩ := took
    simp [Process.height,Process.Throughout]
    exact fun _ _ all => all ()
  | ask s k p =>
    cases i with
    | advance => simp [eq] at took
    | reply a =>
      by_cases ok : a.serial = c.serial ∧ a.seat = k.owner
      · simp [eq,ok] at took
        obtain ⟨_,rfl⟩ := took
        refine ⟨rfl,?_,fun _ h => h.2 _⟩
        simp only [Process.height]
        cases a.accept <;> omega
      · simp [eq,ok] at took

theorem can_advance (c : Cursor σ) :
    (∃ s, c.work = .done s) ∨ ∃ i l d, c.move i = some (l,d) := by
  cases eq : c.work with
  | done s => exact .inl ⟨s,rfl⟩
  | tick s note next =>
    exact .inr ⟨.advance,.automatic note,⟨c.serial+1,next ()⟩,by simp [move,eq]⟩
  | ask s key next =>
    exact .inr ⟨.reply ⟨c.serial,key.owner,false⟩,.answer key false,⟨c.serial+1,next false⟩,by simp [move,eq]⟩

theorem arbitrary_inputs (c : Cursor σ) (xs : List Input) (I : σ → Prop)
    (good : c.work.Throughout I) :
    let d := xs.foldl commit c
    I d.work.state ∧ d.work.Throughout I ∧ c.serial ≤ d.serial ∧
      d.serial + d.work.height ≤ c.serial + c.work.height := by
  induction xs generalizing c with
  | nil =>
    simp only [List.foldl_nil]
    refine ⟨?_,good,Nat.le_refl _,Nat.le_refl _⟩
    cases h : c.work <;> rw [h] at good <;> first | exact good | exact good.1
  | cons i xs ih =>
    simp only [List.foldl_cons]
    cases h : c.move i with
    | none => rw [declined c i h]; exact ih c good
    | some pair =>
      obtain ⟨l,d⟩ := pair
      have eq : c.commit i = d := by rw [commit,h]
      rw [eq]
      obtain ⟨stamp,smaller,step⟩ := one_step h
      obtain ⟨a,b,m,u⟩ := ih d (step _ good)
      exact ⟨a,b,by omega,by omega⟩

end Cursor

theorem all_inputs {σ : Type} {h : Host σ} {I : σ → Prop} (base : h.Preserves I)
    (b : Library) (e : Signal) {s : σ} (startOK : I s) (attempts : List Input) :
    let p := start h b e s
    let result := attempts.foldl Cursor.commit (⟨0,p⟩ : Cursor σ)
    I result.work.state ∧ result.serial + result.work.height ≤ p.height := by
  have run := Cursor.arbitrary_inputs (⟨0,start h b e s⟩ : Cursor σ) attempts I
    (extension_safe base b e s startOK)
  exact ⟨run.1, by simpa using run.2.2.2⟩

end OpenSha.Ruleset
