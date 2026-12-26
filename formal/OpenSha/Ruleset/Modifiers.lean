import OpenSha.Ruleset.Agenda

/-!
Pure query pipeline. Sort once by authority, not by arrival time. Choose
the strongest base setter, add every delta, and narrow the protected range.
Lower priority limits cannot reopen a stronger bound. No callback gets a
handle to the query, and all guards see the same unmodified input.
-/
namespace OpenSha.Ruleset.Modifiers

structure Interval where
  lo : Int
  hi : Int
  deriving Repr, DecidableEq, Lean.FromJson, Lean.ToJson

def Interval.Valid (b : Interval) := b.lo ≤ b.hi
def Inside (inner outer : Interval) :=
  outer.lo ≤ inner.lo ∧ inner.lo ≤ inner.hi ∧ inner.hi ≤ outer.hi

open Expr in
def clampCode := hi (arg 0) (lo (arg 1) (arg 2))

def clamp (b : Interval) (x : Int) := clampCode.eval [b.lo,b.hi,x]

theorem clamp_eq (b : Interval) (x : Int) : clamp b x = max b.lo (min b.hi x) := by rfl

theorem clamp_bounds {b : Interval} (ok : b.Valid) (x : Int) :
    b.lo ≤ clamp b x ∧ clamp b x ≤ b.hi := by
  rw [clamp_eq]; unfold Interval.Valid at ok; omega

def tighten (b : Interval) : Edit → Interval
  | .floor n => ⟨clamp b n,b.hi⟩
  | .ceiling n => ⟨b.lo,clamp b n⟩
  | .fix n => ⟨clamp b n,clamp b n⟩
  | _ => b

theorem tighter {b : Interval} (ok : b.Valid) (edit : Edit) : Inside (tighten b edit) b := by
  cases edit <;> simp only [Inside,tighten,clamp_eq] <;> unfold Interval.Valid at ok <;> omega

theorem all_tighter {b : Interval} (ok : b.Valid) (edits : List Edit) :
    Inside (edits.foldl tighten b) b := by
  induction edits generalizing b with
  | nil => exact ⟨Int.le_refl _,ok,Int.le_refl _⟩
  | cons h t ih =>
    have grown := tighter ok h
    have bound := ih grown.2.1
    rw [List.foldl_cons]
    unfold Inside at *
    omega

def base (initial : Int) : List Edit → Int
  | [] => initial
  | .set n :: _ => n
  | _ :: tail => base initial tail

def delta : Edit → Int
  | .add n => n
  | _ => 0

def combine (b : Interval) (initial : Int) (edits : List Edit) : Int :=
  clamp (edits.foldl tighten b) (base initial edits + (edits.map delta).sum)

theorem first_set (pre tail : List Edit) (init n : Int)
    (none : ∀ i, Edit.set i ∉ pre) : base init (pre ++ .set n :: tail) = n := by
  induction pre with
  | nil => rfl
  | cons h xs ih =>
    have step := ih (fun i mem => none i (List.mem_cons_of_mem _ mem))
    cases h with
    | set k => exact (none k (by simp)).elim
    | _ => exact step

theorem additive {xs ys : List Edit} (p : xs.Perm ys) :
    (xs.map delta).sum = (ys.map delta).sum := by
  induction p with
  | nil => rfl
  | cons _ _ ih => simp [ih]
  | swap => simp only [List.map_cons,List.sum_cons]; omega
  | trans _ _ a b => exact a.trans b

/-- Universal frame property for an arbitrary suffix of lower priority
rules. The final result even satisfies the bounds of every earlier cut. -/
theorem stronger_limits_survive {b : Interval} (ok : b.Valid) (init : Int)
    (strong weak : List Edit) :
    let protectedRange := strong.foldl tighten b
    let result := combine b init (strong ++ weak)
    protectedRange.lo ≤ result ∧ result ≤ protectedRange.hi := by
  have ok' := (all_tighter ok strong).2.1
  have h := all_tighter ok' weak
  simp only [combine,List.foldl_append]
  have bounded := clamp_bounds (b := weak.foldl tighten (strong.foldl tighten b)) h.2.1
    (base init (strong ++ weak) + ((strong ++ weak).map delta).sum)
  unfold Inside at h
  omega

theorem stays_inside {b : Interval} (ok : b.Valid) (init : Int) (edits : List Edit) :
    b.lo ≤ combine b init edits ∧ combine b init edits ≤ b.hi :=
  stronger_limits_survive ok init [] edits

theorem fixed_cannot_change {b : Interval} (ok : b.Valid) (init n : Int)
    (strong weak : List Edit) :
    combine b init (strong ++ .fix n :: weak) = clamp (strong.foldl tighten b) n := by
  have q := stronger_limits_survive ok init (strong ++ [.fix n]) weak
  simp only [List.foldl_append,List.foldl_cons,List.foldl_nil,List.append_assoc,
    List.singleton_append,tighten] at q
  omega

def edits (book : Library) (keys : List Key) :=
  keys.filterMap (fun k => (lookup book k).bind Rule.replace)

def query (book : Library) (xs : List Key) (v : View) (e : Signal)
    (domain : Interval) (initial : Int) :=
  combine domain initial (edits book (queue book xs v e true))

theorem query_canonical {a b : Library} (ok : Unique a) (perm : a.Perm b)
    {xs ys : List Key} (slots : xs.Perm ys) (v : View) (e : Signal)
    (d : Interval) (initial : Int) :
    query a xs v e d initial = query b ys v e d initial := by
  unfold query edits
  rw [queue_permute ok perm slots,lookup_functional ok perm]

theorem distance_positive (b : Library) (xs : List Key) (v : View) (e : Signal)
    (hi : Int) (pos : 1 ≤ hi) (initial : Int) :
    1 ≤ query b xs v e ⟨1,hi⟩ initial :=
  (stays_inside (b:=⟨1,hi⟩) pos _ _).1

def permitted (hard : Bool) (b : Library) (xs : List Key) (v : View) (e : Signal) :=
  hard && query b xs v e ⟨0,1⟩ 1 == 1

theorem cannot_override_prohibition (b : Library) (xs : List Key) (v : View) (e : Signal) :
    permitted false b xs v e = false := rfl

end OpenSha.Ruleset.Modifiers
