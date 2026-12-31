import OpenSha.Unified

/-! Pure source tests lower to the existing Ruleset language. All conclusions
below compare whole Processes, including any pending replies and child signals.
The proof starts after scope resolution and validation of the source leaves. -/
namespace OpenSha.SourcePrograms
open Ruleset

variable {σ : Type} (h : Host σ) (child : Signal → σ → Process σ) (e : Signal) (k : Key)

inductive Test where
  | constant (b : Bool)
  | leaf (g : Guard)
  | both (a b : Test)
  | either (a b : Test)
  | neg (a : Test)
  deriving Repr, Lean.FromJson, Lean.ToJson

def Test.holds (v : View) (event : Signal) (key : Key) : Test → Bool
  | .constant b => b
  | .leaf g => g.test v event key
  | .both a b => holds v event key a && holds v event key b
  | .either a b => holds v event key a || holds v event key b
  | .neg a => !holds v event key a

def condition : Test → Program → Program → Program
  | .constant b, yes, no => if b then yes else no
  | .leaf g, yes, no => .branch g yes no
  | .both a b, yes, no => condition a (condition b yes no) no
  | .either a b, yes, no => condition a yes (condition b yes no)
  | .neg a, yes, no => condition a no yes

theorem condition_semantics (t : Test) (yes no : Program) (s : σ) :
    eval h child e k (condition t yes no) s =
    eval h child e k (if t.holds (h.view s) e k then yes else no) s := by
  induction t generalizing yes no with
  | constant b => rfl
  | leaf g => rw [condition, eval, Test.holds]; split <;> rfl
  | both a b ia ib =>
    rw [condition, ia, Test.holds]
    cases a.holds (h.view s) e k <;> simp [ib]
  | either a b ia ib =>
    rw [condition, ia, Test.holds]
    cases a.holds (h.view s) e k <;> simp [ib]
  | neg a ia =>
    rw [condition, ia, Test.holds]
    cases a.holds (h.view s) e k <;> rfl

def choose (fallback : Program) : List (Test × Program) → Program
  | [] => fallback
  | (t,p) :: rest => condition t p (choose fallback rest)

theorem first_match (rows : List (Test × Program)) (fallback : Program) (s : σ) :
    eval h child e k (choose fallback rows) s =
      eval h child e k (((rows.find? (fun r => r.1.holds (h.view s) e k)).map Prod.snd).getD fallback) s := by
  induction rows with
  | nil => rfl
  | cons r rs ih =>
    rcases r with ⟨test,body⟩
    rw [choose, condition_semantics, List.find?_cons]
    cases test.holds (h.view s) e k <;> simp [ih]

/-- The arguments are the lexical substitutions of the test and body at a
particular candidate. The fallback keeps its *outer* lexical substitution. -/
def firstSeat (seats : List Nat) (test : Nat → Test) (body : Nat → Program)
    (fallback : Program) : Program :=
  choose fallback (seats.map fun i => (.both (.leaf (.living (.seat i))) (test i),body i))

theorem first_living (seats : List Nat) (test : Nat → Test) (body : Nat → Program)
    (fallback : Program) (s : σ) :
    eval h child e k (firstSeat seats test body fallback) s =
      eval h child e k (((seats.find? fun i =>
        (h.view s).atSeat (some i) PublicSeat.alive &&
        (test i).holds (h.view s) e k).map body).getD fallback) s := by
  induction seats with
  | nil => rfl
  | cons i is ih =>
    unfold firstSeat at *
    rw [List.map_cons, choose, condition_semantics, List.find?_cons]
    simp only [Test.holds, Guard.test, Who.resolve]
    by_cases a : (h.view s).atSeat (some i) PublicSeat.alive = true <;>
      by_cases b : (test i).holds (h.view s) e k = true <;>
      simp [a, b, ih]

def invoke (body : Program) : Program :=
  .ask (Unified.join (.act .announce) body) .skip

theorem invoke_semantics (body : Program) (s : σ) :
    eval h child e k (invoke body) s =
      if eligible (h.view s) k then
        .ask s k fun accepted => if accepted then
          (eval h child e k (.act .announce) s).bind (eval h child e k body)
          else .done s
      else .done s := by
  rw [invoke, eval]
  split
  · congr 1
    funext accepted
    cases accepted
    · rfl
    · exact Unified.join_semantics h child e k _ _ s
  · rfl

/-- A conjunction needs only one conjunct entailing life. Do not infer
life from equipment, hand size, negation, or an unrelated participant. -/
inductive RequiresLiving (w : Who) : Test → Prop where
  | living : RequiresLiving w (.leaf (.living w))
  | injured : RequiresLiving w (.leaf (.injured w))
  | knows (name : String) : RequiresLiving w (.leaf (.hasSkill w name))
  | left {a b} : RequiresLiving w a → RequiresLiving w (.both a b)
  | right {a b} : RequiresLiving w b → RequiresLiving w (.both a b)

private theorem alive_of (v : View) (a : Option Nat) (p : PublicSeat → Bool)
    (implies : ∀ x, p x → x.alive)
    (ok : v.atSeat a p) : v.atSeat a PublicSeat.alive := by
  unfold View.atSeat at *
  generalize a.bind (fun i => v.people[i]?) = z at ok ⊢
  cases z with
  | none => contradiction
  | some x => exact implies x ok

