import OpenSha.Injury
import OpenSha.Physical
import OpenSha.Routing

/-! A two-mark grant, six-mark burst, or compulsory trick fee is paid
before any damage awards from that decision. A rescue can defer awards. -/
namespace OpenSha.Rage

structure Bill where
  price : Nat
  subject : Nat
  deriving Lean.FromJson, DecidableEq

structure Book where
  owner : Nat
  marks : Nat
  targets : List Nat
  burst : Bool
  price : Nat
  fee : Option Nat
  bill : Option Bill
  deriving Lean.FromJson

structure Context where
  owner : Nat
  actor : Nat
  active : Nat
  sameTurn : Bool
  done : Bool
  revoked : Bool
  transient : Bool
  alive : List Bool
  loc : Array Nat
  moves : List Routing.Move
  health : List Health.Delta
  settled : List Injury.Hit

def initial (i : Nat) (b : Book) :=
  b.owner == i && b.marks == 2 && b.targets.isEmpty && !b.burst &&
    b.price == 0 && b.fee.isNone && b.bill.isNone

def menu (b : Book) (actor active : Nat) (loc : Array Nat) (enabled : Bool) :=
  (b.price == 0 || (enabled && (b.price == 2 || (b.price == 6 && !b.burst)) &&
    b.price ≤ b.marks && actor == b.owner && active == b.owner && b.fee.isNone)) &&
  b.fee.all fun id => enabled && 0 < b.marks && actor == b.owner &&
    (Deck.card id).family == 1 && loc[id]? == some 2

def credits (i : Nat) (hits : List Injury.Hit) :=
  hits.foldl (fun n h => n + (if h.source == some i then h.amount else 0) +
    (if h.target == i then h.amount else 0)) 0

def trick (c : Context) (id : Nat) :=
  (Deck.card id).family == 1 && (c.loc[id]? == some 2 ||
    c.moves.any (fun m => m.id == id && m.dst == 2 &&
      (m.src == 3 + 4*c.owner || m.src == 6 + 4*c.owner)))

def permitted (c : Context) (a : Book) (r : Bill) :=
  r.price ≤ a.marks &&
    if r.price ≤ 1 then
      (a.fee == some r.subject || (a.fee.isNone && a.marks == 0)) &&
        trick c r.subject && (r.price == 1 || c.health.contains ⟨1,1⟩)
    else
      c.actor == c.owner && c.active == c.owner && r.price == a.price && a.fee.isNone &&
        ((r.price == 2 && c.alive[r.subject]? == some true && r.subject != c.owner &&
          !a.targets.contains r.subject) ||
         (r.price == 6 && r.subject == c.owner && !a.burst))

theorem targeted {c : Context} {a : Book} {r : Bill}
    (ok : permitted c a r) (paid : r.price = 2) :
    2 ≤ a.marks ∧ c.actor = c.owner ∧ c.active = c.owner ∧
      c.alive[r.subject]? = some true ∧ r.subject ≠ c.owner ∧ r.subject ∉ a.targets := by
  simp [permitted,paid,and_assoc] at ok
  exact ⟨ok.1,ok.2.1,ok.2.2.1,ok.2.2.2.2.2⟩

theorem once {c : Context} {a : Book} {r : Bill}
    (ok : permitted c a r) (paid : r.price = 6) :
    6 ≤ a.marks ∧ c.actor = c.owner ∧ c.active = c.owner ∧ a.burst = false := by
  simp [permitted,paid,and_assoc] at ok
  exact ⟨ok.1,ok.2.1,ok.2.2.1,ok.2.2.2.2.2.2⟩

theorem life_cost {c : Context} {a : Book} {r : Bill}
    (ok : permitted c a r) (free : r.price = 0) :
    trick c r.subject ∧ (⟨1,1⟩ : Health.Delta) ∈ c.health := by
  simp [permitted,free,and_assoc] at ok
  exact ok.2

def cost (b : Book) := (b.bill.map Bill.price).getD 0

def balance (c : Context) (a b : Book) :=
  if c.revoked then b.marks == 0
  else
    let bound := a.marks + credits c.owner c.settled
    a.marks ≤ b.marks + cost b && b.marks + cost b ≤ bound &&
      (c.transient || b.marks + cost b == bound)

def transition (c : Context) (a b : Book) :=
  a.owner == c.owner && b.owner == c.owner &&
    a.fee.all (fun id => b.bill.any (fun r => r.price ≤ 1 && r.subject == id)) &&
    b.bill.all (permitted c a) &&
    b.burst == (c.sameTurn && (a.burst || cost b == 6)) &&
    b.targets == (if c.sameTurn && !c.revoked && !c.done then
      a.targets ++ (if cost b == 2 then (b.bill.map Bill.subject).toList else []) else []) &&
    balance c a b

theorem exact {c : Context} {a b : Book} (ok : transition c a b)
    (live : c.revoked = false) (continuous : c.transient = false) :
    b.marks + cost b = a.marks + credits c.owner c.settled := by
  have account := ((Bool.and_eq_true _ _).mp ok).2
  simp [balance,live,continuous] at account
  exact account.2

theorem expires {c : Context} {a b : Book} (ok : transition c a b) (advance : c.sameTurn = false) :
    b.burst = false ∧ b.targets = [] := by
  simp [transition,advance,and_assoc] at ok
  exact ⟨ok.2.2.2.2.1,ok.2.2.2.2.2.1⟩

theorem charged {c : Context} {a b : Book} {id : Nat} (ok : transition c a b)
    (pending : a.fee = some id) : ∃ r, b.bill = some r ∧ r.subject = id ∧
    (r.price = 1 ∨ (r.price = 0 ∧ (⟨1,1⟩ : Health.Delta) ∈ c.health)) := by
  cases paid : b.bill with
  | none => simp [transition,pending,paid] at ok
  | some r =>
    simp [transition,pending,paid,and_assoc] at ok
    obtain ⟨_,_,le,eq,valid,_⟩ := ok
    refine ⟨r,rfl,eq,?_⟩
    by_cases one : r.price = 1
    · exact .inl one
    have zero : r.price = 0 := by omega
    exact .inr ⟨zero,(life_cost valid zero).2⟩

end OpenSha.Rage
