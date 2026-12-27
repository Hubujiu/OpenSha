import OpenSha.Masks
import OpenSha.Areas
import OpenSha.Injury

/-! Temporary skills come from an identified opponent. Native skills which
need private piles, an awakening log or a separate owner-bound ledger are
not implicitly made portable by sharing a display name. -/
namespace OpenSha.Seizure

def portable : List (String × List String) :=
  (Masks.pool.map fun h => (h.name,h.skills.filter fun skill => !Masks.reserved.contains skill)) ++ [
    ("卧龙诸葛亮",["八阵","火计","看破"]), ("庞统",["连环"]), ("徐晃",["断粮","截辎"]),
    ("袁绍",["乱击"]), ("贾诩",["完杀","帷幕"]), ("曹仁",["据守"]),
    ("董卓",["酒池","肉林","崩坏"]), ("孙坚",["英魂"]), ("荀彧",["驱虎","节命"]),
    ("魏延",["狂骨"]), ("小乔",["红颜","天香"]), ("张角",["雷击","鬼道"]),
    ("太史慈",["天义"]), ("典韦",["强袭"]), ("黄忠",["烈弓"]),
    ("孟获",["祸首","再起"]), ("祝融",["巨象","烈刃"]), ("曹丕",["行殇","放逐"]),
    ("鲁肃",["好施","缔盟"]), ("张昭张纮",["直谏","固政"]), ("王基",["奇制","进趋"]),
    ("庞德",["马术","鞬出"]), ("姜维",["挑衅"]), ("孙策",["激昂"]), ("刘禅",["享乐","放权"]),
    ("夏侯渊",["神速"]), ("颜良文丑",["双雄"]), ("张郃",["巧变"]), ("蔡文姬",["悲歌"]),
    ("郝昭",["镇骨"]), ("诸葛瞻",["罪论","父荫"]), ("陈到",["往烈"]),
    ("袁术·雷",["庸肆"]), ("孙亮",["溃诛","掣政"]), ("许攸",["恃才","存目"]),
    ("蒯良蒯越",["荐降"]), ("陆抗",["谦节"]), ("张绣",["从谏"]), ("周妃",["良姻"]),
    ("关羽·神",["武神"]), ("赵云·神",["绝境"]), ("曹操·神",["归心","飞影"]), ("周瑜·神",["琴音"])]

def allows (name skill : String) :=
  portable.any (fun p => p.1 == name && p.2.contains skill)

theorem printed {name skill : String} (ok : allows name skill) :
    ∃ p ∈ portable, p.1 = name ∧ skill ∈ p.2 := by
  simpa [allows,List.any_eq_true] using ok

structure Loan where
  owner : Nat
  target : Nat
  skill : String
  deriving Lean.FromJson, DecidableEq

structure Window where
  owner : Nat
  target : Nat
  cause : String
  deriving Lean.FromJson, DecidableEq

structure Exchange where
  skill : String
  slot : Option String
  deriving Lean.FromJson

structure Clash where
  owner : Nat
  target : Nat
  cards : List Nat
  deriving Lean.FromJson

structure Book where
  loan : Option Loan
  pending : Bool
  waiting : List Window
  offer : Option Window
  exchange : Option Exchange
  clashes : List Clash
  playing : Bool
  deriving Lean.FromJson

/-- The paid loan is reserved across intervening choices. Its borrowed
and withheld skills take effect only when the payment stack unwinds. -/
def Book.active (b : Book) := if b.pending then none else b.loan

theorem before_grant {b : Book} (h : b.pending) : b.active = none := by
  simp [Book.active,h]

def initial (b : Book) := !b.pending && b.loan.isNone && b.offer.isNone && b.waiting.isEmpty &&
  b.exchange.isNone && b.clashes.isEmpty

def discarded (ms : List Routing.Move) (src id : Nat) :=
  ms.any (fun m => m.src == src && m.dst == 1 && m.id == id)

/-- An empty pair records a duel. A comparison requires two distinct
physical cards paid from the two hands and a strictly greater rank. -/
def clash (ms : List Routing.Move) (c : Clash) :=
  c.owner != c.target &&
  match c.cards with
  | [] => true
  | [x,y] => x != y && (Deck.card x).rank > (Deck.card y).rank &&
    discarded ms (3+4*c.owner) x && discarded ms (3+4*c.target) y
  | _ => false

theorem strict_win {ms : List Routing.Move} {c : Clash} {x y : Nat}
    (ok : clash ms c) (paid : c.cards = [x,y]) :
    x ≠ y ∧ (Deck.card y).rank < (Deck.card x).rank ∧
    discarded ms (3+4*c.owner) x ∧ discarded ms (3+4*c.target) y := by
  simpa [paid,and_assoc] using ((Bool.and_eq_true _ _).mp ok).2

def opportunities (prior : List Window) (hits : List Injury.Hit) (cs : List Clash) :=
  prior ++ (hits.flatMap fun h =>
    match h.source with
    | some i => if i == h.target then [] else [⟨i,h.target,"夺锐"⟩,⟨h.target,i,"受伤"⟩]
    | none => []) ++ (cs.map fun c => ⟨c.owner,c.target,if c.cards.isEmpty then "决斗" else "拼点"⟩)

def queued (prior : List Window) (hits : List Injury.Hit) (t : Book) :=
  let possible := opportunities prior hits t.clashes
  let used := t.waiting ++ t.offer.toList
  used.all fun w => used.count w ≤ possible.count w

