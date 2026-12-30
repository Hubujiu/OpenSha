import OpenSha.Intent

namespace OpenSha.Transfer

def hand (i : Nat) := 3+4*i

def giftPool (s : Frame) (i : Nat) :=
  match s.people[i]? with
  | none => []
  | some p =>
    let only := (lookup p.general "targeted").any fun (a : Plan) => a.branches.head?.any fun (b : Branch) => b.handOnly
    let cards := if only then p.hand else p.hand ++ p.equipment
    cards.filter fun id => Intent.gateFor s i "@canGift" (Deck.face id)

def recipients (s : Frame) (defender : Nat) :=
  (List.range s.people.length).filter fun i => i != defender && s.people[i]?.any (·.life == 0)

def followCard (s : Frame) (w : TransferTicket) (p q : Person) (id : Nat) :=
  let name := Deck.face id
  mayFollow (q.life == 0) (w.owner != w.target) (p.hand.contains id && Targeting.tag name == 1)
    (Intent.gate s "@canUse" name && Intent.gate s "@canRespond" name)
    (Intent.distance s w.owner w.target p q [id]) (Intent.reach s w.owner p [id])

def valid (s : Frame) (w : TransferTicket) : Bool := Id.run do
  let some p := s.people[w.owner]? | return false
  let some q := s.people[w.target]? | return false
  let replying := w.stage == "reply" || w.stage == "follow"
  let some a := lookup p.general (if replying then "lastReply" else "targeted") | return false
  let some b := a.branches.head? | return false
  if !(q.life == 0 && s.prompt == 2 && a.id == w.id && (w.stage == "offer") == w.source.isSome &&
      s.actor == (if w.stage == "equip" then w.target else w.owner)) then return false
  if w.stage != "offer" && !(w.stage == "reply" && s.ruleEdition == 1) && (w.claim?.isSome || w.materials?.isSome) then return false
  if replying then
    if !(w.owner == s.owner && s.phase == 3 && p.life == 0 && w.owner != w.target &&
        !w.menu.isEmpty && s.count == w.menu.length+1 && decide w.menu.Nodup) then return false
    if w.stage == "reply" then
      let some id := w.card | return false
      let paid := w.materials?.getD [id]
      return w.claim?.getD (Deck.face id) == a.reply &&
        (w.materials?.isNone || w.claim?.isSome && paid.length > 1) && paid.head? == some id &&
        decide paid.Nodup && paid.all s.resolving.contains && w.menu == recipients s w.target
    return b.follow && w.card.isNone && s.followUps == List.range w.menu.length &&
      w.menu.all (followCard s w p q)
  if w.stage == "offer" then
    let some src := w.source | return false
    let some card := w.card | return false
    let costs := w.materials?.getD [card]
    if Targeting.tag (w.claim?.getD (Deck.face card)) != 1 || (w.claim?.isNone && costs != [card]) ||
        !(decide costs.Nodup && costs.all s.resolving.contains) then return false
    let d := if w.owner == w.target then 0 else (Intent.distance s w.owner w.target p q []).toNat
    return p.life == 0 && s.count == 2 && w.menu.isEmpty && src < s.people.length &&
      w.card.any (· < 162) && within w.owner src w.target d a.distance
  if w.owner == w.target then return false
  if w.stage == "give" then
    return w.card.isNone && p.life == 0 && s.count == w.menu.length && !w.menu.isEmpty &&
      w.menu == giftPool s w.owner
  return w.stage == "equip" && b.reveal && b.equip && s.count == 2 && w.menu.isEmpty &&
    w.card.any (fun id => q.hand.contains id && Deck.gear id != "")

def moved (t : Frame) (id src dst : Nat) := t.transfers.contains ⟨id,src,dst,false⟩

def paidReply (s t : Frame) (c : Command) (v : TransferTicket) : Bool :=
  s.demand == 1 && c.kind == 6 && v.target == s.actor && (s.ruleEdition != 1 || s.aidedTarget == s.actor) &&
    c.name == v.claim?.getD "" && c.costs == v.materials?.getD v.card.toList &&
    c.costs.all (fun id => moved t id (hand s.actor) 2 || s.ruleEdition == 1 &&
      (moved t id (hand s.actor+1) 2 || moved t id (hand s.actor+3) 2))

theorem paid_response_origin {s t c v} (ok : paidReply s t c v) {id : Nat} (paid : id ∈ c.costs) :
    moved t id (hand s.actor) 2 ∨ s.ruleEdition = 1 ∧
      (moved t id (hand s.actor+1) 2 ∨ moved t id (hand s.actor+3) 2) := by
  simp [paidReply] at ok
  exact ok.2 id paid

def opening (s t : Frame) (c : Command) (v : TransferTicket) : Bool :=
  valid t v &&
    match v.stage with
    | "give" => s.pilot.transfer?.any fun w =>
      w.stage == "offer" && c.choice == 0 && v.id == w.id && v.owner == w.owner && v.target == w.target
    | "equip" => s.pilot.transfer?.any fun w =>
      w.stage == "give" && v.id == w.id && v.owner == w.owner && v.target == w.target &&
      v.card == w.menu[c.choice]?
    | "reply" => paidReply s t c v
    | "follow" => s.pilot.transfer?.any fun w =>
      w.stage == "reply" && v.id == w.id && v.owner == w.owner && w.menu[c.choice]? == some v.target
    | "offer" => true
    | _ => false

