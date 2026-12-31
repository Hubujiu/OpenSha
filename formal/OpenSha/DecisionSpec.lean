import Lean

namespace OpenSha.Decision

structure Cell where
  kind : String
  recipient : String
  source : String
  amount : Nat
  draw : Nat
  cue : String
  shortage : String
  deriving Repr, DecidableEq

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  rows : Nat
  columns : Nat
  hp : Nat
  printed : String
  effective : String
  uses : List String
  cue : String
  cells : List (List Cell)
  deriving Repr, DecidableEq

def closed (a : Program) :=
  if a.kind == "matrix" then
    2 ≤ a.rows && a.rows ≤ 6 && 2 ≤ a.columns && a.columns ≤ 6 &&
      a.cells.length == a.rows && a.cells.all (fun row =>
        row.length == a.columns && row.all (fun c => c.amount > 0 &&
          ["damage","obtain","give"].contains c.kind && c.cue != ""))
  else a.kind == "face" && a.hp > 0 && a.effective != a.printed && a.uses.contains a.effective

def answers (a : Program) (_row : Nat) := List.range' 1 a.columns
theorem hidden_row (a : Program) (i j : Nat) : answers a i = answers a j := rfl

def selected (a : Program) (row column : Nat) := a.cells[row]?.bind (·[column]?)
theorem chosen_pair (a : Program) (r c : Nat) (xs : List Cell) (x : Cell)
    (row : a.cells[r]? = some xs) (col : xs[c]? = some x) :
    selected a r c = some x := by simp [selected,row,col]

def route (cell : Cell) (owner other : Nat) :=
  (if cell.recipient == "owner" then owner else other,
   if cell.source == "owner" then some owner else (none : Option Nat))
theorem route_owner (cell : Cell) (i j : Nat) (h : cell.recipient = "owner") :
    (route cell i j).1 = i := by simp [route,h]
theorem route_other (cell : Cell) (i j : Nat) (h : cell.recipient = "other") :
    (route cell i j).1 = j := by simp [route,h]

def sources (hand : Bool) (equipment delays : List Nat) :=
  (if hand then [0] else []) ++ (equipment ++ delays).map Nat.succ
theorem source_size (hand : Bool) (xs ys : List Nat) :
    (sources hand xs ys).length = hand.toNat + xs.length + ys.length := by
  cases hand <;> simp [sources] <;> omega
theorem hand_only (hand : Bool) (xs ys : List Nat) :
    0 ∈ sources hand xs ys ↔ hand := by cases hand <;> simp [sources]

def price (c : Cell) (owned : Nat) :=
  if c.kind == "give" then if owned < c.amount then 0 else c.amount
  else if c.kind == "obtain" then min owned c.amount else 0

theorem up_to (c : Cell) (owned : Nat) : price c owned ≤ owned := by
  unfold price
  split <;> split <;> omega
theorem give_or_skip (c : Cell) (owned : Nat) (kind : c.kind = "give") :
    price c owned = if owned < c.amount then 0 else c.amount := by simp [price,kind]

def branch (c : Cell) (owned : Nat) :=
  if c.kind == "give" && owned < c.amount then c.shortage else c.cue

def defer (claims : List Nat) (seat : Nat) :=
  if claims.contains seat then claims else claims ++ [seat]
def consume (claims : List Nat) (seat : Nat) := claims.filter (· != seat)

theorem defer_unique (xs : List Nat) (seat : Nat) :
    defer (defer xs seat) seat = defer xs seat := by
  have h : seat ∈ defer xs seat := by
    unfold defer
    split
    · simpa using ‹xs.contains seat = true›
    · simp
  change (if (defer xs seat).contains seat then defer xs seat else defer xs seat ++ [seat]) = defer xs seat
  simp [h]
theorem consume_once (xs : List Nat) (i : Nat) :
    i ∉ consume xs i := by simp [consume]
theorem keep_peer (xs : List Nat) (i j : Nat) (h : i ≠ j) :
    i ∈ consume xs j ↔ i ∈ xs := by simp [consume,h]

def asFace (a : Program) (active : Bool) (hp : Nat) (face : String) :=
  if active && hp == a.hp && face == a.printed then a.effective else face
theorem face_exact (a : Program) :
    asFace a true a.hp a.printed = a.effective := by simp [asFace]
theorem inactive_keeps (a : Program) (hp : Nat) (face : String) :
    asFace a false hp face = face := by simp [asFace]

def announce (a : Program) (hp : Nat) (raw used : String) (virtual : Bool) :=
  !virtual && hp == a.hp && raw == a.printed && a.uses.contains used
theorem virtual_silent (a : Program) (hp : Nat) (raw used : String) :
    announce a hp raw used true = false := by simp [announce]

end OpenSha.Decision
