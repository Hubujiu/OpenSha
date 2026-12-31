import OpenSha.Ruleset.MarkLedger

/-!
A mission is a set of owner-local milestone bits and two exclusive outcome
bits. A window supplies the results of its ordinary timing and predicate
tests. Only the set of eligible sequential milestones is frozen at opening.
Outcomes are tested after progress, with a live recheck of both terminal
marks. Skills, choices and triggered reactions still use Ruleset.dispatch.
-/
namespace OpenSha.Mission
open Ruleset

structure Plan where
  steps : List Nat
  sequential : Bool
  success : Nat
  failure : Nat
  preferSuccess : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr

structure Window where
  hits : List Nat
  success : Bool
  failure : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr

structure Result where
  progress : List Nat
  terminal : Option Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

def unlocked (p : Plan) (owner : Nat) (marks : List Key) : Bool :=
  !marks.contains ⟨owner,p.success⟩ && !marks.contains ⟨owner,p.failure⟩

def todo (p : Plan) (owner : Nat) (marks : List Key) : List Nat :=
  p.steps.filter fun id => !marks.contains ⟨owner,id⟩

def credits (p : Plan) (owner : Nat) (marks : List Key) (w : Window) : List Nat :=
  let missing := todo p owner marks
  let eligible := if p.sequential then missing.take 1 else missing
  eligible.filter w.hits.contains

def winner (p : Plan) (win lose : Bool) : Option Nat :=
  if win && (!lose || p.preferSuccess) then some p.success
  else if lose then some p.failure else none

def decideWindow (p : Plan) (owner : Nat) (marks : List Key) (w : Window) : Result :=
  if unlocked p owner marks then
    let progress := credits p owner marks w
    let ready := (todo p owner marks).all progress.contains
    ⟨progress, winner p (ready && w.success) w.failure⟩
  else ⟨[],none⟩

def writes (r : Result) (owner : Nat) :=
  (r.progress ++ r.terminal.toList).map fun n => Key.mk owner n

theorem unlocked_guards (p : Plan) (v : View) (e : Signal) (k : Key) :
    unlocked p k.owner v.marks =
      (Guard.test v e k (.unmarked p.success) && Guard.test v e k (.unmarked p.failure)) := rfl

theorem prerequisites (p : Plan) (v : View) (e : Signal) (k : Key) :
    todo p k.owner v.marks = [] ↔
      ∀ id ∈ p.steps, Guard.test v e k (.marked id) = true := by
  simp [todo, List.filter_eq_nil_iff, Guard.test]

theorem closed (p : Plan) (owner : Nat) (marks : List Key) (w : Window)
    (ended : Key.mk owner p.success ∈ marks ∨ Key.mk owner p.failure ∈ marks) :
    decideWindow p owner marks w = ⟨[],none⟩ := by
  rcases ended with h | h <;> simp [decideWindow, unlocked, List.contains_iff_mem, h]

theorem credited (p : Plan) (owner : Nat) (marks : List Key) (w : Window)
    (id : Nat) (h : id ∈ (decideWindow p owner marks w).progress) :
    id ∈ p.steps ∧ id ∈ w.hits ∧ Key.mk owner id ∉ marks := by
  simp only [decideWindow] at h
  split at h
  · unfold credits at h
    simp only [List.mem_filter, List.contains_iff_mem] at h
    obtain ⟨ok,hit⟩ := h
    have missing : id ∈ todo p owner marks := by
      split at ok
      · exact List.mem_of_mem_take ok
      · exact ok
    simp [todo, List.contains_iff_mem] at missing
    exact ⟨missing.1,hit,missing.2⟩
  · simp at h

theorem one_step (p : Plan) (owner : Nat) (marks : List Key) (w : Window)
    (sequence : p.sequential = true) :
    (decideWindow p owner marks w).progress.length ≤ 1 := by
  unfold decideWindow
  split
  · simp only [credits, sequence, if_true]
    exact Nat.le_trans (List.length_filter_le ..) (by rw [List.length_take]; exact Nat.min_le_left _ _)
  · simp

theorem success_iff (p : Plan) (win lose : Bool) (separate : p.failure ≠ p.success) :
    winner p win lose = some p.success ↔ win = true ∧ (lose = false ∨ p.preferSuccess = true) := by
  cases win <;> cases lose <;> cases h : p.preferSuccess <;> simp [winner,h,separate]

theorem failure_iff (p : Plan) (win lose : Bool) (separate : p.success ≠ p.failure) :
    winner p win lose = some p.failure ↔ lose = true ∧ (win = false ∨ p.preferSuccess = false) := by
  cases win <;> cases lose <;> cases h : p.preferSuccess <;> simp [winner,h,separate]

theorem earned (p : Plan) (owner : Nat) (marks : List Key) (w : Window)
    (separate : p.failure ≠ p.success)
    (wins : (decideWindow p owner marks w).terminal = some p.success) :
    w.success = true ∧ ∀ id ∈ p.steps,
      Key.mk owner id ∈ marks ∨ id ∈ (decideWindow p owner marks w).progress := by
  unfold decideWindow at *
  split at wins
  next allowed =>
    simp only [allowed,if_true]
    obtain ⟨ready,_⟩ := (success_iff p _ _ separate).mp wins
    obtain ⟨done,success⟩ := Bool.and_eq_true_iff.mp ready
    refine ⟨success,?_⟩
    intro id mem
    by_cases h : Key.mk owner id ∈ marks
    · exact Or.inl h
    · have m : id ∈ todo p owner marks := by simp [todo,mem,List.contains_iff_mem,h]
      exact Or.inr (List.contains_iff_mem.mp (List.all_eq_true.mp done id m))
  · contradiction

theorem owner_only (r : Result) (owner : Nat) (k : Key) (h : k ∈ writes r owner) :
    k.owner = owner := by
  obtain ⟨_,_,rfl⟩ := List.mem_map.mp h
  rfl

/-- The mark is written *before* the reward. Even a nested reaction at
    the same timing sees the terminal and cannot grant a second outcome. -/
theorem terminal_once (p : Plan) (owner : Nat) (marks : List Key) (w later : Window)
    (id : Nat) (terminal : (decideWindow p owner marks w).terminal = some id)
    (next : List Key) (kept : Key.mk owner id ∈ next) :
    decideWindow p owner next later = ⟨[],none⟩ := by
  apply closed
  unfold decideWindow at terminal
  split at terminal
  · simp only [winner] at terminal
    split at terminal
    · cases terminal; exact Or.inl kept
    · split at terminal
      · cases terminal; exact Or.inr kept
      · contradiction
  · contradiction

end OpenSha.Mission
