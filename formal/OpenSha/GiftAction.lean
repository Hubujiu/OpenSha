import OpenSha.GiftPhase
import OpenSha.PhysicalCost
import OpenSha.Kernel

namespace OpenSha.Gift.Active

def ticket (s : Frame) := s.pilot.giftChoice?.filter fun w => !isPhase w

def label (stage : String) :=
  if stage == "view" then "inspectTarget" else if stage == "gift" then "batchGift"
  else if stage == "refill" then "optionalRefill" else ""

def optional (xs : List Nat) := (xs.map fun i => [i]) ++ [[]]

def rank (i : Nat) := (Deck.card i).rank

def absent (pool shown : List Nat) :=
  let blocked := (shown.map Deck.face).map normalized
  pool.filter (fun i => !blocked.contains (normalized (Deck.face i)))

theorem original_hand {pool shown i} (h : i ∈ absent pool shown) :
    i ∈ pool ∧ normalized (Deck.face i) ∉ (shown.map Deck.face).map normalized := by
  simpa [absent] using h

/-- The public price is complete exactly at the sum (or one printed
    attack). A partial price admits only extendible physical prefixes. -/
def priced (a : Plan) (pool paid recipients : List Nat) : Option GiftChoice :=
  let sum := a.payment == "rankSum"
  let total := if sum then a.goal else 1
  let cost := if sum then (paid.map rank).sum else paid.length
  if cost == total then some ⟨a.id,"target",0,paid,[],optional recipients⟩
  else if cost > total then none else
  let rest := pool.filter fun i => !paid.contains i
  let openPrice := rest.filter fun i => !sum || usable (total-cost) (rank i) ((rest.erase i).map rank)
  if openPrice.isEmpty then none else some ⟨a.id,"cards",0,paid,[],optional openPrice⟩

theorem recipient_paid {a pool paid seats w} (h : priced a pool paid seats = some w)
    (done : w.stage = "target") :
    (if a.payment == "rankSum" then (paid.map rank).sum else paid.length) =
    (if a.payment == "rankSum" then a.goal else 1) := by
  by_cases sum : (a.payment == "rankSum") = true <;>
    simp only [priced,sum,Bool.false_eq_true,if_true,if_false] at h ⊢
  all_goals
    split at h
    · rename_i eq
      exact beq_iff_eq.mp eq
    split at h
    · contradiction
    split at h
    · contradiction
    cases h
    simp at done

def build (s : Frame) (a : Plan) (stage : String) (other : Nat) (paid : List Nat) : Option GiftChoice := do
  let p ← s.people[s.owner]?
  guard (p.general == a.version && p.life == 0 && s.owner == s.actor && s.phase == 3 && s.prompt == 2 &&
    Intent.has s s.actor p a.key && decide paid.Nodup)
  let pool := Intent.giftCards s p a
  if stage == "gift" || stage == "refill" then
    let t ← s.people[other]?
    guard (a.payment == "absentNames" && t.life == 0 && other != s.owner &&
      s.flags.contains (paymentFlag a other))
    if stage == "refill" then
      guard (!paid.isEmpty && paid.all t.hand.contains)
      return ⟨a.id,stage,other,paid,[],[[1],[]]⟩
    let eligible := absent pool t.hand
    guard (paid.all eligible.contains)
    let left := eligible.filter fun i => !paid.contains i
    return ⟨a.id,stage,other,paid,t.hand,optional (if paid.isEmpty then left else left ++ [Deck.size])⟩
  let recipients := Intent.giftTargets s a
  guard (other == 0 && !recipients.isEmpty && paid.all pool.contains)
  if a.payment == "absentNames" then
    guard (stage == "view" && paid.isEmpty)
    return ⟨a.id,stage,0,[],[],optional recipients⟩
  guard (stage == "cards" || stage == "target")
  priced a pool paid recipients

def bound (s : Frame) :=
  match ticket s with
  | some w => s.pilot.tag == label w.stage && s.count == w.menu.length
  | none => !["inspectTarget","batchGift","optionalRefill"].contains s.pilot.tag

def unchanged (s t : Frame) :=
  t.transfers.isEmpty && t.people == s.people.map (fun p => {p with changes := [], edits := []})

