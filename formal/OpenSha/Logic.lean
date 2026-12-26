import OpenSha.VM

namespace OpenSha

/-- A typed fragment of integer expressions for checkable preconditions. -/
inductive Test where
  | eq (a b : Expr)
  | le (a b : Expr)
  | lt (a b : Expr)
  | and (p q : Test)
  | or (p q : Test)
  | neg (p : Test)
  deriving Repr

namespace Test
def holds (v : List Int) : Test → Prop
  | .eq a b => a.eval v = b.eval v
  | .le a b => a.eval v ≤ b.eval v
  | .lt a b => a.eval v < b.eval v
  | .and p q => holds v p ∧ holds v q
  | .or p q => holds v p ∨ holds v q
  | .neg p => ¬ holds v p

def code : Test → Expr
  | .eq a b => Expr.eq a b
  | .le a b => Expr.le a b
  | .lt a b => Expr.lt a b
  | .and p q => .ite p.code q.code 0
  | .or p q => .ite p.code 1 q.code
  | .neg p => .ite p.code 0 1

@[simp] theorem correct (p : Test) (v : List Int) :
    p.code.eval v = 1 ↔ p.holds v := by
  induction p with
  | eq a b => simp [code, holds, Expr.eq, Expr.eval, Bin.run]
  | le a b => simp [code, holds, Expr.le, Expr.eval, Bin.run]
  | lt a b => simp [code, holds, Expr.lt, Expr.eval, Bin.run]
  | and p q hp hq =>
    change (if p.code.eval v = 1 then q.code.eval v else (0:Int)) = 1 ↔ _
    by_cases h : p.code.eval v = 1
    · simp [h, holds, hp.mp h, hq]
    · simp [h, holds, mt hp.mpr h]
  | or p q hp hq =>
    change (if p.code.eval v = 1 then (1:Int) else q.code.eval v) = 1 ↔ _
    by_cases h : p.code.eval v = 1
    · simp [h, holds, hp.mp h]
    · simp [h, holds, mt hp.mpr h, hq]
  | neg p hp =>
    change (if p.code.eval v = 1 then (0:Int) else 1) = 1 ↔ _
    simp [holds, hp]

theorem machine_correct (p : Test) (v : List Int) :
    exec v (compile p.code) [] = some [1] ↔ p.holds v := by
  simp [compile_correct]

end Test

infixr:32 " ⋏ " => Test.and
infixr:31 " ⋎ " => Test.or

/-- Wire encoding used by the NSH VM. Valid bytecode is produced here only. -/
def Instr.encode : Instr → Nat × Int
  | .lit n => (0,n)
  | .arg i => (1,i)
  | .op .add => (2,0)
  | .op .sub => (3,0)
  | .op .min => (4,0)
  | .op .max => (5,0)
  | .op .eq => (6,0)
  | .op .le => (7,0)
  | .op .lt => (8,0)
  | .select => (9,0)

def Instr.decode (i : Nat × Int) : Instr :=
  match i.1 with
  | 0 => .lit i.2
  | 1 => .arg i.2.toNat
  | 2 => .op .add
  | 3 => .op .sub
  | 4 => .op .min
  | 5 => .op .max
  | 6 => .op .eq
  | 7 => .op .le
  | 8 => .op .lt
  | _ => .select

@[simp] theorem Instr.roundtrip (i : Instr) : decode (encode i) = i := by
  cases i with
  | op f => cases f <;> rfl
  | _ => rfl

def wire (e : Expr) := (compile e).map Instr.encode

theorem wire_correct (e : Expr) (v : List Int) :
    exec v ((wire e).map Instr.decode) [] = some [e.eval v] := by
  simp [wire, Function.comp_def, compile_correct]

end OpenSha
