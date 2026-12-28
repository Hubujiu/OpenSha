import Lean

namespace OpenSha.Staged

structure Plan where
  id : Nat
  version : String
  key : String
  flow : String
  bonus : Nat
  cap : Nat
  delta : Nat
  slots : List String
  distance : Nat
  amount : Nat
  deriving DecidableEq, Repr

def retained (open_ hit leaves equipping : Bool) :=
  open_ && !(hit && leaves && !equipping)

theorem bookmark_retained (open_ m l : Bool) : retained open_ m l true = open_ := by simp [retained]
theorem departed_absorbs (open_ m l eqp : Bool) :
    retained (retained open_ true true false) m l eqp = false := by simp [retained]

def due (shown turn : Nat) (atTurn : Option Nat) (used : Bool) :=
  shown < turn && atTurn == some turn && !used

theorem due_iff (shown turn atTurn used) :
    due shown turn atTurn used ↔ shown < turn ∧ atTurn = some turn ∧ used = false := by
  simp [due,and_assoc]

def adjusted (a : Plan) (r : Nat) := min a.cap (r+a.bonus)
theorem rank_bound (a r) : adjusted a r ≤ a.cap := Nat.min_le_left _ _
def wins (a : Plan) (left right : Nat) := decide (adjusted a left > right)
theorem tie_blocks (a l r) (h : adjusted a l = r) : wins a l r = false := by simp [wins,h]
def lower (a : Plan) (r : Nat) := r - a.delta
theorem offset_lower (a : Plan) (r : Nat) (pos : a.delta > 0) (ok : lower a r > 0) :
    lower a r < r := by unfold lower at *; omega

def scope (blocked : Bool) (before after : Nat) := blocked && before == after
theorem scope_iff (blocked before after) :
    scope blocked before after ↔ blocked ∧ before = after := by simp [scope]

def vacancies (slots taken disabled : List String) :=
  slots.filter fun k => !taken.contains k && !disabled.contains k

theorem vacant_iff (slots taken disabled k) :
    k ∈ vacancies slots taken disabled ↔ k ∈ slots ∧ k ∉ taken ∧ k ∉ disabled := by simp [vacancies]

def advance : List String → List String
  | [] => []
  | _ :: slots => slots

theorem suffix_shorter (k slots) : (advance (k :: slots)).length < (k :: slots).length := by simp [advance]

/-- The head is the next effect to run. Queued equipment waits for nested
    prompts, then runs before any effect in the original outer frame. -/
def resume (nested : List Nat) (q : Nat) (outer : List Nat) := nested ++ (q :: outer)

theorem resume_after (nested q outer) :
    (resume nested q outer).take nested.length = nested ∧
    (resume nested q outer).drop nested.length = q :: outer := by simp [resume]

def radius (d paid : Nat) := max 1 (d - paid)
theorem radius_floor (d n) : 1 ≤ radius d n := Nat.le_max_left _ _
theorem radius_monotone (d x y : Nat) (h : x ≤ y) :
    radius d y ≤ radius d x := by unfold radius; omega
def first (paid : Nat) (started : Bool) (family : String) :=
  paid > 0 && !started && (family == "基本" || family == "锦囊")
theorem first_iff (paid started family) :
    first paid started family ↔ paid > 0 ∧ started = false ∧ (family = "基本" ∨ family = "锦囊") := by
  simp [first,and_assoc]

def encode (seat victim : Nat) := seat + 16 * victim
theorem primary_roundtrip (i j : Nat) (h : i < 16) : encode i j % 16 = i := by unfold encode; omega
theorem victim_roundtrip (i j : Nat) (h : i < 16) : encode i j / 16 = j := by unfold encode; omega

def removePrimary (xs : List Nat) (x : Nat) := xs.filter (fun i => i%16 != x%16)
theorem removed_primary {xs x y} (h : y ∈ removePrimary xs x) : y % 16 ≠ x % 16 := by
  simp [removePrimary] at h
  exact h.2
def more (chosen paid remaining : Nat) := chosen < paid && remaining > 0
theorem target_budget (chosen paid remaining) (ok : more chosen paid remaining) : chosen+1 ≤ paid := by
  simp [more] at ok
  omega

def reward (a : Plan) (damage : Nat) (settled : Bool) :=
  if damage > 0 && !settled then a.amount else 0
theorem reward_iff (a : Plan) (damage settled) (pos : a.amount > 0) :
    0 < reward a damage settled ↔ damage > 0 ∧ settled = false := by
  cases settled <;> simp [reward] <;> split <;> simp_all
theorem no_repeat (a d) : reward a d true = 0 := by simp [reward]

end OpenSha.Staged
