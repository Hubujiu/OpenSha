import Std

namespace OpenSha.Field

structure Store where
  id : Nat
  version : String
  key : String
  listen : String
  rate : Nat
  once : String
  fromZone : String
  hidden : Bool
  bonus : Bool
  window : String
  flag : String
  multiplier : Nat
  quota : Nat
  deriving Repr, DecidableEq

structure Unlock where
  id : Nat
  version : String
  key : String
  before : Bool
  minimum : Nat
  dead : Nat
  cost : Nat
  swap : Bool
  draw : Nat
  heal : Nat
  grant : String
  once : Bool
  direct : Bool
  board : Bool
  cards : Nat
  damage : Nat
  deriving Repr, DecidableEq

def eligible (a : Unlock) (fields dead : Nat) :=
  decide (a.minimum ≤ fields) && decide (a.dead ≤ dead)

theorem threshold_members {a fields dead} (h : eligible a fields dead) :
    a.minimum ≤ fields ∧ a.dead ≤ dead := by simpa [eligible] using h

def allowed (a : Unlock) (fields : Nat) (spent : Bool) (flags : List String) (board : Bool) :=
  spent && fields != 0 && (!a.once || !flags.contains a.grant) && (!a.board || board)

theorem grant_requires_source {a fields spent flags board} (h : allowed a fields spent flags board) :
    spent ∧ fields ≠ 0 := by
  simp [allowed] at h
  exact h.1.1

theorem once_per_phase (a : Unlock) (n : Nat) (spent board : Bool) (flags : List String)
    (h : a.once) : allowed a n spent (a.grant :: flags) board = false := by
  simp [allowed,h]

def evasion (owner active dodger : Nat) (seen possible : Bool) :=
  !seen && possible && (owner == dodger || owner == active)
theorem evade_guard {o a d x y} (h : evasion o a d x y) :
    x = false ∧ y ∧ (o = d ∨ o = a) := by simp [evasion] at h; exact ⟨h.1.1,h.1.2,h.2⟩

def appendCard (ids : List Nat) (id : Nat) := ids ++ [id]
theorem attached_increases (ids : List Nat) (id : Nat) :
    (appendCard ids id).length = ids.length + 1 := by simp [appendCard]
def release (ids : List Nat) (id : Nat) :=
  if ids.contains id then some (ids.erase id) else none
theorem remove_only_owned {ids id rest} (h : release ids id = some rest) :
    id ∈ ids ∧ rest.length + 1 = ids.length := by
  unfold release at h
  split at h
  next hin =>
    have mem : id ∈ ids := by simpa using hin
    cases h
    refine ⟨mem,?_⟩
    rw [List.length_erase_of_mem mem]
    have pos := List.length_pos_of_mem mem
    omega
  next => contradiction

def quotaBase (base penalty : Nat) (play : Bool) := if play then base - penalty else base
theorem saturating_budget (base penalty : Nat) (play : Bool) :
    quotaBase base penalty play ≤ base := by unfold quotaBase; split <;> omega

def extra (a : Store) (flags : List String) := (flags.filter (· == a.flag)).length * a.quota
theorem extra_count (a : Store) (flags : List String) :
    extra a (a.flag :: flags) = extra a flags + a.quota := by simp [extra,Nat.add_mul]

def limit (a : Store) (n : Nat) := if a.bonus then n else 0
theorem limit_bonus (a : Store) (n : Nat) (h : a.bonus) : limit a n = n := by simp [limit,h]

def drawFor (n rate : Nat) := n * rate
theorem draw_total (n rate : Nat) :
    drawFor (n+1) rate = drawFor n rate + rate := by simp [drawFor,Nat.add_mul]

def selection (pool chosen : List Nat) (amount : Nat) :=
  decide chosen.Nodup && decide (chosen.length ≤ amount) && chosen.all pool.contains
theorem bounded_selection {pool chosen amount} (h : selection pool chosen amount) :
    chosen.Nodup ∧ chosen.length ≤ amount ∧ chosen ⊆ pool := by
  simp [selection] at h
  exact ⟨h.1.1,h.1.2,fun i hi => h.2 i hi⟩

def count (owner n : Nat) (targets : List Nat) :=
  if targets.any (· != owner) then n + 1 else n
theorem counts_other {owner n targets} (h : count owner n targets ≠ n) :
    count owner n targets = n + 1 ∧ ∃ i ∈ targets, i ≠ owner := by
  unfold count at *
  split
  next ht => exact ⟨rfl,by simpa using ht⟩
  next ht => simp [ht] at h

def strike (source target : Nat) := decide (source < target)
theorem strictly_more {source target} (h : strike source target) : source < target := by
  simpa [strike] using h

def boardChoice (fields equipment delays : List Nat) (id paid : Nat) :=
  fields.contains paid && (equipment.contains id || delays.contains id) && id != paid
theorem board_price {fields equipment delays id paid} (h : boardChoice fields equipment delays id paid) :
    paid ∈ fields ∧ (id ∈ equipment ∨ id ∈ delays) ∧ id ≠ paid := by
  simp [boardChoice] at h
  exact ⟨h.1.1,h.1.2,h.2⟩

def exchange (fields hand given taken : List Nat) :=
  given.length == taken.length && decide (given ++ taken).Nodup &&
  given.all hand.contains && taken.all fields.contains

theorem matching_ownership {fs hand xs ys} (h : exchange fs hand xs ys) :
    xs ⊆ hand ∧ ys ⊆ fs ∧ (xs ++ ys).Nodup := by
  simp [exchange] at h
  exact ⟨fun i hi => h.1.2 i hi,fun i hi => h.2 i hi,h.1.1.2⟩

theorem matching_size {fs hand xs ys} (h : exchange fs hand xs ys) :
    xs.length = ys.length := by
  simp [exchange] at h
  exact h.1.1.1

end OpenSha.Field
