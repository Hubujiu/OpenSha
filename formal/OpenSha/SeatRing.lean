import Std

namespace OpenSha.SeatRing

def trial : List Nat := [0,2,1,4,3]

/-- No arbitrary order is admitted by the static pilot. The absent legacy
field and an explicit identity ring have identical rank and offset. -/
def Valid (n : Nat) (r : List Nat) : Prop :=
  r = [] ∨ r = List.range n ∨ (n = 5 ∧ r = trial)

instance (n : Nat) (r : List Nat) : Decidable (Valid n r) := by unfold Valid; infer_instance

def swap (r : List Nat) (a b : Nat) := r.map (fun i => if i == a then b else if i == b then a else i)

def singleSwap (n : Nat) (r : List Nat) : Bool :=
  n == 5 && (List.range n).any (fun a => (List.range n).any (fun b =>
    a != b && r == swap (List.range n) a b))

def canonical (n : Nat) (r : List Nat) := if r.isEmpty then List.range n else r

def natural (n : Nat) (r : List Nat) :=
  r.isEmpty || r == List.range n

def offset (n : Nat) (r : List Nat) (first steps : Nat) : Nat :=
  if natural n r then (first+steps)%n
  else (r[(r.idxOf (first%n)+steps)%n]?).getD n

def rank (n : Nat) (r : List Nat) (first i : Nat) : Nat :=
  if natural n r then (i+n-first)%n
  else (r.idxOf i+n-r.idxOf first)%n

def after (n : Nat) (r : List Nat) (i : Nat) :=
  (List.range n).map (fun k => offset n r i (k+1))

theorem old_offset (n a b : Nat) : offset n [] a b = offset n (List.range n) a b := by
  simp [offset,natural]

theorem old_rank (n a b : Nat) : rank n [] a b = rank n (List.range n) a b := by
  simp [rank,natural]

theorem static_offset : offset 5 trial 0 1 = 2 := by decide
theorem static_keep_id : rank 5 trial 0 2 = 1 := by decide

end OpenSha.SeatRing
