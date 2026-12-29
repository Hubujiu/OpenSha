import Lean

/-! The scheduler has two distinct transactions. A single stack edit validates
all newly supplied frames before publishing it. A player action may perform
many edits on a fork. If any fails, the caller keeps the original fork.
The final element of a list is the next frame (the TypeScript representation).
Indices, including insertion depths captured before a reaction, count from
the bottom. Retention is the Boolean mask of the host predicate on the
original indices. It cannot duplicate, reorder or manufacture work. -/
namespace OpenSha.EffectStack

inductive Edit (α : Type) where
  | push (jobs : List α)
  | insert (index : Nat) (jobs : List α)
  | replace (index : Nat) (job : α)
  | erase (index : Nat)
  | retain (keep : List Bool)
  | pop
  deriving Repr, DecidableEq, Lean.FromJson, Lean.ToJson

structure Result (α : Type) where
  pending : List α
  delivered : List α := []
  deriving Repr, DecidableEq, Lean.ToJson

variable {α : Type}

def issued : Edit α → List α
  | .push jobs | .insert _ jobs => jobs
  | .replace _ job => [job]
  | _ => []

def select : List α → List Bool → List α
  | x :: xs, true :: mask => x :: select xs mask
  | _ :: xs, false :: mask => select xs mask
  | _, _ => []

private def splice (xs : List α) (i n : Nat) (ys : List α) : Option (Result α) :=
  if i + n ≤ xs.length then some ⟨xs.take i ++ ys ++ xs.drop (i+n), []⟩ else none

def step (allow : α → Bool) (xs : List α) (edit : Edit α) : Option (Result α) :=
  if (issued edit).all allow then
    match edit with
    | .push jobs => some ⟨xs ++ jobs, []⟩
    | .insert i jobs => splice xs i 0 jobs
    | .replace i job => splice xs i 1 [job]
    | .erase i => splice xs i 1 []
    | .retain mask =>
      if mask.length = xs.length then some ⟨select xs mask, []⟩ else none
    | .pop =>
      match xs.getLast? with
      | none => none
      | some x => if allow x then some ⟨xs.dropLast, [x]⟩ else none
  else none

def run (allow : α → Bool) (xs : List α) : List (Edit α) → Option (Result α)
  | [] => some ⟨xs, []⟩
  | op :: ops => do
    let now ← step allow xs op
    let rest ← run allow now.pending ops
    return ⟨rest.pending, now.delivered ++ rest.delivered⟩

def transact (allow : α → Bool) (xs : List α) (ops : List (Edit α)) : Result α :=
  (run allow xs ops).getD ⟨xs, []⟩

variable {allow : α → Bool} {xs ys : List α} {op : Edit α} {ops : List (Edit α)}
  {r : Result α}

theorem batch_authority (accepted : step allow xs op = some r) :
    ∀ x ∈ issued op, allow x = true := by
  apply List.all_eq_true.mp
  cases h : (issued op).all allow with
  | true => rfl
  | false => simp [step, h] at accepted

theorem batch_rejected (x : α) (present : x ∈ issued op) (bad : allow x = false) :
    step allow xs op = none := by
  cases h : step allow xs op with
  | none => rfl
  | some r =>
    have permit := batch_authority h x present
    simp [bad] at permit

theorem snapshot_rollback (h : run allow xs ops = none) :
    transact allow xs ops = ⟨xs, []⟩ := by simp [transact, h]

theorem run_append (allow : α → Bool) (xs : List α) (a b : List (Edit α)) :
    run allow xs (a ++ b) = (do
      let left ← run allow xs a
      let right ← run allow left.pending b
      return ⟨right.pending, left.delivered ++ right.delivered⟩) := by
  induction a generalizing xs with
  | nil => simp [run]; cases run allow xs b <;> rfl
  | cons op ops ih =>
    cases h : step allow xs op with
    | none => simp [run, h]
    | some now =>
      cases t : run allow now.pending ops with
      | none => simp [run, h, ih, t]
      | some rest =>
        simp [run, h, ih, t]
        cases run allow rest.pending b <;> simp

