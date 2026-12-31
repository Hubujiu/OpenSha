import OpenSha.Mission

/-! The source rule for step i reads only the preceding mark. This is
equivalent to the abstract one-step frontier, starting from an empty
ledger and after any number of legitimate window settlements. -/
namespace OpenSha.Mission
open Ruleset

def prefixOf (p : Plan) (owner : Nat) (marks : List Key) : Prop :=
  ∃ done rest, p.steps = done ++ rest ∧
    (∀ i ∈ done, Key.mk owner i ∈ marks) ∧ (∀ i ∈ rest, Key.mk owner i ∉ marks)

def localQueue (owner : Nat) (marks : List Key) : Bool → List Nat → List Nat
  | _, [] => []
  | prev, i :: is =>
    let here := marks.contains ⟨owner,i⟩
    (if prev && !here then [i] else []) ++ localQueue owner marks here is

theorem initial_prefix (p : Plan) (owner : Nat) : prefixOf p owner [] :=
  ⟨[],p.steps,rfl,by simp,by simp⟩

theorem queue_guard (v : View) (event : Signal) (k : Key) (prev i : Nat) (is : List Nat) :
    localQueue k.owner v.marks (v.marks.contains ⟨k.owner,prev⟩) (i::is) =
      (if Guard.test v event k (.marked prev) && Guard.test v event k (.unmarked i)
       then [i] else []) ++ localQueue k.owner v.marks (v.marks.contains ⟨k.owner,i⟩) is := rfl

private theorem unseen {owner : Nat} {marks : List Key} {xs : List Nat}
    (fresh : ∀ i ∈ xs, Key.mk owner i ∉ marks) (gate : Bool) :
    localQueue owner marks gate xs = if gate then xs.take 1 else [] := by
  induction xs generalizing gate with
  | nil => simp [localQueue]
  | cons i is ih =>
    simp only [List.forall_mem_cons] at fresh
    simp [localQueue, List.contains_iff_mem, fresh.1, ih fresh.2]

theorem frontier {p : Plan} {owner : Nat} {marks : List Key} (ok : prefixOf p owner marks) :
    localQueue owner marks true p.steps = (todo p owner marks).take 1 := by
  obtain ⟨done,rest,eq,credited,fresh⟩ := ok
  unfold todo
  rw [eq]
  clear eq
  induction done with
  | nil =>
    have same : rest.filter (fun i => !marks.contains ⟨owner,i⟩) = rest :=
      List.filter_eq_self.mpr (by simpa [List.contains_iff_mem] using fresh)
    rw [List.nil_append, same]
    exact unseen fresh true
  | cons i is ih =>
    simp only [List.forall_mem_cons] at credited
    simp [localQueue, List.contains_iff_mem, credited.1, ih credited.2]

theorem credit_from_guards {p : Plan} {owner : Nat} {marks : List Key} (w : Window)
    (openMission : unlocked p owner marks) (seq : p.sequential) (ok : prefixOf p owner marks) :
    (decideWindow p owner marks w).progress =
      (localQueue owner marks true p.steps).filter w.hits.contains := by
  rw [frontier ok]
  simp [decideWindow, openMission, credits, seq]

/-- Successful steps are written exactly once. Terminal IDs and writes
from other owners are irrelevant to this equivalence. -/
theorem next_prefix {p : Plan} {owner : Nat} {marks next : List Key} (w : Window)
    (ok : prefixOf p owner marks) (seq : p.sequential) (unique : p.steps.Nodup)
    (receipt : ∀ i ∈ p.steps, Key.mk owner i ∈ next ↔
        Key.mk owner i ∈ marks ∨ i ∈ (decideWindow p owner marks w).progress) :
    prefixOf p owner next := by
  obtain ⟨done,rest,eq,recorded,fresh⟩ := ok
  have present : ∀ i ∈ done, Key.mk owner i ∈ next := by
    intro i h
    exact (receipt i (by rw [eq]; exact List.mem_append_left _ h)).mpr (.inl (recorded i h))
  have todo_eq : todo p owner marks = rest := by
    have same : rest.filter (fun i => !marks.contains ⟨owner,i⟩) = rest :=
      List.filter_eq_self.mpr (by simpa [List.contains_iff_mem] using fresh)
    have empty : done.filter (fun i => !marks.contains ⟨owner,i⟩) = [] :=
      List.filter_eq_nil_iff.mpr (by simpa [List.contains_iff_mem] using recorded)
    rw [todo, eq, List.filter_append, empty, same, List.nil_append]
  have allowed : ∀ i ∈ (decideWindow p owner marks w).progress, i ∈ rest.take 1 := by
    intro i hi
    simp only [decideWindow] at hi
    split at hi
    · simp only [credits, seq, if_true, todo_eq, List.mem_filter] at hi
      exact hi.1
    · simp at hi
  cases rest with
  | nil => exact ⟨done,[],eq,present,by simp⟩
  | cons x xs =>
    have unique' : x ∉ xs := by
      rw [eq] at unique
      exact (List.nodup_cons.mp (List.pairwise_append.mp unique).2.1).1
    have remain : ∀ i ∈ xs, Key.mk owner i ∉ next := by
      intro i h has
      have inRest := List.mem_cons_of_mem x h
      rcases (receipt i (by rw [eq]; exact List.mem_append_right _ inRest)).mp has with old | new
      · exact fresh i inRest old
      · have same : i = x := by simpa using allowed i new
        exact unique' (same ▸ h)
    by_cases hit : Key.mk owner x ∈ next
    · refine ⟨done ++ [x],xs,by simpa using eq,?_,remain⟩
      intro i hi
      rcases List.mem_append.mp hi with before | here
      · exact present i before
      · have eqx : i = x := List.mem_singleton.mp here
        exact eqx.symm ▸ hit
    · exact ⟨done,x::xs,eq,present,List.forall_mem_cons.mpr ⟨hit,remain⟩⟩

end OpenSha.Mission
