import OpenSha.Logic
import OpenSha.Roster

/-! Integer contracts used by the live skill resolver. The extra names
are fixture bindings only. They never extend the game's portrait roster. -/
namespace OpenSha.Traits
open Expr

def trials : List Roster.Hero := [
  ⟨"乐进","魏","男",4,["骁果"]⟩,
  ⟨"李典","魏","男",3,["恂恂","忘隙"]⟩,
  ⟨"甘夫人","蜀","女",3,["淑慎","神智"]⟩,
  ⟨"潘凤","群","男",4,["狂斧"]⟩,
  ⟨"华雄","群","男",6,["耀武"]⟩,
  ⟨"公孙瓒","群","男",4,["义从"]⟩,
  ⟨"伊籍","蜀","男",3,["机捷","急援"]⟩,
  ⟨"袁术","群","男",4,["妄尊","同疾"]⟩]

theorem distinct : ((Roster.roster ++ trials).map Roster.Hero.name).Nodup := by decide
theorem standard_bindings : ((Roster.roster ++ trials).flatMap Roster.Hero.skills).length = 52 := by decide

/-- A reward is spent as soon as a running sum crosses a threshold, even
if the owner was healthy or donated to a different player last time. -/
def cross : Test := .lt (arg 0) (arg 2) ⋏ .le (arg 2) (arg 0 + arg 1)
theorem cross_iff (before amount threshold : Int) :
    cross.code.eval [before,amount,threshold] = 1 ↔
      before < threshold ∧ threshold ≤ before + amount := by
  rw [Test.correct]
  rfl

theorem cross_once (before first more second k : Nat)
    (h : cross.code.eval [before,first,k] = 1) :
    cross.code.eval [before+first+more,second,k] ≠ 1 := by
  rw [cross_iff] at h
  intro twice
  rw [cross_iff] at twice
  omega

theorem split_gifts (before x y k : Nat) :
    cross.code.eval [before,x+y,k] = 1 ↔
    cross.code.eval [before,x,k] = 1 ∨ cross.code.eval [before+x,y,k] = 1 := by
  simp only [cross_iff]
  omega

/-- Two sides of a constrained reorder. The first argument is the number
already placed on one side, the second is that side's quota. -/
def room : Test := .lt (arg 0) (arg 1)
theorem room_iff (placed quota : Nat) :
    room.code.eval [placed,quota] = 1 ↔ placed + 1 ≤ quota := by
  rw [Test.correct]
  change (placed:Int) < quota ↔ _
  omega
theorem balanced_order (top bottom : Nat) (complete : top + bottom = 4)
    (t : top ≤ 2) (b : bottom ≤ 2) : top = 2 ∧ bottom = 2 := by omega

def sacrifice : Test := .lt 0 (arg 0) ⋏ .le (arg 1) (arg 0)
theorem sacrifice_iff (hand hp : Int) :
    sacrifice.code.eval [hand,hp] = 1 ↔ hand > 0 ∧ hp ≤ hand := by
  rw [Test.correct]; rfl

def relief := Expr.ite (eq (arg 0) 0) 2 1
theorem relief_exact (hand : Nat) :
    relief.eval [hand] = if hand = 0 then 2 else 1 := by
  simp [relief, Expr.eq, Expr.eval, Bin.run]
  split <;> split <;> omega

def tribute := Expr.ite (lt (arg 0) (arg 1)) (Expr.ite (eq (arg 2) 1) 2 1) 0
theorem tribute_exact (owner active leader : Int) :
    tribute.eval [owner,active,leader] =
      if owner < active then if leader = 1 then 2 else 1 else 0 := by
  simp [tribute,Expr.eq,Expr.lt,Expr.eval,Bin.run]
  repeat' first | split | rfl | contradiction

def redirect : Test := .neg (.eq (arg 0) (arg 1)) ⋏ .neg (.eq (arg 0) (arg 2)) ⋏
  .eq (arg 3) 0 ⋏ .le (arg 4) (arg 5)
theorem redirect_iff (guard source victim targeted distance reach : Int) :
    redirect.code.eval [guard,source,victim,targeted,distance,reach] = 1 ↔
      guard ≠ source ∧ guard ≠ victim ∧ targeted = 0 ∧ distance ≤ reach := by
  rw [Test.correct]; rfl

/-- The same refill covers hand targets and vital caps. Empty supply is
handled separately by the engine's transfer operation. -/
def refill := hi 0 (lo (arg 0) (arg 1) - arg 2)
theorem refill_correct (limit cap count : Int) :
    count + refill.eval [limit,cap,count] = max count (min limit cap) := by
  change count + max 0 (min limit cap - count) = _
  omega
