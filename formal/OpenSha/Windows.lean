import OpenSha.Physical
import OpenSha.Flow
import Lean.Data.Json

namespace OpenSha.Windows

/-- Current and suspended requests, innermost first. Kind 0 is a counter
chain against a single target. Kind 1 is a rescue for one patient. -/
structure Window where
  kind : Nat
  subject : Nat
  seats : List Nat
  chain : List Nat
  cancelled : Bool
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

def rank (n first i : Nat) := (i+n-first) % n
def InOrder (n first : Nat) (seats : List Nat) :=
  (seats.map (rank n first)).Pairwise (· < ·)
instance (n a : Nat) (xs : List Nat) : Decidable (InOrder n a xs) := by
  unfold InOrder; infer_instance

structure Valid (n owner : Nat) (processing : List Nat) (w : Window) : Prop where
  target : w.subject < n
  present : ∀ i ∈ w.seats, i < n
  order : InOrder n owner w.seats
  cards : ∀ i ∈ w.chain, i ∈ processing ∧ Deck.face i = "无懈可击"
  policy : (w.kind = 0 ∧ (w.cancelled = true ↔ w.chain.length % 2 = 1)) ∨
    (w.kind = 1 ∧ w.chain = [] ∧ w.cancelled = false)

def check (n owner : Nat) (processing : List Nat) (w : Window) : Bool :=
  decide (w.subject < n) && w.seats.all (fun i => decide (i < n)) &&
  decide (InOrder n owner w.seats) &&
  w.chain.all (fun id => processing.contains id && Deck.face id == "无懈可击") &&
  ((w.kind == 0 && w.cancelled == decide (Flow.countered w.chain.length = 1)) ||
    (w.kind == 1 && w.chain.isEmpty && !w.cancelled))

theorem check_iff (n a : Nat) (ps : List Nat) (w : Window) :
    check n a ps w = true ↔ Valid n a ps w := by
  have parity : (w.cancelled == decide (Flow.countered w.chain.length = 1)) = true ↔
      (w.cancelled = true ↔ w.chain.length % 2 = 1) := by
    rw [beq_iff_eq,Bool.eq_iff_iff,decide_eq_true_eq,Flow.counter_parity]
    exact iff_congr Iff.rfl (Int.ofNat_inj (n:=1))
  unfold check
  simp only [Bool.and_eq_true, Bool.or_eq_true, parity, decide_eq_true_eq, List.all_eq_true,
    List.contains_iff, beq_iff_eq, List.isEmpty_iff, Bool.not_eq_true', and_assoc]
  constructor
  · rintro ⟨a,b,c,d,e⟩; exact ⟨a,b,c,d,e⟩
  · rintro ⟨a,b,c,d,e⟩; exact ⟨a,b,c,d,e⟩

theorem priority_once {n a : Nat} {ps : List Nat} {w : Window} (ok : Valid n a ps w) :
    w.seats.Nodup := by
  have h := ok.order
  unfold InOrder at h
  exact List.Pairwise.of_map (rank n a) (fun i j lt eq => Nat.ne_of_lt lt (congrArg _ eq)) h

def waiting (ws : List Window) (i : Nat) :=
  ws.any (fun w => w.kind == 1 && w.subject == i)

def top (ws : List Window) (d a t : Nat) : Prop :=
  if d = 3 ∨ d = 4 then
    ∃ w, ws.head? = some w ∧ w.seats.head? = some a ∧
      (if d = 3 then w.kind = 0 else w.kind = 1 ∧ w.subject = t)
  else True

def front (ws : List Window) (d a t : Nat) : Bool :=
  if d = 3 ∨ d = 4 then
    match ws.head? with
    | none => false
    | some w => w.seats.head? == some a &&
      if d = 3 then w.kind == 0 else w.kind == 1 && w.subject == t
  else true

theorem front_iff (ws : List Window) (d a t : Nat) :
    front ws d a t = true ↔ top ws d a t := by
  unfold front top
  split
  · cases ws <;> by_cases counter : d = 3 <;> simp [counter]
  · simp

structure Safe (ws : List Window) (owner demand actor patient result : Nat)
    (processing : List Nat) (pending : List Bool) : Prop where
  order : ∀ w ∈ ws, Valid pending.length owner processing w
  noReuse : (ws.flatMap Window.chain).Nodup
  inner : top ws demand actor patient
  exact : ∀ p ∈ pending.zipIdx, p.1 = waiting ws p.2
  done : result = 0 ∨ ws = []

def validate (ws : List Window) (owner demand actor patient result : Nat)
    (processing : List Nat) (pending : List Bool) :=
  ws.all (check pending.length owner processing) && decide (ws.flatMap Window.chain).Nodup &&
  front ws demand actor patient &&
  pending.zipIdx.all (fun p => p.1 == waiting ws p.2) &&
  (result == 0 || ws.isEmpty)

theorem validate_iff (ws : List Window) (o d a t r : Nat) (ps : List Nat) (pending : List Bool) :
    validate ws o d a t r ps pending = true ↔ Safe ws o d a t r ps pending := by
  simp only [validate,Bool.and_eq_true,Bool.or_eq_true,decide_eq_true_eq,front_iff,
    List.all_eq_true,List.isEmpty_iff,beq_iff_eq,check_iff,and_assoc]
  constructor
  · rintro ⟨a,b,c,d,e⟩; exact ⟨a,b,c,d,e⟩
  · rintro ⟨a,b,c,d,e⟩; exact ⟨a,b,c,d,e⟩

end OpenSha.Windows
