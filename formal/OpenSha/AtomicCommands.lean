import OpenSha.Routing

/- The last authorization check at a suspended operation's execution point.
   The program has already selected an actor. The live card ledger, rather
   than the ledger at selection, decides who can still move a card. -/
namespace OpenSha.AtomicCommands

inductive Life where
  | alive | dying | dead
  deriving Repr, DecidableEq, Lean.FromJson

inductive Demand where
  | address | recipient | discard | claim | recover
  deriving Repr, DecidableEq, Lean.FromJson

structure Board where
  life : Array Life
  zones : Array Nat
  deriving Repr, Lean.FromJson

inductive Verdict where
  | invalid
  | expired
  | commit (move : Option Routing.Move)
  deriving Repr, DecidableEq

def hand (seat : Nat) := 3 + 4 * seat

/-- All five sources understood by detach, including the attached pile.
    Escrow and other seats' cards do not give this authority. -/
def Owns (seat src : Nat) : Prop :=
  src = hand seat ∨ src = 4 + 4 * seat ∨ src = 5 + 4 * seat ∨
  src = 6 + 4 * seat ∨ src = 43 + seat

instance (seat src : Nat) : Decidable (Owns seat src) := by
  unfold Owns
  infer_instance

def authorize (b : Board) (op : Demand) (seat card : Nat) : Verdict :=
  match b.life[seat]? with
  | none => .invalid
  | some life =>
    match op with
    | .address => .commit none
    | .recipient => if life = .dead then .expired else .commit none
    | .discard =>
      match b.zones[card]? with
      | none => .invalid
      | some src =>
        if life ≠ .dead ∧ Owns seat src
        then .commit (some ⟨card, src, 1, false⟩) else .invalid
    | .claim =>
      match b.zones[card]? with
      | none => .invalid
      | some src =>
        if life ≠ .dead ∧ src = 2
        then .commit (some ⟨card, 2, hand seat, false⟩) else .expired
    | .recover =>
      match b.zones[card]? with
      | none => .invalid
      | some src =>
        if life ≠ .dead ∧ src = 1
        then .commit (some ⟨card, 1, hand seat, false⟩) else .expired

def apply (b : Board) : Verdict → Board
  | .commit (some move) => { b with zones := b.zones.setIfInBounds move.id move.dst }
  | _ => b

def Present (b : Board) (seat : Nat) : Prop :=
  ∃ life, b.life[seat]? = some life ∧ life ≠ .dead

theorem address_iff (b : Board) (seat card : Nat) :
    authorize b .address seat card = .commit none ↔ seat < b.life.size := by
  by_cases h : seat < b.life.size
  · simp [authorize, h]
  · simp [authorize, Array.getElem?_eq_none (by omega : b.life.size ≤ seat), h]

theorem recipient_iff (b : Board) (seat card : Nat) :
    authorize b .recipient seat card = .commit none ↔ Present b seat := by
  unfold authorize Present
  cases b.life[seat]? with
  | none => simp
  | some life => cases life <;> simp

theorem dying_can_recover (b : Board) (seat card : Nat) (dying : b.life[seat]? = some .dying) :
    authorize b .recipient seat card = .commit none :=
  (recipient_iff _ _ _).mpr ⟨.dying, dying, by decide⟩

theorem discard_iff (b : Board) (seat card : Nat) (move : Routing.Move) :
    authorize b .discard seat card = .commit (some move) ↔
    Present b seat ∧ ∃ src, b.zones[card]? = some src ∧ Owns seat src ∧
      move = ⟨card, src, 1, false⟩ := by
  unfold authorize Present
  cases b.life[seat]? with
  | none => simp
  | some life =>
    cases b.zones[card]? with
    | none => simp
    | some src =>
      by_cases live : life = .dead <;> by_cases owned : Owns seat src <;>
        simp [live, owned, eq_comm]

theorem claim_iff (b : Board) (seat card : Nat) (move : Routing.Move) :
    authorize b .claim seat card = .commit (some move) ↔
    Present b seat ∧ b.zones[card]? = some 2 ∧ move = ⟨card, 2, hand seat, false⟩ := by
  unfold authorize Present
  cases b.life[seat]? with
  | none => simp
  | some life =>
    cases b.zones[card]? with
    | none => simp
    | some src =>
      by_cases live : life = .dead <;> by_cases table : src = 2 <;>
        simp [live, table, eq_comm]

