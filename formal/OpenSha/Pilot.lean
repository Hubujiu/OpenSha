import OpenSha.GiftAction
import OpenSha.PaymentReplay
import OpenSha.StrikeReplay
import OpenSha.StagedBook
import OpenSha.SetReplay
import OpenSha.ReserveReplay
import OpenSha.TransferReplay
import OpenSha.InterceptReplay
import OpenSha.ChallengeReplay
import OpenSha.ActionReplay
import OpenSha.Kernel

namespace OpenSha.PilotReplay
def duelPlan (s : Frame) := s.generals[s.owner]?.bind Staged.deferred
def installPlan (s : Frame) := s.generals[s.owner]?.bind Staged.equip
def extraPlan (s : Frame) := s.generals[s.owner]?.bind Staged.extend

def enabled (s : Frame) (a : Staged.Plan) :=
  s.people[s.owner]?.any fun p => p.life == 0 && p.general == a.version && Intent.has s s.owner p a.key

def available (s : Frame) (test : Person → Bool) :=
  (List.range s.people.length).filter fun i => (s.people[i]?.map fun p => p.life == 0 && test p).getD false

def privateStep (s t : Frame) :=
  t.turn == s.turn && t.owner == s.owner && t.transfers.isEmpty &&
    t.people == s.people.map (fun p => {p with changes := [], edits := []})

/-- Installation may be interrupted by a weapon triggered by the next
    equipment payment. The receipt is reconstructed, never supplied by the
    host. The held card has left the deck but is still processing. -/
structure EquipmentQueue where
  seat : Nat
  remaining : List String
  held : Option Nat := none
  deriving Repr, DecidableEq

def gearStart (s : Frame) (i : Nat) : EquipmentQueue :=
  let slots := ((installPlan s).map Staged.Plan.slots).getD []
  let used := (s.people[i]?.map Person.slots).getD []
  ⟨i, Staged.vacancies slots used [], none⟩

def availableSlots (slots : List String) (stock : List Nat) :=
  slots.dropWhile (fun slot => !stock.any (fun id => Deck.gear id == slot))

-- Search does not reorder skipped cards. A physical payment may immediately
-- draw the top card as a rank reward, changing the next available slot.
def gearSearch (s t : Frame) (queue : EquipmentQueue) : Option (List Nat × List String) := do
  let hand := 3+4*queue.seat
  let plan := SelectionSet.equipmentRankPlan s queue.seat
  let mut previous := s.atlasRank
  let mut stock := s.draw.reverse
  let mut slots := queue.remaining.drop queue.held.toList.length
  let mut found : List Nat := []
  let mut order := queue.remaining.take queue.held.toList.length
  for (m,n) in t.transfers.zipIdx do
    if m.src == 2 && m.dst == hand then
      slots := availableSlots slots stock
      guard (slots.head? == some (Deck.gear m.id) && stock.contains m.id &&
        t.transfers[n+1]? == some ⟨m.id,hand,2,false⟩)
      order := order ++ slots.take 1
      slots := slots.tail
      found := found ++ [m.id]
      stock := stock.erase m.id
      let rank := (Deck.card m.id).rank
      if let some a := plan then
        if (SelectionSet.relation a previous rank).2 then
          let mut next := t.transfers.drop (n+2)
          for _ in [:a.draws] do
            if stock.isEmpty then
              let refill := next.takeWhile (fun x => x.src == 1 && x.dst == 0)
              stock := (refill.map Routing.Move.id).reverse
              next := next.drop refill.length
            if stock.isEmpty then guard s.discard.isEmpty
            else
              let id ← stock.head?
              guard (next.head? == some ⟨id,0,hand,false⟩)
              stock := stock.tail
              next := next.tail
      previous := rank
  guard (t.draw.reverse == stock)
  return (found, order ++ availableSlots slots stock)