theorem refill_once (limit cap count : Int) :
    refill.eval [limit,cap,count + refill.eval [limit,cap,count]] = 0 := by
  rw [refill_correct]
  change max 0 (min limit cap - max count (min limit cap)) = 0
  omega

def canRescue : Test := .eq (arg 0) 0 ⋎ .eq (arg 1) (arg 2) ⋎ .eq (arg 1) (arg 3)
theorem rescue_window (exclusive rescuer active victim : Int) :
    canRescue.code.eval [exclusive,rescuer,active,victim] = 1 ↔
      exclusive = 0 ∨ rescuer = active ∨ rescuer = victim := by
  rw [Test.correct]
  rfl

def clanLimit := hi 0 (arg 0 + arg 1 + arg 1 - arg 2)
theorem clan_limit (hp count penalty : Int) :
    clanLimit.eval [hp,count,penalty] = max 0 (hp + 2*count - penalty) := by
  change max 0 (hp + count + count - penalty) = _
  omega

def maySpend : Test := .lt 0 (arg 1) ⋏ .le (arg 1) (arg 0) ⋏ .eq (arg 2) 0
theorem spend_iff (stock cost used : Int) :
    maySpend.code.eval [stock,cost,used] = 1 ↔ 0 < cost ∧ cost ≤ stock ∧ used = 0 := by
  rw [Test.correct]
  rfl

def pairs : Test := .neg (.eq (arg 0) (arg 1)) ⋏ .eq (arg 2) (arg 3)
theorem pair_iff (first second left right : Int) :
    pairs.code.eval [first,second,left,right] = 1 ↔ first ≠ second ∧ left = right := by
  rw [Test.correct]
  rfl

def contestWin : Test := .lt (arg 1) (arg 0)
theorem rank_exclusive (a b : Int) :
    contestWin.code.eval [a,b] = 1 → contestWin.code.eval [b,a] ≠ 1 := by
  rw [Test.correct, ne_eq, Test.correct]
  change b < a → ¬ a < b
  omega

/-- The one-sided cost paid before exchanging two hands. -/
def exchangeCost := hi (arg 0 - arg 1) (arg 1 - arg 0)
theorem exchange_exact (a b : Int) :
    exchangeCost.eval [a,b] = max a b - min a b := by
  change max (a-b) (b-a) = _
  omega

theorem exchange_free (a b : Int) : exchangeCost.eval [a,b] = 0 ↔ a = b := by
  rw [exchange_exact]; omega

theorem exchange_conserves {α : Type} (a b : List α) :
    (b ++ a).Perm (a ++ b) := List.perm_append_comm

/-- Relate a host-supplied quotient to the available cards without
adding host arithmetic or integer division to the expression VM. -/
def halfShare : Test := .lt 5 (arg 0) ⋏ .le (arg 1 + arg 1) (arg 0) ⋏
  .lt (arg 0) (arg 1 + arg 1 + 2)
theorem half_exact (n share : Nat) :
    halfShare.code.eval [n,share] = 1 ↔ 5 < n ∧ share = n / 2 := by
  rw [Test.correct]
  change 5 < (n:Int) ∧ (share:Int) + share ≤ n ∧ (n:Int) < (share:Int) + share + 2 ↔ _
  omega

def levy : Test := .lt 3 (arg 0) ⋎ .lt 0 (arg 1)
theorem levy_threshold (dealt deaths : Nat) :
    levy.code.eval [dealt,deaths] = 1 ↔ 4 ≤ dealt ∨ deaths ≠ 0 := by
  rw [Test.correct]
  change 3 < (dealt:Int) ∨ 0 < (deaths:Int) ↔ _
  omega

/-- A single-use threshold is shared by preparations that count an empty
hand, one remaining wound point, a pile, or a minimum health tie. -/
def unlock : Test := .eq (arg 1) 0 ⋏ (
  (.eq (arg 0) 0 ⋏ .eq (arg 2) 0) ⋎
  (.eq (arg 0) 1 ⋏ .eq (arg 2) 1) ⋎
  (.eq (arg 0) 2 ⋏ .le 3 (arg 2)) ⋎
  (.eq (arg 0) 3 ⋏ .le (arg 2) (arg 3)))

theorem unlock_exact (kind used value bound : Int) :
    unlock.code.eval [kind,used,value,bound] = 1 ↔ used = 0 ∧
    ((kind = 0 ∧ value = 0) ∨ (kind = 1 ∧ value = 1) ∨
     (kind = 2 ∧ 3 ≤ value) ∨ (kind = 3 ∧ value ≤ bound)) := by
  rw [Test.correct]; rfl

