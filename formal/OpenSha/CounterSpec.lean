import OpenSha.Challenge

namespace OpenSha.Counter

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  order : List Nat
  scope : String
  damage : Nat
  colour : String
  hands : String
  discardCue : String
  damageCue : String
  onColour : String
  onHands : String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  let cues := [a.discardCue,a.damageCue,a.onColour,a.onHands].filter (· != "")
  2600001 ≤ a.id && a.id ≤ 2699999 && !a.key.isEmpty && !a.version.isEmpty &&
  a.kind == "afterDamage" && (a.order == [1,2] || a.order == [2,1]) &&
  ["source","self","selfOrSource"].contains a.scope &&
  0 < a.damage && a.damage ≤ 9 && ["","black","red"].contains a.colour &&
  ["","fewerHands","equalHands"].contains a.hands && decide cues.Nodup &&
  !a.discardCue.isEmpty && !a.damageCue.isEmpty && a.onColour.isEmpty == a.colour.isEmpty &&
  a.onHands.isEmpty == a.hands.isEmpty

def permitted (a : Program) (owner source target : Nat) :=
  (a.scope != "source" && owner == target) || (a.scope != "self" && source == target+1)
theorem only_participants {a : Program} {o s t : Nat} (h : permitted a o s t) :
    o = t ∨ s = t+1 := by
  simp only [permitted,Bool.or_eq_true,Bool.and_eq_true,beq_iff_eq] at h
  exact h.imp And.right And.right

def menu (a : Program) (cards live : Bool) :=
  let xs := a.order.filter (fun n => if n == 1 then cards else live)
  if xs.isEmpty then [] else xs ++ [0]

theorem no_source (a : Program) (cards : Bool) : 2 ∉ menu a cards false := by
  simp only [menu]
  split <;> simp
theorem no_cards (a : Program) (live : Bool) : 1 ∉ menu a false live := by
  simp only [menu]
  split <;> simp
theorem declined_last (a : Program) (c l : Bool) (h : menu a c l ≠ []) :
    (menu a c l).getLast? = some 0 := by
  simp only [menu] at *
  split
  · rename_i e
    rw [if_pos e] at h
    contradiction
  · exact List.getLast?_concat

def code (target card : Nat) := target*163+card
theorem decode (t c : Nat) (h : c ≤ 162) : code t c / 163 = t ∧ code t c % 163 = c := by
  unfold code
  omega

def handMenu (own : Bool) (target : Nat) (hand : List Nat) :=
  if own then hand.map fun id => code target (id+1) else if hand.isEmpty then [] else [code target 0]
theorem blind_menu (t : Nat) (x y : Nat) (xs ys : List Nat) :
    handMenu false t (x::xs) = handMenu false t (y::ys) := rfl
theorem sampled {xs : List Nat} {r i n : Nat} (h : Challenge.sample xs r = some (i,n)) :
    i ∈ xs := Challenge.sample_owned h

def byColour (a : Program) (black : Bool) := a.colour == (if black then "black" else "red")
def byHands (a : Program) (x y : Nat) :=
  (a.hands == "equalHands" && x == y) || (a.hands == "fewerHands" && x < y)

theorem one_colour (a : Program) (b : Bool) (h : byColour a b) : byColour a (!b) = false := by
  cases b <;> simp_all [byColour]
theorem matching_hands (a : Program) (x y : Nat) (h : a.hands = "equalHands") :
    byHands a x y = true ↔ x = y := by simp [byHands,h]

def continueAfter (stage : String) (source : Nat) (colour : Bool) :=
  stage == "pay" && source != 0 && colour
theorem follow_once (s : Nat) (c : Bool) : continueAfter "extra" s c = false := by
  simp [continueAfter]
end OpenSha.Counter
