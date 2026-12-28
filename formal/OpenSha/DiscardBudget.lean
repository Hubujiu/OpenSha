import Std
namespace OpenSha.DiscardBudget

/-- Abstract projection of the physical receipt reducer. The boolean is
    the single pending return confirmation, never an arbitrary menu. -/
structure Budget where
  owed : Nat
  unused : Nat
  pending : Bool
  deriving Repr, DecidableEq

def measure (s : Budget) : Nat :=
  if s.owed = 0 ∧ !s.pending then 0
  else if s.unused = 0 then s.owed
  else 2*s.owed + 4*s.unused + s.pending.toNat

/-- Opening a return is legal only after the *complete* batch consists of
    one discard. Accepting one return adds at most two excess cards and
    irreversibly consumes one owner/target/round token. Declining preserves
    the token but closes this particular batch. -/
inductive Step : Budget → Budget → Prop where
  | ordinary (owed unused : Nat) (positive : 0 < owed) :
      Step ⟨owed,unused,false⟩ ⟨owed-1,unused,false⟩
  | offer (unused : Nat) (eligible : 0 < unused) :
      Step ⟨1,unused,false⟩ ⟨0,unused,true⟩
  | decline (unused : Nat) (eligible : 0 < unused) :
      Step ⟨0,unused,true⟩ ⟨0,unused,false⟩
  | accept (unused added : Nat) (eligible : 0 < unused) (bound : added ≤ 2) :
      Step ⟨0,unused,true⟩ ⟨added,unused-1,false⟩

theorem strictly_decreases {s t : Budget} (h : Step s t) : measure t < measure s := by
  cases h with
  | ordinary n u positive =>
    simp [measure, Bool.toNat]
    repeat' first | split | omega
  | offer u eligible =>
    simp [measure, Bool.toNat, Nat.ne_of_gt eligible]
    omega
  | decline u eligible =>
    simp [measure, Bool.toNat, Nat.ne_of_gt eligible]
  | accept u added eligible bound =>
    simp [measure, Bool.toNat, Nat.ne_of_gt eligible]
    repeat' first | split | omega

/-- Finite transcript: accepted decisions cannot exceed initial budget. -/
inductive Path : Budget → Budget → Nat → Prop where
  | nil (s : Budget) : Path s s 0
  | cons {s t v : Budget} {n : Nat} :
      Step s t → Path t v n → Path s v (n+1)

theorem countdown {s t : Budget} {n : Nat} (p : Path s t n) :
    n + measure t ≤ measure s := by
  induction p with
  | nil => simp
  | cons step _ ih =>
    have h := strictly_decreases step
    omega

theorem closed_has_no_step (u : Nat) {t : Budget} : ¬ Step ⟨0,u,false⟩ t := by
  intro h
  have a := strictly_decreases h
  simp [measure] at a

theorem old_exact (owed : Nat) : measure ⟨owed,0,false⟩ = owed := by
  simp [measure]
  omega

theorem old_countdown {s t : Budget} {n : Nat} (p : Path s t n)
    (noBudget : s.unused = 0) (noPending : s.pending = false) :
    n + measure t ≤ s.owed := by
  have h := countdown p
  cases s
  simp_all [old_exact]

/-- Persistent per-round entitlement. Decline leaves the ledger unchanged;
    acceptance consumes exactly its owner/recipient pair. -/
structure Ledger where
  round : Nat
  used : List (Nat × Nat)
  deriving DecidableEq

def unusedPair (l : Ledger) (p : Nat × Nat) := !l.used.contains p
def consume (l : Ledger) (p : Nat × Nat) : Option Ledger :=
  if unusedPair l p then some {l with used := p :: l.used} else none

theorem consume_blocks {l t : Ledger} {p : Nat × Nat} (h : consume l p = some t) :
    unusedPair t p = false ∧ t.round = l.round := by
  unfold consume at h
  split at h
  · simp only [Option.some.injEq] at h
    subst t
    simp [unusedPair]
  · contradiction

theorem consume_other {l t : Ledger} {p q : Nat × Nat} (h : consume l p = some t) (different : p ≠ q) :
    unusedPair t q = unusedPair l q := by
  unfold consume at h
  split at h
  · simp only [Option.some.injEq] at h
    subst t
    simp [unusedPair,different,Ne.symm different]
  · contradiction

def roll (l : Ledger) (round : Nat) : Option Ledger :=
  if round < l.round then none else if round = l.round then some l else some ⟨round,[]⟩

theorem sameRoundKeeps (l : Ledger) : roll l l.round = some l := by simp [roll]
theorem laterRoundResets (l : Ledger) (r : Nat) (later : l.round < r) :
    roll l r = some ⟨r,[]⟩ := by
  simp [roll, Nat.not_lt_of_ge (Nat.le_of_lt later), Nat.ne_of_gt later]

end OpenSha.DiscardBudget