def gearStep (s t : Frame) (queue : EquipmentQueue) : Option (Option EquipmentQueue) := do
  let i := queue.seat
  let p ← s.people[i]?
  let q ← t.people[i]?
  let hand := 3+4*i
  let (found,order) ← gearSearch s t queue
  let paid := queue.held.toList ++ found
  let installed := (t.transfers.filter (fun x => x.dst == hand+1)).map Routing.Move.id
  let todo := order.drop installed.length
  guard (t.pilot.spent && s.turn == t.turn && s.owner == t.owner)
  guard (queue.held.all s.resolving.contains)
  guard (paid.map Deck.gear == order.take paid.length &&
    installed == paid.take installed.length && q.equipment == p.equipment ++ installed)
  match paid.drop installed.length with
  | [] => guard todo.isEmpty; return none
  | [id] =>
    guard (t.result == 0 && t.prompt != 3 && t.depth > 0 && t.resolving.contains id &&
      i != s.owner && !Deck.red id && q.equipment.any (fun k => Deck.face k == "银月枪"))
    -- A new suspension starts with the weapon owner's choice. The choice
    -- may itself open a response. In either case the same held card is owed.
    guard (queue.held == some id || (t.actor == i && t.prompt == 2 && t.count > 1))
    return some ⟨i,todo,some id⟩
  | _ => none

theorem held_slot_remains (q : EquipmentQueue) (paid installed : List Nat)
    (h : paid.map Deck.gear = q.remaining.take paid.length)
    (id : Nat) (suspended : paid = installed ++ [id]) :
    (q.remaining.drop installed.length).head? = some (Deck.gear id) := by
  subst paid
  have eq := congrArg (fun xs => (List.drop installed.length xs).head?) h
  simp [List.drop_take] at eq
  rw [show installed.length + 1 - installed.length = 1 by omega] at eq
  cases he : q.remaining.drop installed.length <;> simp [he] at eq ⊢ <;> exact eq.symm

def targets (s : Frame) := (available s (fun p => !p.hand.isEmpty)).filter (· != s.owner)
def vacancies (s : Frame) := available s fun p =>
  (installPlan s).any fun a => !(Staged.vacancies a.slots p.slots []).isEmpty
def gearWalk (s : Frame) (active : Option EquipmentQueue) : List Entry → Bool
  | [] => active.isNone || (s.result == 0 && s.prompt != 3 && s.depth > 0)
  | e :: es =>
    let selected := if s.pilot.tag == "muster" then
      (vacancies s)[e.action.choice]?.map (gearStart s) else none
    if selected.isSome && active.isSome then false else
      match active.orElse (fun _ => selected) with
      | none => gearWalk e.next none es
      | some q => match gearStep s e.next q with
        | none => false
        | some rest => gearWalk e.next rest es

def winner (s : Frame) (a b : Nat) :=
  (duelPlan s).any fun plan => Staged.wins plan (Deck.card a).rank (Deck.card b).rank

theorem tie (s : Frame) (a b : Nat) (plan : Staged.Plan)
    (h : duelPlan s = some plan)
    (eq : Staged.adjusted plan (Deck.card a).rank = (Deck.card b).rank) :
    winner s a b = false := by simp [winner,h,Staged.tie_blocks plan _ _ eq]

def answer (s t : Frame) (n : Nat) :=
  let id := s.pilot.shown - 1
  match s.people[s.actor]? with
  | none => false
  | some p =>
    match p.hand[n]? with
    | none => false
    | some other =>
      let paid := (t.transfers.filter fun (x : Routing.Move) => x.dst == 1 && Routing.kind x.src != 6).take 2
      s.pilot.shown > 0 && s.actor != s.owner && s.count == p.hand.length &&
        paid.map (fun (x : Routing.Move) => x.id) == [id,other] && t.pilot.shown == 0 &&
        (t.pilot.blocked == !winner s id other)

/-- A turn-scoped restriction survives every suspended closing window.
    Only the answer can create one, and the next turn clears it. -/
def carryBlock (s t : Frame) := Staged.scope s.pilot.blocked s.turn t.turn

theorem block_until_turn_change (s t : Frame) (h : s.pilot.blocked = true) :
    carryBlock s t = true ↔ t.turn = s.turn := by
  simp only [carryBlock,Staged.scope,h,Bool.true_and,beq_iff_eq]
  exact eq_comm

