import OpenSha.Ruleset.Order

/-!
Closed authoring language. No access to the continuation, the private
deck, arbitrary names of state fields, or a function supplied by a pack.
These values are serialized into the portable app. Text for display is
kept in a different table and is never evaluated as a predicate.
-/
namespace OpenSha.Ruleset
open Lean

inductive Who where
  | owner | actor | target | current | seat (index : Nat)
  deriving Repr, DecidableEq, FromJson, ToJson

inductive Binding where
  | every | actor | target | current | seat (index : Nat)
  | general (name : String) | skill (name : String) | equipment (name : String) | card (name : String)
  deriving Repr, DecidableEq, FromJson, ToJson

inductive Guard where
  | isActor (who : Who)
  | isTarget (who : Who)
  | takesPart (who : Who)
  | isTurn (who : Who)
  | living (who : Who)
  | injured (who : Who)
  | linked (who : Who)
  | faceDown (who : Who)
  | sourceDamageOccurred (who : Who) (occurred : Bool)
  | hpAtMost (who : Who) (n : Int)
  | handAtLeast (who : Who) (n : Nat)
  | hasSkill (who : Who) (name : String)
  | equipped (who : Who) (name : String)
  | isCard (name : String)
  | family (name : String)
  | turnIs (n : Nat)
  | amountAtLeast (n : Nat)
  | marked (n : Nat)
  | unmarked (n : Nat)
  | plainTurn
  deriving Repr, DecidableEq, FromJson, ToJson

inductive Element where
  | normal | fire | thunder
  deriving Repr, DecidableEq, FromJson, ToJson

inductive Operation where
  | draw (who : Who) (n : Nat)
  | heal (who : Who) (n : Nat)
  | damage (who : Who) (n : Nat) (element : Element)
  | loseHp (who : Who) (n : Nat)
  | loseMaxHp (who : Who) (n : Nat)
  | extraTurn (who : Who)
  | takeJudgement (who : Who)
  | mark (n : Nat)
  | announce
  | signal (name : String)
  deriving Repr, DecidableEq, FromJson, ToJson

/-- The two arms of a choice are programs; a continuation is never a
mutable function. Only the owner can answer. Branches can be nested. -/
inductive Program where
  | skip
  | act (effect : Operation)
  | seq (first rest : Program)
  | branch (test : Guard) (yes no : Program)
  | ask (yes no : Program)
  deriving Repr, DecidableEq, FromJson, ToJson

/-- A modifier is a pure contribution. No instruction in this type can
start a new event, touch the hand or query the computed value recursively. -/
inductive Edit where
  | set (n : Int)
  | add (n : Int)
  | floor (n : Int)
  | ceiling (n : Int)
  | fix (n : Int)
  deriving Repr, DecidableEq, FromJson, ToJson

structure Rule where
  id : Nat
  point : String
  bindTo : Binding
  order : Priority
  requireAll : List Guard
  /-- A replacement has one value for the current event and no effect body. -/
  replace : Option Edit
  body : Program
  deriving Repr, DecidableEq, FromJson, ToJson

abbrev Library := List Rule

/-- The immutable snapshot may be supplied by any game, with any number
of seats, card definitions or factions. No role or hand identity is exposed. -/
structure PublicSeat where
  alive : Bool
  hp : Int
  cap : Nat
  hand : Nat
  general : String
  equipment : List String
  linked : Bool
  faceDown : Bool
  partner : String := ""
  skills : List String := []
  silenced : Bool := false
  deriving Repr, DecidableEq, ToJson

/-- Older public journals have no explicit grants or silence flag. Only
    an absent field defaults. Malformed present values must still fail. -/
def optionalField {α : Type} [FromJson α] (j : Json) (key : String) (fallback : α) : Except String α :=
  match j.getObjVal? key with
  | .ok val => fromJson? val
  | .error _ => pure fallback

