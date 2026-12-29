import Lean

/-!
Source quantities have a direct integer semantics. Values stay signed until
an instruction consumes them. Classification tracks only the dependency,
not numeric coefficients or partial sums. In particular the displacement
is obtained by evaluating the entire expression at the zero valuation.
-/
namespace OpenSha.Quantities

inductive Base where
  | fixed | cards | loss | normal | amount | hp | maxHp
  deriving DecidableEq, Repr

abbrev Values := Base → Int

def Base.read (v : Values) : Base → Int
  | .fixed => 0
  | b => v b

inductive Payment where
  | absent | selected | exact (n : Nat)
  deriving DecidableEq, Repr

inductive Slot where
  | action | offer | fixed8 | fixed32 | price | ceiling | draw | hand
  deriving DecidableEq, Repr, Lean.FromJson

structure Scope where
  slot : Slot
  payment : Payment
  point : String
  subject : String

inductive Atom where
  | literal (k : Int)
  | paid
  | lost
  | event (name : String) (offset : Int)
  | stat (name subject : String)
  deriving Repr

/-- Every read must be legal at its instruction, even if its coefficient
will eventually be zero. A fixed payment must still exist. -/
def Atom.bound (s : Scope) : Atom → Bool
  | .literal k => 0 ≤ k && k ≤ 255
  | .paid => match s.payment with
    | .absent => false
    | .selected => s.slot == .action || s.slot == .offer || s.slot == .fixed32 || s.slot == .ceiling
    | .exact n => 1 ≤ n && n ≤ 162 &&
        (s.slot == .action || s.slot == .fixed32 || s.slot == .draw)
  | .lost => s.slot == .price
  | .event name d => s.slot == .draw && -16 ≤ d && d ≤ 16 &&
      ((name == "normal" && s.point == "replaceDraw") || (name == "amount" && s.point == "injured"))
  | .stat name who => s.slot == .hand && who == s.subject &&
      ["owner","source","recipient"].contains who && (name == "hp" || name == "maxHp")

def Atom.base (s : Scope) : Atom → Base
  | .literal _ => .fixed
  | .paid => if s.payment = .selected then .cards else .fixed
  | .lost => .loss
  | .event name _ => if name = "normal" then .normal else .amount
  | .stat name _ => if name = "hp" then .hp else .maxHp

def Atom.offset (s : Scope) : Atom → Int
  | .literal k | .event _ k => k
  | .paid => match s.payment with
    | .exact n => n
    | _ => 0
  | _ => 0

inductive Op where
  | add | subtract | lower | upper
  deriving Repr

def Op.value (a b : Int) : Op → Int
  | .add => a + b
  | .subtract => a - b
  | .lower => min a b
  | .upper => max a b

def Op.basis (a b : Base) : Op → Option Base
  | .add => if a = .fixed then some b else if b = .fixed then some a else none
  | .subtract => if b = .fixed then some a else if a = b then some .fixed else none
  | .lower | .upper => if a = b then some a else none