theorem sourced {prior : List Window} {hits : List Injury.Hit} {t : Book} {w : Window}
    (ok : queued prior hits t) (shown : t.offer = some w) :
    (t.waiting ++ [w]).count w ≤ (opportunities prior hits t.clashes).count w := by
  simp [queued,shown,List.all_eq_true] at ok
  simpa using ok.2

def gearAt (loc : Array Nat) (i : Nat) :=
  loc.toList.zipIdx.filterMap fun (z,id) => if z == 4+4*i then some id else none

/-- A fresh suspension requires a real item in the closed slot.
An active loan can never suspend itself again. -/
def suspension (loc : Array Nat) (i : Nat) (s t : Book) :=
  !t.pending || (t.loan.isSome && (s.pending ||
    ((s.offer.any fun w => w.cause == "夺锐") &&
     (t.exchange.any fun x => x.slot.any fun k => (gearAt loc i).any fun id => Deck.gear id == k))))

theorem no_resuspend {loc : Array Nat} {i : Nat} {s t : Book}
    (ok : suspension loc i s t) (live : s.pending = false) (noOffer : s.offer = none) :
    t.pending = false := by
  simpa [suspension,live,noOffer] using ok

/-- Use live seats and physical equipment at the decision. Distance is
first clamped after mounts and then adjusted by the effective skills. -/
def inRange (loc : Array Nat) (living : List Nat) (a b : Nat) (fast guard : Bool) :=
  let ours := gearAt loc a
  let theirs := gearAt loc b
  let walk := (living.idxOf b + living.length - living.idxOf a) % living.length
  let reverse := living.length - walk
  let reach := ours.foldl (fun n id => max n (Deck.weapon (Deck.face id))) 1
  let base := Rules.distance.eval [walk,reverse,if theirs.any (fun id => Deck.gear id == "defensive") then 1 else 0,
    if ours.any (fun id => Deck.gear id == "offensive") then 1 else 0]
  let gap := max 1 (base + (if guard then 1 else 0) - (if fast then 1 else 0))
  decide (gap ≤ (reach : Int))

def cost (loc : Array Nat) (ms : List Routing.Move) (i : Nat)
    (a b : List String) (slot : Option String) :=
  match slot with
  | none => a.length == Areas.slots.length && b == a
  | some k => Areas.slots.contains k && !a.contains k && b == a ++ [k] &&
    (gearAt loc i).all (fun id => Deck.gear id != k || discarded ms (4+4*i) id)

theorem payment {loc : Array Nat} {ms : List Routing.Move} {i : Nat}
    {a b : List String} {k : String} (ok : cost loc ms i a b (some k)) :
    k ∈ Areas.slots ∧ k ∉ a ∧ b = a ++ [k] ∧
    ∀ id ∈ gearAt loc i, Deck.gear id = k → discarded ms (4+4*i) id := by
  simp [cost,List.all_eq_true] at ok
  exact ⟨ok.1.1.1,ok.1.1.2,ok.1.2,fun id held kind => by simpa [kind] using ok.2 id held⟩

theorem waived {loc : Array Nat} {ms : List Routing.Move} {i : Nat}
    {a b : List String} (ok : cost loc ms i a b none) :
    a.length = Areas.slots.length ∧ b = a := by simpa [cost] using ok

def restore (a b : List String) (x : Exchange) :=
  x.skill.isEmpty && x.slot.any (fun k => a.contains k && b == a.erase k)

theorem one_slot {a b : List String} {x : Exchange} (ok : restore a b x) :
    ∃ k ∈ a, x.slot = some k ∧ b = a.erase k := by
  cases h : x.slot with
  | none => simp [restore,h] at ok
  | some k =>
    simp [restore,h] at ok
    exact ⟨k,ok.2.1,rfl,ok.2.2⟩

def remaining (l : Option Loan) (gone : Nat → Bool) :=
  l.filter fun x => !gone x.target

theorem expires {l : Loan} {gone : Nat → Bool} (closed : gone l.target) :
    remaining (some l) gone = none := by simp [remaining,closed]

/-- A single pending decision can create at most one loan. Restoration
has a separate payment type and can never create a second loan. -/
def transition (loc : Array Nat) (ms : List Routing.Move) (names : List String)
    (i : Nat) (a b : List String) (s t : Book) (gone : Nat → Bool) :=
  match s.offer,t.exchange with
  | _,none => s.offer.all (fun (w : Window) => w.cause == "夺锐") && b == a && t.loan == remaining s.loan gone
  | none,some _ => false
  | some w,some x =>
    w.owner == i && w.target != i &&
    if w.cause == "夺锐" then
      s.loan.isNone && names[w.target]?.any (fun n => allows n x.skill) &&
        cost loc ms i a b x.slot && t.loan == remaining (some ⟨i,w.target,x.skill⟩) gone
    else restore a b x && t.loan == remaining s.loan gone

theorem exclusive {loc : Array Nat} {ms : List Routing.Move} {names : List String}
    {i : Nat} {a b : List String} {s t : Book} {gone : Nat → Bool} {w : Window} {x : Exchange}
    (ok : transition loc ms names i a b s t gone)
    (offer : s.offer = some w) (choice : t.exchange = some x) (borrow : w.cause = "夺锐") :
    w.owner = i ∧ w.target ≠ i ∧ s.loan = none ∧ cost loc ms i a b x.slot ∧
    t.loan = remaining (some ⟨i,w.target,x.skill⟩) gone := by
  simp [transition,offer,choice,borrow,and_assoc] at ok
  exact ⟨ok.1,ok.2.1,ok.2.2.1,ok.2.2.2.2⟩

end OpenSha.Seizure
