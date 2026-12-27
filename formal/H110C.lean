namespace H110C

-- Local facts about classic skill branches, conditional on host evidence.
def gap (base used : Nat) := max 1 (base - used)
theorem lower_bound (b n : Nat) : 1 ≤ gap b n := by unfold gap; omega
theorem cumulative (b n : Nat) : gap b (n+1) ≤ gap b n := by unfold gap; omega
theorem saturated (b n : Nat) (h : b ≤ n+1) : gap b n = 1 := by unfold gap; omega

def extra (ownTurn allNear slash : Bool) := ownTurn && allNear && slash
theorem distant (o s : Bool) : extra o false s = false := by simp [extra]
theorem wrong_type (o n : Bool) : extra o n false = false := by simp [extra]

def transfer (miss paid inTable accepted : Bool) (defender recipient : Nat) :=
  miss && paid && inTable && accepted && decide (defender ≠ recipient)
theorem no_miss (p t a : Bool) (d r : Nat) : transfer false p t a d r = false := by simp [transfer]
theorem no_card (m p a : Bool) (d r : Nat) : transfer m p false a d r = false := by simp [transfer]
theorem declined (m p t : Bool) (d r : Nat) : transfer m p t false d r = false := by simp [transfer]
theorem excluded (m p t a : Bool) (d : Nat) : transfer m p t a d d = false := by simp [transfer]

def result (slash dodge : Bool) := (slash && !dodge, !slash && dodge)
theorem strike : result true false = (true,false) := rfl
theorem obtain : result false true = (false,true) := rfl
theorem neither (b : Bool) : result b b = (false,false) := by cases b <;> rfl
theorem exclusive (s d : Bool) : ((result s d).1 && (result s d).2) = false := by
  cases s <;> cases d <;> rfl

def convert (hp : Nat) (dodge useOrReply : Bool) := decide (hp = 1) && dodge && useOrReply
theorem only_one (hp : Nat) (h : hp ≠ 1) (d u : Bool) : convert hp d u = false := by simp [convert,h]
theorem no_reveal (hp : Nat) (d : Bool) : convert hp d false = false := by simp [convert]
theorem mandatory : convert 1 true true = true := rfl

end H110C
