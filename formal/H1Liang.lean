namespace H1Liang

def spirit (owner : Nat) (target : Option Nat) (openWindow : Bool) : List Nat :=
  match target with
  | none => []
  | some t => if openWindow && t != owner then [t] else []

theorem decline (o : Nat) (w : Bool) : spirit o none w = [] := rfl
theorem excludeSelf (o : Nat) (w : Bool) : spirit o (some o) w = [] := by
  simp [spirit]
theorem oneHit (o t : Nat) (h : t ≠ o) : spirit o (some t) true = [t] := by
  simp [spirit, h]

def stack (dead confirmed spent : Bool) (others : List Nat) :=
  if dead && confirmed && !spent then others.reverse else []

theorem dying (confirmed spent : Bool) (xs : List Nat) :
    stack false confirmed spent xs = [] := rfl
theorem unconfirmed (dead spent : Bool) (xs : List Nat) :
    stack dead false spent xs = [] := by simp [stack]
theorem once (dead confirmed : Bool) (xs : List Nat) :
    stack dead confirmed true xs = [] := by simp [stack]
theorem popOrder (xs : List Nat) :
    (stack true true false xs).reverse = xs := by simp [stack]
end H1Liang
