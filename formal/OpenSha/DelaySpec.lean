import OpenSha.State

namespace OpenSha.Delay

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  family : Nat
  parity : Nat
  face : String
  amount : Nat
  cues : List String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2400001 ≤ a.id && a.id ≤ 2499999 && !a.version.isEmpty && !a.key.isEmpty &&
    decide a.cues.Nodup && !a.cues.contains "" &&
    if a.kind == "reuse" then a.family ≤ 1 && a.parity ≤ 1 && a.amount == 0 &&
      ["兵粮寸断","乐不思蜀"].contains a.face && a.cues.length == 1
    else a.kind == "clear" && a.family == 0 && a.parity == 0 && 1 ≤ a.amount && a.amount ≤ 9 &&
      ["杀","火杀","雷杀"].contains a.face && a.cues.length == 2

def origin (a : Program) (owner source group suit : Nat) (discarded : Bool) :=
  owner == source && discarded && group == a.family && suit % 2 == a.parity

theorem same_owner {a : Program} {o s f n : Nat} {d : Bool} (ok : origin a o s f n d) : o = s := by
  simp [origin] at ok
  exact ok.1.1.1
theorem not_red (a : Program) (o s f n : Nat) (h : a.parity = 0) (red : n % 2 = 1) :
    origin a o s f n true = false := by simp [origin,h,red]
theorem not_used (a : Program) (o s f n : Nat) : origin a o s f n false = false := by simp [origin]

def kind (a : Program) := Conversions.code a.face
def available (a : Program) (owner target : Nat) (placed : List Nat) :=
  owner != target && !placed.contains (kind a)
theorem no_self (a : Program) (owner : Nat) (placed : List Nat) :
    available a owner owner placed = false := by simp [available]
theorem no_duplicate (a : Program) (owner target : Nat) (placed : List Nat) :
    available a owner target (kind a :: placed) = false := by simp [available]

def ticketMark (a : Program) (owner card : Nat) :=
  "reuse/" ++ toString a.id ++ "/" ++ toString owner ++ "/" ++ toString card
def issuedMark (a : Program) (seq : Nat) := "discarded/" ++ toString a.id ++ "/" ++ toString seq
def startMark (a : Program) (owner : Nat) := "clear/" ++ toString a.id ++ "/" ++ toString owner
def finishMark (a : Program) (owner : Nat) := "cleared/" ++ toString a.id ++ "/" ++ toString owner

def hold (pending : List ReuseTicket) (t : ReuseTicket) := pending ++ [t]
def removeCard (pending : List ReuseTicket) (id : Nat) := pending.filter (·.card != id)
theorem appended (pending : List ReuseTicket) (t : ReuseTicket) :
    (hold pending t).getLast? = some t := by simp [hold]
theorem expires (pending : List ReuseTicket) (t : ReuseTicket) :
    t ∉ removeCard pending t.card := by simp [removeCard]
theorem preserves (pending : List ReuseTicket) (t : ReuseTicket) (id : Nat) (h : t.card ≠ id) :
    t ∈ removeCard pending id ↔ t ∈ pending := by simp [removeCard,h]

def routes (owner id : Nat) : List Routing.Move := [⟨id,1,3+4*owner,false⟩,⟨id,3+4*owner,2,false⟩]
theorem no_gain (owner id : Nat) : (routes owner id).map Routing.Move.id = [id,id] ∧
    (routes owner id).map Routing.Move.dst = [3+4*owner,2] := by simp [routes]
def aimed (r : DelayAim) (m : Routing.Move) :=
  m.id != r.card || m.src != 2 || Routing.kind m.dst != 5 || m.dst == 5+4*r.target
theorem exact_target (r : DelayAim) (m : Routing.Move) (h : aimed r m)
    (id : m.id = r.card) (src : m.src = 2) (dst : Routing.kind m.dst = 5) :
    m.dst = 5+4*r.target := by simpa [aimed,id,src,dst] using h

def opening (a : Program) (owner target : Nat) (flags : List String) (phase : Nat) (skipped : Bool) :=
  phase == 1 && !skipped && owner != target && !flags.contains (startMark a owner)
theorem skipped (a : Program) (i t p : Nat) (flags : List String) :
    opening a i t flags p true = false := by simp [opening]
theorem once (a : Program) (i t : Nat) (flags : List String) :
    opening a i t (startMark a i :: flags) 1 false = false := by simp [opening]
def inReach (distance reach : Int) := decide (distance ≤ reach)
theorem too_far (d r : Int) (h : r < d) : inReach d r = false := by simp [inReach,h]
def cleared (target id : Nat) : Routing.Move := ⟨id,5+4*target,1,false⟩
theorem from_delay (target id : Nat) : (cleared target id).src = 5+4*target ∧
    (cleared target id).dst = 1 := by simp [cleared]

def credit (owner : Nat) (hits : List TurnHit) :=
  ((hits.filter (·.source == some owner)).map TurnHit.amount).sum
theorem credit_split (owner : Nat) (l r : List TurnHit) : credit owner (l++r) = credit owner l + credit owner r :=
  by
    induction l with
    | nil => simp [credit]
    | cons x xs ih =>
      by_cases h : x.source = some owner
      · simp [credit,h,Nat.add_assoc] at ih ⊢
        exact ih
      · simpa [credit,h] using ih
def reward (a : Program) (damage : Nat) := if damage = 0 then a.amount else 0
theorem miss_only (a : Program) (d : Nat) (h : 0 < a.amount) : reward a d = a.amount ↔ d = 0 := by
  unfold reward
  split <;> omega
theorem no_reward (a : Program) (d : Nat) : reward a (d+1) = 0 := by simp [reward]

end OpenSha.Delay
