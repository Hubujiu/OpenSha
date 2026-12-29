import OpenSha.Intent
import OpenSha.PhysicalCost

namespace OpenSha.Gift

def isPhase (w : GiftChoice) := ["reveal","obtain","exact"].contains w.stage
def phaseChoice (s : Frame) := s.pilot.giftChoice?.filter isPhase

def plan (s : Frame) : Option Plan := do
  let p ← s.people[s.owner]?
  byPhase p.general (if s.phase == 3 then "play" else if s.phase == 4 then "discard" else "")

def canGain (s : Frame) (i : Nat) (id : Option Nat) :=
  if s.book.any (·.point == "@canGain") then
    let name := (id.map Deck.face).getD ""
    let e := Ruleset.Signal.mk "@canGain" s.owner (some i) name (Intent.family name) 1 none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,1⟩ 1 = 1)
  else true

def materials (s : Frame) (i : Nat) : List Nat :=
  match s.people[i]? with
  | none => []
  | some p => (p.hand ++ p.equipment).filter fun n => Intent.gateFor s i "@canGift" (Deck.face n)

def choices (s : Frame) (w : GiftChoice) : Option (List (List Nat)) := do
  let a ← plan s
  let p ← s.people[s.owner]?
  guard (a.id == w.id && s.prompt == 2 && p.life == 0 && !s.pilot.silenced.contains s.owner &&
    Intent.has s s.owner p a.key && p.hand.length >= a.minimum)
  if w.stage == "exact" then
    let t ← s.people[w.other]?
    let giver := if a.fromOwner then s.owner else w.other
    let pool := materials s giver
    guard (t.life == 0 && s.owner != w.other && giver == s.actor &&
      w.shown == (if a.fromOwner then [] else p.hand) &&
      w.paid.length < count a.count p.hp.toNat pool.length &&
      decide w.paid.Nodup && w.paid.all pool.contains)
    return (pool.filter fun id => !w.paid.contains id).map fun n => [n]
  guard (w.stage == a.first && s.owner == s.actor && w.other == 0 && w.paid.isEmpty && w.shown.isEmpty)
  let rows := s.people.zipIdx.flatMap fun (t,i) =>
    if i == s.owner || t.life != 0 || (t.hand ++ t.equipment).isEmpty ||
        !a.fromOwner && count a.count p.hp.toNat (materials s i).length == 0 then []
    else if w.stage == "reveal" then [[i]]
    else ((visible t.hand t.equipment).filter (canGain s i)).map fun id =>
      [i,(id.map (·+1)).getD 0]
  guard (!rows.isEmpty)
  return rows ++ [[]]

def valid (s : Frame) (w : GiftChoice) :=
  w.menu.length == s.count && choices s w == some w.menu

theorem exact_menu {s w} (h : valid s w) :
    w.menu.length = s.count ∧ choices s w = some w.menu := by simpa [valid] using h

def start (s t : Frame) (w : GiftChoice) (other : Nat) (paid : List Nat) :=
  t.turn == s.turn && t.owner == s.owner && t.phase == s.phase &&
    t.pilot.giftChoice?.any fun v =>
      v.id == w.id && v.stage == "exact" && v.other == other && v.paid == paid

def payment (p : Person) (giver target id : Nat) : List Routing.Move :=
  PhysicalCost.deliver p giver target id

/-- Reserve the historical two labels for the request and its payer.
    The registered program and authenticated choice determine the stage. -/
def phaseTag (s : Frame) : String := Id.run do
  let some w := s.pilot.giftChoice? | return ""
  let some a := plan s | return ""
  if a.phase != "discard" || a.id != w.id then return ""
  return if w.stage == a.first then "discardRequest" else if w.stage == "exact" then "discardPayment" else ""

def phaseEvidence (s : Frame) :=
  let tag := phaseTag s
  if tag.isEmpty then !["discardRequest","discardPayment"].contains s.pilot.tag else s.pilot.tag == tag

def requesting (s : Frame) := phaseTag s == "discardRequest" && phaseEvidence s
def paying (s : Frame) := phaseTag s == "discardPayment" && phaseEvidence s

/-- Requests entering compulsory discard transfer cards to the turn owner.
    The same body may have a fixed or health-bounded payment. -/
theorem discard_programs :
    (book.filter (fun a => a.trigger == "phase" && a.phase == "discard")).all
      (fun a => a.first == "reveal" && !a.fromOwner) := by decide

def offersAtDiscard (s : Frame) : List (Nat × Nat) := Id.run do
  let some p := s.people[s.owner]? | return []
  let some a := byPhase p.general "discard" | return []
  if p.hp <= 0 || a.first != "reveal" || a.fromOwner then return []
  let atStart := {s with actor := s.owner, prompt := 2, phase := 4}
  let some rows := choices atStart ⟨a.id,a.first,0,[],[],[]⟩ | return []
  return rows.filterMap fun row => row.head?.map fun i =>
    (i,count a.count p.hp.toNat (materials atStart i).length)

def maxCharge (xs : List (Nat × Nat)) := xs.foldl (fun n p => max p.2 n) 0

/-- Reserve the seat choice, the ordered payment, one authenticated
    loss decision and at most one extra discard per received card. -/
def entryBound (n : Nat) := 2 + n + n
def paymentBound (n paid : Nat) := 1 + n + (n-paid)

theorem entry_decreases {n m : Nat} (le : n ≤ m) :
    paymentBound n 0 < entryBound m ∨ n = 0 := by
  unfold paymentBound entryBound; omega

theorem prefix_decreases {n paid : Nat} (more : paid+1 < n) :
    paymentBound n (paid+1) < paymentBound n paid := by
  unfold paymentBound; omega

theorem interrupted_bounded {n : Nat} (pos : 0 < n) :
    n+1 < paymentBound n (n-1) := by unfold paymentBound; omega

theorem received_bounded {n : Nat} (pos : 0 < n) :
    n < paymentBound n (n-1) := Nat.lt_trans (Nat.lt_succ_self n) (interrupted_bounded pos)

def reserved (s : Frame) := entryBound (maxCharge (offersAtDiscard s))

def extra (s : Frame) :=
  let w := s.pilot.giftChoice?
  let n := ((offersAtDiscard s).lookup s.actor).getD 0
  if requesting s then reserved s else if paying s then paymentBound n ((w.map (·.paid.length)).getD 0) else 1

theorem extra_positive (s : Frame) : 0 < extra s := by
  simp only [extra,reserved,entryBound,paymentBound]
  repeat' first | split | omega

end OpenSha.Gift
