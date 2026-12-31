import Std

namespace OpenSha.Reaction

structure Branch where
  index : Nat
  cue : String
  op : String
  amount : Nat
  linked : Nat
  alternate : String
  deriving Repr, DecidableEq

structure Plan where
  id : Nat
  version : String
  key : String
  activation : String
  point : String
  minimum : Nat
  reward : Nat
  branches : List Branch
  deriving Repr, DecidableEq

def fresh (suits : List String) (suit : String) (cards : Nat) (judging : Bool) :=
  cards == 1 && !judging && !suits.contains suit
theorem fresh_iff (suits suit cards judging) :
    fresh suits suit cards judging ↔ cards = 1 ∧ judging = false ∧ suit ∉ suits := by
  simp [fresh,and_assoc]

def pop (xs : List Nat) (n : Nat) :=
  if xs.getLast? == some n then some xs.dropLast else none
theorem pop_last (xs : List Nat) (n : Nat) :
    pop (xs ++ [n]) n = some xs := by simp [pop]
theorem pop_bound {xs n ys} (h : pop xs n = some ys) :
    xs = ys ++ [n] := by
  unfold pop at h
  split at h
  next eq =>
    simp only [beq_iff_eq] at eq
    obtain ⟨zs,rfl⟩ := List.getLast?_eq_some_iff.mp eq
    cases h
    simp
  next => contradiction

def options (own : Bool) (hand board : List Nat) :=
  (if own then hand.map some else if hand.isEmpty then [] else [none]) ++ board.map some
theorem visible_only {hand board n} (h : some n ∈ options false hand board) :
    n ∈ board := by simpa [options] using h

def legitimate (owner target : Nat) (alive : Bool) := owner != target && alive
theorem other_seat {i j b} (h : legitimate i j b) : i ≠ j ∧ b := by simpa [legitimate] using h
def mirror (owner linked actor : Nat) (used : Bool) := owner != linked && actor == linked && !used
theorem mirror_scope {i j k used} (h : mirror i j k used) :
    i ≠ j ∧ k = j ∧ used = false := by simpa [mirror,and_assoc] using h

def color (p : Plan) (black : Bool) := p.branches.find? (·.index == black.toNat)
theorem color_cases {a black b} (h : color a black = some b) : b.index = black.toNat := by
  simpa using List.find?_some h
def reward (b : Branch) (linked : Bool) :=
  if linked && b.linked > 0 then (b.alternate,b.linked) else (b.cue,b.amount)
theorem plain_count (b : Branch) : reward b false = (b.cue,b.amount) := by simp [reward]
theorem linked_count {b : Branch} (positive : b.linked > 0) :
    reward b true = (b.alternate,b.linked) := by simp [reward,positive]

def original (seats : List Nat) (actor minimum : Nat) :=
  seats.contains actor && seats.eraseDups.length >= minimum
theorem target_membership {seats i n} (h : original seats i n) :
    i ∈ seats ∧ n ≤ seats.eraseDups.length := by simpa [original] using h

def cancel (xs : List Nat) (atIndex : Nat) := xs.take atIndex ++ xs.drop (atIndex+1)
theorem cancel_one (before after : List Nat) (n : Nat) :
    cancel (before ++ n :: after) before.length = before ++ after := by
  simp [cancel,List.drop_append]

def family (index : Nat) := if index == 0 then "basic" else if index == 3 then "equipment" else "trick"
theorem family_range (i : Nat) : family i ∈ ["basic","trick","equipment"] := by
  by_cases h : i = 0 <;> by_cases g : i = 3 <;> simp [family,h,g]
def blocks (active : Bool) (hand : List Nat) (id : Nat) := active && hand.contains id
theorem hand_scope {b hand id} (h : blocks b hand id) : b ∧ id ∈ hand := by simpa [blocks] using h

def canResolve (total spent : Nat) (waiting : Bool) := !waiting && spent < total
theorem once_per_point {total spent waiting} (h : canResolve total spent waiting) :
    spent + 1 ≤ total ∧ waiting = false := by
  simp [canResolve] at h
  exact ⟨h.2,h.1⟩

end OpenSha.Reaction