def commandStep (s : Frame) (e : Entry) :=
  let a := e.action
  let t := e.next
  let tag := s.pilot.tag
  let active := (duelPlan s).any (enabled s)
  let canInstall := (installPlan s).any (enabled s)
  let keep := t.pilot.spent == s.pilot.spent
  let block := t.pilot.blocked == carryBlock s t
  (tag == "answer" || block) &&
  if a.kind == 1 && (installPlan s).any (fun plan => a.name == plan.key && enabled s plan) then
    privateStep s t && keep && t.pilot.tag == "muster" && t.count == (vacancies s).length + 1
  else if tag == "muster" then
    canInstall && a.kind == 0 && !s.pilot.spent && s.actor == s.owner &&
    match (vacancies s)[a.choice]? with
    | none => privateStep s t && keep && t.prompt == 3
    | some i => (gearStep s t (gearStart s i)).isSome
  else if tag == "show" then
    active && a.kind == 0 && s.phase == 5 && s.actor == s.owner && keep &&
    match s.people[s.owner]? with
    | none => false
    | some p =>
      let xs := p.hand ++ p.equipment
      s.count == xs.length + 1 && t.pilot.shown == ((xs[a.choice]?).map (·+1)).getD 0
  else if tag == "duel" then
    active && a.kind == 0 && s.phase == 3 && s.actor == s.owner && keep &&
    s.pilot.shown > 0 && s.count == (targets s).length + 1 && privateStep s t &&
    match (targets s)[a.choice]? with
    | none => t.pilot.shown == 0 && t.prompt == 3
    | some i => t.actor == i && t.pilot.tag == "answer" && t.pilot.shown == s.pilot.shown
  else if tag == "answer" then active && a.kind == 0 && keep && answer s t a.choice
  else keep && (t.pilot.shown == 0 || s.pilot.shown == t.pilot.shown) &&
    t.pilot.tag != "answer" && t.pilot.tag != "muster"

def captures (s : Frame) := s.generals[s.owner]?.any Transfer.records
def hand (i : Nat) := 3+4*i
def routes (ids : List Nat) (src dst : Nat) : List Routing.Move :=
  ids.map fun i => ⟨i,src,dst,false⟩

-- One ticket per physical evade. Its processing materials identify the
-- particular slash even when a follow-up slash is nested above it.
abbrev Tickets := List (Nat × List Nat)
def liveUse (s t : Frame) (slash : List Nat) :=
  s.turn == t.turn && s.owner == t.owner && !slash.isEmpty &&
    slash.all fun i => s.resolving.contains i && t.resolving.contains i &&
      !t.transfers.any (·.id == i)

-- Processing can be interrupted between paying an evade and settling it.
-- The authenticated board records which stage the ticket is in. Its only
-- permitted movement after payment is the original settlement to discard.
def settlement (t : Frame) (id : Nat) (moves : List Routing.Move) :=
  (moves.isEmpty && t.resolving.contains id) ||
    (moves == [⟨id,2,1,false⟩] && t.discard.contains id)

def retain (s t : Frame) (r : Nat × List Nat) :=
  let moves := t.transfers.filter (·.id == r.1)
  liveUse s t r.2 &&
    if s.resolving.contains r.1 then settlement t r.1 moves
    else s.discard.contains r.1 && t.discard.contains r.1 && moves.isEmpty

def issue (s : Frame) (e : Entry) (old : Tickets) : Tickets :=
  let t := e.next
  let keep := old.filter (retain s t)
  if captures s && e.action.kind == 6 && s.demand == 1 && (s.ruleEdition != 1 || s.actor == s.aidedTarget) &&
     s.pilot.aims.contains s.actor && liveUse s t s.pilot.slash then
    keep ++ (e.action.costs.filter fun i =>
      match t.transfers.filter (·.id == i) with
      | debit :: rest => debit.dst == 2 && !debit.bottom && settlement t i rest
      | [] => false).map (fun i => (i,s.pilot.slash))
  else keep

def selection (s : Frame) (e : Entry) (tickets : Tickets) : Bool := Id.run do
  let some owner := s.generals[s.owner]? | return false
  let some plan := Transfer.lookup owner "useEnd" | return false
  let t := e.next
  let a := s.pilot.slash
  let d := s.pilot.dodges
  let replies := (tickets.filter (·.2 == a)).map Prod.fst
  let f : Transfer.Facts := ⟨s.owner,s.pilot.aims,available s (fun _ => true),a,d,!d.isEmpty⟩
  let options := Transfer.choices plan f
  let c := e.action.choice
  if !(s.actor == s.owner && s.phase == 3 && s.prompt == 2 && e.action.kind == 0 &&
      s.count == options.length+1 && c <= options.length && !options.isEmpty &&
      !a.isEmpty && a.all s.resolving.contains && d == replies && d.all s.discard.contains) then return false
  let picked := options[c]?.bind fun x => plan.branches[x.index]?.map fun b => (b,x)
  let gains := (picked.map fun (b,x) => Transfer.banned f b x).getD []
  let quota := (picked.map fun (b,_) => b.quota).getD 0
  let boost := (picked.map fun (b,_) => b.boost).getD 0
  let payment : List Routing.Move := ((picked.map fun (b,x) => Transfer.moves f b x).getD []).map
    fun m => ⟨m.card,if m.from == "reply" then 1 else 2,hand m.actor,false⟩
  return (payment.map (·.id)).Nodup && t.transfers.take payment.length == payment &&
    t.transfers.filter (fun x => x.src == 1 && Routing.kind x.dst == 3) == payment.filter (fun x => x.src == 1) &&
    t.pilot.extra == Transfer.gain s.pilot.extra quota &&
    t.pilot.boost == (s.pilot.boost || boost > 0) && t.pilot.banned == s.pilot.banned ++ gains

