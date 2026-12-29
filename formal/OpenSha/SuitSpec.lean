import OpenSha.State

namespace OpenSha.Suit

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  minimum : Nat
  options : List String
  amounts : List Nat
  other : Nat
  trigger : Nat
  loss : Nat
  cues : List String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2200001 ≤ a.id && a.id ≤ 2299999 && !a.version.isEmpty && !a.key.isEmpty &&
    decide a.cues.Nodup && !a.cues.contains "" &&
    if a.kind == "distinct" then 1 ≤ a.minimum && a.minimum ≤ 4 && !a.options.isEmpty &&
      decide a.options.Nodup && a.options.all (["draw","heal"].contains ·) &&
      a.options.length == a.cues.length && a.options.length == a.amounts.length &&
      a.amounts.all (fun n => 1 ≤ n && n ≤ 9) && a.other == 0 && a.trigger == 0 && a.loss == 0
    else a.kind == "payment" && a.minimum == 0 && a.options.isEmpty && a.amounts.isEmpty &&
      a.other ≤ 1 && a.trigger < 4 && 1 ≤ a.loss && a.loss ≤ 9 && a.cues.length == 2

def eligible (n : Nat) (xs : List Nat) := n ≤ xs.length ∧ xs.Nodup
instance (n : Nat) (xs : List Nat) : Decidable (eligible n xs) := by unfold eligible; infer_instance
theorem single (s : Nat) : ¬ eligible 2 [s] := by simp [eligible]
theorem repeated (s : Nat) (xs : List Nat) : ¬ eligible 2 (s::s::xs) := by simp [eligible]
theorem two {s t : Nat} (h : s ≠ t) : eligible 2 [s,t] := by simp [eligible,h]
theorem distinct_iff (n : Nat) (xs : List Nat) :
    decide (eligible n xs) = true ↔ n ≤ xs.length ∧ xs.Nodup := by simp [eligible]

def benefits (a : Program) (hp : Int) (cap : Nat) :=
  a.options.zipIdx.filterMap fun (op,i) => if op == "draw" || hp < cap then some i else none

def scraps (old : List Nat) (sameTurn : Bool) (card : Option Nat) :=
  if sameTurn then old ++ card.toList else []
theorem clear_scraps (xs : List Nat) (card : Option Nat) : scraps xs false card = [] := rfl
theorem record_scrap (xs : List Nat) (k : Nat) : scraps xs true (some k) = xs ++ [k] := rfl

def picked (a : Program) (target : Nat) := "picked/" ++ a.key ++ "/" ++ toString target
def stopped (a : Program) := a.key ++ "/stop"
def mark (a : Program) (actor suit : Nat) := "suit/" ++ a.key ++ "/" ++ toString actor ++ "/" ++ toString suit
def unused (a : Program) (flags : List String) (owner target : Nat) :=
  (a.other == 0 || target != owner) && (!flags.contains a.key || !flags.contains (picked a target))
theorem first_use (a : Program) (flags : List String) (owner target : Nat)
    (h : a.key ∉ flags) (ok : a.other = 0 ∨ target ≠ owner) : unused a flags owner target = true := by
  simp [unused,h,ok]
theorem already_used (a : Program) (flags : List String) (owner target : Nat)
    (h : a.key ∈ flags) (k : picked a target ∈ flags) : unused a flags owner target = false := by
  simp [unused,h,k]
def locks (a : Program) (owner target suit : Nat) := [a.key,picked a target,mark a owner suit]
theorem lock_suit (a : Program) (owner target suit : Nat) :
    mark a owner suit ∈ locks a owner target suit := by simp [locks]
theorem lock_target (a : Program) (owner target suit : Nat) :
    unused a (locks a owner target suit) owner target = false :=
  already_used a _ _ _ (by simp [locks]) (by simp [locks])

def paidCard (hand : List Nat) (choice : Nat) := hand[choice]?
theorem paid_member {hand : List Nat} {choice card : Nat} (h : paidCard hand choice = some card) :
    card ∈ hand := List.mem_of_getElem? h
theorem unpaid {hand : List Nat} {choice : Nat} (h : hand.length ≤ choice) :
    paidCard hand choice = none := List.getElem?_eq_none h

def again (canUse : Bool) (seen : List Nat) (seat : Nat) := canUse = true ∧ seat ∉ seen
theorem no_hand (xs : List Nat) (t : Nat) : ¬ again false xs t := by simp [again]
theorem no_repeat (b : Bool) (xs : List Nat) (t : Nat) : ¬ again b (t::xs) t := by simp [again]
def playable (hand plays : List Nat) := hand.filter plays.contains
theorem playable_iff (hand plays : List Nat) (card : Nat) :
    card ∈ playable hand plays ↔ card ∈ hand ∧ card ∈ plays := by simp [playable]

def amount (a : Program) (suit : Nat) := if suit == a.trigger then a.loss else 0
def penalty (hit down : Bool) (hp : Int) (loss : Nat := 1) :=
  if hit then (!down,hp-loss) else (down,hp)
theorem spade (d : Bool) (h : Int) : penalty true d h = (!d,h-1) := rfl
theorem nonspade (d : Bool) (h : Int) : penalty false d h = (d,h) := rfl
theorem trigger_loss (a : Program) (d : Bool) (hp : Int) :
    penalty true d hp (amount a a.trigger) = (!d,hp-a.loss) := by simp [amount,penalty]
theorem no_loss (a : Program) {suit : Nat} (h : suit ≠ a.trigger) : amount a suit = 0 :=
  by simp [amount,h]

end OpenSha.Suit
