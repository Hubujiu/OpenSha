import OpenSha.AtomicCommands
import OpenSha.Query

/- Pure transitions for three scheduler protocols. A pending reaction is
   resumed from its own checkpoint. Health, eligibility of individual
   interceptors, and the cards paying a response are separate checks. -/
namespace OpenSha.AtomicWindows

open AtomicCommands

inductive Stage where
  | redirect | enhance | prevent | replace
  deriving DecidableEq, Repr, Lean.ToJson

inductive Checkpoint where
  | start | redirect | enhance | paid | prevent | accepted | replace
  deriving DecidableEq, Repr, Lean.FromJson

def gates : Checkpoint → List Stage
  | .start => [.redirect,.enhance,.prevent,.replace]
  | .redirect => [.enhance,.prevent,.replace]
  | .enhance | .paid => [.prevent,.replace]
  | .prevent | .accepted => [.replace]
  | .replace => []

def host (c : Checkpoint) := c != .accepted

def answered : Stage → Checkpoint
  | .redirect => .redirect
  | .enhance => .enhance
  | .prevent => .prevent
  | .replace => .replace

theorem resume_suffix (c : Checkpoint) (s : Stage) (offered : s ∈ gates c) :
    gates (answered s) = (gates c).drop ((gates c).idxOf s + 1) := by
  cases c <;> cases s <;> first | rfl | contradiction | simp [gates] at offered

theorem resume_progress (c : Checkpoint) (s : Stage) (offered : s ∈ gates c) :
    (gates (answered s)).length < (gates c).length := by
  cases c <;> cases s <;> first | decide | simp [gates] at offered

theorem no_repeat (s : Stage) : s ∉ gates (answered s) := by cases s <;> decide

theorem paid_once : gates .paid = gates .enhance ∧ .enhance ∉ gates .paid := by decide

theorem accepted_final : host .accepted = false ∧ gates .accepted = [.replace] := by decide

theorem ordered (c : Checkpoint) : (gates c).Nodup := by cases c <;> decide

structure Duel where
  source : Nat
  target : Nat
  needed : Nat
  card : Option Nat
  invasion : Bool
  deriving DecidableEq, Repr, Lean.FromJson, Lean.ToJson

def Bound (d : Duel) : Prop :=
  d.source ≠ d.target ∧ 1 ≤ d.needed ∧ d.needed ≤ 4 ∧
  (d.invasion = true → d.needed = 1 ∧ d.card ≠ none)

instance (d : Duel) : Decidable (Bound d) := by unfold Bound; infer_instance

inductive Verdict where
  | invalid | closed | active
  deriving DecidableEq, Repr, Lean.ToJson

def openDuel (b : Board) (d : Duel) : Verdict :=
  if Bound d ∧ d.source < b.life.size ∧ d.target < b.life.size ∧
     (∀ id ∈ d.card.toList, id < b.zones.size) then
    if b.life[d.target]? = some .dead then .closed else .active
  else .invalid

theorem open_iff (b : Board) (d : Duel) :
    openDuel b d = .active ↔ Bound d ∧ d.source < b.life.size ∧ d.target < b.life.size ∧
    (∀ id ∈ d.card.toList, id < b.zones.size) ∧ b.life[d.target]? ≠ some .dead := by
  unfold openDuel
  constructor
  · intro h
    split at h
    · rename_i valid
      split at h
      · contradiction
      exact ⟨valid.1,valid.2.1,valid.2.2.1,valid.2.2.2,by assumption⟩
    contradiction
  rintro ⟨pair,fromSeat,toSeat,card,alive⟩
  rw [if_pos ⟨pair,fromSeat,toSeat,card⟩,if_neg alive]

theorem source_death (b : Board) (d : Duel) (different : d.source ≠ d.target) :
    openDuel {b with life := b.life.setIfInBounds d.source .dead} d = openDuel b d := by
  simp [openDuel,Array.getElem?_setIfInBounds,different,Ne.symm different]

def paidDuel (d : Duel) (count : Nat) : Option Duel :=
  if d.needed > 1 then some { d with needed := d.needed - 1 }
  else if d.invasion then none
  else some ⟨d.target,d.source,count,d.card,false⟩