theorem unlock_spent (kind value bound : Int) :
    unlock.code.eval [kind,1,value,bound] ≠ 1 := by
  intro h
  have := ((unlock_exact _ _ _ _).mp h).1
  omega

def survey := Expr.ite (lt (arg 0) 4) 3 5
theorem survey_exact (n : Int) : survey.eval [n] = if n < 4 then 3 else 5 := by
  change (if (if n < 4 then (1:Int) else 0) = 1 then (3:Int) else 5) = _
  split <;> split <;> omega

def growth : Test := .eq (arg 0) 0 ⋏ .eq (arg 1) 1 ⋏ .eq (arg 2) 1
theorem growth_exact (life amount authorized : Int) :
    growth.code.eval [life,amount,authorized] = 1 ↔ life = 0 ∧ amount = 1 ∧ authorized = 1 := by
  rw [Test.correct]; rfl

/-- Compare the sizes after paying a single cost. The cost only counts
    if it was in the zone used by the comparison. -/
def outnumbered : Test := .lt (arg 0 - arg 1) (arg 2)
theorem after_cost (own paid other : Int) :
    outnumbered.code.eval [own,paid,other] = 1 ↔ own - paid < other := by
  rw [Test.correct]; rfl

/-- Signed difference gives exactly one of draw, discard or no change. -/
def equalize := lo (arg 0) (arg 1) - arg 2
theorem equalize_exact (cap owner other : Int) :
    other + equalize.eval [cap,owner,other] = min cap owner := by
  change other + (min cap owner - other) = _
  omega
theorem equalize_stable (cap owner other : Int) :
    equalize.eval [cap,owner,other + equalize.eval [cap,owner,other]] = 0 := by
  rw [equalize_exact]
  change min cap owner - min cap owner = 0
  omega

def investigate := lo (arg 0) (arg 1 + arg 2 + arg 3)
theorem bounded_keep (n a b c : Int) (supply : 0 ≤ n)
    (x : 0 ≤ a ∧ a ≤ 1) (y : 0 ≤ b ∧ b ≤ 1) (z : 0 ≤ c ∧ c ≤ 1) :
    let k := investigate.eval [n,a,b,c]
    0 ≤ k ∧ k ≤ n ∧ k ≤ 3 ∧ (k = 0 ↔ n = 0 ∨ a = 0 ∧ b = 0 ∧ c = 0) := by
  change 0 ≤ min n (a+b+c) ∧ min n (a+b+c) ≤ n ∧ min n (a+b+c) ≤ 3 ∧
    (min n (a+b+c) = 0 ↔ n = 0 ∨ a = 0 ∧ b = 0 ∧ c = 0)
  omega

def firstWard : Test := .eq (arg 0) 0 ⋏ .le (arg 1) (arg 2)
theorem first_ward (seen own other : Int) :
    firstWard.code.eval [seen,own,other] = 1 ↔ seen = 0 ∧ own ≤ other := by
  rw [Test.correct]; rfl

/-- Damage after prevention, before shields. Nature 0/1/2 denotes
    ordinary, fire and lightning. Zero is never revived by wind. -/
def weather := Expr.ite (le (arg 0) 0) 0
  (Expr.ite (eq (arg 1) 2) (arg 0)
    (Expr.ite (eq (arg 3) 1) 0
      (Expr.ite (eq (arg 1) 1) (arg 0 + eq (arg 2) 1) (arg 0))))

theorem weather_exact (n kind wind fog : Int) :
    weather.eval [n,kind,wind,fog] =
      if n ≤ 0 then 0 else if kind = 2 then n else if fog = 1 then 0
      else if kind = 1 ∧ wind = 1 then n+1 else n := by
  change (if (if n ≤ 0 then (1:Int) else 0) = 1 then (0:Int) else
    if (if kind = 2 then (1:Int) else 0) = 1 then n else
    if (if fog = 1 then (1:Int) else 0) = 1 then 0 else
    if (if kind = 1 then (1:Int) else 0) = 1 then n + (if wind = 1 then 1 else 0) else n) = _
  by_cases a : n ≤ 0
  · simp [a]
  by_cases b : kind = 2
  · simp [a,b]
  by_cases c : fog = 1
  · simp [a,b,c]
  by_cases d : kind = 1 <;> by_cases e : wind = 1 <;> simp [a,b,c,d,e]

theorem fog_bound (n kind wind : Int) (quiet : kind ≠ 2) :
    weather.eval [n,kind,wind,1] = 0 := by
  simp [weather_exact,quiet]

theorem thunder (n wind fog : Int) (positive : 0 ≤ n) :
    weather.eval [n,2,wind,fog] = n := by
  rw [weather_exact]
  split
  · omega
  · simp

end OpenSha.Traits
