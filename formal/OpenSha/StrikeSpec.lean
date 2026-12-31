import Lean

namespace OpenSha.Strike

structure Plan where
  cue : String
  reward : String
  amount : Nat
  deriving DecidableEq, Repr

structure Program where
  id : Nat
  version : String
  key : String
  scope : String
  cue : String
  subtract : Nat
  scale : Nat
  plans : List Plan
  deriving DecidableEq, Repr

def closed (a : Program) :=
  if a.scope == "onlyTarget" then
    a.plans.isEmpty && a.subtract ≤ 3 && 0 < a.scale && a.scale ≤ 4
  else a.scope == "eachTarget" && 2 ≤ a.plans.length && a.plans.length ≤ 6 &&
    decide (a.cue :: a.plans.map Plan.cue).Nodup &&
    a.plans.all fun p => (p.reward == "draw" && 0 < p.amount && p.amount ≤ 20) ||
      (p.reward == "obtain" && p.amount == 0)

def permitted (a : Program) (targets : List Nat) (target : Nat) :=
  targets.contains target && (a.scope == "eachTarget" || targets == [target])

theorem scope_iff (a : Program) (xs : List Nat) (i : Nat) :
    permitted a xs i ↔ i ∈ xs ∧ (a.scope = "eachTarget" ∨ xs = [i]) := by simp [permitted]

def bound (serial target use seat : Nat) := serial == use && target == seat

theorem same_target (serial target : Nat) : bound serial target serial target := by simp [bound]
theorem other_target (serial target use seat : Nat) (h : target ≠ seat) :
    bound serial target use seat = false := by simp [bound,h]

-- The second player observes the same action indices for every first choice.
def replyMenu (a : Program) (_private : Nat) := List.range a.plans.length
theorem seal_private (a : Program) (x y : Nat) : replyMenu a x = replyMenu a y := rfl

def resolve (a : Program) (chosen reply : Nat) : Option Plan :=
  if chosen == reply then none else a.plans[chosen]?

theorem equal_blocks (a : Program) (x : Nat) : resolve a x x = none := by simp [resolve]
theorem mismatch_selects (a : Program) (x y : Nat) (h : x ≠ y) :
    resolve a x y = a.plans[x]? := by simp [resolve,h]

def suppress (turn next : Nat) (seats : List Nat) := if turn == next then seats else []
theorem expires_turn (turn next : Nat) (seats : List Nat) (h : turn ≠ next) :
    suppress turn next seats = [] := by simp [suppress,h]

-- Zero denotes the opaque hand as a whole. Positive entries identify a
-- public equipment card by its physical ID plus one.
def opaqueMenu (held : Bool) (equipment : List Nat) :=
  (if held then [0] else []) ++ equipment.map Nat.succ

theorem opaque_count (held : Bool) (xs : List Nat) :
    (opaqueMenu held xs).length = held.toNat + xs.length := by cases held <;> simp [opaqueMenu,Nat.add_comm]
theorem opaque_unique (held : Bool) (xs : List Nat) (h : xs.Nodup) :
    (opaqueMenu held xs).Nodup := by
  have hm : (xs.map Nat.succ).Nodup := List.pairwise_map.mpr
    (h.imp fun ne eq => ne (Nat.succ.inj eq))
  cases held <;> simp [opaqueMenu,hm]

def record (xs : List Nat) (suit : Nat) := if xs.contains suit then xs else xs ++ [suit]
theorem record_mem (xs : List Nat) (suit x : Nat) :
    x ∈ record xs suit ↔ x ∈ xs ∨ x = suit := by
  unfold record
  split
  · rename_i h
    have mem : suit ∈ xs := by simpa using h
    exact ⟨Or.inl,fun h => h.elim id (fun eq => eq ▸ mem)⟩
  · simp
theorem record_unique (xs : List Nat) (suit : Nat) (h : xs.Nodup) :
    (record xs suit).Nodup := by
  unfold record
  split
  · exact h
  · rename_i ne
    have miss : suit ∉ xs := by simpa using ne
    exact List.pairwise_append.mpr ⟨h,by simp,by
      intro a ha b hb
      have eq : b = suit := by simpa using hb
      intro bad
      exact miss ((bad.trans eq) ▸ ha)⟩

def normalize (active armed : Bool) (face : String) :=
  if active && !armed && (face == "火杀" || face == "雷杀") then "杀" else face
theorem armed_keeps (active : Bool) (face : String) : normalize active true face = face := by
  simp [normalize]

def reserve (a : Program) (suits deck : List Nat) := deck.take (suits.length - a.subtract)
theorem reveal_bound (a : Program) (suits deck : List Nat) :
    (reserve a suits deck).length ≤ suits.length - a.subtract := by
  simp only [reserve,List.length_take]; exact Nat.min_le_left _ _
theorem reveal_unique (a : Program) (suits deck : List Nat) (h : deck.Nodup) :
    (reserve a suits deck).Nodup := h.take

def bonus (a : Program) (suits revealed : List Nat) :=
  (revealed.filter suits.contains).length * a.scale
theorem bonus_bound (a : Program) (suits revealed : List Nat) :
    bonus a suits revealed ≤ revealed.length * a.scale :=
  Nat.mul_le_mul_right a.scale (List.length_filter_le _ _)

def refused (suits materials : List Nat) := match materials with
  | [ink] => suits.contains ink
  | _ => false
theorem no_material (suits : List Nat) : refused suits [] = false := rfl

def finish (use settled : Nat) (suits : List Nat) := if use == settled then [] else suits
theorem keep_other (use other : Nat) (suits : List Nat) (ne : use ≠ other) :
    finish use other suits = suits := by simp [finish,ne]
theorem expire_same (use : Nat) (suits : List Nat) : finish use use suits = [] := by simp [finish]

end OpenSha.Strike
