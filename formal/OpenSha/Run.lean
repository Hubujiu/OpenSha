import OpenSha.Safety

namespace OpenSha.Kernel

/-- Keep only the entries actually committed, evaluating each one in the
state left by the earlier entries. The client can be adversarial or stale. -/
def committed : Frame → List Entry → List Entry
  | _, [] => []
  | s, e :: es =>
    if accepts s e then e :: committed e.next es
    else committed s es

theorem committed_replays (s : Frame) (attempts : List Entry) :
    (committed s attempts).Sublist attempts ∧
    replay s (committed s attempts) = some (attempts.foldl commit s) := by
  induction attempts generalizing s with
  | nil => exact ⟨List.Sublist.refl [],rfl⟩
  | cons e es ih =>
    by_cases yes : accepts s e = true
    · have rest := ih e.next
      rw [committed,if_pos yes,List.foldl_cons,commit,if_pos yes,replay,if_pos yes]
      exact ⟨rest.1.cons₂ _, rest.2⟩
    · have rest := ih s
      rw [committed,if_neg yes,List.foldl_cons,commit,if_neg yes]
      exact ⟨rest.1.cons _,rest.2⟩

/-- The unconditional input theorem: no assumption on *any* client,
command, or proposed frame. The sole precondition is the checked opening. -/
theorem safe_run {s : Frame} (start : opening s = true) (attempts : List Entry) :
    let t := attempts.foldl commit s
    let log := committed s attempts
    log.Sublist attempts ∧ verifyPrefix s log = some t ∧ Guarantees s t log ∧
      t.revision ≤ attempts.length := by
  obtain ⟨sub,path⟩ := committed_replays s attempts
  have checked := verifyPrefix_iff.mpr ⟨start,path⟩
  have g := verified checked
  exact ⟨sub,checked,g,g.stamp ▸ sub.length_le⟩

def after (s : Frame) (input : Nat → Entry) (n : Nat) :=
  ((List.range n).map input).foldl commit s

theorem after_succ (s : Frame) (input : Nat → Entry) (n : Nat) :
    after s input (n+1) = commit (after s input n) (input n) := by
  simp [after,List.range_succ,List.foldl_append]

/-- Even for an infinite sequence, every finite observation is safe.
No assertion of finite termination or of a winning strategy is needed. -/
theorem stream_safety {s : Frame} (start : opening s = true) (input : Nat → Entry) :
    ∀ n, (after s input n).Safe ∧
    (after s input n).revision ≤ n ∧
    (∀ id < 162, (after s input n).cards.count id = 1) ∧
    (¬Transition (after s input n) (input n) → after s input (n+1) = after s input n) ∧
    ((after s input n).result ≠ 0 → ∀ k, after s input (n+k) = after s input n) := by
  intro n
  obtain ⟨_,_,g,bound⟩ := safe_run start ((List.range n).map input)
  refine ⟨g.history.safe,by simpa [after] using bound,g.conserved,?_,?_⟩
  · intro invalid
    rw [after_succ]
    exact reject_preserves _ _ invalid
  · intro ended k
    induction k with
    | zero => rfl
    | succ k ih =>
      rw [← Nat.add_assoc,after_succ,ih]
      exact terminal_fixed _ _ ended

end OpenSha.Kernel
