-- Finite audit of the three first-gate dispatch rows and silent target query.
namespace H1Gate

inductive Boss where
  | mei | liang | wang
  deriving DecidableEq

def page : Boss → Nat
  | .mei => 16303
  | .liang => 16311
  | .wang => 16307

def ghost : Boss → Nat
  | .mei => 16295
  | .liang => 16297
  | .wang => 16296

def permits (boss : Boss) (stage owner skill : Nat) : Prop :=
  stage = 1 ∧ owner = page boss ∧ skill = ghost boss

theorem exact_source (b c : Boss) (stage : Nat) :
    permits b stage (page b) (ghost c) ↔ stage = 1 ∧ b = c := by
  cases b <;> cases c <;> simp [permits,page,ghost]

theorem rejects_other_gate (b : Boss) (s o k : Nat) (h : s ≠ 1) :
    ¬ permits b s o k := by simp [permits,h]

def rejects (active delayed : Bool) (owner target : Nat) : Bool :=
  active && delayed && owner == target

theorem only_delays (a : Bool) (o t : Nat) : rejects a false o t = false := by
  simp [rejects]

theorem never_redirect (a d : Bool) (o t : Nat) (h : o ≠ t) : rejects a d o t = false := by
  simp [rejects,h]

theorem own_delay (o : Nat) : rejects true true o o = true := by
  simp [rejects]

end H1Gate