theorem late_rollback {left right : List (Edit α)}
    (first : run allow xs left = some r) (refused : step allow r.pending op = none) :
    transact allow xs (left ++ op :: right) = ⟨xs, []⟩ := by
  apply snapshot_rollback
  rw [run_append, first]
  simp [run, refused]

theorem insert_order (allow : α → Bool) (parents batch reactions : List α)
    (h : batch.all allow = true) :
    step allow (parents ++ reactions) (.insert parents.length batch) =
      some ⟨parents ++ batch ++ reactions, []⟩ := by
  simp [step, issued, h, splice, List.take_left, List.drop_left]

theorem replace_only (allow : α → Bool) (parents reactions : List α) (old new : α)
    (h : allow new = true) :
    step allow (parents ++ old :: reactions) (.replace parents.length new) =
      some ⟨parents ++ new :: reactions, []⟩ := by
  simp [step, issued, h, splice, List.take_left, ← List.drop_drop, List.drop_left]

theorem erase_only (allow : α → Bool) (parents reactions : List α) (old : α) :
    step allow (parents ++ old :: reactions) (.erase parents.length) =
      some ⟨parents ++ reactions, []⟩ := by
  simp [step, issued, splice, List.take_left, ← List.drop_drop, List.drop_left]

theorem retained_order (xs : List α) (mask : List Bool) : (select xs mask).Sublist xs := by
  induction xs generalizing mask with
  | nil => simp [select]
  | cons x xs ih =>
    cases mask with
    | nil => simp [select]
    | cons keep rest =>
      cases keep
      · exact (ih rest).cons x
      · exact (ih rest).cons₂ x

theorem pop_top (allow : α → Bool) (xs : List α) (x : α) :
    step allow (xs ++ [x]) .pop =
      if allow x then some ⟨xs,[x]⟩ else none := by
  simp [step, issued, List.getLast?_append, List.dropLast_append_of_ne_nil]

theorem pop_iff :
    step allow xs .pop = some r ↔
      ∃ x, xs = r.pending ++ [x] ∧ allow x = true ∧ r.delivered = [x] := by
  constructor
  · intro h
    cases top : xs.getLast? with
    | none => simp [step, issued, top] at h
    | some x =>
      obtain ⟨ys,rfl⟩ := List.getLast?_eq_some_iff.mp top
      rw [pop_top] at h
      split at h
      · cases h
        exact ⟨x,rfl,by assumption,rfl⟩
      · contradiction
  · rintro ⟨x,rfl,h,t⟩
    rw [pop_top, if_pos h, ← t]

/-- An inserted suffix is run to completion in reverse physical order.
    No distinctness of the jobs is assumed. -/
theorem drain (allow : α → Bool) (parents children : List α)
    (h : children.all allow = true) :
    run allow (parents ++ children) (List.replicate children.length .pop) =
      some ⟨parents, children.reverse⟩ := by
  suffices ∀ jobs : List α, jobs.all allow = true →
      run allow (parents ++ jobs.reverse) (List.replicate jobs.length .pop) =
        some ⟨parents, jobs⟩ by
    simpa using this children.reverse (by simpa using h)
  intro jobs good
  induction jobs with
  | nil => simp [run]
  | cons child rest ih =>
    simp only [List.all_cons, Bool.and_eq_true] at good
    simp [List.replicate_succ, run, ← List.append_assoc, pop_top, good.1, ih good.2]

theorem nested_lifo (allow : α → Bool) (parents batch reactions : List α)
    (b : batch.all allow = true) (h : reactions.all allow = true) :
    run allow (parents ++ reactions)
      (.insert parents.length batch :: List.replicate reactions.length .pop ++
        List.replicate batch.length .pop) =
        some ⟨parents, reactions.reverse ++ batch.reverse⟩ := by
  rw [List.cons_append, run, insert_order _ _ _ _ b]
  simp only [Option.bind_some, Option.bind_eq_bind, Option.some_bind]
  rw [run_append, drain _ _ _ h]
  simp [drain _ _ _ b]

