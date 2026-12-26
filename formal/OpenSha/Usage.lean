import Lean.Data.Json
import OpenSha.Logic
import OpenSha.Rules

/-! One turn's use budget. Mode 0 reserves a drink, 1 spends an ordinary slash,
2 spends a slash under a limit override, 3 uses an uncounted slash,
4 expires an unused bonus, 5 resolves the drink after triggers,
6 consumes a cancelled reservation without awarding a bonus. Responding to a duel
is a discard/response, not a use, so it emits no entry. -/
namespace OpenSha.Usage
open Expr Rules

structure State where
  attacks : Nat
  drank : Bool
  wine : Bool
  pending : Bool
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

def fresh : State := ⟨0,false,false,false⟩
def args (v : State) (mode limit : Nat) : List Int :=
  [v.attacks,v.drank.toNat,v.wine.toNat,mode,limit,v.pending.toNat]

def permit : Test :=
  (.eq (arg 5) 1 ⋏ (.eq (arg 3) 5 ⋎ .eq (arg 3) 6)) ⋎
  (.eq (arg 5) 0 ⋏ ((.eq (arg 3) 0 ⋏ .eq (arg 1) 0) ⋎ (.eq (arg 3) 1 ⋏ .lt (arg 0) (arg 4)) ⋎
  .eq (arg 3) 2 ⋎ .eq (arg 3) 3 ⋎ .eq (arg 3) 4))
def nextCount := arg 0 + hi (eq (arg 3) 1) (eq (arg 3) 2)
def nextWine := eq (arg 3) 5
def nextPending := eq (arg 3) 0
def nextDrank := hi (arg 1) nextPending
def boost := sel (both (le 1 (arg 3)) (le (arg 3) 3)) (arg 2) 0

def Allowed (v : State) (m k : Nat) :=
  (v.pending = true ∧ (m = 5 ∨ m = 6)) ∨ (v.pending = false ∧
   ((m = 0 ∧ v.drank = false) ∨ (m = 1 ∧ v.attacks < k) ∨ m = 2 ∨ m = 3 ∨ m = 4))

theorem permit_iff (v : State) (m k : Nat) : permit.code.eval (args v m k) = 1 ↔ Allowed v m k := by
  rw [Test.correct]
  change (((v.pending.toNat:Int) = 1 ∧ ((m:Int) = 5 ∨ (m:Int) = 6)) ∨ ((v.pending.toNat:Int) = 0 ∧
    (((m:Int) = 0 ∧ (v.drank.toNat:Int) = 0) ∨ ((m:Int) = 1 ∧ (v.attacks:Int) < k) ∨
    (m:Int) = 2 ∨ (m:Int) = 3 ∨ (m:Int) = 4))) ↔ _
  unfold Allowed
  cases v.pending <;> cases v.drank <;> simp <;> omega

def next (v : State) (m : Nat) : State :=
  ⟨v.attacks + if m = 1 ∨ m = 2 then 1 else 0, v.drank || decide (m = 0), decide (m = 5), decide (m = 0)⟩
def extra (v : State) (m : Nat) : Nat := if 1 ≤ m ∧ m ≤ 3 then v.wine.toNat else 0

theorem count_correct (v : State) (m k : Nat) :
    nextCount.eval (args v m k) = (next v m).attacks := by
  change (v.attacks:Int) + max (if (m:Int) = 1 then (1:Int) else 0) (if (m:Int) = 2 then 1 else 0) = _
  simp only [next]; repeat' first | omega | split

theorem wine_correct (v : State) (m k : Nat) :
    nextWine.eval (args v m k) = (next v m).wine.toNat := by
  change (if (m:Int) = 5 then (1:Int) else 0) = _
  by_cases h : m = 5 <;> simp [next,h] <;> omega

theorem pending_correct (v : State) (m k : Nat) :
    nextPending.eval (args v m k) = (next v m).pending.toNat := by
  change (if (m:Int) = 0 then (1:Int) else 0) = _
  by_cases h : m = 0 <;> simp [next,h] <;> omega

