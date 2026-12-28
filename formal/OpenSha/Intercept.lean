import Std

namespace OpenSha.Intercept

inductive Charge where
  | discard
  | weapon
  | add (amount : Nat)
  deriving DecidableEq, Repr

structure Gate where
  draw : Nat
  handOnly : Bool
  distance : Nat
  kinds : List String
  deriving DecidableEq, Repr

inductive Body where
  | distance (locked : Bool) (amount : Option Nat)
  | enhance (guards : List String) (price : Option Nat) (paid refused : List Charge)
  | replace (guards : List String) (test : String) (amount : Nat)
  | prepare (gate : Gate)
  deriving DecidableEq, Repr

structure Plan where
  id : Nat
  general : String
  key : String
  body : Body
  deriving DecidableEq, Repr

def timing : Body → String
  | .distance .. => "distance"
  | .enhance .. => "enhance"
  | .replace .. => "replace"
  | .prepare .. => "prepare"

def guards : Body → List String
  | .enhance gs .. | .replace gs .. => gs
  | _ => []

def enabled (a : Body) (facts : List String) : Bool :=
  (guards a).all fun k => facts.contains k

theorem all_required {a : Body} {facts : List String} (h : enabled a facts)
    (k : String) (hk : k ∈ guards a) : k ∈ facts := by
  simp [enabled] at h
  exact h k hk

def credit (n : Option Nat) (hp cap : Int) :=
  match n with
  | none => max 0 (cap - hp)
  | some k => (k : Int)

def reduce (d : Int) (n : Option Nat) (hp cap : Int) := max 1 (d - credit n hp cap)

theorem positive (d n hp cap) : 1 ≤ reduce d n hp cap := Int.le_max_left _ _

theorem nonincreasing (d n hp cap) (h : 1 ≤ d) : reduce d n hp cap ≤ d := by
  unfold reduce credit
  split <;> omega

def bill (cost : Nat) (hand paid : List Nat) : Bool :=
  decide (paid.length = cost ∧ paid.Nodup ∧ ∀ id ∈ paid, id ∈ hand)

theorem bill_exact {r h p} (ok : bill r h p) : p.length = r :=
  (of_decide_eq_true ok).1

theorem bill_unique {r h p} (ok : bill r h p) : p.Nodup :=
  (of_decide_eq_true ok).2.1

theorem bill_owned {r h p} (ok : bill r h p) : ∀ id ∈ p, id ∈ h :=
  (of_decide_eq_true ok).2.2

structure Hit where
  source : Nat
  target : Nat
  damage : Nat
  deriving DecidableEq

def adjust (h : Hit) (n : Nat) : Hit := {h with damage := h.damage + n}

theorem adjust_preserves (h n) :
    (adjust h n).source = h.source ∧ (adjust h n).target = h.target ∧
    (adjust h n).damage = h.damage + n := ⟨rfl,rfl,rfl⟩

def charges (paid refused : List Charge) (receipt : Option (List Nat)) :=
  if receipt.isSome then paid else refused

theorem slot_charged {paid refused : List Charge} {receipt : Option (List Nat)}
    (h : Charge.weapon ∉ refused) (k : Charge.weapon ∈ charges paid refused receipt) :
    receipt.isSome = true ∧ Charge.weapon ∈ paid := by
  cases receipt <;> simp_all [charges]

def verdict (test : String) (suit : Option String) :=
  suit.any fun s => match test with
    | "notHeart" => s != "♥"
    | "black" => ["♠","♣"].contains s
    | "red" => ["♥","♦"].contains s
    | _ => false

theorem empty_verdict (test : String) : verdict test none = false := rfl

def permits (kinds : List String) (kind : String) (colour : Nat) (materials : List Nat) :=
  !(kinds.contains kind && !materials.isEmpty && materials.all (· == colour))

theorem nonempty_gate {ks k c ms} (h : permits ks k c ms = false) :
    k ∈ ks ∧ ms ≠ [] ∧ ∀ m ∈ ms, m = c := by
  simp [permits,and_assoc] at h
  exact h

theorem mixed_allowed {ks k c ms} (m : Nat) (h : m ∈ ms) (other : m ≠ c) :
    permits ks k c ms = true := by
  cases e : permits ks k c ms
  · exact False.elim (other ((nonempty_gate e).2.2 m h))
  · rfl

end OpenSha.Intercept