def allocationStep (s : Frame) (e : Entry) (tickets : Tickets) :=
  let t := e.next
  if s.pilot.tag == "loyalty" then selection s e tickets
  else if t.turn != s.turn || !captures s then
    t.pilot.extra == 0 && !t.pilot.boost && t.pilot.banned.isEmpty
  else
    let used := t.modes.any fun m => m == 1 || m == 2 || m == 3
    t.pilot.extra == s.pilot.extra && t.pilot.banned == s.pilot.banned &&
      t.pilot.boost == (s.pilot.boost && !used)

def raider (s : Frame) := (extraPlan s).isSome

def payRaid (s t : Frame) (n : Nat) (p : Person) :=
  let cost := s.pilot.cost
  let pool := p.hand ++ p.equipment
  let left := pool.filter (!cost.contains ·)
  let moves := cost.flatMap (PhysicalCost.route p s.owner)
  cost.all pool.contains && cost.Nodup && s.pilot.range == 0 &&
  s.count == left.length + 1 + (!cost.isEmpty).toNat &&
  match left[n]? with
  | some i => privateStep s t && t.pilot.tag == "raidPay" &&
      t.pilot.cost == cost ++ [i] && t.pilot.range == 0
  | none => t.prompt == 3 && t.pilot.tag == "" &&
    if n+1 == s.count then privateStep s t && t.pilot.cost.isEmpty && t.pilot.range == 0
    else t.pilot.cost == cost && t.pilot.range == cost.length &&
      t.transfers.take moves.length == moves

-- A borrow carries exactly one subordinate. Only the armed primary consumes
-- a slot and its distance is measured from the user, never from the victim.
def allowedAim (s : Frame) (c : Command) (x : Nat) :=
  let i := x%16
  let j := x/16
  let name := Intent.effective c
  let k := Targeting.tag name
  let borrower := k == 8
  match s.people[s.actor]?, s.people[i]? with
  | some p, some q =>
    q.life == 0 && i != s.actor &&
    !(if borrower then c.targets.take 1 else c.targets).contains i &&
    (extraPlan s).any (fun (a : Staged.Plan) => Intent.distance s s.actor i p q c.costs == (a.distance : Int)) &&
    if borrower then j > 0 && (s.people[j-1]?.map (fun (v : Person) => v.life == 0)).getD false &&
      Intent.targets s {c with targets := [i,j-1]}
    else j == 0 && (name == "无中生有" || (name == "桃" && decide (q.hp < q.cap)) ||
      ([1,5,6,7,9,10].contains k && Intent.allows s c k s.actor i))
  | _, _ => false

def raidAim (s t : Frame) (n : Nat) :=
  let list := s.pilot.candidates
  let pick := list[n]?
  let more := s.pilot.added ++ pick.toList
  let rest := (pick.map (Staged.removePrimary list)).getD []
  let ask := Staged.more more.length s.pilot.range rest.length
  s.prompt == 2 && s.owner == s.actor && !list.isEmpty && s.count == list.length+1 &&
    s.pilot.raidCard > 0 && !s.pilot.settled &&
    t.pilot.added == more && more.length ≤ s.pilot.range &&
    t.pilot.candidates == (if ask then rest else []) &&
    (t.pilot.tag == "raidAim") == ask && (!ask || privateStep s t)

def aimMenu (s : Frame) :=
  s.pilot.tag == "raidAim" && s.actor == s.owner && s.prompt == 2 && !s.pilot.candidates.isEmpty &&
    s.count == s.pilot.candidates.length+1 && !s.pilot.settled