instance : FromJson PublicSeat where
  fromJson? j := do
    return ⟨← j.getObjValAs? Bool "alive", ← j.getObjValAs? Int "hp", ← j.getObjValAs? Nat "cap",
      ← j.getObjValAs? Nat "hand", ← j.getObjValAs? String "general",
      ← j.getObjValAs? (List String) "equipment", ← j.getObjValAs? Bool "linked",
      ← j.getObjValAs? Bool "faceDown", ← optionalField j "partner" "",
      ← optionalField j "skills" [], ← optionalField j "silenced" false⟩

structure View where
  people : List PublicSeat
  anchor : Nat
  turn : Nat
  extra : Bool
  marks : List Key
  stopped : Bool
  stock : Nat
  processing : List Nat
  extras : List Nat
  /-- Missing legacy source history is unknown; it cannot prove no damage. -/
  damageSources : Option (List Nat) := none
  deriving Repr, DecidableEq, ToJson

instance : FromJson View where
  fromJson? j := do
    return ⟨← j.getObjValAs? (List PublicSeat) "people", ← j.getObjValAs? Nat "anchor",
      ← j.getObjValAs? Nat "turn", ← j.getObjValAs? Bool "extra", ← j.getObjValAs? (List Key) "marks",
      ← j.getObjValAs? Bool "stopped", ← j.getObjValAs? Nat "stock", ← j.getObjValAs? (List Nat) "processing",
      ← j.getObjValAs? (List Nat) "extras", ← optionalField j "damageSources" none⟩

structure Signal where
  point : String
  actor : Nat
  target : Option Nat
  name : String
  family : String
  amount : Nat
  card : Option Nat := none
  deriving Repr, DecidableEq, FromJson, ToJson

def Who.resolve (v : View) (e : Signal) (k : Key) : Who → Option Nat
  | .owner => some k.owner
  | .actor => some e.actor
  | .target => e.target
  | .current => some v.anchor
  | .seat i => some i

def View.atSeat (v : View) (seat : Option Nat) (p : PublicSeat → Bool) : Bool :=
  ((seat.bind (fun i => v.people[i]?)).map p).getD false

def eligible (v : View) (k : Key) := !v.stopped && v.atSeat (some k.owner) PublicSeat.alive

def PublicSeat.knows (p : PublicSeat) (name : String) : Bool :=
  p.alive && !p.silenced && p.skills.contains name

def Binding.holds (v : View) (e : Signal) (k : Key) : Binding → Bool
  | .every => true
  | .actor => k.owner == e.actor
  | .target => some k.owner == e.target
  | .current => k.owner == v.anchor
  | .seat i => k.owner == i
  | .general name => v.atSeat (some k.owner) (fun p => !p.silenced && (p.general == name || (!p.partner.isEmpty && p.partner == name)))
  | .skill name => v.atSeat (some k.owner) (·.knows name)
  | .equipment name => v.atSeat (some k.owner) (fun p => p.equipment.contains name)
  | .card name => k.owner == e.actor && e.name == name

def Guard.test (v : View) (e : Signal) (k : Key) : Guard → Bool
  | .isActor w => w.resolve v e k == some e.actor
  | .isTarget w => e.target.isSome && w.resolve v e k == e.target
  | .takesPart w =>
    let seat := w.resolve v e k
    seat == some e.actor || (seat.isSome && seat == e.target)
  | .isTurn w => w.resolve v e k == some v.anchor
  | .living w => v.atSeat (w.resolve v e k) PublicSeat.alive
  | .injured w => v.atSeat (w.resolve v e k) (fun p => p.alive && decide (p.hp < p.cap))
  | .linked w => v.atSeat (w.resolve v e k) PublicSeat.linked
  | .faceDown w => v.atSeat (w.resolve v e k) PublicSeat.faceDown
  | .sourceDamageOccurred w occurred =>
    match w.resolve v e k, v.damageSources with
    | some i, some sources => v.people[i]?.isSome && sources.contains i == occurred
    | _, _ => false
  | .hpAtMost w n => v.atSeat (w.resolve v e k) (fun p => decide (p.hp ≤ n))
  | .handAtLeast w n => v.atSeat (w.resolve v e k) (fun p => decide (n ≤ p.hand))
  | .hasSkill w n => v.atSeat (w.resolve v e k) (·.knows n)
  | .equipped w n => v.atSeat (w.resolve v e k) (fun p => p.equipment.contains n)
  | .isCard name => e.name == name
  | .family name => e.family == name
  | .turnIs n => v.turn == n
  | .amountAtLeast n => decide (n ≤ e.amount)
  | .marked n => v.marks.contains ⟨k.owner,n⟩
  | .unmarked n => !v.marks.contains ⟨k.owner,n⟩
  | .plainTurn => !v.extra

