import OpenSha.Injury
import OpenSha.Routing

/-! A decision can pay at most one 忍. The charge precedes any fresh
damage in that command. Only completed hits count towards new marks.
A kill, in contrast, must be attributable while its hit is still pending. -/
namespace OpenSha.Endurance

structure State where
  owner : Nat
  marks : Nat
  slain : Option Nat
  exchange : Bool
  finalBlow : Bool
  offer : String
  used : String
  queued : Bool
  extra : Bool
  waiting : Nat
  started : Nat
  deriving Lean.FromJson

structure Context where
  actor : Nat
  active : Nat
  starts : List Nat
  sameTurn : Bool
  finished : Bool
  ready : Bool
  delegated : Bool
  lost : Bool
  resent : Bool
  awake : Bool
  awakening : Bool
  changes : List Health.Delta
  moves : List Routing.Move
  pending : List Injury.Hit
  settled : List Injury.Hit
  deaths : List Nat

def initial (a : State) :=
  a.marks == 0 && a.slain.isNone && !a.exchange && !a.finalBlow && a.offer == "" &&
    a.used == "" && !a.queued && !a.extra && a.waiting == 0 && a.started == 0

def hand (i : Nat) := 3 + 4*i

def physical (c : Context) (a b : State) :=
  let h := hand a.owner
  (a.offer != "弃牌" || (c.actor == a.owner && c.active == a.owner &&
    c.moves.head?.any (fun m => m.src == h && m.dst == 1))) &&
  (b.used != "制衡" || c.moves.any (fun m => (m.src == h || m.src == h+1) && m.dst == 1)) &&
  (b.used != "鬼才" || (c.moves.any (fun m => m.src == 2 && m.dst == 1) &&
    c.moves.any (fun m => (m.src == h || m.src == h+1 || m.src == h+3) && m.dst == 2)))

def fee (b : State) := if b.used == "" || b.used == "连破" then 0 else 1
def prior (a : State) := a.marks + (if a.offer == "弃牌" then 1 else 0)
def earned (c : Context) (a : State) :=
  ((c.settled.filter (·.target == a.owner)).map Injury.Hit.amount).sum
def balance (c : Context) (a b : State) :=
  if c.lost then b.marks == 0
  else (c.resent || prior a + earned c a == b.marks + fee b) &&
    prior a ≤ b.marks + fee b && b.marks + fee b ≤ prior a + earned c a

def unlock (c : Context) (a : State) :=
  !c.awakening || (4 ≤ prior a + earned c a && c.starts.contains a.owner &&
    c.changes.countP (fun d => d.kind == 3 && d.amount == 1) == 1)

def charge (c : Context) (a b : State) :=
  if fee b == 0 then true
  else c.actor == a.owner && c.ready && c.awake && 0 < a.marks && b.used == a.offer &&
    match b.used with
    | "制衡" => c.active == a.owner && !a.exchange
    | "完杀" => c.active == a.owner && !a.finalBlow
    | "鬼才" | "放逐" | "集智" => true
    | _ => false

def limits (c : Context) (a b : State) :=
  b.exchange == (c.sameTurn && (a.exchange || b.used == "制衡")) &&
    b.finalBlow == (c.sameTurn && !c.lost && !c.finished && (a.finalBlow || b.used == "完杀"))

def kill (c : Context) (a b : State) :=
  if c.lost then b.slain.isNone
  else if c.sameTurn && a.slain.isSome then b.slain == a.slain
  else b.slain.all fun i => i != a.owner && c.deaths.contains i &&
    c.pending.any fun h => h.source == some a.owner && h.target == i

def pursuit (c : Context) (a b : State) :=
  if b.used == "连破" then
    c.ready && c.actor == a.owner && a.offer == "连破" && a.slain.isSome &&
      !c.sameTurn && b.queued && b.extra && c.starts.head? == some a.owner
  else !b.queued || (c.delegated && c.actor == c.active && c.actor != a.owner &&
    c.moves.any (fun m => m.src == hand c.actor && m.dst == 1))

def queue (c : Context) (a b : State) :=
  let available := a.waiting + b.queued.toNat
  b.started ≤ available && b.started ≤ c.starts.count a.owner &&
    b.waiting == (if c.finished then 0 else available - b.started) &&
    (!b.extra || (0 < b.started && c.starts.head? == some a.owner))

def transition (c : Context) (a b : State) :=
  a.owner == b.owner && physical c a b && balance c a b && unlock c a &&
    charge c a b && limits c a b && kill c a b && pursuit c a b && queue c a b

theorem no_mint {c : Context} {a b : State} (h : balance c a b) (live : c.lost = false) :
    b.marks + fee b ≤ prior a + earned c a := by
  simp only [balance,live,Bool.false_eq_true,if_false,Bool.and_eq_true,decide_eq_true_eq] at h
  exact h.2

theorem exact_balance {c : Context} {a b : State} (h : balance c a b)
    (live : c.lost = false) (clear : c.resent = false) :
    prior a + earned c a = b.marks + fee b := by
  simp [balance,live,clear] at h
  exact h.1.1

theorem threshold {c : Context} {a : State} (h : unlock c a) (fresh : c.awakening) :
    4 ≤ prior a + earned c a ∧ a.owner ∈ c.starts ∧
    c.changes.countP (fun d => d.kind == 3 && d.amount == 1) = 1 := by
  simpa [unlock,fresh,and_assoc] using h

theorem paid {c : Context} {a b : State} (h : charge c a b) (debit : fee b ≠ 0) :
    c.actor = a.owner ∧ c.ready ∧ c.awake ∧ 0 < a.marks ∧ b.used = a.offer := by
  simp only [charge,beq_iff_eq,debit,if_false,Bool.and_eq_true,decide_eq_true_eq] at h
  exact ⟨h.1.1.1.1.1,h.1.1.1.1.2,h.1.1.1.2,h.1.1.2,h.1.2⟩

theorem expires {c : Context} {a b : State} (h : limits c a b) (next : c.sameTurn = false) :
    b.exchange = false ∧ b.finalBlow = false := by simpa [limits,next] using h

theorem credited {c : Context} {a b : State} {i : Nat} (h : kill c a b)
    (old : a.slain = none) (new : b.slain = some i) :
    i ≠ a.owner ∧ i ∈ c.deaths ∧ ∃ hit ∈ c.pending, hit.source = some a.owner ∧ hit.target = i := by
  cases lost : c.lost
  · simpa [kill,old,new,lost,List.any_eq_true,and_assoc] using h
  · simp [kill,lost,new] at h

theorem extra_credit {c : Context} {a b : State} (h : queue c a b) :
    b.started ≤ a.waiting + b.queued.toNat ∧
    b.waiting = (if c.finished then 0 else a.waiting + b.queued.toNat - b.started) := by
  simp only [queue,Bool.and_eq_true,decide_eq_true_eq,beq_iff_eq] at h
  exact ⟨h.1.1.1,h.1.2⟩

theorem extra_turn {c : Context} {a b : State} (h : pursuit c a b) (yes : b.used = "连破") :
    c.actor = a.owner ∧ a.slain.isSome ∧ c.sameTurn = false ∧
    b.queued ∧ b.extra ∧ c.starts.head? = some a.owner := by
  simp [pursuit,yes] at h
  exact ⟨h.1.1.1.1.1.1.2,h.1.1.1.1.2,h.1.1.1.2,h.1.1.2,h.1.2,h.2⟩

end OpenSha.Endurance
