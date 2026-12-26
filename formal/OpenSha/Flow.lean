import OpenSha.Rules
import OpenSha.Cards

namespace OpenSha.Flow

def phases := ["prepare","judge","draw","play","discard","end"]
def timings := ["选择目标时","使用时","指定目标时","成为目标时","指定目标后","成为目标后",
  "使用结算开始时","生效前","生效时","生效后","使用结算结束时","使用结算结束后"]
theorem six_phases : phases.length = 6 ∧ phases.Nodup := by decide
theorem twelve_timings : timings.length = 12 ∧ timings.Nodup := by decide

/-- NSH pushes the reversed execution order on the right-hand side.
After the inserted block is consumed the previous continuation is unchanged. -/
def push {α : Type} (old block : List α) : List α := old ++ block.reverse
theorem push_first {α : Type} (old block : List α) :
    (push old block).reverse = block ++ old.reverse := by simp [push]
theorem resume_original {α : Type} (old block : List α) :
    (push old block).reverse.drop block.length = old.reverse := by
  rw [push_first, List.drop_left]
theorem nested_first {α : Type} (old outer inner : List α) :
    (push (push old outer) inner).reverse = inner ++ (outer ++ old.reverse) := by
  rw [push_first, push_first]
theorem extra_turns (regular e d : Nat) :
    (push (push [regular] [e]) [d]).reverse = [d,e,regular] := by rfl

def schedule (includePhase : Nat → Bool) := (List.range phases.length).filter includePhase
theorem phase_order (p : Nat → Bool) :
    (schedule p).Pairwise (· < ·) :=
  List.pairwise_lt_range.filter p
theorem phase_once (p : Nat → Bool) (i : Nat) (h : i < 6) (selected : p i = true) :
    (schedule p).count i = 1 := by
  rw [schedule, List.count_filter selected, Cards.range_count, six_phases.1, if_pos h]
theorem skipped_absent (p : Nat → Bool) (i : Nat) (h : p i = false) :
    i ∉ schedule p := by simp [schedule, h]
theorem bounded_phases (p : Nat → Bool) : (schedule p).length ≤ 6 := by
  simpa [six_phases.1] using List.length_filter_le p (List.range phases.length)

/-- The counterclockwise seat order starts at the active seat. Dead seats
are filtered *after* rotation, including when the turn owner died. -/
def seats (n first : Nat) (alive : Nat → Bool) : List Nat :=
  let all := List.range n
  (all.drop first ++ all.take first).filter alive
theorem all_living (n first : Nat) (alive : Nat → Bool) :
    (seats n first alive).Perm ((List.range n).filter alive) := by
  apply List.Perm.filter
  exact List.perm_append_comm.trans (List.take_append_drop first _ ▸ List.Perm.refl _)
theorem once_per_window (n start i : Nat) (alive : Nat → Bool)
    (hi : i < n) (ha : alive i = true) : (seats n start alive).count i = 1 := by
  rw [(all_living n start alive).count_eq, List.count_filter ha, Cards.range_count, if_pos hi]
theorem dead_absent (n start i : Nat) (alive : Nat → Bool) (h : alive i = false) :
    i ∉ seats n start alive := by
  rw [(all_living n start alive).mem_iff]; simp [h]
theorem first_priority (n start : Nat) (alive : Nat → Bool)
    (hs : start < n) (h : alive start = true) : (seats n start alive).head? = some start := by
  have hlen : start < (List.range n).length := by simpa
  unfold seats
  simp only [List.drop_eq_getElem_cons hlen, List.getElem_range, List.cons_append,
    List.filter_cons_of_pos h, List.head?_cons]

/-- Counter chains are settled in LIFO order, one polarity reversal for
each paid counter. This arithmetic rule is used in the running engine. -/
def toggle : Expr := 1 - Expr.arg 0
def countered : Nat → Int
  | 0 => 0
  | n+1 => toggle.eval [countered n]
theorem toggle_formula (x : Int) : toggle.eval [x] = 1 - x := by rfl
theorem counter_parity (n : Nat) : countered n = (n % 2 : Nat) := by
  induction n with
  | zero => rfl
  | succ n ih => rw [countered, toggle_formula, ih]; omega

/-- One uninterrupted rescue episode. A successful payment increases hp by
at least one. An unanswered request consumes one seat. Any nested injury
starts a new episode before execution returns to this frame. -/
structure Rescue where
  hp : Int
  left : Nat
  deriving Repr

def debt (r : Rescue) := (1 - r.hp).toNat + r.left
inductive RescueStep : Rescue → Rescue → Prop
  | give (hp : Int) (n : Nat) (gain : Int) (dying : hp ≤ 0) (positive : 0 < gain) :
      RescueStep ⟨hp,n+1⟩ ⟨hp+gain,n+1⟩
  | pass (hp : Int) (n : Nat) (dying : hp ≤ 0) : RescueStep ⟨hp,n+1⟩ ⟨hp,n⟩

theorem rescue_decreases {r r' : Rescue} (step : RescueStep r r') : debt r' < debt r := by
  cases step <;> simp only [debt] <;> omega

inductive Chain {α : Type} (step : α → α → Prop) : α → Nat → α → Prop
  | stop (s : α) : Chain step s 0 s
  | more {s t u : α} {k : Nat} (head : step s t) (tail : Chain step t k u) :
      Chain step s (k+1) u

theorem rescue_bound {r r' : Rescue} {k : Nat} (run : Chain RescueStep r k r') :
    k + debt r' ≤ debt r := by
  induction run with
  | stop => simp
  | more head _ ih => have := rescue_decreases head; omega

theorem rescue_progress (r : Rescue) :
    0 < r.hp ∨ r.left = 0 ∨ ∃ next, RescueStep r next := by
  obtain ⟨hp,left⟩ := r
  by_cases h : 0 < hp
  · exact .inl h
  right
  cases left with
  | zero => exact .inl rfl
  | succ n => exact .inr ⟨_, .pass hp n (by omega)⟩

end OpenSha.Flow