theorem skill_binding (v : View) (e : Signal) (k : Key) (name : String)
    {p : PublicSeat} (seat : v.people[k.owner]? = some p) :
    Binding.holds v e k (.skill name) = true ↔
      p.alive = true ∧ p.silenced = false ∧ name ∈ p.skills := by
  simp [Binding.holds, View.atSeat, PublicSeat.knows, seat, List.contains_iff, and_assoc]

theorem skill_guard (v : View) (e : Signal) (k : Key) (name : String) :
    Guard.test v e k (.hasSkill .owner name) = Binding.holds v e k (.skill name) := rfl

theorem silence_general (v : View) (e : Signal) (k : Key) (name : String)
    {p : PublicSeat} (seat : v.people[k.owner]? = some p) (silenced : p.silenced = true) :
    Binding.holds v e k (.general name) = false := by
  simp [Binding.holds, View.atSeat, seat, silenced]

theorem counterpart (v : View) (e : Signal) (k : Key) :
    Guard.test v e k (.takesPart .owner) = true ↔ k.owner = e.actor ∨ some k.owner = e.target := by
  simp [Guard.test, Who.resolve]

theorem unknown_damage_history (v : View) (e : Signal) (k : Key) (w : Who) (occurred : Bool) :
    Guard.test {v with damageSources := none} e k (.sourceDamageOccurred w occurred) = false := by
  cases h : w.resolve v e k <;> simp [Guard.test,h]

theorem own_damage_history (v : View) (e : Signal) (k : Key) (sources : List Nat)
    (seat : v.people[k.owner]?.isSome = true) (occurred : Bool) :
    Guard.test {v with damageSources := some sources} e k (.sourceDamageOccurred .owner occurred) =
      (sources.contains k.owner == occurred) := by
  simp [Guard.test,Who.resolve,seat]

theorem once_in_turn (v : View) (e : Signal) (k : Key) :
    Guard.test {v with marks := k :: v.marks} e k (.unmarked k.id) = false := by
  simp [Guard.test,List.contains_iff]

def lookup (book : Library) (k : Key) : Option Rule := book.find? (·.id == k.id)

def priorities (book : Library) : Order :=
  fun k => ((lookup book k).map Rule.order).getD ⟨3,0,false⟩

def addressed (e : Signal) (k : Key) :=
  e.point != "主动发动" || (e.actor == k.owner && e.amount == k.id)

def enabled (book : Library) (v : View) (e : Signal) (replacement : Bool) (k : Key) : Bool :=
  eligible v k && addressed e k && match lookup book k with
  | none => false
  | some r => r.point == e.point && r.replace.isSome == replacement &&
      r.bindTo.holds v e k && r.requireAll.all (Guard.test v e k)

/-- A pool is expanded to all owners, including currently inactive ones.
The window snapshot selects the live and bound subset. -/
def pool (book : Library) (seats : Nat) : List Key :=
  book.flatMap (fun r => (List.range seats).map (fun i => ⟨i,r.id⟩))

def queue (book : Library) (available : List Key) (v : View) (e : Signal) (modifier : Bool := false) :=
  agenda (priorities book) v.anchor modifier (available.filter (enabled book v e modifier))

def ruling (book : Library) (available : List Key) (v : View) (e : Signal) : Option (Key × Edit) := do
  let k ← (queue book available v e true).head?
  let r ← lookup book k
  return (k,← r.replace)

def bodyOf (b : Library) (k : Key) := ((lookup b k).map Rule.body).getD .skip

end OpenSha.Ruleset
