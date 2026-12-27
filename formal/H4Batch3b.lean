import Lean
namespace H4Batch3b
def phases (c : Nat) : List Nat :=
  if c == 1 then [1,2] else if c == 2 then [2,3] else if c == 3 then [3,4] else []
def overlaps (cs : List Nat) := !(cs.flatMap phases).Nodup

theorem pair13_no_overlap : ¬ overlaps [1,3] := by decide
theorem pair12_overlap : overlaps [1,2] := by decide
theorem pair23_overlap : overlaps [2,3] := by decide
theorem all_overlap : overlaps [1,2,3] := by decide

def qingSuits (m : Nat) := 3-m
theorem mark_cost_table : [0,1,2].map qingSuits = [3,2,1] := by decide

def damage (mine theirs : Nat) := if theirs < mine then 1 else 0
theorem equal_no_damage (n : Nat) : damage n n = 0 := by simp [damage]
theorem step_damage (n : Nat) : damage (n+1) n = 1 := by simp [damage]

def half (n : Nat) := (n+1)/2
theorem half_five : half 5 = 3 := by decide
theorem half_four : half 4 = 2 := by decide

end H4Batch3b
