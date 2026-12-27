import OpenSha.Logic
import Lean

namespace OpenSha.Contest
open Lean Expr

/-- Seats in these templates are relative to the first player. A single
rotation moves teams, commanders, opening hands and turn order together. -/
structure Plan where
  key : String
  teams : List Nat
  goal : String := "last"
  leaders : List Nat := []
  rotation : List Nat := []
  bench : Nat := 0
  partner : Bool := false
  firstCards : Nat := 4
  lastCards : Nat := 4
  slowStart : Bool := false
  swap : Nat := 0
  grid : Bool := false
  kingdoms : Bool := false
  hidden : Bool := false
  hostBonus : Nat := 0
  hostGuard : Nat := 0
  hostDraw : Nat := 0
  hostAttack : Nat := 0
  quietRounds : Nat := 0
  deriving ToJson, Repr

def Plan.order (p : Plan) :=
  if p.rotation.isEmpty then List.range p.teams.length else p.rotation

/-- With all eight seats present each consecutive action changes sides.
    The two armored seats in the host setup belong to opposite sides. -/
def Plan.fortFormation (p : Plan) : Bool :=
  p.teams.length == 8 && p.order.length == 8 &&
    p.teams[0]? == some 0 && p.teams[4]? == some 1 &&
    p.order.zipIdx.all fun (seat,i) => p.teams[seat]? == some (i % 2)

def Plan.ok (p : Plan) : Bool :=
  let n := p.teams.length
  let seats := List.range n
  let sides := p.teams.eraseDups
  2 ≤ n && n ≤ 8 && 2 ≤ sides.length && sides.all (· < n) &&
    p.order.head? == some 0 && p.order.all (· < n) && seats.all (p.order.contains ·) &&
    p.leaders.all (· < n) && p.leaders.eraseDups.length == p.leaders.length &&
    (p.key != "fort" || p.fortFormation) &&
    (!p.grid || n == 6 && p.teams == [0,1,0,1,0,1]) &&
    (!p.kingdoms || p.partner && p.teams == [0,1,2,3,0,1,2,2]) &&
    (!p.hidden || p.kingdoms) &&
    (p.hostBonus + p.hostGuard + p.hostDraw + p.hostAttack == 0 || p.leaders == [0]) &&
    p.hostBonus ≤ 4 && p.hostGuard ≤ 1 && p.hostDraw ≤ 1 && p.hostAttack ≤ 1 &&
    (p.quietRounds == 0 || p.teams == [0,1]) &&
    (p.goal != "captain" || sides.all fun side =>
      (p.leaders.filter fun i => p.teams[i]? == some side).length == 1) &&
    (p.goal != "race" || sides.length == 4 && sides.all fun t => p.teams.count t == 2) &&
    (p.goal != "court" || p.teams.head? == some 0 && p.teams.count 2 == 1) &&
    (p.goal != "triad" || p.leaders == [0,4] && p.teams[0]? == some 0 && p.teams[4]? == some 1) &&
    n * (max 3 (1 + p.bench + p.partner.toNat)) ≤ 25 &&
    p.swap ≤ n && 1 ≤ p.firstCards && 1 ≤ p.lastCards && p.firstCards + p.lastCards + 4*(n-2) ≤ 162

