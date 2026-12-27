import OpenSha.Ruleset.Contract

/-! Synthetic public events for cross-checking extension subscription lists
and query results. Neither the content nor its private conditions are
inferred here. The check re-evaluates approved rules on an explicit view. -/
namespace OpenSha.Ruleset.Subscription
open Lean

structure Probe where
  event : Signal
  stopped : Bool
  used : List Key
  blocked : List Key
  expected : List Key
  value : Option Int
  deriving FromJson

structure Batch where
  book : Library
  initial : View
  cases : List Probe
  deriving FromJson

def view (b : Batch) (p : Probe) : View :=
  {b.initial with stopped := p.stopped, marks := p.used}

def free (b : Batch) (p : Probe) :=
  (pool b.book b.initial.people.length).filter (fun k => !p.blocked.contains k)

def answer (b : Batch) (p : Probe) : Option Int :=
  let point := p.event.point
  if queries.contains point then
    let bounds : Modifiers.Interval :=
      if gates.contains point then ⟨0,1⟩
      else if point == "@suit" then ⟨0,3⟩
      else if point == "@rank" then ⟨1,13⟩
      else if point == "@cardUsable" then ⟨0,65535⟩
      else if point == "@selectTarget" then ⟨1,3⟩
      else if point == "@maxCharge" || point == "@damage" || point == "@aiOrder" || point == "@aiValue" || point == "@aiUseful" then ⟨0,255⟩
      else if point == "@cardName" then ⟨0,21⟩
      else if point == "@nature" then ⟨0,2⟩
      else if point == "@drawCount" then ⟨0,b.initial.stock⟩
      else ⟨1,65535⟩
    some (Modifiers.query b.book (free b p) (view b p) p.event bounds p.event.amount)
  else none

def checkCase (b : Batch) (p : Probe) : Bool :=
  decide (p.expected = queue b.book (free b p) (view b p) p.event
    (queries.contains p.event.point)) && decide (p.value = answer b p)

def verify (b : Batch) : Bool :=
  approved b.book && !b.cases.isEmpty && b.cases.all (checkCase b)

theorem agreement {b : Batch} {p : Probe} (ok : verify b) (sample : p ∈ b.cases) :
    p.expected = queue b.book (free b p) (view b p) p.event
      (queries.contains p.event.point) ∧ p.value = answer b p := by
  have checks := (Bool.and_eq_true _ _).mp ok |>.2
  simpa only [checkCase,Bool.and_eq_true,decide_eq_true_eq]
    using List.all_eq_true.mp checks p sample

theorem recipients {b : Batch} {p : Probe} (ok : verify b) (sample : p ∈ b.cases) (k : Key) :
    k ∈ p.expected ↔ k ∈ pool b.book b.initial.people.length ∧ k ∉ p.blocked ∧
      enabled b.book (view b p) p.event (queries.contains p.event.point) k = true := by
  rw [(agreement ok sample).1,queue_exact]
  simp [free,and_assoc]

theorem alive_and_open {b : Batch} {p : Probe} (ok : verify b) (sample : p ∈ b.cases)
    {k : Key} (chosen : k ∈ p.expected) :
    p.stopped = false ∧ ∃ actor, b.initial.people[k.owner]? = some actor ∧ actor.alive = true := by
  have active := ((recipients ok sample k).mp chosen).2.2
  have el : eligible (view b p) k :=
    (Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp active).1 |>.1
  exact live_owner el

end OpenSha.Ruleset.Subscription
