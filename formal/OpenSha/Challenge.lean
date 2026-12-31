import Std
import Lean.Data.Json

namespace OpenSha.Challenge

structure Price where
  kind : String
  slot : String
  hp : Nat
  deriving Repr, DecidableEq

structure Op where
  name : String
  actor : String
  target : String
  amount : Nat
  deriving Repr, DecidableEq, Lean.ToJson

structure Plan where
  id : Nat
  versionKey : String
  key : String
  perTarget : Bool
  prices : List Price
  filters : List String
  channel : Nat
  settle : String
  branches : List (String × List Op)
  deriving Repr, DecidableEq

def allowed (a : Plan) (alive other spent peer higher near : Bool) :=
  alive && other && !spent && (!a.filters.contains "comparable" || peer) &&
    (!a.filters.contains "higherHp" || higher) && (!a.filters.contains "afterCostRange" || near)

theorem unspent {a : Plan} {b c d e f g : Bool} (h : allowed a b c d e f g) :
    b = true ∧ c = true ∧ d = false := by
  simp [allowed] at h
  exact and_assoc.mp h.1.1.1

theorem range_required {a : Plan} {b c d e f g : Bool} (h : allowed a b c d e f g)
    (k : "afterCostRange" ∈ a.filters) : g = true := by
  simp [allowed,k] at h
  exact h.2

theorem higher_required {a : Plan} {b c d e f g : Bool} (h : allowed a b c d e f g)
    (k : "higherHp" ∈ a.filters) : f = true := by
  simp [allowed,k] at h
  exact h.1.2

theorem peer_required {a : Plan} {b c d e f g : Bool} (h : allowed a b c d e f g)
    (k : "comparable" ∈ a.filters) : e = true := by
  simp [allowed,k] at h
  exact h.1.1.2

def rank (x y : Nat) := if x > y then "win" else if x == y then "tie" else "loss"

theorem win_iff (x y : Nat) : rank x y = "win" ↔ y < x := by
  unfold rank
  by_cases h : y < x
  · simp [h]
  · simp only [show ¬ x > y from h, if_false, h]
    split <;> decide

def matched (branch result : String) := branch == result ||
  (branch == "different" && (result == "win" || result == "loss")) ||
  (branch == "notWin" && (result == "tie" || result == "loss"))

def program (a : Plan) (r : String) :=
  ((a.branches.find? (fun b => matched b.1 r)).map Prod.snd).getD []

theorem tie_not_win (n : Nat) : matched "notWin" (rank n n) = true ∧
    matched "different" (rank n n) = false ∧ matched "win" (rank n n) = false := by
  simp [rank]
  decide

def sealedCards (owner peer : List Nat) (first second : Nat) :=
  owner.contains first && peer.contains second && first != second

theorem sealed_owned {owner peer : List Nat} {first second : Nat}
    (ok : sealedCards owner peer first second) :
    first ∈ owner ∧ second ∈ peer ∧ first ≠ second := by
  simpa [sealedCards,and_assoc] using ok

def recipients (source : Nat) (candidates : List (Nat × Bool × Bool)) :=
  candidates.filterMap fun (seat,alive,near) => if source != seat && alive && near then some seat else none

theorem chosen_in_range {source seat : Nat} {xs : List (Nat × Bool × Bool)}
    (ok : seat ∈ recipients source xs) : seat ≠ source ∧ (seat,true,true) ∈ xs := by
  simp [recipients,List.mem_filterMap] at ok
  exact ⟨Ne.symm ok.2,ok.1⟩

def expires (source opened current turn : Nat) := source == current && opened < turn

theorem ward_expiry (source opened current turn : Nat) :
    expires source opened current turn ↔ current = source ∧ opened < turn := by
  simp [expires]
  exact fun _ => eq_comm

theorem foreign_source {source current : Nat} (h : source ≠ current) (opened turn : Nat) :
    expires source opened current turn = false := by simp [expires,h]

def sample (pool : List Nat) (rng : Nat) :=
  let next := (1664525*rng+1013904223)%4294967296
  (pool[next*pool.length/4294967296]?).map fun id => (id,next)

theorem sample_owned {pool : List Nat} {rng id next : Nat}
    (ok : sample pool rng = some (id,next)) : id ∈ pool := by
  simp [sample] at ok
  obtain ⟨a,h,rfl,_⟩ := ok
  exact List.mem_of_getElem? h

theorem empty_pool (rng : Nat) : sample [] rng = none := by simp [sample]

def mark (a : Plan) (seat : Nat) :=
  if a.perTarget then a.key ++ "-" ++ toString seat else a.key

end OpenSha.Challenge
