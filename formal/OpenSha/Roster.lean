import OpenSha.FieldBook
import OpenSha.ProgressBook
import OpenSha.SkillKinds
import OpenSha.RosterData

namespace OpenSha.Roster

def names := roster.map Hero.name

def identityNames := names ++ pilot.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ pilot).find? (fun h => h.name == name)
def base (name : String) := ((lookup name).map Hero.hp).getD 0
def has (name skill : String) : Bool := ((lookup name).map (·.skills.contains skill)).getD false

/-- A public ability learned by crossing a threshold and one learned by
    a growth transition require distinct receipts. The programs, including
    the revoked key, are the sole source for both the kernel and the host. -/
inductive Receipt where
  | threshold
  | growth
  deriving Lean.ToJson, DecidableEq, Repr

structure Progression where
  program : Nat
  version : String
  receipt : Receipt
  source : String
  grant : String
  revoke : String := ""
  deriving Lean.ToJson, DecidableEq, Repr

def thresholdGrant (a : Field.Unlock) : Progression :=
  ⟨a.id,a.version,.threshold,a.key,a.grant,""⟩

def growthGrant (a : Progress.Plan) : Progression :=
  ⟨a.id,a.version,.growth,a.key,a.grant,a.source⟩

def progressions :=
  Field.unlocks.map thresholdGrant ++
    (Progress.book.filter (·.point == "growth")).map growthGrant

def issued (name : String) (awakened returned : Bool) (a : Progression) : Bool :=
  a.version == name && match a.receipt with
    | .threshold => awakened
    | .growth => returned

def grants (name : String) (awakened returned : Bool) :=
  progressions.filter (issued name awakened returned)

theorem grant_authority (name : String) (awakened returned : Bool) (r : Progression) :
    r ∈ grants name awakened returned ↔
      (awakened ∧ ∃ a ∈ Field.unlocks, a.version = name ∧ thresholdGrant a = r) ∨
      (returned ∧ ∃ a ∈ Progress.book, a.point = "growth" ∧ a.version = name ∧ growthGrant a = r) := by
  simp only [grants,progressions,List.mem_filter,List.mem_append,List.mem_map,beq_iff_eq]
  constructor
  · rintro ⟨(⟨a,mem,rfl⟩|⟨a,⟨mem,pt⟩,rfl⟩),enabled⟩
    · simp [issued,thresholdGrant] at enabled
      exact .inl ⟨enabled.2,a,mem,enabled.1,rfl⟩
    · simp [issued,growthGrant] at enabled
      exact .inr ⟨enabled.2,a,mem,pt,enabled.1,rfl⟩
  · rintro (⟨yes,a,mem,owner,rfl⟩|⟨yes,a,mem,pt,owner,rfl⟩)
    · exact ⟨.inl ⟨a,mem,rfl⟩,by simp [issued,thresholdGrant,owner,yes]⟩
    · exact ⟨.inr ⟨a,⟨mem,pt⟩,rfl⟩,by simp [issued,growthGrant,owner,yes]⟩

theorem threshold_requires_receipt {name : String} {awakened returned : Bool} {r : Progression}
    (mem : r ∈ grants name awakened returned) (mode : r.receipt = .threshold) :
    awakened = true := by
  have h := (List.mem_filter.mp mem).2
  simpa [issued,mode] using (Bool.and_eq_true _ _).mp h |>.2

theorem growth_requires_receipt {name : String} {awakened returned : Bool} {r : Progression}
    (mem : r ∈ grants name awakened returned) (mode : r.receipt = .growth) :
    returned = true := by
  have h := (List.mem_filter.mp mem).2
  simpa [issued,mode] using (Bool.and_eq_true _ _).mp h |>.2

theorem unique_grants : (progressions.map Progression.source).Nodup ∧
    (progressions.map Progression.program).Nodup ∧ (progressions.map Progression.grant).Nodup := by decide

theorem compulsory_registered : compulsory.all (fun k =>
    (roster ++ pilot).any (fun h => h.skills.contains k)) = true := by decide

def evolve (skills : List String) (r : Progression) :=
  if skills.contains r.source then (skills.filter (· != r.revoke)) ++ [r.grant] else skills

def visible (skills : List String) (suppressed : Bool) :=
  if suppressed then skills.filter compulsory.contains else skills

def publicSkills (name : String) (awakened returned suppressed : Bool) :=
  let original := ((lookup name).map (·.skills)).getD []
  visible ((grants name awakened returned).foldl evolve original) suppressed

theorem no_grant_without_source (xs : List String) (r : Progression) (h : r.source ∉ xs) :
    evolve xs r = xs := by simp [evolve,h]

theorem suppression_preserves_compulsory (xs : List String) (k : String) :
    k ∈ visible xs true ↔ k ∈ xs ∧ k ∈ compulsory := by simp [visible]

theorem grants_inactive (name : String) : grants name false false = [] := by
  apply List.eq_nil_iff_forall_not_mem.mpr
  intro r
  simp [grant_authority]

theorem original_skills (name : String) (suppressed : Bool) :
    publicSkills name false false suppressed =
      visible (((lookup name).map Hero.skills).getD []) suppressed := by
  simp [publicSkills,grants_inactive]

theorem proper_bearer : progressions.all (fun r =>
    has r.version r.source && !r.grant.isEmpty &&
    (r.revoke.isEmpty || has r.version r.revoke)) = true := by decide

theorem progression_valid : progressions.all (fun r =>
    ((roster ++ pilot).filter (fun h => h.skills.contains r.source)).length == 1 &&
    !(roster ++ pilot).any (fun h => h.skills.contains r.grant) &&
    (r.revoke.isEmpty || (roster ++ pilot).any (fun h => h.skills.contains r.source &&
      h.skills.contains r.revoke))) = true := by decide

theorem roster_size : names.length = 25 := by decide
theorem roster_unique : names.Nodup := by decide
theorem no_empty : "" ∉ names := by decide
theorem base_range : ∀ n ∈ names, base n = 3 ∨ base n = 4 := by
  have valid : names.all (fun name => base name == 3 || base name == 4) = true := by decide
  simpa only [List.all_eq_true, Bool.or_eq_true, beq_iff_eq] using valid
theorem only_zhang_fei : names.filter (fun n => has n "咆哮") = ["张飞"] := by decide
theorem only_hua_tuo : names.filter (fun n => has n "急救") = ["华佗"] := by decide

end OpenSha.Roster
