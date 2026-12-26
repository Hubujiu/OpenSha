import OpenSha.Match

namespace OpenSha.Kernel

/-- Accumulate the actual entries from the last turn in a prefix. -/
def currentTurn : Frame → List Entry → List Nat × Nat → List Nat × Nat
  | _, [], a => a
  | s, e :: es, a =>
    let b := if s.turn = e.next.turn then (a.1 ++ e.next.modes, a.2 + e.next.bonuses) else ([],0)
    currentTurn e.next es b

theorem ledger_step {s t : Frame} {xs : List Nat} {bonus : Nat}
    (start : Usage.run 1 Usage.fresh xs = some (s.usage,bonus))
    (ok : usageMatches s t = true) :
    ∃ u, Usage.run 1 Usage.fresh (xs ++ t.modes) = some (u,bonus + t.bonuses) ∧
      t.usage = if s.turn = t.turn then u else Usage.fresh := by
  unfold usageMatches at ok
  cases h : Usage.run 1 s.usage t.modes with
  | none => simp [h] at ok
  | some out =>
    obtain ⟨u,n⟩ := out
    simp only [h, Bool.and_eq_true, beq_iff_eq] at ok
    exact ⟨u,by rw [← ok.1]; exact Usage.append_ok start h,ok.2⟩

theorem ledger_history {s t : Frame} {xs : List Nat} {bonus : Nat} {es : List Entry}
    (start : Usage.run 1 Usage.fresh xs = some (s.usage,bonus))
    (ok : replay s es = some t) :
    let a := currentTurn s es (xs,bonus)
    Usage.run 1 Usage.fresh a.1 = some (t.usage,a.2) := by
  induction es generalizing s xs bonus with
  | nil =>
    simp [replay] at ok
    subst s
    exact start
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i yes
      obtain ⟨u,run,b⟩ := ledger_step start ((accepts_iff _ _).mp yes).usage
      simp only [currentTurn]
      by_cases turns : s.turn = e.next.turn
      · rw [if_pos turns]
        rw [if_pos turns] at b
        rw [← b] at run
        exact ih run ok
      · rw [if_neg turns]
        rw [if_neg turns] at b
        apply ih _ ok
        simp only [b,Usage.run]
    · contradiction

theorem turn_budget {s t : Frame} {es : List Entry}
    (init : opening s = true) (ok : replay s es = some t) :
    let a := currentTurn s es ([],0)
    a.1.count 0 ≤ 1 ∧ a.2 ≤ 1 ∧ (2 ∉ a.1 → t.usage.attacks ≤ 1) := by
  have fresh : s.usage = Usage.fresh := by
    simp only [opening,Bool.and_eq_true,beq_iff_eq] at init
    exact init.1.1.1.2
  have base : Usage.run 1 Usage.fresh [] = some (s.usage,0) := by rw [fresh]; rfl
  exact Usage.one_turn (ledger_history base ok)

end OpenSha.Kernel
