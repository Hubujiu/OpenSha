import Std

namespace OpenSha.Offer

structure Op where
  name : String
  arg : String
  amount : Nat
  deriving Repr, DecidableEq

structure Clause where
  guard : String
  ops : List Op
  deriving Repr, DecidableEq

structure Plan where
  id : Nat
  version : String
  key : String
  timing : String
  limit : String
  spend : String
  target : String
  response : String
  clauses : List Clause
  deriving Repr, DecidableEq

structure Facts where
  replyAttack : Bool
  higherHp : Bool
  canDuel : Bool
  noReply : Bool
  hasDodge : Bool
  deriving Repr, DecidableEq

def holds (f : Facts) (g : String) :=
  match g with
  | "replyAttack" => f.replyAttack
  | "higherHp" => f.higherHp
  | "canDuel" => f.canDuel
  | "noReply" => f.noReply
  | "hasDodge" => f.hasDodge
  | _ => g == "always"

def branch (a : Plan) (f : Facts) := a.clauses.findIdx (fun c => holds f c.guard)
def selected (a : Plan) (f : Facts) := a.clauses[branch a f]?
def runs (a : Plan) (f : Facts) (name : String) :=
  (selected a f).any fun c => c.ops.any (·.name == name)

theorem first_match {a f c} (h : selected a f = some c) : holds f c.guard := by
  unfold selected at h
  obtain ⟨lt,hc⟩ := List.getElem?_eq_some_iff.mp h
  rw [← hc]
  exact List.findIdx_getElem (w := lt)

theorem matched_priority {a f i} (lt : i < branch a f) :
    holds f (a.clauses[i]'(Nat.lt_of_lt_of_le lt List.findIdx_le_length)).guard = false :=
  List.not_of_lt_findIdx lt

theorem matched_operation {a f name} (h : runs a f name) :
    ∃ c, selected a f = some c ∧ holds f c.guard ∧ ∃ op ∈ c.ops, op.name = name := by
  unfold runs at h
  cases e : selected a f with
  | none => simp [e] at h
  | some c =>
    have t := first_match e
    exact ⟨c,rfl,t,by simpa [e] using h⟩

def family (n : Nat) := if n == 2 then 1 else n
def otherFamily (spent : List Nat) (card : Nat) :=
  spent.all (fun n => family n != family card)

theorem family_excluded {spent card} (h : otherFamily spent card) {n} (hn : n ∈ spent) :
    family n ≠ family card := by
  simpa using List.all_eq_true.mp h n hn

theorem delayed_is_trick : family 2 = family 1 := by decide

def forcedPool (hand equipment : List Nat) := hand ++ equipment
theorem owned_reply {hand equipment i} (h : i ∈ forcedPool hand equipment) :
    i ∈ hand ∨ i ∈ equipment := by simpa [forcedPool] using h

def unused (a : Plan) (flags : List String) := a.limit != "phase" || !flags.contains a.key
theorem pay_once (a : Plan) (flags : List String) (h : a.limit = "phase") :
    unused a (flags ++ [a.key]) = false := by simp [unused,h]

def observation (actor viewer : Nat) (live : Bool) (hand : List Nat) :=
  if actor == viewer && live then hand else []
theorem only_actor (actor viewer : Nat) (live : Bool) (hand : List Nat) (h : actor ≠ viewer) :
    observation actor viewer live hand = [] := by simp [observation,h]
theorem observed_owned {actor viewer live hand id} (h : id ∈ observation actor viewer live hand) :
    actor = viewer ∧ live = true ∧ id ∈ hand := by
  unfold observation at h
  split at h <;> simp_all

def ownerRange (version : String) (a : Plan) (actor owner : Nat) (flags : List String) (target turn : Nat) :=
  a.version == version && a.clauses.any (fun c => c.ops.any (·.name == "distanceOne")) &&
  actor == owner && flags.contains ("feint/" ++ toString actor ++ "/" ++ toString target ++ "/" ++ toString turn)

theorem range_flag {v a i o fs t n} (h : ownerRange v a i o fs t n) :
    a.version = v ∧ i = o ∧ ("feint/" ++ toString i ++ "/" ++ toString t ++ "/" ++ toString n) ∈ fs := by
  simp [ownerRange] at h
  exact ⟨h.1.1.1,h.1.2,h.2⟩

def outcome (gear : Bool) : Nat × Nat := if gear then (1,0) else (0,1)
theorem exclusive (gear) : (outcome gear).1 + (outcome gear).2 = 1 := by
  cases gear <;> rfl
theorem only_gear_draws (gear) : (outcome gear).1 = 1 ↔ gear = true := by
  cases gear <;> simp [outcome]
end OpenSha.Offer
