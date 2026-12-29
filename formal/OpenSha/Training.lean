import OpenSha.TrainingBook
import OpenSha.Traits

/-! The bench represents an initial loadout by its stable printed label.
Only the data table uses that label. Windows, loans and spending inspect
the original permissions, never the current visible skill list. -/
namespace OpenSha.Training

def profiles : List (String × List String) :=
  ((Roster.roster ++ Traits.trials).map fun h => (h.name, h.skills)) ++ probes

def printed (name key : String) : Bool :=
  profiles.any fun p => p.1 == name && p.2.contains key

def licensed (name : String) (leader : Bool) (skill : String) :=
  printed name skill && limited.contains skill && (leader || !captain.contains skill)

def opening (name : String) : Option (Nat × Nat) :=
  (openingCosts.find? fun row => printed name row.1).map Prod.snd

theorem printed_iff {name key : String} :
    printed name key = true ↔ ∃ p ∈ profiles, p.1 = name ∧ key ∈ p.2 := by
  simp [printed,List.any_eq_true]

theorem authority {name key : String} {leader : Bool} (ok : licensed name leader key) :
    printed name key ∧ key ∈ limited ∧ (key ∈ captain → leader = true) := by
  simp [licensed] at ok
  exact ⟨ok.1.1, ok.1.2, fun h => ok.2.resolve_right (by simpa using h)⟩

theorem original {name key : String} {leader : Bool} (ok : licensed name leader key) :
    ∃ p ∈ profiles, p.1 = name ∧ key ∈ p.2 := printed_iff.mp (authority ok).1

set_option maxRecDepth 8192 in
set_option maxHeartbeats 4000000 in
theorem unique_names : (profiles.map Prod.fst).Nodup := by decide

set_option maxRecDepth 8192 in
set_option maxHeartbeats 4000000 in
theorem limited_owners : limited.all (fun key => (profiles.filter (fun p => p.2.contains key)).length == 1) := by
  decide

end OpenSha.Training
