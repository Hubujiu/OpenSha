import Lean.Data.Json
import Std

namespace OpenSha.Transfer

structure Branch where
  condition : String
  recipient : String
  sources : List (String × Bool)
  ban : Bool
  quota : Nat
  boost : Nat
  follow : Bool
  draws : Nat
  handOnly : Bool
  reveal : Bool
  equip : Bool
  deriving DecidableEq, Repr

structure Plan where
  id : Nat
  general : String
  key : String
  trigger : String
  reply : String
  distance : Nat
  branches : List Branch
  deriving DecidableEq, Repr

structure Facts where
  actor : Nat
  targets : List Nat
  live : List Nat
  use : List Nat
  reply : List Nat
  answered : Bool
  deriving Lean.FromJson, Repr

structure Allocation where
  index : Nat
  recipient : Nat
  deriving Lean.ToJson, DecidableEq, Repr

def eligible (f : Facts) (b : Branch) :=
  (b.condition == "always" || (b.condition == "answered") == f.answered) &&
  b.sources.all fun src => if src.1 == "use" then !f.use.isEmpty else !f.reply.isEmpty

def choices (plan : Plan) (f : Facts) : List Allocation :=
  let options := plan.branches.zipIdx.filter fun b => eligible f b.1
  let fixed := options.filterMap fun b =>
    if b.1.recipient == "owner" then some (Allocation.mk b.2 f.actor) else none
  fixed ++ f.live.flatMap fun i =>
    if f.targets.contains i then [] else
    options.filterMap fun b =>
      if b.1.recipient == "exceptResponder" || (b.1.recipient == "outsideTargets" && i != f.actor)
      then some ⟨b.2,i⟩ else none

theorem excludes_targets {a : Plan} {f : Facts} {x : Allocation} (h : x ∈ choices a f)
    (other : x.recipient ≠ f.actor) : x.recipient ∈ f.live ∧ x.recipient ∉ f.targets := by
  simp only [choices,List.mem_append,List.mem_filterMap,List.mem_flatMap] at h
  rcases h with ⟨b,_,k⟩ | ⟨i,hi,k⟩
  · split at k <;> simp at k <;> subst x <;> simp_all
  split at k
  · contradiction
  · rename_i miss
    simp only [List.mem_filterMap] at k
    obtain ⟨b,_,k⟩ := k
    split at k <;> simp at k <;> subst x <;> simp_all

def within (owner source target distance limit : Nat) :=
  source != target && (owner == target || distance <= limit)

theorem radius_required {owner source target d limit : Nat} (h : within owner source target d limit)
    (other : owner ≠ target) : source ≠ target ∧ d ≤ limit := by
  simpa [within,other] using h

def destination (f : Facts) (c : Allocation) (self : Bool) :=
  if self then f.actor else c.recipient

def material (f : Facts) (key : String) := if key == "use" then f.use else f.reply

structure Movement where
  card : Nat
  actor : Nat
  «from» : String
  deriving Lean.ToJson, DecidableEq, Repr

def moves (f : Facts) (b : Branch) (c : Allocation) : List Movement :=
  b.sources.flatMap fun (key,self) =>
    (material f key).map fun id => ⟨id,destination f c self,key⟩

theorem material_witness {f b c m} (h : m ∈ moves f b c) :
    m.card ∈ material f m.from ∧ (m.actor = f.actor ∨ m.actor = c.recipient) := by
  simp only [moves,List.mem_flatMap] at h
  obtain ⟨⟨key,self⟩,_,k⟩ := h
  cases self <;> simp [destination] at k <;> rcases k with ⟨id,hi,rfl⟩ <;> simp [hi]

def banned (f : Facts) (b : Branch) (c : Allocation) : List Nat :=
  if b.ban then ((moves f b c).filter (·.actor == f.actor)).map (·.card) else []

theorem banned_received {f b c id} (h : id ∈ banned f b c) :
    ∃ m ∈ moves f b c, m.actor = f.actor ∧ id = m.card := by
  unfold banned at h
  split at h
  · simp at h
    obtain ⟨m,⟨hm,ha⟩,hi⟩ := h
    exact ⟨m,hm,ha,hi.symm⟩
  · contradiction

def gain (quota n : Nat) := quota + n
theorem quota_grows (quota n : Nat) : quota ≤ gain quota n := Nat.le_add_right _ _

def consume (bonus : Nat) (attack : Bool) :=
  if attack then (bonus,0) else (0,bonus)

theorem consume_once (n : Nat) : consume (consume n true).2 true = (0,0) := rfl
theorem retained (n : Nat) : (consume n false).2 = n := rfl

def mayFollow (live different physical allowed : Bool) (distance reach : Int) :=
  live && different && physical && allowed && distance ≤ reach

theorem paid_reachable {a b c d x y} (h : mayFollow a b c d x y) :
    c = true ∧ d = true ∧ x ≤ y := by
  simp [mayFollow] at h
  exact ⟨h.1.1.2,h.1.2,h.2⟩

end OpenSha.Transfer
