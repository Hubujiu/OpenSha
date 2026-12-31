import Lean

namespace OpenSha.Collection

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  numerator : Nat
  denominator : Nat
  suits : List Nat
  draw : Nat
  base : Nat
  avoid : List String
  exclude : List String
  families : List String
  face : String
  cue : String
  branches : List String
  deriving Repr, DecidableEq

def familyList (xs : List String) :=
  !xs.isEmpty && decide xs.Nodup && xs.all (["基本","锦囊","延时","装备"].contains ·)

def closed (a : Program) :=
  !a.cue.isEmpty && if a.kind == "visit" then
    0 < a.numerator && a.numerator ≤ a.denominator && a.denominator ≤ 9 &&
    !a.suits.isEmpty && decide a.suits.Nodup && a.suits.all (· < 4) &&
    a.draw == 0 && a.base == 0 && a.avoid.isEmpty && a.exclude.isEmpty && a.families.isEmpty &&
    a.face.isEmpty && a.branches.isEmpty
  else a.kind == "discount" && a.numerator == 0 && a.denominator == 0 && a.suits.isEmpty &&
    0 < a.draw && a.draw ≤ 20 && 0 < a.base && a.base ≤ 20 &&
    familyList a.avoid && familyList a.exclude && familyList a.families &&
    a.families.all (["锦囊","延时"].contains ·) && a.face == "杀" && a.branches.length == 4 && decide (a.cue::a.branches).Nodup

def bound (a : Program) (n : Nat) := (n * a.numerator + a.denominator - 1) / a.denominator

def visit (a : Program) (live : List Nat) (owner first : Nat) :=
  if live.contains first && live.contains owner then
    let i := live.idxOf first
    (((live.drop i ++ live.take i).filter (· != owner))).take (bound a live.length)
  else []

theorem visit_bound (a : Program) (xs : List Nat) (o f : Nat) :
    (visit a xs o f).length ≤ bound a xs.length := by
  unfold visit
  split
  · rw [List.length_take]
    exact Nat.min_le_left ..
  · simp

theorem visit_others {a : Program} {xs : List Nat} {o f i : Nat}
    (h : i ∈ visit a xs o f) : i ∈ xs ∧ i ≠ o := by
  unfold visit at h
  split at h
  · have mem := List.mem_filter.mp (List.mem_of_mem_take h)
    refine ⟨?_, by simpa using mem.2⟩
    rcases List.mem_append.mp mem.1 with left | right
    · exact List.mem_of_mem_drop left
    · exact List.mem_of_mem_take right
  · simp at h

def reveal (hand : List Nat) (choice : Nat) := hand[choice]?
theorem reveal_member {hand : List Nat} {i id : Nat} (h : reveal hand i = some id) :
    id ∈ hand := by
  exact List.mem_of_getElem? h

def receives (a : Program) (suit : Nat) := a.suits.contains suit
theorem route_iff (a : Program) (suit : Nat) : receives a suit ↔ suit ∈ a.suits := by
  simp [receives]

def removeHeld (cards : List Nat) (id : Nat) := cards.filter (· != id)
theorem departed (cards : List Nat) (id : Nat) : id ∉ removeHeld cards id := by
  simp [removeHeld]
theorem other_kept (cards : List Nat) (id other : Nat) (h : other ≠ id) :
    other ∈ removeHeld cards id ↔ other ∈ cards := by simp [removeHeld,h]

def credit (a : Program) (previous exits : Nat) := min a.base (previous+exits)
def price (a : Program) (exits owned : Nat) := min owned (a.base-exits)

theorem credit_cap (a : Program) (n m : Nat) : credit a n m ≤ a.base := Nat.min_le_left ..
theorem credit_monotone (a : Program) (n m : Nat) (h : n ≤ a.base) : n ≤ credit a n m := by
  unfold credit
  omega
theorem payment_cap (a : Program) (exits owned : Nat) :
    price a exits owned ≤ owned ∧ price a exits owned ≤ a.base := by
  unfold price
  omega
theorem payment_paid (a : Program) (exits owned : Nat) (h : a.base ≤ exits) :
    price a exits owned = 0 := by simp [price,Nat.sub_eq_zero_of_le h]

def absent (criteria families : List String) := !criteria.any families.contains
theorem absent_iff (criteria families : List String) :
    absent criteria families ↔ ∀ k ∈ criteria, k ∉ families := by
  simp [absent]

def outcome (a : Program) (families : List String) :=
  let offer := absent a.avoid families
  let unlimited := absent a.exclude families
  let index := offer.toNat + 2*unlimited.toNat
  (offer,unlimited,a.branches[index]?.getD "")

def flag (a : Program) := a.key ++ "/range"
def scope (a : Program) (flags : List String) (family : String) :=
  flags.contains (flag a) && a.families.contains family
theorem scope_iff (a : Program) (flags : List String) (family : String) :
    scope a flags family ↔ flag a ∈ flags ∧ family ∈ a.families := by simp [scope]

def offered (targets : List Nat) (index : Nat) := targets[index]?
theorem offered_member {targets : List Nat} {i seat : Nat} (h : offered targets i = some seat) :
    seat ∈ targets := List.mem_of_getElem? h

end OpenSha.Collection
