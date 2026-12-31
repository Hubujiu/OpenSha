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

/-- A missing bound denotes an actual unlimited allowance. It is never a
large finite sentinel. The ordinary numeric domain stays unchanged. -/
def allowance (unlimited : Bool) (initial : Int) (es : List Edit) : Option Int :=
  if !unlimited || es.any (fun e => match e with | .set _ => true | _ => false) then
    some (combine ⟨0,65535⟩ initial es)
  else if es.any (fun e => match e with | .ceiling _ | .fix _ => true | _ => false) then
    some (es.foldl tighten ⟨0,65535⟩).hi
  else none

def quota (book : Library) (xs : List Key) (v : View) (e : Signal)
    (unlimited : Bool) : Option Int :=
  allowance unlimited e.amount (edits book (queue book xs v e true))

theorem finite_allowance (initial : Int) (es : List Edit) :
    allowance false initial es = some (combine ⟨0,65535⟩ initial es) := by
  simp [allowance]

theorem unlimited_has_no_sentinel (initial : Int) : allowance true initial [] = none := by
  simp [allowance]

theorem allowance_bounds {unlimited : Bool} {initial n : Int} {es : List Edit}
    (finite : allowance unlimited initial es = some n) : 0 ≤ n ∧ n ≤ 65535 := by
  unfold allowance at finite
  split at finite
  · cases Option.some.inj finite
    exact stays_inside (b := ⟨0,65535⟩) (show (0 : Int) ≤ 65535 by decide) _ _
  · split at finite
    · cases Option.some.inj finite
      have h := all_tighter (b := ⟨0,65535⟩) (show (0 : Int) ≤ 65535 by decide) es
      exact ⟨Int.le_trans h.1 h.2.1,h.2.2⟩
    · contradiction

/-- The explicit strongest prohibition wins even over an unlimited grant
and any suffix of lower priority setters, additions or limits. -/
theorem allowance_prohibition (unlimited : Bool) (initial : Int) (weak : List Edit) :
    allowance unlimited initial (.fix 0 :: weak) = some 0 := by
  have fixed := fixed_cannot_change (b := ⟨0,65535⟩) (show (0 : Int) ≤ 65535 by decide) initial 0 [] weak
  have h := all_tighter (b := ⟨0,0⟩) (show (0 : Int) ≤ 0 by decide) weak
  have upper : (weak.foldl tighten ⟨0,0⟩).hi = 0 := by
    simp only [Inside] at h
    omega
  have clamped : clamp ⟨0,65535⟩ 0 = 0 := by decide
  have zero : tighten ⟨0,65535⟩ (.fix 0) = ⟨0,0⟩ := by decide
  simp only [List.nil_append,List.foldl_nil,clamped] at fixed
  unfold allowance
  split
  · simpa using congrArg some fixed
  · simp only [List.any_cons,Bool.true_or,↓reduceIte,List.foldl_cons,zero,upper]

theorem allowance_requires_bound (initial : Int) (es : List Edit)
    (noSet : es.any (fun e => match e with | .set _ => true | _ => false) = false)
    (noUpper : es.any (fun e => match e with | .ceiling _ | .fix _ => true | _ => false) = false) :
    allowance true initial es = none := by
  simp [allowance,noSet,noUpper]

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
