import OpenSha.Routing
import OpenSha.Cards

namespace OpenSha.Piles
open Routing

/-- Top first. The game stores the tops at the end of JS arrays. -/
structure Piles where
  stock : List Nat
  waste : List Nat
  sweeping : Bool
  deriving DecidableEq, Repr

/-- A reshuffle is a contiguous transfer of the entire discard pile, in
its new order. No intervening draw is allowed until the sweep is complete. -/
def step (s : Piles) (m : Move) : Option Piles :=
  if m.bottom ∧ (m.src ≠ 2 ∨ m.dst ≠ 0) then none
  else if m.src = 1 then
    if m.dst = 0 ∧ (s.stock = [] ∨ s.sweeping = true) ∧ m.id ∈ s.waste then
      let rest := s.waste.erase m.id
      some ⟨m.id :: s.stock, rest, !rest.isEmpty⟩
    else none
  else if s.sweeping then none
  else if m.src = 0 then
    if s.stock.head? = some m.id then some {s with stock := s.stock.tail} else none
  else if m.dst = 0 then
    if m.src = 2 then some {s with stock := if m.bottom then s.stock ++ [m.id] else m.id :: s.stock}
    else none
  else if m.dst = 1 then some {s with waste := m.id :: s.waste}
  else some s

def run : Piles → List Move → Option Piles
  | s, [] => some s
  | s, m :: ms => (step s m).bind (fun t => run t ms)

def check (deal : Bool) (excluded initial before old after waste : List Nat) (moves : List Move) : Bool :=
  (if deal then Cards.check 162 (excluded ++ initial) else initial.isEmpty) &&
  (run ⟨(if deal then initial else before).reverse,old.reverse,false⟩ moves ==
    some ⟨after.reverse,waste.reverse,false⟩)

def Valid (deal : Bool) (excluded initial before old after waste : List Nat) (moves : List Move) :=
  (if deal then Cards.Conserved 162 (excluded ++ initial) else initial = []) ∧
  run ⟨(if deal then initial else before).reverse,old.reverse,false⟩ moves =
    some ⟨after.reverse,waste.reverse,false⟩

theorem check_iff (deal : Bool) (excluded initial before old after waste : List Nat) (moves : List Move) :
    check deal excluded initial before old after waste moves = true ↔ Valid deal excluded initial before old after waste moves := by
  cases deal <;> simp only [check,Valid,Bool.and_eq_true,beq_iff_eq,if_true,Bool.false_eq_true,
    if_false,Cards.check_iff,List.isEmpty_iff]

theorem draw_top {s t : Piles} {m : Move} (ok : step s m = some t) (draw : m.src = 0) :
    s.sweeping = false ∧ s.stock = m.id :: t.stock ∧ t.waste = s.waste := by
  unfold step at ok
  simp only [draw] at ok
  have top : s.stock.head? = some m.id := by
    split at ok
    · contradiction
    · split at ok
      · contradiction
      · split at ok
        · contradiction
        · split at ok
          · split at ok
            · assumption
            · contradiction
          · contradiction
  cases h : s.stock with
  | nil => simp [h] at top
  | cons x xs =>
    simp [h] at top
    subst x
    by_cases sweeping : s.sweeping = true
    · simp [sweeping] at ok
    · cases bot : m.bottom <;> simp [h,sweeping,bot] at ok
      subst t; simp [h,sweeping]

theorem recycle_only_when_empty {s t : Piles} {m : Move} (ok : step s m = some t)
    (recycle : m.src = 1) (newBatch : s.sweeping = false) :
    s.stock = [] ∧ m.id ∈ s.waste ∧ t.waste = s.waste.erase m.id := by
  unfold step at ok
  rw [if_neg (show ¬(m.bottom = true ∧ (m.src ≠ 2 ∨ m.dst ≠ 0)) from by
    intro h
    simp [h.1,recycle] at ok)] at ok
  rw [if_pos recycle] at ok
  split at ok
  · rename_i h
    injection ok; subst t
    exact ⟨h.2.1.resolve_right (by simp [newBatch]),h.2.2,rfl⟩
  · contradiction

theorem no_draw_during_sweep {s : Piles} (m : Move) (busy : s.sweeping = true)
    (other : m.src ≠ 1) : step s m = none := by simp [step,other,busy]

theorem every_draw {s t : Piles} {ms : List Move} (ok : run s ms = some t) :
    ∀ xs m ys, ms = xs ++ m :: ys → m.src = 0 →
      ∃ u v, run s xs = some u ∧ u.stock = m.id :: v.stock ∧ u.sweeping = false ∧
        step u m = some v ∧ run v ys = some t := by
  intro xs m ys path src
  subst ms
  induction xs generalizing s with
  | nil =>
    rw [List.nil_append,run] at ok
    cases h : step s m with
    | none => simp [h] at ok
    | some u =>
      have top := draw_top h src
      exact ⟨s,u,rfl,top.2.1,top.1,h,by simpa [h] using ok⟩
  | cons a xs ih =>
    rw [List.cons_append,run] at ok
    cases h : step s a with
    | none => simp [h] at ok
    | some u =>
      obtain ⟨v,w,left,stock,d,one,rest⟩ := ih (s:=u) (by simpa [h] using ok)
      exact ⟨v,w,by simpa [run,h] using left,stock,d,one,rest⟩

end OpenSha.Piles