theorem requires_living {v : View} {w : Who} {t : Test} (req : RequiresLiving w t)
    (ok : t.holds v e k) : Guard.test v e k (.living w) := by
  induction req with
  | living => exact ok
  | injured =>
    exact alive_of v (w.resolve v e k) (fun p => p.alive && decide (p.hp < p.cap))
      (fun _ h => by simp only [Bool.and_eq_true] at h; exact h.1) ok
  | knows name =>
    exact alive_of v (w.resolve v e k) (·.knows name)
      (fun _ h => by simp only [PublicSeat.knows, Bool.and_eq_true] at h; exact h.1.1) ok
  | left _ ih => simp only [Test.holds, Bool.and_eq_true] at ok; exact ih ok.1
  | right _ ih => simp only [Test.holds, Bool.and_eq_true] at ok; exact ih ok.2

theorem omit_living {t : Test} {w : Who} (req : RequiresLiving w t)
    (yes no : Program) (s : σ) :
    eval h child e k (condition (.both (.leaf (.living w)) t) yes no) s =
      eval h child e k (condition t yes no) s := by
  rw [condition_semantics, condition_semantics, Test.holds, Test.holds]
  cases ok : t.holds (h.view s) e k with
  | false => simp
  | true => simp [requires_living e k req ok]

inductive Measure where
  | amount
  | hp (who : Who)
  | hand (who : Who)
  deriving Lean.FromJson, Lean.ToJson, Repr

def Measure.read (v : View) (event : Signal) (key : Key) : Measure → Option Int
  | .amount => some event.amount
  | .hp w => do
    let p ← (w.resolve v event key).bind fun i => v.people[i]?
    if p.alive then some p.hp else none
  | .hand w => do
    let p ← (w.resolve v event key).bind fun i => v.people[i]?
    if p.alive then some p.hand else none

def Measure.present : Measure → Test
  | .amount => .constant true
  | .hp w | .hand w => .leaf (.living w)

def Measure.threshold (n : Int) : Measure → Test
  | .amount => .leaf (.amountAtLeast n.toNat)
  | .hp w => .neg (.leaf (.hpAtMost w (n-1)))
  | .hand w => .leaf (.handAtLeast w n.toNat)

theorem present_iff (m : Measure) (v : View) :
    m.present.holds v e k = (m.read v e k).isSome := by
  cases m with
  | amount => rfl
  | hp w | hand w =>
    cases a : (w.resolve v e k).bind (fun i => v.people[i]?) with
    | none => simp [Measure.present, Measure.read, Test.holds, Guard.test, View.atSeat, a]
    | some p =>
      cases living : p.alive <;>
        simp [Measure.present, Measure.read, Test.holds, Guard.test, View.atSeat, a, living]

theorem threshold_iff (m : Measure) (n : Int) (v : View) {x : Int}
    (ok : m.read v e k = some x) :
    (m.threshold n).holds v e k = true ↔ n ≤ x := by
  cases m with
  | amount =>
    simp [Measure.read, Measure.threshold, Test.holds, Guard.test] at *
    omega
  | hp w | hand w =>
    cases a : (w.resolve v e k).bind (fun i => v.people[i]?) with
    | none => simp [Measure.read, a] at ok
    | some p =>
      cases living : p.alive <;>
        simp [Measure.read, Measure.threshold, Test.holds, Guard.test, View.atSeat, a, living] at *
      omega

def single (op : Nat → Operation) (n : Nat) : Program :=
  if n = 0 then .skip else .act (op n)

def ladder (m : Measure) (offset : Int) (op : Nat → Operation) : Nat → Program
  | 0 => .skip
  | n+1 => condition (m.threshold (↑(n+1 : Nat)-offset)) (.act (op (n+1))) (ladder m offset op n)

theorem ladder_semantics (m : Measure) (offset : Int) (op : Nat → Operation) (cap : Nat)
    (s : σ) {x : Int} (ok : m.read (h.view s) e k = some x) :
    eval h child e k (ladder m offset op cap) s =
    eval h child e k (single op (min cap (x+offset).toNat)) s := by
  induction cap with
  | zero => simp [ladder, single]
  | succ n ih =>
    rw [ladder, condition_semantics]
    split
    next yes =>
      have := (threshold_iff e k m _ _ ok).mp yes
      have eq : min (n+1) (x+offset).toNat = n+1 := by omega
      simp [eq, single]
    next no =>
      have := mt (threshold_iff e k m _ _ ok).mpr no
      have eq : min (n+1) (x+offset).toNat = min n (x+offset).toNat := by omega
      rw [eq, ih]

def scale (m : Measure) (offset : Int) (op : Nat → Operation) (cap : Nat) : Program :=
  condition m.present (ladder m offset op cap) .skip

/-- No intermediate transfer can affect a second iteration. There is a
single host action with the clamped amount, or no action at all. -/
theorem scale_semantics (m : Measure) (offset : Int) (op : Nat → Operation) (cap : Nat) (s : σ) :
    eval h child e k (scale m offset op cap) s =
    eval h child e k (single op (((m.read (h.view s) e k).map
      (fun x => min cap (x+offset).toNat)).getD 0)) s := by
  rw [scale, condition_semantics, present_iff]
  cases ok : m.read (h.view s) e k with
  | none => rfl
  | some x => exact ladder_semantics h child e k m offset op cap s ok

end OpenSha.SourcePrograms
