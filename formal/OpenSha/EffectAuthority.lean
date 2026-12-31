import OpenSha.EffectPolicy

/-!
Stable admission facts for a decoded effect. The host projects a dense player
table, the physical deck and the address fields present in this particular
variant. Unbound markers are omitted. Negative addresses remain signed so they
can be rejected here. Each nested job must be checked in the same context.
Live ownership, trigger timing and payment are separate execution checks.
-/
namespace OpenSha.EffectAuthority

structure Context where
  playerCount : Nat
  cardCount : Nat
  identity : Bool
  training : Bool
  /-- Present only when both the scenario and its running contest are bound. -/
  contest : Option String
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

structure Job where
  kind : String
  /-- Only the installed program selected by the policy, not unrelated IDs. -/
  program : Option Int
  seats : List Int
  cards : List Int
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

def lookup (kind : String) : Option Policy := policies.find? (·.kind == kind)

def modeOK (ctx : Context) : Scope → Bool
  | .any => true
  | .identity => ctx.identity
  | .training => ctx.training
  | .contest modes => ctx.contest.any modes.contains

def programOK (program : Option Int) : Option (List Int) → Bool
  | none => program.isNone
  | some ids => program.any ids.contains

def within (bound : Nat) (xs : List Int) : Bool :=
  xs.all fun x => decide (0 ≤ x ∧ x < (bound : Int))

def admit (ctx : Context) (j : Job) : Bool :=
  match lookup j.kind with
  | none => false
  | some p =>
    modeOK ctx p.scope && programOK j.program p.programIds &&
    within ctx.playerCount j.seats && within ctx.cardCount j.cards

/-- The declarative contract refers to membership in the policy book.
    Lookup order and Boolean tests are implementation details. -/
def InScope (ctx : Context) : Scope → Prop
  | .any => True
  | .identity => ctx.identity = true
  | .training => ctx.training = true
  | .contest modes => ∃ key ∈ modes, ctx.contest = some key

def Installed (program : Option Int) : Option (List Int) → Prop
  | none => program = none
  | some ids => ∃ id ∈ ids, program = some id

def Fits (bound : Nat) (xs : List Int) : Prop :=
  ∀ x ∈ xs, 0 ≤ x ∧ x < (bound : Int)

def Authorized (ctx : Context) (j : Job) : Prop :=
  ∃ p ∈ policies, p.kind = j.kind ∧ InScope ctx p.scope ∧ Installed j.program p.programIds ∧
    Fits ctx.playerCount j.seats ∧ Fits ctx.cardCount j.cards

theorem mode_iff (ctx : Context) (scope : Scope) :
    modeOK ctx scope = true ↔ InScope ctx scope := by
  cases scope with
  | contest modes => cases h : ctx.contest <;> simp [modeOK, InScope, h, Option.any, eq_comm]
  | any => simp [modeOK, InScope]
  | _ => rfl

theorem program_iff (program : Option Int) (ids : Option (List Int)) :
    programOK program ids = true ↔ Installed program ids := by
  cases ids <;> cases program <;> simp [programOK, Installed, Option.any, eq_comm]

theorem within_iff (bound : Nat) (xs : List Int) :
    within bound xs = true ↔ Fits bound xs := by
  simp [within, Fits, List.all_eq_true]

-- Check neighboring keys in linear time and derive global uniqueness by
-- transitivity. This keeps the kernel check small as the book grows.
private def ordered : List String → Bool
  | a :: b :: rest => decide (a < b) && ordered (b :: rest)
  | _ => true

private theorem sorted {xs : List String} (h : ordered xs = true) : xs.Pairwise (· < ·) := by
  induction xs with
  | nil => exact .nil
  | cons a xs ih =>
    cases xs with
    | nil => simp
    | cons b rest =>
      simp only [ordered, Bool.and_eq_true, decide_eq_true_eq] at h
      have later := ih h.2
      refine List.pairwise_cons.mpr ⟨?_, later⟩
      intro x mem
      rcases List.mem_cons.mp mem with rfl | inside
      · exact h.1
      · exact String.lt_trans h.1 ((List.pairwise_cons.mp later).1 x inside)

theorem unique_kinds : (policies.map Policy.kind).Nodup := by
  have h : ordered (policies.map Policy.kind) = true := rfl
  exact (sorted h).imp String.ne_of_lt

private theorem found {rows : List Policy} {p : Policy} {kind : String}
    (unique : (rows.map Policy.kind).Nodup) (mem : p ∈ rows) (key : p.kind = kind) :
    rows.find? (·.kind == kind) = some p := by
  induction rows with
  | nil => contradiction
  | cons head tail ih =>
    obtain ⟨fresh, uniqueTail⟩ := List.nodup_cons.mp unique
    rcases List.mem_cons.mp mem with rfl | inside
    · simp [key]
    · have other : head.kind ≠ kind := by
        intro eq
        exact fresh (List.mem_map.mpr ⟨p, inside, key.trans eq.symm⟩)
      simpa [other] using ih uniqueTail inside

theorem lookup_iff {kind : String} {p : Policy} :
    lookup kind = some p ↔ p ∈ policies ∧ p.kind = kind := by
  constructor
  · intro h
    have same := List.find?_some h
    exact ⟨List.mem_of_find?_eq_some h, beq_iff_eq.mp same⟩
  · rintro ⟨mem, key⟩
    exact found unique_kinds mem key

