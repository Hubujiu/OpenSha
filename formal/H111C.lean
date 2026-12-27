namespace H111C

def compensation (sameRound previous paid : Bool) := sameRound && previous && paid
theorem first (r a : Bool) : compensation r false a = false := by simp [compensation]
theorem reset (p a : Bool) : compensation false p a = false := by simp [compensation]
theorem repeat_gain : compensation true true true = true := rfl

def cost (spent : Bool) (n : Nat) := if !spent ∧ n ≥ 1 ∧ n ≤ 3 then n else 0
theorem once (n : Nat) : cost true n = 0 := by simp [cost]
theorem bounded (s : Bool) (n : Nat) : cost s n ≤ 3 := by unfold cost; split <;> omega

def grant (healed survived duplicate : Bool) :=
  if healed && survived then (if duplicate then 3 else 0, !duplicate) else (0,false)
theorem fake (s d : Bool) : grant false s d = (0,false) := rfl
theorem duplicate : grant true true true = (3,false) := rfl
theorem assigned : grant true true false = (0,true) := rfl

def exceeds (n hp : Nat) := decide (n > max 1 hp)
theorem single (hp : Nat) : exceeds 1 hp = false := by simp [exceeds] <;> omega
theorem strict (hp : Nat) : exceeds hp hp = false := by simp [exceeds] <;> omega

def debit (a b : Nat) (owned : Bool) := if owned ∧ a ≠ b then 2 else 0
theorem reused (n : Nat) (p : Bool) : debit n n p = 0 := by simp [debit]
theorem foreign (a b : Nat) : debit a b false = 0 := by simp [debit]
theorem exact_pair (a b : Nat) (h : a ≠ b) : debit a b true = 2 := by simp [debit,h]
end H111C