theorem recover_iff (b : Board) (seat card : Nat) (move : Routing.Move) :
    authorize b .recover seat card = .commit (some move) ↔
    Present b seat ∧ b.zones[card]? = some 1 ∧ move = ⟨card, 1, hand seat, false⟩ := by
  unfold authorize Present
  cases b.life[seat]? with
  | none => simp
  | some life =>
    cases b.zones[card]? with
    | none => simp
    | some src =>
      by_cases live : life = .dead <;> by_cases waste : src = 1 <;>
        simp [live, waste, eq_comm]

theorem unique_owner {seat other src : Nat} (first : seat < 10) (second : other < 10)
    (paid : Owns seat src) (also : Owns other src) : seat = other := by
  unfold Owns hand at *
  omega

theorem present_bound {b : Board} {seat : Nat} (live : Present b seat) : seat < b.life.size := by
  obtain ⟨life, atSeat, _⟩ := live
  exact (Array.getElem?_eq_some_iff.mp atSeat).choose

private theorem debit_path {n seat src card : Nat} {zones : Array Nat}
    (bound : n ≤ 10) (here : seat < n) (found : zones[card]? = some src)
    (owner : Owns seat src) : Routing.Legal n zones ⟨card, src, 1, false⟩ := by
  refine ⟨found, ?_, ?_⟩
  · simp only
    unfold Owns hand at owner
    omega
  by_cases attached : src = 43 + seat
  · right
    left
    exact ⟨by simp only; omega, by simp only; omega, Or.inl rfl⟩
  left
  unfold Owns hand at owner
  have small : src < 3 + 4 * n := by omega
  have low : 3 ≤ src := by omega
  have high : src < 43 := by omega
  refine ⟨small, by simp; omega, Or.inl ?_⟩
  simp [Routing.Path, Routing.kind, Nat.not_lt.mpr low, Nat.not_le.mpr high]
  omega

private theorem claim_path {n seat card : Nat} {zones : Array Nat}
    (bound : n ≤ 10) (here : seat < n) (found : zones[card]? = some 2) :
    Routing.Legal n zones ⟨card, 2, hand seat, false⟩ := by
  refine ⟨found, ?_, Or.inl ⟨?_, ?_, Or.inl ?_⟩⟩
  · simp [hand]; omega
  · simp; omega
  · simp [hand]; omega
  have high : hand seat < 43 := by unfold hand; omega
  have low : 3 ≤ hand seat := by unfold hand; omega
  simp [Routing.Path, Routing.kind, Nat.not_lt.mpr low, Nat.not_le.mpr high]
  unfold hand
  omega

private theorem recover_path {n seat card : Nat} {zones : Array Nat}
    (bound : n ≤ 10) (here : seat < n) (found : zones[card]? = some 1) :
    Routing.Legal n zones ⟨card, 1, hand seat, false⟩ := by
  refine ⟨found, ?_, Or.inl ⟨?_, ?_, Or.inr ?_⟩⟩
  · simp [hand]; omega
  · simp; omega
  · simp [hand]; omega
  have high : hand seat < 43 := by unfold hand; omega
  have low : 3 ≤ hand seat := by unfold hand; omega
  simp [Routing.recovery, Routing.kind, Nat.not_lt.mpr low, Nat.not_le.mpr high]
  unfold hand
  omega

/-- The authorization algorithm entails the existing ledger contract.
    It never consults the ledger validator to decide whether to allow a move. -/
theorem legal {b : Board} {op : Demand} {seat card : Nat} {move : Routing.Move}
    (bound : b.life.size ≤ 10) (ok : authorize b op seat card = .commit (some move)) :
    Routing.Legal b.life.size b.zones move := by
  cases op with
  | address =>
    unfold authorize at ok
    cases h : b.life[seat]? <;> simp [h] at ok
  | recipient =>
    unfold authorize at ok
    cases h : b.life[seat]? with
    | none => simp [h] at ok
    | some life => cases life <;> simp [h] at ok
  | claim =>
    obtain ⟨live, found, rfl⟩ := (claim_iff ..).mp ok
    exact claim_path bound (present_bound live) found
  | recover =>
    obtain ⟨live, found, rfl⟩ := (recover_iff ..).mp ok
    exact recover_path bound (present_bound live) found
  | discard =>
    obtain ⟨live, src, found, owner, rfl⟩ := (discard_iff ..).mp ok
    exact debit_path bound (present_bound live) found owner