/-- Count with an arbitrary predicate. Choosing a value counts duplicates,
    choosing a class counts its outstanding work. Erasure, replacement and
    cancellation may consume credits but cannot produce them. -/
private theorem splice_count (p : α → Bool) {i n : Nat}
    (h : splice xs i n ys = some r) :
    (r.pending ++ r.delivered).countP p ≤ xs.countP p + ys.countP p := by
  unfold splice at h
  split at h
  · cases h
    have splitCount := congrArg (List.countP p) (List.take_append_drop i xs)
    rw [List.countP_append] at splitCount
    have sub := (List.drop_sublist n (xs.drop i)).countP_le (p := p)
    rw [List.drop_drop] at sub
    simp only [List.append_nil, List.countP_append]
    omega
  · contradiction

theorem step_count (p : α → Bool) (h : step allow xs op = some r) :
    (r.pending ++ r.delivered).countP p ≤ xs.countP p + (issued op).countP p := by
  have granted := List.all_eq_true.mpr (batch_authority h)
  cases op with
  | pop =>
    obtain ⟨x,eq,_,out⟩ := pop_iff.mp h
    simp [issued, eq, out]
  | push jobs =>
    simp only [step, granted, if_true, Option.some.injEq] at h
    subst r
    simp [issued]
  | insert i jobs | replace i jobs | erase i =>
    simp only [step, granted, if_true] at h
    exact splice_count p h
  | retain mask =>
    simp only [step, granted, if_true] at h
    split at h
    · cases h
      simpa [issued] using (retained_order xs mask).countP_le (p := p)
    · contradiction

theorem no_mint (p : α → Bool) (h : run allow xs ops = some r) :
    (r.pending ++ r.delivered).countP p ≤ xs.countP p + (ops.flatMap issued).countP p := by
  induction ops generalizing xs r with
  | nil =>
    simp [run] at h
    subst r
    simp
  | cons op ops ih =>
    cases e : step allow xs op with
    | none => simp [run, e] at h
    | some t =>
      cases u : run allow t.pending ops with
      | none => simp [run, e, u] at h
      | some final =>
        simp [run, e, u] at h
        subst r
        have a := step_count p e
        have b := ih u
        simp only [List.flatMap_cons, List.countP_append] at a b ⊢
        omega

private theorem clean (p : α → Bool) (xs : List α) :
    xs.countP (fun x => !(p x)) = 0 ↔ xs.all p = true := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    cases b : p x <;> simp [List.countP_cons, b, ← ih, List.all_eq_true] at *

theorem admitted_inputs (h : run allow xs ops = some r) :
    (ops.flatMap issued).all allow = true := by
  induction ops generalizing xs r with
  | nil => rfl
  | cons op ops ih =>
    cases e : step allow xs op with
    | none => simp [run, e] at h
    | some t =>
      cases u : run allow t.pending ops with
      | none => simp [run, e, u] at h
      | some final =>
        rw [List.flatMap_cons, List.all_append, List.all_eq_true.mpr (batch_authority e), ih u]
        rfl

/-- This holds for every accepted sequence, not just a drain and not just
    at decision boundaries. The same check applies to the emitted trace. -/
theorem run_preserves (initial : xs.all allow = true) (h : run allow xs ops = some r) :
    r.pending.all allow = true ∧ r.delivered.all allow = true := by
  have bound := no_mint (fun x => !(allow x)) h
  rw [(clean allow xs).mpr initial, (clean allow _).mpr (admitted_inputs h)] at bound
  have ok := (clean allow _).mp (Nat.eq_zero_of_le_zero bound)
  simpa only [List.all_append, Bool.and_eq_true] using ok

theorem transaction_safe (initial : xs.all allow = true) (ops : List (Edit α)) :
    let r := transact allow xs ops
    r.pending.all allow = true ∧ r.delivered.all allow = true := by
  cases h : run allow xs ops with
  | none => simp [transact, h, initial, List.all_eq_true.mp initial]
  | some r => exact (show transact allow xs ops = r by simp [transact, h]) ▸ run_preserves initial h

end OpenSha.EffectStack
