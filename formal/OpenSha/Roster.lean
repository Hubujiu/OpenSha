import OpenSha.SkillKinds
import OpenSha.RosterData

namespace OpenSha.Roster

def names := roster.map Hero.name

def identityNames := names ++ pilot.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ pilot).find? (fun h => h.name == name)
def base (name : String) := ((lookup name).map Hero.hp).getD 0
def has (name skill : String) : Bool := ((lookup name).map (·.skills.contains skill)).getD false

/-- Only a validated spent-skill receipt can change a printed loadout.
    The same data is exported to the executable host and frame decoder. -/
structure Progression where
  source : String
  grant : String
  revoke : String := ""
  deriving Lean.ToJson

def progressions : List Progression := [
  ⟨"msgs-3120-classic/sk-3122","msgs-3120-classic/sk-3123",""⟩,
  ⟨"msgs-3004-classic/sk-3642","msgs-3004-classic/sk-3007","msgs-3004-classic/sk-3641"⟩,
  ⟨"msgs-263-classic/sk-265","msgs-263-classic/sk-273",""⟩]

theorem compulsory_registered : compulsory.all (fun k =>
    (roster ++ pilot).any (fun h => h.skills.contains k)) = true := by decide

def evolve (skills : List String) (r : Progression) :=
  if skills.contains r.source then (skills.filter (· != r.revoke)) ++ [r.grant] else skills

def visible (skills : List String) (suppressed : Bool) :=
  if suppressed then skills.filter compulsory.contains else skills

def publicSkills (name : String) (changed suppressed : Bool) :=
  let original := ((lookup name).map (·.skills)).getD []
  visible (if changed then progressions.foldl evolve original else original) suppressed

theorem no_grant_without_source (xs : List String) (r : Progression) (h : r.source ∉ xs) :
    evolve xs r = xs := by simp [evolve,h]

theorem suppression_preserves_compulsory (xs : List String) (k : String) :
    k ∈ visible xs true ↔ k ∈ xs ∧ k ∈ compulsory := by simp [visible]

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