theorem routing_refinement {b : Board} {op : Demand} {seat card : Nat} {move : Routing.Move}
    (bound : b.life.size ≤ 10) (ok : authorize b op seat card = .commit (some move)) :
    Routing.run b.life.size b.zones [move] = some (apply b (.commit (some move))).zones := by
  exact Routing.run_iff.mpr (.cons (legal bound ok) (.nil _))

theorem preserves_count (b : Board) (verdict : Verdict) :
    (apply b verdict).zones.size = b.zones.size := by
  cases verdict with
  | invalid | expired => rfl
  | commit move => cases move <;> simp [apply]

theorem frame {b : Board} {op : Demand} {seat card : Nat} {move : Routing.Move}
    (bound : b.life.size ≤ 10) (ok : authorize b op seat card = .commit (some move)) :
    let after := apply b (.commit (some move))
    after.zones[move.id]? = some move.dst ∧
    ∀ i, i ≠ move.id → after.zones[i]? = b.zones[i]? := by
  exact Routing.first_move (legal bound ok)

theorem claim_race {b : Board} {seat card : Nat} {move : Routing.Move}
    (bound : b.life.size ≤ 10) (ok : authorize b .claim seat card = .commit (some move))
    (other : Nat) (present : other < b.life.size) :
    authorize (apply b (.commit (some move))) .claim other card = .expired := by
  have placed := (frame bound ok).1
  obtain ⟨_, _, rfl⟩ := (claim_iff ..).mp ok
  simp only [apply] at placed
  have offTable : hand seat ≠ 2 := by unfold hand; omega
  simp [authorize, apply, present, placed, offTable]

theorem recover_race {b : Board} {seat card : Nat} {move : Routing.Move}
    (bound : b.life.size ≤ 10) (ok : authorize b .recover seat card = .commit (some move))
    (other : Nat) (present : other < b.life.size) :
    authorize (apply b (.commit (some move))) .recover other card = .expired := by
  have placed := (frame bound ok).1
  obtain ⟨_, _, rfl⟩ := (recover_iff ..).mp ok
  simp only [apply] at placed
  have offPile : hand seat ≠ 1 := by unfold hand; omega
  simp [authorize, apply, present, placed, offPile]

theorem discard_spent {b : Board} {seat card : Nat} {move : Routing.Move}
    (bound : b.life.size ≤ 10) (ok : authorize b .discard seat card = .commit (some move))
    (other : Nat) :
    authorize (apply b (.commit (some move))) .discard other card = .invalid := by
  have placed := (frame bound ok).1
  obtain ⟨_, _, _, _, rfl⟩ := (discard_iff ..).mp ok
  simp only [apply] at placed
  have notOwned : ¬ Owns other 1 := by unfold Owns hand; omega
  unfold authorize
  cases h : b.life[other]? <;> simp [apply, h, placed, notOwned]

structure Request where
  op : Demand
  seat : Nat
  card : Nat
  deriving Repr, Lean.FromJson

/-- Rejected requests are observable stutters. A successful debit updates
    the next request's input before any further authorization decision. -/
def replay (b : Board) : List Request → Board × List Routing.Move
  | [] => (b, [])
  | r :: rest =>
    let result := authorize b r.op r.seat r.card
    let next := replay (apply b result) rest
    match result with
    | .commit (some m) => (next.1, m :: next.2)
    | _ => next

theorem replay_certified (b : Board) (requests : List Request) (bound : b.life.size ≤ 10) :
    Routing.Transfers b.life.size b.zones (replay b requests).2 (replay b requests).1.zones := by
  induction requests generalizing b with
  | nil => exact .nil _
  | cons r rest ih =>
    cases h : authorize b r.op r.seat r.card with
    | invalid | expired => simpa [replay, h, apply] using ih b bound
    | commit move =>
      cases move with
      | none => simpa [replay, h, apply] using ih b bound
      | some m =>
        simp only [replay, h]
        exact .cons (legal bound h) (ih (apply b (.commit (some m))) bound)

theorem replay_refinement (b : Board) (requests : List Request) (bound : b.life.size ≤ 10) :
    Routing.run b.life.size b.zones (replay b requests).2 = some (replay b requests).1.zones :=
  Routing.run_iff.mpr (replay_certified b requests bound)

theorem replay_frame (b : Board) (requests : List Request) (bound : b.life.size ≤ 10)
    (card : Nat) (untouched : card ∉ (replay b requests).2.map Routing.Move.id) :
    (replay b requests).1.zones[card]? = b.zones[card]? :=
  Routing.untouched (replay_certified b requests bound) untouched

end OpenSha.AtomicCommands
