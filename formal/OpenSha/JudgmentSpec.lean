import OpenSha.State

namespace OpenSha.Judgment

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  other : Nat
  parity : Nat
  amount : Nat
  events : List String
  states : List String
  cues : List String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2300001 ≤ a.id && a.id ≤ 2399999 && !a.version.isEmpty && !a.key.isEmpty &&
    decide a.cues.Nodup && !a.cues.contains "" && a.amount ≤ 9 &&
    if a.kind == "paid" then a.other ≤ 1 && a.parity ≤ 1 && a.events.isEmpty &&
      a.states.isEmpty && a.cues.length == 3
    else a.kind == "orientation" && a.other == 0 && a.parity == 0 && 1 ≤ a.amount &&
      !a.events.isEmpty && decide a.events.Nodup && a.events.all (["flip","link"].contains ·) &&
      a.events.length == a.states.length && a.events.length == a.cues.length &&
      a.states.all (["either","on","off"].contains ·)

def legal (used blocked : List Nat) (family target hp cap : Nat) : Prop :=
  family ∉ used ∧ target ∉ blocked ∧ hp < cap
theorem no_reuse (us bs f t h k) : ¬legal (f :: us) bs f t h k := by simp [legal]
theorem black_lock (us bs f t h k) : ¬legal us (t :: bs) f t h k := by simp [legal]
theorem wounded {us bs f t h k} (ok : legal us bs f t h k) : 0 < k-h := by
  have := ok.2.2
  omega

def category (n : Nat) := (["基本","锦囊","锦囊","装备"][n]?).getD ""
def family (id : Nat) := category (Deck.card id).family
theorem delay_as_trick : category 2 = category 1 := rfl
def mark (a : Program) (f : String) := a.key ++ "/" ++ f
def exclude (a : Program) (seat : Nat) := a.key ++ "/done/" ++ toString seat
def fresh (a : Program) (flags : List String) (f : String) := !flags.contains (mark a f)
def allowed (a : Program) (flags : List String) (owner seat : Nat) (hp : Int) (cap : Nat) :=
  (a.other == 0 || owner != seat) && hp < cap && !flags.contains (exclude a seat)
theorem spend_family (a : Program) (flags : List String) (f : String) :
    fresh a (mark a f :: flags) f = false := by simp [fresh]
theorem exclude_seat (a : Program) (flags : List String) (owner seat : Nat) (hp : Int) (cap : Nat) :
    allowed a (exclude a seat :: flags) owner seat hp cap = false := by simp [allowed]
theorem allowed_wound {a : Program} {flags : List String} {owner seat : Nat} {hp : Int} {cap : Nat}
    (h : allowed a flags owner seat hp cap) : hp < (cap : Int) := by
  simp [allowed] at h
  exact h.1.2

def opening (a : Program) (owner target price : Nat) : PendingJudgment :=
  ⟨a.id,owner,target,price,0⟩
def replace (p : PendingJudgment) (id : Nat) := {p with card := id+1}
theorem no_reveal (a : Program) (owner target price : Nat) : (opening a owner target price).card = 0 := rfl
theorem replaced (p : PendingJudgment) (id : Nat) :
    (replace p id).card = id+1 ∧ (replace p id).owner = p.owner ∧ (replace p id).target = p.target ∧
    (replace p id).program = p.program ∧ (replace p id).paid = p.paid := by simp [replace]
def wins (a : Program) (suit : Nat) := suit % 2 == a.parity
def draws (a : Program) (hp : Int) (cap : Nat) :=
  if a.amount == 0 then ((cap : Int)-hp).toNat else a.amount
theorem wins_iff (a : Program) (suit : Nat) : wins a suit = true ↔ suit % 2 = a.parity := by simp [wins]
theorem wound_draw (a : Program) (hp : Int) (cap : Nat) (h : a.amount = 0) :
    draws a hp cap = ((cap : Int)-hp).toNat := by simp [draws,h]
theorem failure_flips (a : Program) (suit : Nat) (h : suit % 2 ≠ a.parity) :
    !wins a suit = true := by simp [wins,h]

def changed (flip linked : Bool) := flip || linked
theorem no_unlink : changed false false = false := rfl
def matchesState (mode : String) (active : Bool) := mode == "either" || active == (mode == "on")
def branch (a : Program) (kind : String) (active : Bool) :=
  let i := a.events.idxOf kind
  if a.events.contains kind && a.states[i]?.any (matchesState · active) then a.cues[i]? else none
theorem no_release : matchesState "on" false = false := rfl
theorem either_side (active : Bool) : matchesState "either" active = true := by simp [matchesState]
theorem unobserved (a : Program) (k : String) (b : Bool) (h : k ∉ a.events) :
    branch a k b = none := by simp [branch,h]
def consume (tickets : List OrientationTicket) (owner n : Nat) :=
  tickets.filter (fun t => t.owner != owner || t.seq != n)
theorem closed_once (tickets : List OrientationTicket) (t : OrientationTicket) :
    t ∉ consume tickets t.owner t.seq := by simp [consume]
theorem keeps_neighbor (tickets : List OrientationTicket) (owner n : Nat) (t : OrientationTicket)
    (h : t.owner ≠ owner ∨ t.seq ≠ n) : t ∈ consume tickets owner n ↔ t ∈ tickets := by
  simp [consume,h]
def ticketIds (xs : List OrientationTicket) := xs.map (·.seq)
theorem reserve_order (old added : List OrientationTicket) :
    ticketIds (old ++ added) = ticketIds old ++ ticketIds added := by simp [ticketIds]
def grant (a : Program) (accept : Bool) := if accept then a.amount else 0
theorem decline_quiet (a : Program) : grant a false = 0 := rfl
theorem accept_bound (a : Program) (b : Bool) : grant a b ≤ a.amount := by cases b <;> simp [grant]

end OpenSha.Judgment
