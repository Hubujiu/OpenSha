import OpenSha.Ruleset.Modifiers
import OpenSha.Ruleset.Port

/-!
Compile the *whole* ordering policy, not just comparison of pre-ranked
items. The client supplies the raw key and declared priority of each
candidate. The verified bytecode picks the fields, their direction and
the wrap-around order. The same substitution lemma applies to any other
straight-line composition.
-/
namespace OpenSha

def Expr.compose (columns : List Expr) : Expr → Expr
  | .lit i => .lit i
  | .arg i => columns[i]?.getD 0
  | .op f x y => .op f (x.compose columns) (y.compose columns)
  | .ite c a b => .ite (c.compose columns) (a.compose columns) (b.compose columns)

theorem Expr.compose_correct (e : Expr) (cols : List Expr) (args : List Int) :
    (e.compose cols).eval args = e.eval (cols.map (Expr.eval args)) := by
  induction e with
  | lit => rfl
  | arg i =>
    simp only [compose,eval,List.getElem?_map]
    cases cols[i]? <;> rfl
  | op f x y hx hy => simp only [compose,eval,hx,hy]
  | ite c a b hc ha hb => simp only [compose,eval,hc,ha,hb]

namespace Ruleset.Portable
open Expr

def columns (i : Nat) : List Expr :=
  let owner := arg i
  let id := arg (i+1)
  let layer := arg (i+2)
  let priority := 0 - arg (i+3)
  let late := arg (i+4)
  let wrap := lt owner (arg 0)
  let conflict := arg 1
  [.ite conflict layer late, .ite conflict priority wrap, .ite conflict wrap owner,
    .ite conflict owner layer, .ite conflict id priority, .ite conflict 0 id]

def orderCode := compareCode.code.compose (columns 2 ++ columns 7)

def raw (m : Order) (a : Nat) (c : Bool) (x y : Key) : List Int :=
  [a,c.toNat,x.owner,x.id,(m x).layer,(m x).priority,(m x).later.toNat,
    y.owner,y.id,(m y).layer,(m y).priority,(m y).later.toNat]

def fields (r : Rank) := [r.a,r.b,r.c,r.d,r.e,r.f]

theorem rank_left (m : Order) (a : Nat) (c : Bool) (x y : Key) :
    (columns 2).map (Expr.eval (raw m a c x y)) = fields (rank m a c x) := by
  cases c <;> cases hx : (m x).later <;>
    simp [fields,rank,columns,raw,Expr.eval,Expr.lt,Bin.run,hx,List.getElem?_cons_succ]

theorem rank_right (m : Order) (a : Nat) (c : Bool) (x y : Key) :
    (columns 7).map (Expr.eval (raw m a c x y)) = fields (rank m a c y) := by
  cases c <;> cases hy : (m y).later <;>
    simp [fields,rank,columns,raw,Expr.eval,Expr.lt,Bin.run,hy,List.getElem?_cons_succ]

theorem order_iff (m : Order) (a : Nat) (c : Bool) (x y : Key) :
    orderCode.eval (raw m a c x y) = 1 ↔ prior m a c x y = true := by
  rw [orderCode,Expr.compose_correct,List.map_append,rank_left,rank_right,
    prior,earlier,decide_eq_true_eq]
  rfl

theorem order_wire (m : Order) (a : Nat) (c : Bool) (x y : Key) :
    exec (raw m a c x y) ((wire orderCode).map Instr.decode) [] = some [1] ↔
      prior m a c x y = true := by
  rw [wire_correct]
  simp [order_iff]

theorem clamp_wire (b : Modifiers.Interval) (n : Int) :
    exec [b.lo,b.hi,n] ((wire Modifiers.clampCode).map Instr.decode) [] =
      some [max b.lo (min b.hi n)] := by rw [wire_correct]; rfl

end Ruleset.Portable
end OpenSha
