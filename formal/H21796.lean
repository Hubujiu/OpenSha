-- Local obligations for msgs-1796-classic, not a new shared kernel rule.
namespace H21796

def resolveTarget (owner target : Nat) (paid : Bool) : Bool :=
  owner != target || paid

theorem other_targets (owner target : Nat) (distinct : owner ≠ target) (paid : Bool) :
    resolveTarget owner target paid = true := by simp [resolveTarget, distinct]

theorem own_target (owner : Nat) (paid : Bool) :
    resolveTarget owner owner paid = paid := by simp [resolveTarget]

def limit (skipped : Bool) (ordinary cap : Nat) : Nat :=
  if skipped then cap else ordinary

theorem waived_limit (ordinary cap : Nat) : limit true ordinary cap = cap := rfl

def delegate (skipped closed : Bool) (cards actor target : Nat) :=
  skipped = true ∧ closed = false ∧ 0 < cards ∧ actor ≠ target

theorem legal_payment (skipped closed : Bool) (cards actor target : Nat)
    (paid : delegate skipped closed cards actor target) :
    cards - 1 + 1 = cards ∧ actor ≠ target ∧ ¬ delegate skipped true cards actor target := by
  unfold delegate at *
  obtain ⟨_, _, enough, other⟩ := paid
  simp [other]
  omega

def eligible (captain used : Bool) (hp least : Nat) :=
  captain = true ∧ used = false ∧ hp ≤ least

theorem tie (hp : Nat) : eligible true false hp hp := by simp [eligible]

theorem no_repeat (captain : Bool) (hp least : Nat) :
    ¬ eligible captain true hp least := by simp [eligible]
end H21796