def duel := [0,1]
def pairs := [0,1,1,0]
def wings := [0,0,1,1,1,0]
def ranks := [0,1,1,0,1,0,0,1]
def lords := [0,1,1]
def columns := [0,1,0,1,0,1]
def lands := [0,1,2,3,0,1,2,2]
def plans : List Plan := [
  {key:="duel", teams:=duel, slowStart:=true},
  {key:="relay", teams:=duel, bench:=2, firstCards:=3},
  {key:="tandem", teams:=duel, partner:=true, lastCards:=5},
  {key:="surge", teams:=duel, quietRounds:=20},
  {key:="pairs", teams:=pairs, lastCards:=5, slowStart:=true},
  {key:="reserves", teams:=pairs, bench:=1, slowStart:=true},
  {key:="squads", teams:=wings, bench:=1, slowStart:=true},
  {key:="command", teams:=wings, goal:="captain", leaders:=[0,3], rotation:=[0,2,4,1,5,3]},
  {key:="banner", teams:=ranks, goal:="captain", leaders:=[0,4], lastCards:=5, swap:=2},
  {key:="crossing", teams:=ranks, goal:="captain", leaders:=[0,4]},
  {key:="fort", teams:=[0,1,1,1,1,0,0,0], rotation:=[0,1,7,2,6,3,5,4]},
  {key:="race", teams:=[0,1,2,3,0,1,2,3], goal:="race"},
  {key:="streak", teams:=duel, bench:=9, slowStart:=true, quietRounds:=12},
  {key:="landlord", teams:=lords, leaders:=[0], firstCards:=5, hostDraw:=1, hostAttack:=1},
  {key:="allies", teams:=lords, leaders:=[0], firstCards:=5, hostDraw:=1, hostAttack:=1, hostGuard:=1},
  {key:="siege", teams:=lords, leaders:=[0], firstCards:=5, hostDraw:=1, hostAttack:=1, hostGuard:=1},
  {key:="warlord", teams:=[0,1,1,1], leaders:=[0], rotation:=[0,1,2,0,3], hostBonus:=4},
  {key:="factions", teams:=lands, partner:=true, kingdoms:=true, hidden:=true},
  {key:="court", teams:=[0,0,0,1,1,1,1,2], goal:="court", leaders:=[0]},
  {key:="stratagem", teams:=[0,0,1,1,1,2], goal:="court"},
  {key:="triad", teams:=[0,0,1,2,1,1,0,2], goal:="triad", leaders:=[0,4], swap:=2},
  {key:="chess", teams:=columns, grid:=true},
  {key:="melee", teams:=[0,1,2,3,4,5], slowStart:=true},
  {key:="pact", teams:=lords, leaders:=[0], partner:=true, hostDraw:=1},
  {key:="auction", teams:=lords, leaders:=[0], hostDraw:=1, hostAttack:=1},
  {key:="openFactions", teams:=lands, partner:=true, kingdoms:=true},
  {key:="mixedFactions", teams:=lands, partner:=true, kingdoms:=true, hidden:=true},
  {key:="adaptive", teams:=lands, partner:=true, kingdoms:=true, hidden:=true},
  {key:="chessLeader", teams:=columns, grid:=true, goal:="captain", leaders:=[0,1], swap:=2},
  {key:="chessWing", teams:=columns, grid:=true, rotation:=[0,1,2,4,3,5], bench:=1}
]

set_option maxRecDepth 4096 in
set_option maxHeartbeats 2500000 in
theorem templates_checked : plans.all Plan.ok = true := by decide
theorem unique_keys : (plans.map (·.key)).Nodup := by decide

/-- One projection of the final eligible teams. The host checks elimination
and commanders at the instant of death and scores only at round boundaries.
0 is open, 1 is a draw, team t is encoded by t+2 (including team zero). -/
def resultCode := Expr.ite (eq (arg 0) 0) 1 (Expr.ite (eq (arg 0) 1) (arg 1 + 2) 0)
def decideWinner (sides : List Nat) : Nat :=
  match sides with
  | [] => 1
  | [t] => t+2
  | _ => 0

theorem code_correct (sides : List Nat) :
    resultCode.eval [sides.length,sides.headD 0] = decideWinner sides := by
  cases sides with
  | nil => rfl
  | cons t ts =>
    cases ts <;> simp [resultCode, decideWinner, Expr.eq, Expr.eval, Bin.run, List.headD] <;> omega

theorem exclusive_winner (sides : List Nat) (t : Nat) :
    decideWinner sides = t+2 ↔ sides = [t] := by
  match sides with
  | [] => simp [decideWinner]
  | [_] => simp [decideWinner]
  | _::_::_ => simp [decideWinner]