theorem gift_authority {s t c v} (stage : v.stage = "give") (ok : opening s t c v) :
    c.choice = 0 ∧ s.pilot.transfer?.isSome := by
  cases h : s.pilot.transfer? <;> simp [opening,stage,h,Option.any] at ok ⊢
  exact ok.2.1.1.1.2

/-- Physical draws at the head of this entry, skipping recycling. -/
def drawPrefix (t : Frame) (i : Nat) :=
  let payments := t.transfers.filter fun m => !(m.src == 1 && m.dst == 0)
  (payments.takeWhile fun m => m.src == 0 && m.dst == hand i && !m.bottom).length

/-- The independently checked award interval can begin immediately after
    declining the offer when the attack kills a rebel. -/
def chargePrefix (t : Frame) (i : Nat) :=
  let payments := match t.deaths.find? (fun d => d.stop > d.start) with
    | some row => t.transfers.take row.start
    | none => t.transfers
  drawPrefix {t with transfers := payments} i

theorem award_not_payment {t i r} (row : t.deaths.find? (fun d => d.stop > d.start) = some r)
    (first : r.start = 0) : chargePrefix t i = 0 := by
  simp [chargePrefix,row,first,drawPrefix]

/-- A material-free use can run through another turn without another
    transfer. An additional draw requires an actual draw phase. If a
    modifier is installed, its pre-draw view still sees the charge. -/
def ordinary (s t : Frame) (i due : Nat) : Bool :=
  let stock := s.draw.length + s.discard.length - due
  let expected := fun n => chargePrefix t i == due + min n stock
  if !s.book.any (·.point == "@drawCount") then expected 2 else
  t.journal.any fun
    | .query v e lo hi value =>
      e.point == "@drawCount" && e.actor == i && e.amount == 2 && e.target.isNone &&
      v.anchor == i && v.turn == t.turn && v.stock == stock &&
      (s.people[i]?.any fun p => v.people[i]?.any (·.hand == p.hand.length + due)) &&
      lo == 0 && hi == 162 && expected value.toNat
    | _ => false

def advanced (s t : Frame) (i : Nat) : Bool :=
  s.turn < t.turn || s.turn == t.turn && s.owner == i && s.phase < 2

def charged (s t : Frame) (i due : Nat) : Bool :=
  chargePrefix t i == due || (due < chargePrefix t i && advanced s t i && t.owner == i &&
    3 ≤ t.phase && t.ticks.any (fun e => e.kind == 2 && e.value == 2) && ordinary s t i due)

theorem surplus_requires_draw {s t i due} (ok : charged s t i due)
    (different : chargePrefix t i ≠ due) :
    advanced s t i ∧ t.owner = i ∧ 3 ≤ t.phase ∧ ordinary s t i due := by
  simp [charged, different] at ok
  exact ⟨ok.1.1.1.1.2,ok.1.1.1.2,ok.1.1.2,ok.2⟩

def closing (s t : Frame) (c : Command) (w : TransferTicket) : Bool := Id.run do
  if !(valid s w && c.kind == 0 && c.choice < s.count) then return false
  let some p := s.people[w.owner]? | return false
  let n := c.choice
  match w.stage with
  | "offer" =>
    let giving := t.pilot.transfer?.any (·.stage == "give")
    if n == 1 then return !giving && charged s t w.owner 0
    let some a := lookup p.general "targeted" | return false
    let some b := a.branches.head? | return false
    return charged s t w.owner (min b.draws (s.draw.length+s.discard.length)) &&
      (giving || w.owner == w.target || (giftPool t w.owner).isEmpty)
  | "give" =>
    let some id := w.menu[n]? | return false
    return moved t id (hand w.owner + (!p.hand.contains id).toNat) (hand w.target)
  | "equip" =>
    return w.card.any fun id => moved t id (hand w.target) 2 == (n == 0)
  | "reply" =>
    let dst := (w.menu[n]?.map hand).getD 1
    return (w.materials?.getD w.card.toList).all (fun id => moved t id 2 dst)
  | "follow" =>
    let paid := fun id => moved t id (hand w.owner) 2 && t.modes.contains 3
    if n == w.menu.length then return !w.menu.any paid
    return w.menu[n]?.any paid
  | _ => return false

def responded (s : Frame) (c : Command) :=
  s.ruleEdition == 1 && s.demand == 1 && c.kind == 6 &&
    s.pilot.aims.contains s.aidedTarget && !s.pilot.slash.isEmpty

def unanswered (s t : Frame) :=
  t.pilot.tag == "loyalty" && s.pilot.slash == t.pilot.slash && t.pilot.dodges.isEmpty

def accepts (s t : Frame) (c : Command) :=
  t.pilot.transfer?.all (opening s t c) && (s.pilot.transfer?.all (closing s t c) &&
    !(responded s c && unanswered s t))

theorem defence_excludes_unanswered {s t c} (defence : responded s c) (noReply : unanswered s t) :
    accepts s t c = false := by simp [accepts,defence,noReply]

theorem accepted_opening {s t c v} (h : accepts s t c) (n : t.pilot.transfer? = some v) :
    valid t v := by
  simp [accepts,n] at h
  exact (Bool.and_eq_true _ _ |>.mp h.1).1

end OpenSha.Transfer