def delivered (s t : Frame) (a : Plan) (p : Person) (paid : List Nat) (target : Nat) : Bool := Id.run do
  let some before := s.people[target]? | return false
  let some after := t.people[target]? | return false
  let moves := paid.flatMap (payment p s.owner target)
  let gifts := t.transfers.filter fun m => m.dst == 3+4*target &&
    (m.src == 3+4*s.owner || m.src == 4+4*s.owner)
  let hp := if a.reward == "heal" then min (before.hp+a.amount) before.cap else before.hp
  return !moves.isEmpty && t.transfers.take moves.length == moves &&
    (!a.batch || t.transfers.length == moves.length) && gifts.map Routing.Move.id == paid && after.hp == hp

def drawCount (s : Frame) (p : Person) (paid : List Nat) (yes : Bool) :=
  if yes then min (refill (paid.map Deck.face) p.hand.length) (s.draw.length+s.discard.length) else 0

theorem draw_supply (s : Frame) (p : Person) (paid : List Nat) (yes : Bool) :
    drawCount s p paid yes ≤ s.draw.length+s.discard.length := by
  unfold drawCount
  split <;> omega

structure Outcome where
  menu : Option GiftChoice := none
  refill : Option Bool := none
  deriving DecidableEq

def opens (t : Frame) (a : Plan) (stage : String) (other := 0) (paid : List Nat := []) :
    Option Outcome := do
  return {menu := some (← build t a stage other paid)}

/-- Derive the next receipt using only the previous authorization, the
    submitted index, and independently checked frame contents. This is
    also used by the decoder for producers without action menus. -/
def expected (s t : Frame) (c : Command) : Option Outcome := do
  let launch := if c.kind == 1 then action c.name else none
  let old := ticket s
  if launch.isNone && old.isNone then
    guard ((t.flags.filter tracked) == (if s.turn == t.turn then s.flags.filter tracked else []))
    return {}
  let p ← s.people[s.owner]?
  let a ← byTrigger p.general "activate"
  guard (s.owner == c.actor && s.owner == s.actor && s.owner == t.owner && s.turn == t.turn &&
    t.phase == 3 && t.actor == s.owner)
  let same := t.flags == s.flags
  let keep := same && unchanged s t
  if launch.isSome then
    guard (launch == some a && old.isNone && s.prompt == 3 && Intent.giftReady s p a && keep)
    return ← opens t a (if a.payment == "absentNames" then "view" else "cards")
  let w ← old
  guard (c.kind == 0 && build s a w.stage w.other w.paid == some w)
  let row ← w.menu[c.choice]?
  let close := t.prompt == 3 && t.pilot.tag == ""
  if w.stage == "refill" then
    let yes := c.choice == 0
    let n := drawCount s p w.paid yes
    let shuffle := if n > s.draw.length then s.discard.length else 0
    guard (close && same && t.transfers.length == n+shuffle &&
       PhysicalCost.draws t (List.replicate n s.owner))
    return {refill := some yes}
  if row.isEmpty then
    guard (keep && close)
    return {}
  let i ← row.head?
  let charged := t.flags == s.flags ++ [paymentFlag a i]
  if w.stage == "view" then
    guard (charged && unchanged s t)
    return ← opens t a "gift" i
  if w.stage == "target" then
    guard (close && charged && delivered s t a p w.paid i)
    return {}
  if w.stage == "gift" && i == Deck.size then
    guard (same && delivered s t a p w.paid w.other)
    return ← opens t a "refill" w.other w.paid
  guard keep
  opens t a w.stage w.other (w.paid ++ [i])

def receipt (t : Frame) : Outcome := ⟨ticket t,t.pilot.giftRefill?⟩
def accepts (s t : Frame) (c : Command) :=
  bound s && bound t && expected s t c == some (receipt t)

theorem authenticated {s t c} (h : accepts s t c) :
    bound s ∧ bound t ∧ expected s t c = some (receipt t) := by
  simpa [accepts,and_assoc] using h

theorem unique_receipt {s t c r} (h : accepts s t c) (e : expected s t c = some r) :
    receipt t = r := by
  exact Option.some.inj ((authenticated h).2.2.symm.trans e)

/-- Preserve the price check at EOF. A simple payment has to finish or
    be cancelled, unlike a saved inspection prompt. -/
def completePrice (s : Frame) :=
  !(ticket s).any (fun w => w.stage == "cards" || w.stage == "target")

def check (s : Frame) : List Entry → Bool
  | [] => completePrice s
  | e :: es => accepts s e.next e.action && check e.next es

end OpenSha.Gift.Active
