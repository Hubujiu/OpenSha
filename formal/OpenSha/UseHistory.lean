import Std
import Lean.Data.Json

namespace OpenSha.UseHistory

structure Edit where
  ordinal : Nat
  deny : Bool
  bonus : Nat
  deriving Repr, DecidableEq

structure Plan where
  id : Nat
  versionKey : String
  key : String
  scope : String
  listen : String
  shape : String
  responses : List String
  edits : List Edit
  close : String
  threshold : Nat
  draw : Nat
  distance : Nat
  targets : Nat
  bypass : Bool
  deriving Repr, DecidableEq

def record (a : Plan) (flags : List String) (seq : Nat) :=
  let mark := a.key ++ "/" ++ toString seq
  if flags.contains mark || flags.contains a.key then flags else flags ++ [mark]

theorem record_twice (a : Plan) (fs : List String) (n : Nat) :
    record a (record a fs n) n = record a fs n := by
  unfold record
  simp only
  split <;> simp_all

def tally (flags : List String) (key : String) : Nat := (flags.filter (· == key)).length

def nextUses (sameTurn active used : Bool) (old : Nat) : Nat :=
  if sameTurn && active then old + used.toNat else 0

theorem turn_end (active used : Bool) (old : Nat) :
    nextUses false active used old = 0 := by rfl

theorem count_once (n : Nat) : nextUses true true true n = n + 1 := by rfl

def limit (a : Plan) := a.edits.foldl (fun n e => max n e.ordinal) 0

structure Result where
  advance : Bool
  deny : Bool
  bonus : Nat
  deriving Lean.ToJson, Repr, DecidableEq

def committed (a : Plan) (prior : Nat) : Result :=
  if a.listen == "commit" && prior < limit a then
    let selected := a.edits.filter (·.ordinal == prior + 1)
    ⟨true, selected.any Edit.deny, (selected.map Edit.bonus).sum⟩
  else ⟨false,false,0⟩

theorem exhausted (a : Plan) (n : Nat) (h : limit a ≤ n) :
    committed a n = ⟨false,false,0⟩ := by
  simp [committed, Nat.not_lt_of_ge h]

theorem advance_bounded (a : Plan) (n : Nat) (h : (committed a n).advance = true) :
    n + 1 ≤ limit a := by
  unfold committed at h
  split at h
  · rename_i ok
    simp at ok
    exact ok.2
  · contradiction

def applyEdit (e : Result) (deny : Bool) (bonus : Nat) := (deny || e.deny, bonus + e.bonus)

theorem denial_persists (e : Result) (n : Nat) : (applyEdit e true n).1 = true := by rfl

theorem bonus_monotone (e : Result) (b : Bool) (n : Nat) :
    n ≤ (applyEdit e b n).2 := Nat.le_add_right _ _

def ready (a : Plan) (flags : List String) (hp cap : Nat) : Bool :=
  let goal := if a.close == "hp" then hp else if a.close == "maxHp" then cap else a.threshold
  a.listen == "published" && !flags.contains a.key &&
    (flags.filter (·.startsWith (a.key ++ "/"))).length >= goal

theorem spent_close (a : Plan) (fs : List String) (hp cap : Nat) :
    ready a (fs ++ [a.key]) hp cap = false := by simp [ready]

def rangeCredit (book : List Plan) (owner : String) (flags : List String) : Nat :=
  ((book.filter (·.versionKey == owner)).map fun a =>
    a.distance * tally flags (a.key ++ "/use")).sum

def reduce (d credit : Nat) := max 1 (d - credit)

theorem positive_range (d credit : Nat) : 0 < reduce d credit := by
  unfold reduce; omega

def neighbors (distances : List Nat) := distances.all (· == 1)

theorem near_all (xs : List Nat) : neighbors xs = true ↔ ∀ x ∈ xs, x = 1 := by
  simp [neighbors, List.all_eq_true]

def extra (book : List Plan) (owner : String) : Nat :=
  ((book.filter (·.versionKey == owner)).map Plan.targets).sum

def expand (base bonus : Nat) := min 3 (base + bonus)

theorem target_bound (n b : Nat) : expand n b ≤ 3 := Nat.min_le_left _ _

end OpenSha.UseHistory