def cutWindow (s : Frame) :=
  s.pilot.reserve?.any fun w =>
    w.stage == "cut" && s.prompt == 2 && s.count == 2 && s.actor == w.owner &&
    w.target == s.owner && w.owner != w.target && s.pilot.tag == "" && s.pilot.raidCard > 0 &&
    s.pilot.added.isEmpty && !s.pilot.settled && s.resolving.contains (s.pilot.raidCard-1)

def resumeAims (s t : Frame) (a : Command) :=
  cutWindow s && a.kind == 0 && a.actor == s.actor &&
    (if a.choice == 1 then aimMenu t && t.pilot.candidates == s.pilot.candidates
     else a.choice == 0 && t.pilot.candidates.isEmpty && t.pilot.tag != "raidAim" &&
       t.pilot.settled && t.pilot.hit == 0)

theorem resumed_same {s t a} (ok : resumeAims s t a) (pass : a.choice = 1) :
    t.pilot.candidates = s.pilot.candidates ∧ aimMenu t := by
  simp [resumeAims, pass] at ok
  exact ⟨ok.2.2,ok.2.1⟩

theorem canceled_empty {s t a} (ok : resumeAims s t a) (cancel : a.choice = 0) :
    t.pilot.candidates = [] ∧ t.pilot.settled ∧ t.pilot.hit = 0 := by
  simp [resumeAims, cancel] at ok
  exact ⟨ok.2.1.1.1,ok.2.1.2,ok.2.2⟩

def namedAim (s : Frame) (a : Command) :=
  cutWindow s && s.pilot.reserve?.any fun w =>
    w.ref > 0 && Reserve.names[w.ref-1]? == some (Intent.effective a)

def raidStep (s : Frame) (e : Entry) :=
  let t := e.next
  let a := e.action
  let r := s.pilot
  let u := t.pilot
  let clear := u.range == 0 && u.cost.isEmpty && u.raidCard == 0 && !u.settled &&
    u.hit == 0 && u.added.isEmpty && u.candidates.isEmpty
  let still := t.turn == s.turn && t.phase == 3
  let family := Intent.family (Intent.effective a)
  let first := Staged.first r.range (r.raidCard != 0) family && a.actor == s.owner &&
    (a.kind == 2 || (a.kind == 6 && (s.borrowUse || s.demand == 4)))
  let actual := (t.people.flatMap fun p => p.changes.filterMap fun d =>
    if d.kind == 0 then some d.amount else none).sum
  let draw := t.transfers.filter fun m => m.src == 0 && m.dst == hand s.owner
  let ready := u.raidCard > 0 && !r.settled
  if !raider s || !still then clear
  else if r.tag == "raidPay" then
    (extraPlan s).any (enabled s) && a.kind == 0 && s.owner == s.actor && s.phase == 3 && u.raidCard == 0 &&
    u.hit == 0 && !u.settled && u.added.isEmpty && u.candidates.isEmpty &&
    (s.people[s.actor]?.map (payRaid s t a.choice)).getD false
  else
    u.range == r.range && u.cost == r.cost &&
    u.raidCard == (if first then a.costs.headD 162 + 1 else r.raidCard) &&
    u.hit >= r.hit && u.hit <= r.hit + (if ready then actual else 0) &&
    (!r.settled || u.settled) && (!u.settled || u.raidCard > 0) &&
    (!ready || !u.settled || (extraPlan s).any (fun plan => draw.length >= Staged.reward plan u.hit r.settled)) &&
    (!ready || t.prompt != 3 || u.settled) &&
    if r.tag == "raidAim" then a.kind == 0 && raidAim s t a.choice
    else u.added == r.added && (if !r.candidates.isEmpty then resumeAims s t a
      else if u.candidates.isEmpty then u.tag != "raidAim"
      else first && u.candidates.all (allowedAim s a) && u.candidates.Nodup &&
        (aimMenu t || namedAim t a))

def silenceLedger (s : Frame) (e : Entry) :=
  let t := e.next
  let target := s.pilot.silenceTarget?
  let offer := s.pilot.tag == "planOffer"
  let plan := s.pilot.tag == "sealPlan"
  let accept := offer && e.action.kind == 0 && e.action.choice == 0
  let expected := if s.turn != t.turn then [] else if accept then
      (List.range s.people.length).filter (fun i => some i == target || s.pilot.silenced.contains i)
    else s.pilot.silenced
  (if offer || plan then target.any (fun i => i != s.actor &&
    (s.people[i]?).any (fun p => p.life == 0)) else target.isNone) &&
    (!accept || t.pilot.silenceTarget? == target && t.turn == s.turn) &&
    (!plan || target == some t.actor && t.turn == s.turn) &&
    t.pilot.silenced == expected

