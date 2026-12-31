import Lean.Data.Json
import Std

namespace OpenSha.ActionProgram

inductive DuelDirection where
  | firstAttacks
  | secondAttacks
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

def DuelDirection.target (d : DuelDirection) (first second : Nat) :=
  match d with
  | .firstAttacks => second
  | .secondAttacks => first

/-- Seats already satisfy the common constraints. Protection is asymmetric:
    only the actual recipient of the duel must be exposed. -/
def duelCandidates (d : DuelDirection) (seats chosen : List Nat) (exposed : Nat → Bool) :=
  let valid := fun first second => first != second && exposed (d.target first second)
  match chosen with
  | [] => seats.filter (fun first => seats.any (valid first))
  | [first] => if seats.contains first then seats.filter (valid first) else []
  | _ => []

theorem duel_first_iff (d : DuelDirection) (seats : List Nat) (exposed : Nat → Bool) (first : Nat) :
    first ∈ duelCandidates d seats [] exposed ↔ first ∈ seats ∧
      ∃ second ∈ seats, first ≠ second ∧ exposed (d.target first second) = true := by
  simp [duelCandidates,List.any_eq_true]

theorem duel_second_iff (d : DuelDirection) (seats : List Nat) (exposed : Nat → Bool)
    (first second : Nat) :
    second ∈ duelCandidates d seats [first] exposed ↔ first ∈ seats ∧ second ∈ seats ∧
      first ≠ second ∧ exposed (if d = .firstAttacks then second else first) = true := by
  by_cases h : first ∈ seats <;> cases d <;> simp [duelCandidates,DuelDirection.target,h]

/-- Contract exported for a private activation. Neither the owner prompts
    nor the offered card IDs are trusted fields of the wire frame. -/
structure Plan where
  id : Nat
  key : String
  equipment : Bool
  once : Bool
  minHand : Nat
  includeGear : Bool
  least : Nat
  most : Nat
  pay : String
  count : Nat
  other : Bool
  injured : Bool
  gender : String
  duel : Option DuelDirection
  freeTreasure : Bool
  askSuit : Bool
  marks : List String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Selection where
  cards : List Nat := []
  seats : List Nat := []
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq, Inhabited

structure Menu where
  cards : List Nat
  targets : List Nat
  confirm : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

def Menu.size (m : Menu) := m.cards.length + m.targets.length + (if m.confirm then 1 else 0) + 1

def admitted (a : Plan) (pool : List Nat) (s : Selection) :=
  decide s.cards.Nodup && s.cards.all pool.contains && s.cards.length <= a.most &&
    decide s.seats.Nodup && s.seats.length <= a.count &&
    (s.seats.isEmpty || a.least <= s.cards.length)

def menu (a : Plan) (pool seats : List Nat) (s : Selection) : Option Menu :=
  if !admitted a pool s then none else
    let enough := decide (a.least ≤ s.cards.length)
    some {
      cards := if s.seats.isEmpty && s.cards.length < a.most then
        pool.filter (fun id => !s.cards.contains id) else []
      targets := if enough && s.seats.length < a.count then
        seats.filter (fun i => !s.seats.contains i) else []
      confirm := enough && s.seats.length == a.count
    }

def pushed (s : Selection) (m : Menu) (n : Nat) : Option Selection :=
  match m.cards[n]? with
  | some id => some {s with cards := s.cards ++ [id]}
  | none => (m.targets[n-m.cards.length]?).map (fun i => {s with seats := s.seats ++ [i]})

theorem admitted_iff {a : Plan} {pool : List Nat} {s : Selection} :
    admitted a pool s = true ↔ s.cards.Nodup ∧ (∀ id ∈ s.cards, id ∈ pool) ∧
      s.cards.length ≤ a.most ∧ s.seats.Nodup ∧ s.seats.length ≤ a.count ∧
      (s.seats = [] ∨ a.least ≤ s.cards.length) := by
  simp [admitted,List.all_eq_true,and_assoc]

theorem complete_cost {a : Plan} {pool seats : List Nat} {s : Selection} {m : Menu}
    (h : menu a pool seats s = some m) (ok : m.confirm = true) :
    s.cards.Nodup ∧ (∀ id ∈ s.cards, id ∈ pool) ∧
    a.least ≤ s.cards.length ∧ s.cards.length ≤ a.most ∧
    s.seats.Nodup ∧ s.seats.length = a.count := by
  by_cases valid : admitted a pool s = true
  · obtain ⟨nd,own,hi,ns,_⟩ := admitted_iff.mp valid
    simp [menu,valid] at h
    subst m
    simp at ok
    exact ⟨nd,own,ok.1,hi,ns,ok.2⟩
  · simp [menu,valid] at h

theorem no_stale_card {a : Plan} {pool seats : List Nat} {s : Selection}
    {id : Nat} (selected : id ∈ s.cards) (moved : id ∉ pool) :
    menu a pool seats s = none := by
  have bad : admitted a pool s ≠ true :=
    fun ok => moved ((admitted_iff.mp ok).2.1 id selected)
  simp [menu,bad]

theorem strictly_extends {s t : Selection} {m : Menu} {n : Nat} (ok : pushed s m n = some t) :
    t.cards.length + t.seats.length = s.cards.length + s.seats.length + 1 := by
  unfold pushed at ok
  split at ok
  · simp at ok
    subst t
    simp
    omega
  · cases h : m.targets[n-m.cards.length]? with
    | none => simp [h] at ok
    | some i =>
      simp [h] at ok
      subst t
      simp [Nat.add_assoc]

def progress (prior amount limit : Nat) : Nat × Bool :=
  (min limit (prior+amount),decide (prior < limit ∧ limit ≤ prior+amount))

theorem progress_capped (prior amount limit : Nat) :
    (progress prior amount limit).1 ≤ limit := Nat.min_le_left _ _

theorem no_double_reward {prior amount limit : Nat}
    (crossed : (progress prior amount limit).2 = true) (more : Nat) :
    (progress (progress prior amount limit).1 more limit).2 = false := by
  simp [progress] at crossed ⊢
  omega

end OpenSha.ActionProgram