theorem one_payment (d : Duel) (count : Nat) (more : d.needed > 1) :
    paidDuel d count = some { d with needed := d.needed - 1 } ∧
    0 < d.needed - 1 ∧ d.needed - 1 < d.needed := by
  rw [paidDuel,if_pos more]
  exact ⟨rfl,by omega,by omega⟩

theorem final_switch (d : Duel) (count : Nat) (last : d.needed = 1) (ordinary : d.invasion = false) :
    paidDuel d count = some ⟨d.target,d.source,count,d.card,false⟩ := by
  simp [paidDuel,last,ordinary]

theorem invasion_ends (d : Duel) (count : Nat) (valid : Bound d) (single : d.invasion = true) :
    paidDuel d count = none := by
  simp [paidDuel,(valid.2.2.2 single).1,single]

theorem debt_bounded (d r : Duel) (count : Nat) (valid : Bound d) (bounded : 1 ≤ count ∧ count ≤ 4)
    (next : paidDuel d count = some r) : Bound r ∧ r.card = d.card := by
  have distinct := valid.1
  have max := valid.2.2.1
  unfold paidDuel at next
  split at next
  · rename_i more
    have single : d.invasion ≠ true := fun h => (Nat.ne_of_gt more) (valid.2.2.2 h).1
    obtain rfl := Option.some.inj next
    simp [Bound,distinct,single]
    omega
  split at next
  · contradiction
  obtain rfl := Option.some.inj next
  simp [Bound,Ne.symm distinct,bounded.1,bounded.2]

theorem query_bounded (d r : Duel) (xs : List Query.Clause) (valid : Bound d)
    (bounds : ∀ c ∈ xs, (c.value.toNat?).getD 1 ≤ 4)
    (next : paidDuel d (Query.responseCount xs) = some r) : Bound r ∧ r.card = d.card :=
  debt_bounded d r _ valid (Query.response_bounded xs bounds) next

structure Rescue where
  target : Nat
  source : Option Nat
  seats : List Nat
  deriving Lean.FromJson, Repr

inductive Action where
  | invalid | closed | fall | offer
  deriving DecidableEq, Repr, Lean.ToJson

structure Turn where
  action : Action
  actor : Option Nat
  rest : List Nat
  deriving DecidableEq, Repr, Lean.ToJson

def ticket (b : Board) (q : Rescue) : Turn :=
  if q.target ≥ b.life.size ∨ (∃ i ∈ q.source.toList, i ≥ b.life.size) then ⟨.invalid,none,[]⟩
  else if b.life[q.target]? ≠ some .dying then ⟨.closed,none,[]⟩
  else if ¬q.seats.Nodup ∨ (∃ i ∈ q.seats, i ≥ b.life.size) then ⟨.invalid,none,[]⟩
  else match q.seats with
    | [] => ⟨.fall,none,[]⟩
    | seat::rest => ⟨.offer,some seat,rest⟩

theorem priority (b : Board) (q : Rescue) (actor : Nat) (rest : List Nat)
    (offered : ticket b q = ⟨.offer,some actor,rest⟩) :
    b.life[q.target]? = some .dying ∧ q.seats = actor::rest ∧ actor ∉ rest ∧
    rest.length < q.seats.length := by
  unfold ticket at offered
  split at offered
  · simp at offered
  split at offered
  · simp at offered
  rename_i dying
  split at offered
  · simp at offered
  rename_i valid
  split at offered
  · simp at offered
  rename_i i tail seats
  simp at offered
  obtain ⟨rfl,rfl⟩ := offered
  have unique : q.seats.Nodup := Classical.not_not.mp (fun ne => valid (.inl ne))
  simp [seats] at unique
  simp [seats,unique.1,Classical.not_not.mp dying]

theorem exhausted (b : Board) (q : Rescue) (out : (ticket b q).action = .fall) :
    b.life[q.target]? = some .dying ∧ q.seats = [] := by
  unfold ticket at out
  split at out
  · contradiction
  split at out
  · contradiction
  rename_i dying
  split at out
  · contradiction
  split at out
  · exact ⟨Classical.not_not.mp dying,by assumption⟩
  contradiction

theorem recovered (b : Board) (q : Rescue) (live : b.life[q.target]? = some .alive) :
    (ticket b q).action ≠ .fall ∧ (ticket b q).action ≠ .offer := by
  unfold ticket
  split <;> simp [live]

end OpenSha.AtomicWindows
