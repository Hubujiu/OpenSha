import Lean

namespace OpenSha.Sequence

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  draw : Nat
  price : Nat
  face : String
  families : List String
  cues : List String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  decide a.cues.Nodup && if a.kind == "intervention" then
    0 < a.draw && a.draw ≤ 20 && 0 < a.price && a.price ≤ 4 &&
      a.cues.length == 3 && a.face == "桃" && a.families.isEmpty
  else a.kind == "repeat" && a.draw == 0 && a.price == 0 &&
    !a.cues.isEmpty && a.cues.length ≤ 6 && !a.families.isEmpty &&
    decide a.families.Nodup && a.families.all (["基本","锦囊"].contains ·)

def available (round event spent declined : Nat) := round != spent && event != declined

theorem round_once (r e d : Nat) : available r e r d = false := by simp [available]
theorem declined_once (r e s : Nat) : available r e s e = false := by simp [available]

def helpers (live : List Nat) (owner patient : Nat) :=
  live.filter (fun i => i != owner && i != patient)

theorem helper_eligible (xs : List Nat) (i owner patient : Nat) :
    i ∈ helpers xs owner patient ↔ i ∈ xs ∧ i ≠ owner ∧ i ≠ patient := by
  simp [helpers]

def price (a : Program) (eligible : Nat) := min a.price eligible

theorem cost_bound (a : Program) (n : Nat) : price a n ≤ n := Nat.min_le_right ..

def complete (required : Nat) (suits : List Nat) := suits.length == required && decide suits.Nodup

theorem complete_iff (n : Nat) (xs : List Nat) :
    complete n xs ↔ xs.length = n ∧ xs.Nodup := by simp [complete]
theorem shortage (n : Nat) (xs : List Nat) (h : xs.length < n) :
    complete n xs = false := by simp [complete,Nat.ne_of_lt h]

def rescue (paid dying allowed playable : Bool) := paid && dying && allowed && playable

theorem rescue_requires (p d a u : Bool) : rescue p d a u ↔ p ∧ d ∧ a ∧ u := by
  simp [rescue,and_assoc]

def remember (a : Program) (names : List String) (name family : String) :=
  if names.length < a.cues.length && a.families.contains family then names ++ [name] else names

theorem remember_bound (a : Program) (ns : List String) (name family : String)
    (h : ns.length ≤ a.cues.length) :
    (remember a ns name family).length ≤ a.cues.length := by
  unfold remember
  split
  · rename_i h'
    have := of_decide_eq_true (Bool.and_eq_true _ _ |>.mp h').1
    simp
    omega
  · exact h

theorem full_keeps (a : Program) (ns : List String) (name family : String)
    (h : a.cues.length ≤ ns.length) : remember a ns name family = ns := by
  simp [remember,Nat.not_lt.mpr h]

def position (a : Program) (names : List String) (i : Nat) :=
  if names.length ≤ a.cues.length then names[i]? else none

theorem position_bound {a : Program} {ns : List String} {i : Nat} {name : String}
    (h : position a ns i = some name) : i < ns.length ∧ ns.length ≤ a.cues.length := by
  unfold position at h
  split at h
  · exact ⟨(List.getElem?_eq_some_iff.mp h).choose,by assumption⟩
  · contradiction

def declaration (a : Program) (hand cards : List Nat) (prior : List String) (i : Nat) (name : String) :=
  position a prior i == some name && !cards.isEmpty && cards.all hand.contains

theorem declaration_requires_hand {a : Program} {hand cards : List Nat} {prior : List String}
    {i : Nat} {name : String} (h : declaration a hand cards prior i name) :
    ∀ id ∈ cards, id ∈ hand := by
  simp only [declaration,Bool.and_eq_true,List.all_eq_true,List.contains_iff] at h
  exact h.2

def resumes (expected : Option Nat) (depth : Nat) := expected.isNone || expected == some depth

theorem resume_exact (depth saved : Nat) : resumes (some saved) depth ↔ saved = depth := by
  simp [resumes]

end OpenSha.Sequence
