import OpenSha.Physical
import OpenSha.Routing

/-! A declaration is escrowed exactly once. While pending, the physical
id and announced face are immutable. Only the head may question it. -/
namespace OpenSha.Oath

structure Claim where
  turn : Nat
  actor : Nat
  card : Nat
  face : Nat
  state : String
  judge : Option Nat
  queue : List Nat
  deriving Lean.FromJson, DecidableEq

def publicPart (a : Claim) :=
  (a.turn,a.actor,a.face,a.state,a.judge,a.queue)

theorem sealed_identity (a : Claim) (x y : Nat) :
    publicPart {a with card := x} = publicPart {a with card := y} := rfl

def status (queue : List Nat) := if queue.isEmpty then "trusted" else "pending"

def honest (a : Claim) := Deck.face a.card == Deck.face a.face

def answer (a : Claim) (j : Nat) (rest : List Nat) (question : Bool) : Claim :=
  if question then
    {a with state := if honest a then "honest" else "false", judge := some j, queue := []}
  else {a with state := status rest, judge := none, queue := rest}

def accepts (a b : Claim) (seat : Nat) :=
  a.state == "pending" && a.queue.head? == some seat &&
    decide (b = answer a seat a.queue.tail b.judge.isSome)

theorem answer_bound {a b : Claim} {seat : Nat} (h : accepts a b seat) :
    a.queue.head? = some seat ∧ a.actor = b.actor ∧ a.turn = b.turn ∧ a.card = b.card ∧ a.face = b.face := by
  simp only [accepts,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at h
  have now := h.2
  unfold answer at now
  split at now <;> subst b <;> exact ⟨h.1.2,rfl,rfl,rfl,rfl⟩

theorem first_challenge {a b : Claim} {seat j : Nat} (h : accepts a b seat) (hit : b.judge = some j) :
    j = seat ∧ b.queue = [] ∧ b.state ≠ "pending" ∧
      (b.state = "honest" ↔ Deck.face a.card = Deck.face a.face) ∧
      (b.state = "false" ↔ Deck.face a.card ≠ Deck.face a.face) := by
  simp only [accepts,Bool.and_eq_true,decide_eq_true_eq] at h
  have now := h.2
  rw [hit] at now
  simp only [answer,Option.isSome_some,if_true] at now
  subst b
  by_cases same : Deck.face a.card = Deck.face a.face <;> simp_all [honest]

theorem refusal {a b : Claim} {seat : Nat} (h : accepts a b seat) (pass : b.judge = none) :
    b.queue = a.queue.tail ∧ b.state = status a.queue.tail := by
  simp only [accepts,Bool.and_eq_true,decide_eq_true_eq] at h
  have now := h.2
  rw [pass] at now
  simp only [answer,Option.isSome_none,Bool.false_eq_true,if_false] at now
  subst b
  exact ⟨rfl,rfl⟩

def moved (ms : List Routing.Move) (card src dst : Nat) :=
  ms.any fun m => m.id == card && m.src == src && m.dst == dst

def opens (a : Option Claim) (b : Claim) (turn seat : Nat) (order : List Nat)
    (loc : Array Nat) (ms : List Routing.Move) :=
  a.all (fun old => old.turn < turn && old.state != "pending") &&
    b.turn == turn && b.actor == seat && b.face < 162 && (Deck.card b.face).family < 2 &&
    loc[b.card]? == some (3+4*seat) && moved ms b.card (3+4*seat) 2 &&
    b.queue == order && b.state == status order && b.judge.isNone

theorem from_hand {a : Option Claim} {b : Claim} {turn seat : Nat} {order : List Nat}
    {loc : Array Nat} {ms : List Routing.Move} (h : opens a b turn seat order loc ms) :
    b.turn = turn ∧ b.actor = seat ∧ (Deck.card b.face).family < 2 ∧
    loc[b.card]? = some (3+4*seat) ∧
    ∃ m ∈ ms, m.id = b.card ∧ m.src = 3+4*seat ∧ m.dst = 2 := by
  simp only [opens,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at h
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨⟨_,t⟩,s⟩,_⟩,f⟩,atHand⟩,cost⟩,_⟩,_⟩,_⟩ := h
  exact ⟨t,s,f,atHand,by simpa [moved,List.any_eq_true,and_assoc] using cost⟩

theorem once {a b : Claim} {turn seat : Nat} {order : List Nat}
    {loc : Array Nat} {ms : List Routing.Move} (h : opens (some a) b turn seat order loc ms) :
    a.turn < b.turn := by
  rw [(from_hand h).1]
  simp [opens] at h
  exact h.1.1.1.1.1.1.1.1.1.1

end OpenSha.Oath