theorem live_contest (sides : List Nat) :
    decideWinner sides = 0 ↔ 2 ≤ sides.length := by
  match sides with
  | [] => simp [decideWinner]
  | [_] => simp [decideWinner]
  | _::_::_ => simp [decideWinner]

def rally := 2 + hi 0 (arg 0 + 1 - arg 1)
theorem rally_correct (enemies allies : Int) :
    rally.eval [enemies,allies] = 2 + max 0 (enemies + 1 - allies) := by rfl

theorem rally_bounds (enemies allies : Int) (a : 1 ≤ allies) (b : enemies ≤ 3) :
    2 ≤ rally.eval [enemies,allies] ∧ rally.eval [enemies,allies] ≤ 5 := by
  rw [rally_correct]; omega

def capture := lo (arg 0) (arg 1)
def openingBid := 7 - hi 1 (arg 0)
def fatigue := lo 3 (hi 0 (arg 0 - arg 1 - arg 2))

theorem fatigue_safe (now changed limit : Nat) :
    (fatigue.eval [now,changed,limit] = 0 ↔ now ≤ changed + limit) ∧
    0 ≤ fatigue.eval [now,changed,limit] ∧ fatigue.eval [now,changed,limit] ≤ 3 := by
  change (min 3 (max 0 ((now:Int) - changed - limit)) = 0 ↔ _) ∧
    0 ≤ min 3 (max 0 ((now:Int) - changed - limit)) ∧ min 3 (max 0 ((now:Int) - changed - limit)) ≤ 3
  omega

theorem opening_bid_bounds {offer : Nat} (legal : offer ≤ 3) :
    4 ≤ openingBid.eval [offer] ∧ openingBid.eval [offer] ≤ 6 := by
  change 4 ≤ 7 - max 1 (offer : Int) ∧ 7 - max 1 (offer : Int) ≤ 6
  omega

theorem higher_bid_costs_more {a b : Nat} (active : 0 < a) (raise : a < b) :
    openingBid.eval [b] < openingBid.eval [a] := by
  change 7 - max 1 (b : Int) < 7 - max 1 (a : Int)
  omega

theorem trophy_conservation (held wanted own : Nat) :
    let moved := (capture.eval [held,wanted]).toNat
    moved ≤ held ∧ moved ≤ wanted ∧ held - moved + (own + moved) = held + own := by
  simp only [capture, Expr.lo, Expr.eval, Bin.run, List.getElem?_cons_zero, List.getElem?_cons_succ, Option.getD_some]
  omega

theorem no_two_champions (a b : Nat) (h : a + b ≤ 5) (won : 4 ≤ a) : b < 4 := by omega

def canSubstitute : Test := .lt 0 (arg 0) ⋏ .eq (arg 1) 0
theorem substitute_iff (left result : Int) :
    canSubstitute.code.eval [left,result] = 1 ↔ 0 < left ∧ result = 0 := by
  rw [Test.correct]; rfl

variable {α : Type}
def takeReserve (pool : List α) (closed : Bool) : Option (α × List α) :=
  if closed then none else match pool with
    | [] => none
    | h::t => some (h,t)

theorem reserve_decreases {pool rest : List α} {closed : Bool} {h : α}
    (step : takeReserve pool closed = some (h,rest)) :
    closed = false ∧ pool = h :: rest ∧ rest.length + 1 = pool.length := by
  cases closed <;> cases pool <;> simp [takeReserve] at step
  rcases step with ⟨rfl,rfl⟩
  simp

/-- The same guard controls every stage of the in-game log checker. -/
def admits : Test := .eq (arg 0) 0 ⋏ .eq (arg 1 + 1) (arg 2) ⋏
    .eq (arg 3) (arg 4) ⋏ .eq (arg 1) (arg 5)

theorem admits_iff (result old next owner actor stamp : Int) :
    admits.code.eval [result,old,next,owner,actor,stamp] = 1 ↔
    result = 0 ∧ old + 1 = next ∧ owner = actor ∧ old = stamp := by
  rw [Test.correct]; rfl

end OpenSha.Contest
