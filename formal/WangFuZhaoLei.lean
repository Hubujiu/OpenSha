namespace WangFuZhaoLei

-- One directed half of the pair. None is damage with no source.
def effects (member partner : Nat) (source : Option Nat) (victim amount cards : Nat) :=
  (if source = some member ∧ victim ≠ partner then amount else 0,
   if victim = member ∧ source ≠ some partner then min cards amount else 0)

theorem mutualExclusion (a b n k : Nat) (h : a ≠ b) :
    effects a b (some a) b n k = (0, 0) ∧ effects b a (some a) b n k = (0, 0) := by
  simp [effects, h, Ne.symm h]

theorem externalGain (a b c n k : Nat) (ha : c ≠ a) (hb : c ≠ b) :
    effects a b (some a) c n k = (n, 0) := by simp [effects, ha, hb]

theorem externalCost (a b n k : Nat) (s : Option Nat)
    (ha : s ≠ some a) (hb : s ≠ some b) :
    effects a b s a n k = (0, min k n) := by simp [effects, ha, hb]

theorem noCards (a b c n : Nat) (s : Option Nat) :
    (effects a b s c n 0).2 = 0 := by simp [effects]

end WangFuZhaoLei