theorem admit_known {ctx : Context} {j : Job} {p : Policy} (key : lookup j.kind = some p) :
    admit ctx j = true ↔ InScope ctx p.scope ∧ Installed j.program p.programIds ∧
      Fits ctx.playerCount j.seats ∧ Fits ctx.cardCount j.cards := by
  simp [admit, key, mode_iff, program_iff, within_iff, and_assoc]

theorem admit_iff (ctx : Context) (j : Job) :
    admit ctx j = true ↔ Authorized ctx j := by
  constructor
  · intro h
    cases key : lookup j.kind with
    | none => simp [admit, key] at h
    | some p =>
      obtain ⟨mem, eq⟩ := lookup_iff.mp key
      exact ⟨p, mem, eq, (admit_known key).mp h⟩
  · rintro ⟨p, mem, eq, ok⟩
    exact (admit_known (lookup_iff.mpr ⟨mem, eq⟩)).mpr ok

theorem unknown_rejected {ctx : Context} {j : Job}
    (unknown : j.kind ∉ policies.map Policy.kind) : admit ctx j = false := by
  cases h : admit ctx j with
  | false => rfl
  | true =>
    obtain ⟨p, mem, key, _⟩ := (admit_iff ctx j).mp h
    exact False.elim (unknown (List.mem_map.mpr ⟨p, mem, key⟩))

theorem admitted_seat {ctx : Context} {j : Job} {seat : Int}
    (h : admit ctx j = true) (mem : seat ∈ j.seats) :
    0 ≤ seat ∧ seat < (ctx.playerCount : Int) := by
  obtain ⟨_, _, _, _, _, seats, _⟩ := (admit_iff ctx j).mp h
  exact seats seat mem

theorem admitted_card {ctx : Context} {j : Job} {card : Int}
    (h : admit ctx j = true) (mem : card ∈ j.cards) :
    0 ≤ card ∧ card < (ctx.cardCount : Int) := by
  obtain ⟨_, _, _, _, _, _, cards⟩ := (admit_iff ctx j).mp h
  exact cards card mem

theorem admitted_identity {ctx : Context} {j : Job} {p : Policy}
    (h : admit ctx j = true) (key : lookup j.kind = some p) (scope : p.scope = .identity) :
    ctx.identity = true := by
  have ok := ((admit_known key).mp h).1
  rw [scope] at ok
  exact ok

theorem admitted_training {ctx : Context} {j : Job} {p : Policy}
    (h : admit ctx j = true) (key : lookup j.kind = some p) (scope : p.scope = .training) :
    ctx.training = true := by
  have ok := ((admit_known key).mp h).1
  rw [scope] at ok
  exact ok

-- The generated restrictions are themselves checked against the contest
-- templates and the positive identifier convention of the installed books.
private def registeredModes : Scope → Bool
  | .contest modes => modes.all contestKeys.contains
  | _ => true

private theorem modes_checked :
    policies.all (fun p => registeredModes p.scope) = true := rfl

private def positiveIds : Option (List Int) → Bool
  | some ids => ids.all (fun id => decide (0 < id))
  | none => true

private theorem ids_checked :
    policies.all (fun p => positiveIds p.programIds) = true := rfl

theorem admitted_contest {ctx : Context} {j : Job} {p : Policy} {modes : List String}
    (h : admit ctx j = true) (key : lookup j.kind = some p) (scope : p.scope = .contest modes) :
    ∃ plan ∈ Contest.plans, ctx.contest = some plan.key ∧ plan.key ∈ modes := by
  have ok := ((admit_known key).mp h).1
  have valid : registeredModes p.scope = true :=
    List.all_eq_true.mp modes_checked p (lookup_iff.mp key).1
  rw [scope, InScope] at ok
  rw [scope, registeredModes] at valid
  obtain ⟨mode, mem, bound⟩ := ok
  have known : mode ∈ contestKeys := List.contains_iff_mem.mp (List.all_eq_true.mp valid mode mem)
  obtain ⟨plan, present, rfl⟩ := List.mem_map.mp known
  exact ⟨plan, present, bound, mem⟩

theorem admitted_program {ctx : Context} {j : Job} {p : Policy} {ids : List Int}
    (h : admit ctx j = true) (key : lookup j.kind = some p) (installed : p.programIds = some ids) :
    ∃ id ∈ ids, j.program = some id ∧ 0 < id := by
  have ok := ((admit_known key).mp h).2.1
  have valid : positiveIds p.programIds = true :=
    List.all_eq_true.mp ids_checked p (lookup_iff.mp key).1
  rw [installed, Installed] at ok
  rw [installed, positiveIds] at valid
  obtain ⟨id, mem, bound⟩ := ok
  exact ⟨id, mem, bound, of_decide_eq_true (List.all_eq_true.mp valid id mem)⟩

theorem unprogrammed {ctx : Context} {j : Job} {p : Policy}
    (h : admit ctx j = true) (key : lookup j.kind = some p) (noProgram : p.programIds = none) :
    j.program = none := by
  have ok := ((admit_known key).mp h).2.1
  rw [noProgram] at ok
  exact ok

end OpenSha.EffectAuthority
