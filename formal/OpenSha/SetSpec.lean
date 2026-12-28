import Lean.Data.Json
import Std

namespace OpenSha.SelectionSet

structure Plan where
  id : Nat
  version : String
  key : String
  once : Bool
  price : String
  minCards : Nat
  payable : Bool
  seats : String
  minSeats : Nat
  bound : Bool
  cyclic : Bool
  reset : List String
  effect : String
  amount : Nat
  color : String
  loss : Nat
  modulus : Nat
  deriving Repr, DecidableEq

structure RankPlan where
  id : Nat
  version : String
  key : String
  multiple : Bool
  draws : Nat
  deriving Repr, DecidableEq

structure Exchange where
  id : Nat
  version : String
  key : String
  threshold : Nat
  draws : Nat
  equipped : Bool
  deriving Repr, DecidableEq

def order (size owner : Nat) (xs : List Nat) :=
  ((List.range size).map (fun n => (owner+n)%size)).filter xs.contains

theorem order_member {size owner xs i} (h : i ∈ order size owner xs) :
    i ∈ xs ∧ i < size := by
  obtain ⟨hi, hx⟩ := List.mem_filter.mp h
  obtain ⟨n, hn, rfl⟩ := List.mem_map.mp hi
  exact ⟨by simpa using hx, Nat.mod_lt _ (Nat.lt_of_le_of_lt (Nat.zero_le n) (List.mem_range.mp hn))⟩

def fits (key : String) (alive : Bool) (gear : Nat) (linked : Bool) (hp : Int) (cap : Nat) :=
  alive && (if key == "equipped" then gear > 0 else if key == "linked" then linked
    else key == "wounded" && decide (hp < (cap : Int)))

def need (a : Plan) (lost : Nat) := if a.price == "loss" then lost else a.minCards

def ready (a : Plan) (lost cards seats : Nat) :=
  let n := need a lost
  (a.price == "" || n > 0 && cards >= n) && seats >= a.minSeats

def subset (xs pool : List Nat) := decide xs.Nodup && xs.all pool.contains

structure Menu where
  pickingCards : Bool
  options : List Nat
  ready : Bool
  count : Nat
  deriving Repr, Lean.ToJson

def menu (a : Plan) (lost : Nat) (pool seats paid chosen : List Nat) : Option Menu := Id.run do
  let n := need a lost
  let maxSeats := if a.bound then paid.length else seats.length
  if !(ready a lost pool.length seats.length && subset paid pool && subset chosen seats) ||
      (a.price == "" && !paid.isEmpty) || (a.seats == "" && !chosen.isEmpty) ||
      (a.price == "loss" && paid.length > n) || chosen.length > maxSeats ||
      (paid.length < n && !chosen.isEmpty) then return none
  let picking := a.price != "" && (a.seats == "" || paid.length < n)
  let opts := if picking then pool.filter (!paid.contains ·)
    else if chosen.length < maxSeats then seats.filter (!chosen.contains ·) else []
  let confirm := paid.length >= n && chosen.length >= a.minSeats
  return some ⟨picking,opts,confirm,opts.length+(if confirm then 2 else 1)⟩

theorem distinct_owned {xs pool : List Nat} (h : subset xs pool) :
    xs.Nodup ∧ ∀ i ∈ xs, i ∈ pool := by
  simpa [subset, List.all_eq_true] using h

theorem owed_cards {a : Plan} {lost n seats : Nat} (p : a.price = "loss") (h : ready a lost n seats) :
    0 < lost ∧ lost ≤ n := by
  simp [ready,need,p] at h
  exact h.1

def rankSum (modulus : Nat) (ranks : List Nat) :=
  let r := ranks.sum % modulus
  if r == 0 then modulus else r

theorem rank_range {d : Nat} (h : 0 < d) (ranks : List Nat) :
    1 ≤ rankSum d ranks ∧ rankSum d ranks ≤ d := by
  have := Nat.mod_lt ranks.sum h
  simp only [rankSum, beq_iff_eq]
  split <;> omega

def validRank (n : Nat) := n > 0 && n <= 13
def relation (a : RankPlan) (prev n : Nat) :=
  let ok := validRank prev && validRank n
  (ok && a.multiple && n % prev == 0, ok && a.draws > 0 && prev % n == 0)

theorem unlimited {a : RankPlan} {p n : Nat} (h : (relation a p n).1) :
    validRank p ∧ validRank n ∧ a.multiple ∧ n % p = 0 := by
  simpa [relation, and_assoc] using h

theorem drawing {a : RankPlan} {p n : Nat} (h : (relation a p n).2) :
    validRank p ∧ validRank n ∧ 0 < a.draws ∧ p % n = 0 := by
  simpa [relation, and_assoc] using h

theorem broken (a : RankPlan) (n : Nat) :
    relation a 0 n = (false,false) ∧ relation a n 0 = (false,false) := by
  simp [relation,validRank]

def penalty (a : Plan) (reds : List Bool) :=
  if a.color != "" && reds.any (· == (a.color == "red")) then a.loss else 0

theorem penalty_witness {a : Plan} {reds : List Bool} (h : 0 < penalty a reds) :
    ∃ r ∈ reds, r = (a.color == "red") := by
  unfold penalty at h
  split at h
  · rename_i cond
    simp only [Bool.and_eq_true] at cond
    simpa [List.any_eq_true] using cond.2
  · contradiction

def handBill (a : Exchange) (handSize stock : Nat) := handSize + min a.draws stock

theorem return_count (a : Exchange) (n stock : Nat) :
    handBill a n stock - n = min a.draws stock := by simp [handBill,Nat.add_sub_cancel_left]

end OpenSha.SelectionSet