theorem Op.translate (op : Op) {a b c : Base} (ok : op.basis a b = some c)
    (v : Values) (x y : Int) :
    op.value (a.read v + x) (b.read v + y) = c.read v + op.value x y := by
  cases op <;> simp only [basis] at ok <;>
    (repeat' split at ok) <;> cases ok <;> simp_all [value, Base.read] <;> omega

inductive Expr where
  | leaf (a : Atom)
  | app (op : Op) (left right : Expr)
  deriving Repr

def Expr.size : Expr → Nat
  | .leaf _ => 1
  | .app _ x y => 1 + x.size + y.size

def Expr.depth : Expr → Nat
  | .leaf _ => 0
  | .app _ x y => 1 + max x.depth y.depth

def Expr.scoped (s : Scope) : Expr → Prop
  | .leaf a => a.bound s
  | .app _ x y => x.scoped s ∧ y.scoped s

def Expr.eval (s : Scope) (v : Values) : Expr → Int
  | .leaf a => (a.base s).read v + a.offset s
  | .app op x y => op.value (x.eval s v) (y.eval s v)

def Expr.classify (s : Scope) : Expr → Option Base
  | .leaf a => if a.bound s then some (a.base s) else none
  | .app op x y => (x.classify s).bind fun a => (y.classify s).bind (op.basis a)

theorem Expr.scoped_of_classify (s : Scope) (e : Expr) {b : Base}
    (ok : e.classify s = some b) : e.scoped s := by
  induction e generalizing b with
  | leaf a =>
    simp only [classify] at ok
    split at ok
    · assumption
    · contradiction
  | app op x y ix iy =>
    simp only [classify, Option.bind_eq_some] at ok
    obtain ⟨_, hx, _, hy, _⟩ := ok
    exact ⟨ix hx, iy hy⟩

/-- For *every* valuation the same displacement and at most one live read
suffice. No assumption is made on the sign of intermediate expressions. -/
theorem Expr.affine (s : Scope) (e : Expr) {b : Base} (ok : e.classify s = some b)
    (v : Values) : e.eval s v = b.read v + e.eval s (fun _ => 0) := by
  induction e generalizing b with
  | leaf a =>
    simp only [classify] at ok
    split at ok
    · cases ok
      cases h : a.base s <;> simp [eval, h, Base.read]
    · contradiction
  | app op x y ix iy =>
    simp only [classify, Option.bind_eq_some] at ok
    obtain ⟨_, hx, _, hy, h⟩ := ok
    simp only [eval, ix hx, iy hy]
    exact op.translate h v _ _

theorem Expr.fixed_independent (s : Scope) (e : Expr) (ok : e.classify s = some .fixed)
    (v w : Values) : e.eval s v = e.eval s w := by
  rw [e.affine s ok v, e.affine s ok w]
  rfl

theorem Expr.draw_clamp (s : Scope) (e : Expr) {b : Base}
    (ok : e.classify s = some b) (v : Values) :
    (e.eval s v).toNat = (b.read v + e.eval s (fun _ => 0)).toNat :=
  congrArg Int.toNat (e.affine s ok v)

/-- The closed runtime instructions have different capacities. Only a draw
can carry a nonzero displacement on top of a live reference. -/
structure Operand where
  base : Base
  displacement : Int

def Operand.fits (slot : Slot) (o : Operand) : Bool :=
  let d := o.displacement
  match slot, o.base with
  | .draw, .normal | .draw, .amount => -16 ≤ d && d ≤ 16
  | .draw, .fixed => 0 ≤ d && d ≤ 32
  | .action, .fixed | .fixed32, .fixed => 1 ≤ d && d ≤ 32
  | .offer, .fixed | .fixed8, .fixed => 1 ≤ d && d ≤ 8
  | .price, .fixed => 1 ≤ d && d ≤ 162
  | .hand, .fixed => 1 ≤ d && d ≤ 255
  | .action, .cards | .offer, .cards | .ceiling, .cards | .price, .loss
  | .hand, .hp | .hand, .maxHp => d == 0
  | _, _ => false

def Operand.read (v : Values) (o : Operand) := o.base.read v + o.displacement

def Expr.lower (s : Scope) (e : Expr) : Option Operand :=
  if e.size ≤ 31 ∧ e.depth ≤ 6 then
    (e.classify s).bind fun b =>
      let out : Operand := ⟨b,e.eval s (fun _ => 0)⟩
      if out.fits s.slot then some out else none
  else none

theorem Expr.lower_sound (s : Scope) (e : Expr) {o : Operand} (ok : e.lower s = some o) :
    e.scoped s ∧ e.size ≤ 31 ∧ e.depth ≤ 6 ∧ o.fits s.slot ∧
    ∀ v, o.read v = e.eval s v := by
  simp only [lower] at ok
  split at ok
  next bounded =>
    simp only [Option.bind_eq_some] at ok
    obtain ⟨_, classified, encoded⟩ := ok
    split at encoded
    next fits =>
      cases encoded
      exact ⟨e.scoped_of_classify s classified, bounded.1, bounded.2, fits,
        fun v => (e.affine s classified v).symm⟩
    next => contradiction
  next => contradiction

end OpenSha.Quantities