theorem silence_end {s : Frame} {e : Entry} (ok : silenceLedger s e)
    (next : s.turn ≠ e.next.turn) : e.next.pilot.silenced = [] := by
  simp [silenceLedger,next] at ok
  exact ok.2

def strikeStep (s : Frame) (e : Entry) :=
  silenceLedger s e && Strike.step s e

def closingWindow (s : Frame) (a : EventProgram.Closing) :=
  s.pilot.tag == a.tag && s.prompt == 2 && s.phase == 5 &&
  s.owner == s.actor && s.count == 2 && s.generals[s.owner]? == some a.owner &&
  (s.people[s.owner]?.any (fun p => p.life == 0 && p.general == a.owner))

def closingCount (t : Frame) (i : Nat) :=
  (t.transfers.filter fun m => m.src == 0 && m.dst == hand i).length

def laterDraw (s t : Frame) (extra : Nat) :=
  let stock := t.draw.length + t.discard.length + extra
  let expected := fun n => extra == min n stock
  let moves := t.transfers.filter fun m => !(m.src == 1 && m.dst == 0)
  (moves.reverse.take extra).all (fun m => m.src == 0 && m.dst == hand s.owner && !m.bottom) &&
    if !s.book.any (·.point == "@drawCount") then expected 2 else
    t.journal.any fun
      | .query v e lo hi value =>
        e.point == "@drawCount" && e.actor == s.owner && e.amount == 2 && e.target.isNone &&
        v.anchor == s.owner && v.turn == t.turn && v.stock == stock &&
        (t.people[s.owner]?.any fun p => v.people[s.owner]?.any (·.hand + extra == p.hand.length)) &&
        lo == 0 && hi == 162 && expected value.toNat
      | _ => false

def closingDraws (s t : Frame) (due : Nat) :=
  let total := closingCount t s.owner
  due ≤ Transfer.drawPrefix t s.owner && (due == total ||
    (due < total && s.turn < t.turn && s.owner == t.owner && 3 ≤ t.phase &&
     t.ticks.any (fun e => e.kind == 2 && e.value == 2) && laterDraw s t (total - due)))

theorem closing_surplus {s t due} (ok : closingDraws s t due)
    (more : due ≠ closingCount t s.owner) :
    due ≤ Transfer.drawPrefix t s.owner ∧ s.turn < t.turn ∧ s.owner = t.owner ∧
      3 ≤ t.phase ∧ laterDraw s t (closingCount t s.owner - due) := by
  simp [closingDraws,more] at ok
  exact ⟨ok.1,ok.2.1.1.1.1.2,ok.2.1.1.1.2,ok.2.1.1.2,ok.2.2⟩

def closingStep (s : Frame) (e : Entry) :=
  let t := e.next
  let offered := (EventProgram.receipt t.pilot.tag).all (closingWindow t)
  offered && (EventProgram.receipt s.pilot.tag).all fun a =>
    let effect := EventProgram.settlement a (e.action.choice == 0) (s.draw.length + s.discard.length)
    closingWindow s a && e.action.kind == 0 && closingDraws s t effect.1 &&
      (t.people[s.owner]?).any (fun p => (p.edits.filter (·.kind == 4)).length == effect.2.toNat) &&
      (t.turn > s.turn || t.result != 0 || t.phase == 5 && t.owner == s.owner &&
        t.prompt == 2 && t.pilot.tag != a.tag)

def walk (s : Frame) (tickets : Tickets) : List Entry → Bool
  | [] => true
  | e :: es => Gift.Recovery.accepts s e.next e.action && closingStep s e && Progress.Payment.accepts s e.next e.action && strikeStep s e && commandStep s e && raidStep s e && allocationStep s e tickets && Transfer.accepts s e.next e.action && walk e.next (issue s e tickets) es

def check (s : Frame) (es : List Entry) := s.pilot.strike?.isNone && s.pilot.silenced.isEmpty && s.pilot.silenceTarget?.isNone &&
  Intercept.walk s none es && Challenge.walk s none es && ActionProgram.walk s none es && gearWalk s none es && Gift.Active.check s es && walk s [] es
end OpenSha.PilotReplay
