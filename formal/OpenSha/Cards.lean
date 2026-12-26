import Std

/-!
Card identity is the physical index, never the printed face. There is one
ledger for all private and public zones. Display-only aliases (e.g. revealed
harvest cards in the processing zone) never create extra owners.
-/
namespace OpenSha.Cards

def Conserved (size : Nat) (ids : List Nat) := ids.Perm (List.range size)
def bump (freq : Nat → Nat) (card : Nat) : Nat → Nat :=
  fun i => freq i + if card = i then 1 else 0
def histogram (ids : List Nat) := ids.foldl bump (fun _ => 0)
def check (size : Nat) (ids : List Nat) : Bool :=
  let freq := histogram ids
  ids.all (· < size) && (List.range size).all (fun i => freq i == 1)

theorem tally (ids : List Nat) (i : Nat) (f : Nat → Nat) :
    (ids.foldl bump f) i = f i + ids.count i := by
  induction ids generalizing f with
  | nil => simp
  | cons a xs ih =>
    rw [List.foldl_cons, ih, List.count_cons]
    simp only [bump, beq_iff_eq]
    omega

@[simp] theorem histogram_eq_count (ids : List Nat) (i : Nat) :
    histogram ids i = ids.count i := by
  unfold histogram
  rw [tally]; simp

theorem range_count (n i : Nat) : (List.range n).count i = if i < n then 1 else 0 := by
  induction n with
  | zero => simp
  | succ n ih =>
    simp only [List.range_succ, List.count_append, List.count_singleton, ih, beq_iff_eq]
    repeat' first | split | omega

/-- An executable frequency check is equivalent to the mathematical
permutation property. Both missing ids and out-of-universe ids are rejected. -/
theorem check_iff (size : Nat) (ids : List Nat) :
    check size ids = true ↔ Conserved size ids := by
  simp only [check, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq, beq_iff_eq,
    List.mem_range, histogram_eq_count, Conserved]
  constructor
  · rintro ⟨bound, once⟩
    apply List.perm_iff_count.mpr
    intro i
    rw [range_count]
    split <;> rename_i hi
    · exact once i hi
    · exact List.count_eq_zero_of_not_mem (fun h => hi (bound i h))
  · intro p
    constructor
    · intro i h
      exact List.mem_range.mp (p.mem_iff.mp h)
    · intro i hi
      rw [p.count_eq, range_count, if_pos hi]

theorem exactly_once {size : Nat} {ids : List Nat} (h : Conserved size ids) (i : Nat) (hi : i < size) :
    ids.count i = 1 := by
  rw [List.Perm.count_eq h, range_count, if_pos hi]

theorem no_duplicates {size : Nat} {ids : List Nat} (h : Conserved size ids) : ids.Nodup :=
  (List.Perm.nodup_iff h).mpr List.nodup_range

theorem in_range {size : Nat} {ids : List Nat} (h : Conserved size ids) (i : Nat) :
    i ∈ ids ↔ i < size := (List.Perm.mem_iff h).trans List.mem_range

/-- Removing one actual card from one zone and inserting it into another
is a permutation, irrespective of all other cards and their order. -/
theorem transfer (src dst : List Nat) (id : Nat) (found : id ∈ src) :
    (src.erase id ++ id :: dst).Perm (src ++ dst) := by
  apply List.perm_middle.trans
  exact ((List.perm_cons_erase found).append_right dst).symm

/-- Elementary operations used to reason about any number of zones. The
context rules allow a transfer at any depth, including between private zones. -/
inductive Move : List Nat → List Nat → Prop
  | pay (src dst : List Nat) (id : Nat) (present : id ∈ src) :
      Move (src ++ dst) (src.erase id ++ id :: dst)
  | shuffle (xs ys : List Nat) (reorder : xs.Perm ys) : Move xs ys
  | left (outer : List Nat) {x y : List Nat} (step : Move x y) :
      Move (outer ++ x) (outer ++ y)
  | right (outer : List Nat) {x y : List Nat} (step : Move x y) :
      Move (x ++ outer) (y ++ outer)
  | seq {x y z : List Nat} (a : Move x y) (b : Move y z) : Move x z

theorem move_perm {before after : List Nat} (h : Move before after) : after.Perm before := by
  induction h with
  | pay src dst id present => exact transfer src dst id present
  | shuffle _ _ p => exact p.symm
  | left outer _ ih => exact ih.append_left outer
  | right outer _ ih => exact ih.append_right outer
  | seq _ _ a b => exact b.trans a

theorem move_conserves {size : Nat} {before after : List Nat}
    (h : Conserved size before) (step : Move before after) : Conserved size after :=
  (move_perm step).trans h

/-- A card cannot remain in the source of a legal single-card payment. -/
theorem no_double_spend {size : Nat} {src dst : List Nat} {id : Nat}
    (h : Conserved size (src ++ dst)) (present : id ∈ src) :
    id ∉ src.erase id ∧ id ∉ dst := by
  have nd := no_duplicates h
  have p : (src ++ dst).Perm (id :: (src.erase id ++ dst)) :=
    (List.perm_cons_erase present).append_right dst
  have hn := List.nodup_cons.mp (p.nodup_iff.mp nd)
  simpa only [List.mem_append, not_or] using hn.1

end OpenSha.Cards
