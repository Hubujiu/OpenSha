import Std

/-!
Pure integer rules. The engine runs only a straight-line stack language:
no branches that can jump, effects, callbacks or reads of hidden state.
A program leaves exactly one answer above the original stack.
-/
namespace OpenSha

inductive Bin where
  | add | sub | min | max | eq | le | lt
  deriving DecidableEq, Repr

def Bin.run (op : Bin) (x y : Int) : Int :=
  match op with
  | .add => x + y
  | .sub => x - y
  | .min => Min.min x y
  | .max => Max.max x y
  | .eq => if x = y then 1 else 0
  | .le => if x ≤ y then 1 else 0
  | .lt => if x < y then 1 else 0

inductive Expr where
  | lit (value : Int)
  | arg (index : Nat)
  | op (f : Bin) (left right : Expr)
  | ite (cond yes no : Expr)
  deriving Repr

namespace Expr
instance (n : Nat) : OfNat Expr n where ofNat := .lit n
instance : Add Expr where add := .op .add
instance : Sub Expr where sub := .op .sub
def eq (a b : Expr) := op .eq a b
def le (a b : Expr) := op .le a b
def lt (a b : Expr) := op .lt a b
def lo (a b : Expr) := op .min a b
def hi (a b : Expr) := op .max a b

def eval (v : List Int) : Expr → Int
  | .lit x => x
  | .arg i => v[i]?.getD 0
  | .op f x y => f.run (eval v x) (eval v y)
  | .ite c x y => if eval v c = 1 then eval v x else eval v y
end Expr

inductive Instr where
  | lit (value : Int)
  | arg (index : Nat)
  | op (f : Bin)
  | select
  deriving Repr, DecidableEq

def compile : Expr → List Instr
  | .lit x => [.lit x]
  | .arg i => [.arg i]
  | .op f x y => compile x ++ compile y ++ [.op f]
  | .ite c x y => compile c ++ compile x ++ compile y ++ [.select]

def exec (v : List Int) : List Instr → List Int → Option (List Int)
  | [], s => some s
  | .lit x :: p, s => exec v p (x :: s)
  | .arg i :: p, s => exec v p ((v[i]?.getD 0) :: s)
  | .op f :: p, y :: x :: s => exec v p (f.run x y :: s)
  | .select :: p, y :: x :: c :: s => exec v p ((if c = 1 then x else y) :: s)
  | _, _ => none

theorem compile_append (e : Expr) (v : List Int) (p : List Instr) (s : List Int) :
    exec v (compile e ++ p) s = exec v p (e.eval v :: s) := by
  induction e generalizing s p with
  | lit n => rfl
  | arg i => rfl
  | op f a b h₁ h₂ =>
    simp only [compile, List.append_assoc, h₁, h₂, List.cons_append, List.nil_append, exec, Expr.eval]
  | ite c a b hc h₁ h₂ =>
    simp only [compile, List.append_assoc, hc, h₁, h₂, List.cons_append, List.nil_append, exec, Expr.eval]

theorem compile_correct (e : Expr) (v : List Int) :
    exec v (compile e) [] = some [e.eval v] := by
  simpa only [List.append_nil, exec] using compile_append e v [] []

/-- Every compiled expression is total and independent of unrelated stack frames. -/
theorem compile_frame (e : Expr) (v s : List Int) :
    exec v (compile e) s = some (e.eval v :: s) := by
  simpa only [List.append_nil, exec] using compile_append e v [] s

end OpenSha