theorem drank_correct (v : State) (m k : Nat) :
    nextDrank.eval (args v m k) = (next v m).drank.toNat := by
  change max (v.drank.toNat:Int) (if (m:Int) = 0 then (1:Int) else 0) = _
  by_cases h : m = 0 <;> cases h' : v.drank <;> simp [next,h,h'] <;> (repeat' first | omega | split)

theorem boost_correct (v : State) (m k : Nat) :
    boost.eval (args v m k) = extra v m := by
  change (if min (if 1 ≤ (m:Int) then (1:Int) else 0) (if (m:Int) ≤ 3 then 1 else 0) = 1
    then (v.wine.toNat:Int) else 0) = _
  unfold extra; repeat' first | omega | split

def run (k : Nat) : State → List Nat → Option (State × Nat)
  | v, [] => some (v,0)
  | v, m :: ms =>
    if permit.code.eval (args v m k) = 1 then
      (run k (next v m) ms).map (fun out => (out.1,out.2 + extra v m))
    else none

theorem step_stats {v : State} {m k : Nat} (h : Allowed v m k) :
    (next v m).drank.toNat = v.drank.toNat + (if m = 0 then 1 else 0) ∧
    extra v m + (next v m).wine.toNat + (next v m).pending.toNat ≤
      v.wine.toNat + v.pending.toNat + (if m = 0 then 1 else 0) ∧
    (m ≠ 2 → (next v m).attacks ≤ max k v.attacks) := by
  unfold Allowed at h
  rcases h with ⟨pend,rfl | rfl⟩ | ⟨pend,⟨rfl,used⟩ | ⟨rfl,lt⟩ | rfl | rfl | rfl⟩ <;>
    simp_all only [next,extra] <;> simp_all [Nat.le_max_right] <;> omega

theorem accounting {k bonus : Nat} {v w : State} {modes : List Nat}
    (ok : run k v modes = some (w,bonus)) :
    w.drank.toNat = v.drank.toNat + modes.count 0 ∧
    bonus + w.wine.toNat + w.pending.toNat ≤ v.wine.toNat + v.pending.toNat + modes.count 0 ∧
    (2 ∉ modes → w.attacks ≤ max k v.attacks) := by
  induction modes generalizing v bonus with
  | nil =>
    simp [run] at ok
    obtain ⟨rfl,rfl⟩ := ok
    simp [Nat.le_max_right]
  | cons m ms ih =>
    rw [run] at ok
    split at ok
    · rename_i allowed
      obtain ⟨u,b,bound⟩ := step_stats ((permit_iff _ _ _).mp allowed)
      cases h : run k (next v m) ms with
      | none => simp [h] at ok
      | some out =>
        obtain ⟨t,amount⟩ := out
        rw [h] at ok
        change some (t, amount + extra v m) = some (w, bonus) at ok
        simp only [Option.some.injEq, Prod.mk.injEq] at ok
        obtain ⟨rfl,rfl⟩ := ok
        obtain ⟨a,c,d⟩ := ih h
        simp only [List.count_cons, beq_iff_eq, List.mem_cons, not_or]
        refine ⟨by omega,by omega,?_⟩
        rintro ⟨ne,absent⟩
        have := bound (Ne.symm ne)
        have := d absent
        omega
    · contradiction

theorem one_turn {modes : List Nat} {w : State} {bonus : Nat}
    (ok : run 1 fresh modes = some (w,bonus)) :
    modes.count 0 ≤ 1 ∧ bonus ≤ 1 ∧ (2 ∉ modes → w.attacks ≤ 1) := by
  have h := accounting ok
  simp [fresh] at h
  have lim : w.drank.toNat ≤ 1 := by cases w.drank <;> decide
  exact ⟨by omega, by omega, h.2.2⟩

theorem cancelled_drink (v : State) :
    let t := next (next v 0) 6
    t.attacks = v.attacks ∧ t.drank = true ∧ t.pending = false ∧ t.wine = false ∧
      extra (next v 0) 6 = 0 := by simp [next,extra]

theorem forced_slash_free (v : State) : (next v 3).attacks = v.attacks := by simp [next]
theorem next_slash_spends_wine (v : State) (m : Nat) (strike : 1 ≤ m ∧ m ≤ 3) :
    extra v m = v.wine.toNat ∧ (next v m).wine = false := by
  have h : m ≠ 5 := by omega
  simp [extra,next,strike,h]

theorem append_ok {k a b : Nat} {u v w : State} {xs ys : List Nat}
    (left : run k u xs = some (v,a)) (right : run k v ys = some (w,b)) :
    run k u (xs ++ ys) = some (w,a + b) := by
  induction xs generalizing u a with
  | nil =>
    simp [run] at left
    obtain ⟨rfl,rfl⟩ := left
    simpa using right
  | cons m ms ih =>
    rw [run] at left
    split at left
    · rename_i valid
      cases h : run k (next u m) ms with
      | none => simp [h] at left
      | some out =>
        obtain ⟨t,n⟩ := out
        rw [h] at left
        change some (t,n + extra u m) = some (v,a) at left
        simp only [Option.some.injEq, Prod.mk.injEq] at left
        obtain ⟨rfl,rfl⟩ := left
        rw [List.cons_append, run, if_pos valid, ih h]
        simp [Nat.add_right_comm]
    · contradiction

end OpenSha.Usage
