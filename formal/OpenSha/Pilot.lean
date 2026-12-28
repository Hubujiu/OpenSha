import OpenSha.StagedBook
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
  ⟨i, (Staged.vacancies slots used []).filter (fun k => s.draw.any (fun id => Deck.gear id == k)), none⟩

def paidGear (hand id : Nat) : List Routing.Move → Bool
  | [] => false
  | x :: xs =>
    if x.id == id && x.src == 2 && x.dst == hand then
      xs.head? == some ⟨id, hand, 2, false⟩
    else paidGear hand id xs

def gearStep (s t : Frame) (queue : EquipmentQueue) : Option (Option EquipmentQueue) := do
  let i := queue.seat
  let p ← s.people[i]?
  let q ← t.people[i]?
  let hand := 3+4*i
  let found := (t.transfers.filter fun x => x.src == 2 && x.dst == hand &&
    s.draw.contains x.id).map Routing.Move.id
  let paid := queue.held.toList ++ found
  let installed := (t.transfers.filter (fun x => x.dst == hand+1)).map Routing.Move.id
  let todo := queue.remaining.drop installed.length
  guard (t.pilot.spent && s.turn == t.turn && s.owner == t.owner)
  guard (queue.held.all s.resolving.contains && found.all (fun id => paidGear hand id t.transfers))
  guard (paid.map Deck.gear == queue.remaining.take paid.length &&
    installed == paid.take installed.length && q.equipment == p.equipment ++ installed)
  guard (t.draw == s.draw.filter (fun id => !found.contains id))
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
def retain (t : Frame) (r : Nat × List Nat) :=
  r.2.all t.resolving.contains && t.discard.contains r.1 &&
    !t.transfers.any (fun x => x.src == 1 && x.id == r.1)

def issue (s : Frame) (e : Entry) (old : Tickets) : Tickets :=
  let t := e.next
  let keep := old.filter (retain t)
  if captures s && e.action.kind == 6 && s.demand == 1 &&
     s.pilot.aims.contains s.actor && !s.pilot.slash.isEmpty &&
     s.pilot.slash.all s.resolving.contains then
    keep ++ (e.action.costs.filter (fun i => t.discard.contains i &&
      t.transfers.any (fun x => x.id == i && x.src == 2 && x.dst == 1))).map
        (fun i => (i,s.pilot.slash))
  else keep

def selection (s : Frame) (e : Entry) (tickets : Tickets) : Bool := Id.run do
  let some owner := s.generals[s.owner]? | return false
  let some plan := Transfer.lookup owner "useEnd" | return false
  let t := e.next
  let a := s.pilot.slash
  let d := s.pilot.dodges
  let f : Transfer.Facts := ⟨s.owner,s.pilot.aims,available s (fun _ => true),a,d,!d.isEmpty⟩
  let options := Transfer.choices plan f
  let c := e.action.choice
  if !(s.actor == s.owner && s.phase == 3 && s.prompt == 2 && e.action.kind == 0 &&
      s.count == options.length+1 && c <= options.length && !options.isEmpty &&
      !a.isEmpty && a.all s.resolving.contains && d.all (fun i => tickets.contains (i,a))) then return false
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

-- Detaching a loaded treasure discards its cargo before the paid item.
def discardCost (p : Person) (seat id : Nat) :=
  let cargo := if Deck.gear id == "treasure" && p.equipment.contains id then
    routes p.storage (hand seat + 3) 1 else []
  cargo ++ routes [id] (hand seat + (!p.hand.contains id).toNat) 1

def payRaid (s t : Frame) (n : Nat) (p : Person) :=
  let cost := s.pilot.cost
  let pool := p.hand ++ p.equipment
  let left := pool.filter (!cost.contains ·)
  let moves := cost.flatMap (discardCost p s.owner)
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
    else u.added == r.added && (if u.tag == "raidAim" then
      first && u.candidates.all (allowedAim s a) && u.candidates.Nodup && !u.settled
      else u.candidates.isEmpty)

def forcedReplyStep (s : Frame) (e : Entry) :=
  let t := e.next
  let tag := s.pilot.tag
  let a := e.action
  let n := a.choice
  let id := s.pilot.pangCost
  let next := t.pilot.pangCost
  let current := s.generals[s.owner]?.bind (fun v => Offer.responseFor v "forceOwned")
  let own := current.isSome && s.owner == s.actor
  let cancel := privateStep s t && t.prompt == 3 && next == 0
  match s.people[s.actor]? with
  | none => false
  | some p =>
    if a.kind == 1 && (Offer.byKey a.name).any (fun (plan : Offer.Plan) => plan.response == "forceOwned") then
      own && privateStep s t && t.pilot.tag == "pangPay" && next == 0
    else if tag == "pangPay" then
      let costs := p.hand.filter fun i => Targeting.tag (Deck.face i) == 1
      own && a.kind == 0 && s.count == costs.length+1 &&
        match costs[n]? with
        | none => cancel
        | some i => privateStep s t && t.pilot.tag == "pangAim" && next == i+1
    else if tag == "pangAim" then
      let seats := (current.map (Intent.offerSeats s s.owner p)).getD []
      own && id > 0 && a.kind == 0 && s.count == seats.length+1 &&
        match seats[n]? with
        | none => cancel
        | some i => t.pilot.tag == "pangReply" && t.actor == i && next == id &&
            t.transfers.take 1 == routes [id-1] (hand s.owner) 1
    else if tag == "pangReply" then
      let cards := Offer.forcedPool p.hand p.equipment
      a.kind == 0 && s.actor != s.owner && s.count == cards.length && next == 0 &&
        match cards[n]? with
        | none => false
        | some i =>
          let paid := discardCost p s.actor i
          t.transfers.take paid.length == paid
    else next == 0 && !["pangPay","pangAim","pangReply"].contains t.pilot.tag

def silenceLedger (s : Frame) (e : Entry) :=
  let t := e.next
  let target := s.pilot.silenceTarget?
  let offer := s.pilot.tag == "tieOffer"
  let plan := s.pilot.tag == "tiePlan"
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

-- Private plan choices do not move a card or change a public hand. They
-- cannot be skipped, reordered, answered by the rider or silently forged.
def mountedStep (s : Frame) (e : Entry) :=
  let t := e.next
  let tag := s.pilot.tag
  let next := t.pilot.tag
  let ma := "msgs-3521-classic"
  let bow := "msgs-3525-classic"
  let rider := s.generals[s.actor]? == some ma
  let choice := s.prompt == 2 && e.action.kind == 0 && s.count == 2
  let after := !["tiePlan","tieDefend"].contains next
  silenceLedger s e &&
  if tag == "tieOffer" then rider && choice &&
    (if e.action.choice == 0 then next == "tiePlan" && t.actor == s.actor && privateStep s t else after)
  else if tag == "tiePlan" then rider && choice && next == "tieDefend" &&
    t.actor != s.actor && privateStep s t
  else if tag == "tieDefend" then !rider && choice && after && s.generals.contains ma
  else if tag == "bowOffer" then
    s.generals[s.actor]? == some bow && choice && after &&
      (if e.action.choice == 0 then (t.transfers.filter fun m => m.src == 0 && m.dst == 2).length <= 3
       else t.transfers.all (fun m => m.src != 0 || m.dst != 2))
  else after

def conversionStep (s : Frame) (e : Entry) :=
  let c := e.action
  let t := e.next
  let uses := Progress.charge s.pilot.yizan ((c.kind == 2 || c.kind == 6) && Progress.registered c.choice)
  let ready := t.people.zipIdx.any fun (p,i) =>
    (Progress.promotion p.general).any fun a => Progress.earned uses a.threshold (Kernel.enteredPrepare s t i)
  t.pilot.yizan == uses && t.pilot.longyuan == (s.pilot.longyuan || ready)

def mouHero := "msgs-4647-classic"
def mouTag (s : Frame) (x : String) := s.pilot.tag == "mou-" ++ x
def mouLive (s : Frame) (h : Nat) := (available s (fun _ => true)).filter (· != h)
def mouHands (s : Frame) (h : Nat) := (available s (fun p => !p.hand.isEmpty)).filter (· != h)
def mouWei (s : Frame) (h : Nat) :=
  (available s (fun p => (Roster.lookup p.general).any (·.faction == "魏"))).filter (· != h)
def mouGroups (s : Frame) (i : Nat) :=
  [0,1,2,3].filter (fun suit => (s.people[i]?.any fun p => p.hand.any (fun id => (Deck.card id).suit == suit)))
def mouBits (n : Nat) := [0,1,2,3].filter (fun i => (n/(2^i))%2 == 1)
def mouMasks (s : Frame) (h : Nat) :=
  (List.range' 1 15).filter (fun n => (mouBits n).length == 3-s.pilot.mouMarks &&
    (mouBits n).all (mouGroups s h).contains)
def mouDraws (n : Nat) := if n == 0 then [0] else List.range' 1 n
def mouWindow (s : Frame) (h : Nat) :=
  let x := s.pilot
  x.mouMarks <= 2 && (x.mouReady || x.mouMarks == 0) && x.mouGuardRound <= s.round &&
  if h >= s.people.length then !x.tag.startsWith "mou-" && !x.mouReady && x.mouMarks == 0 && x.mouGuardRound == 0 &&
    x.mouTickets.isEmpty && x.mouCreated.isEmpty && x.mouConsumed.isEmpty && x.mouDamage.isEmpty
  else if !s.pilot.tag.startsWith "mou-" then x.mouMenus.isEmpty && x.mouCards.isEmpty &&
    x.mouTicket == 0 && x.mouPaid.isEmpty && x.mouTarget == 0 && x.mouHit.isNone
  else s.actor == h && s.prompt == 2 && (s.people[h]?.any (·.life == 0)) &&
    if mouTag s "init" then s.turn == 1 && s.phase == 0 && !x.mouReady && x.mouMenus == [0,1,2] && s.count == 3
    else x.mouReady &&
      if mouTag s "recover" then (x.mouTickets.find? (fun t => t.id+1 == x.mouTicket)).any (fun t =>
        x.mouCards == t.cards.filter s.resolving.contains && x.mouMenus == mouDraws x.mouMarks &&
          s.count == x.mouMenus.length+1 && (!x.mouCards.isEmpty || x.mouMarks > 0))
      else if mouTag s "reduce" then s.count == 2 && x.mouMarks > 0 && x.mouMenus.isEmpty
      else if mouTag s "guard" then (s.people[h]?.any (·.role == 0)) && x.mouGuardRound != s.round &&
        (x.mouHit.any (fun r => r.target == h && r.amount > 0)) &&
        x.mouMenus == (mouWei s h).map (·+1) ++ [0] && s.count == x.mouMenus.length
      else s.owner == h && s.phase == 3 &&
        if mouTag s "qingPay" then !(mouHands s h).isEmpty && x.mouMenus == mouMasks s h && s.count == x.mouMenus.length+1
        else if mouTag s "qingLook" then !x.mouPaid.isEmpty && x.mouMenus == mouHands s h && s.count == x.mouMenus.length
        else if mouTag s "qingSuit" then !x.mouPaid.isEmpty && (mouHands s h).contains (x.mouTarget-1) &&
          x.mouMenus == mouGroups s (x.mouTarget-1) && s.count == x.mouMenus.length
        else mouTag s "qingGain" && s.count == 2 && x.mouMarks < 2 && x.mouMenus.isEmpty
def mouDamageOK (s t : Frame) :=
  let ds := t.pilot.mouDamage
  decide (ds.map (fun d => (d.target,d.index))).Nodup &&
    ds.all (fun r => (r.source.isNone || r.source.any (· < t.people.length)) &&
      s.turn <= r.turn && r.turn <= t.turn && r.amount > 0 &&
      (t.people[r.target]?.any (fun p => p.changes[r.index]? == some ⟨0,r.amount⟩))) &&
    t.people.zipIdx.all (fun (p,i) => p.changes.zipIdx.all (fun (d,j) => d.kind != 0 ||
      ds.any (fun r => r.target == i && r.index == j)))
def mouCreatedOK (s t : Frame) (h : Nat) :=
  let taken := t.pilot.mouDamage.filter (·.target == h)
  let possible := s.resolving ++ (t.transfers.filter (·.dst == 2)).map (·.id)
  t.pilot.mouCreated.length == taken.length &&
    t.pilot.mouCreated.all (fun r => r.id == t.revision*1024+r.index &&
      taken.any (fun d => d.index == r.index && d.amount == r.amount && d.source == r.source) &&
      decide r.cards.Nodup && r.cards.all possible.contains)
def mouConsume (s t : Frame) (h : Nat) (accept recovered : Bool) (tickets : List MouTicket) :
    List MouConsume → Option (List MouTicket)
  | [] => some tickets
  | r::rs => do
      let ticket ← tickets.find? (·.id == r.id)
      let good := if r.reason == "accept" || r.reason == "decline" then
          recovered && r.id+1 == s.pilot.mouTicket && (r.reason == "accept") == accept
        else if r.reason == "dead" then (t.people[h]?.any (·.life != 0))
        else if r.reason == "suppressed" then s.pilot.silenced.contains h || t.pilot.silenced.contains h
        else r.reason == "empty" && s.pilot.mouMarks == 0 && !ticket.cards.any t.resolving.contains
      if !good then none else mouConsume s t h accept recovered (tickets.filter (·.id != r.id)) rs
def mouPrefix (t : Frame) (ids : List Nat) (src dst : Nat) :=
  let ms := t.transfers.take ids.length
  ms.map (·.id) == ids && ms.all (fun m => m.src == src && m.dst == dst)
def mouStep (s : Frame) (e : Entry) :=
  let t := e.next
  let c := e.action
  let h := t.generals.idxOf mouHero
  let old := s.generals.idxOf mouHero
  let b := s.pilot
  let a := t.pilot
  let chosen := b.mouMenus[c.choice]?
  let started := mouTag s "init"
  let reduced := mouTag s "reduce" && c.choice == 0
  let gained := mouTag s "qingGain" && c.choice == 0
  let guard := mouTag s "guard" && chosen != some 0
  let recovered := mouTag s "recover"
  let accept := recovered && chosen.isSome
  let tickets := b.mouTickets ++ a.mouCreated
  mouWindow s old && mouWindow t h &&
    if h >= t.people.length then true else
    (!b.tag.startsWith "mou-" || c.kind == 0) &&
    a.mouReady == (b.mouReady || started) &&
    a.mouMarks == (if started then chosen.getD 0 else b.mouMarks+gained.toNat-reduced.toNat) &&
    a.mouGuardRound == (if guard then s.round else b.mouGuardRound) &&
    mouDamageOK s t && mouCreatedOK s t h && decide (tickets.map (·.id)).Nodup &&
    mouConsume s t h accept recovered tickets a.mouConsumed == some a.mouTickets &&
    (!recovered || a.mouConsumed.any (fun r => r.id+1 == b.mouTicket)) &&
    (!accept || mouPrefix t b.mouCards 2 (hand h) &&
      (chosen.getD 0 == 0 ||
        (t.transfers.filter (fun m => m.src == 0 && m.dst == hand h)).length == min (chosen.getD 0) (s.draw.length+s.discard.length))) &&
    (if mouTag s "qingPay" && chosen.isSome then
      let paid := (s.people[h]?.map (fun p => p.hand.filter (fun id => (mouBits (chosen.getD 0)).contains (Deck.card id).suit))).getD []
      mouPrefix t paid (hand h) 1 && mouTag t "qingLook" && a.mouPaid == paid
     else if mouTag s "qingLook" then chosen.isSome && mouTag t "qingSuit" && a.mouTarget == chosen.getD 0+1 &&
       a.mouPaid == b.mouPaid && t.transfers.isEmpty
     else if mouTag s "qingSuit" then chosen.isSome &&
       let i := b.mouTarget-1
       let paid := (s.people[i]?.map (fun p => p.hand.filter (fun id => (Deck.card id).suit == chosen.getD 4))).getD []
       mouPrefix t paid (hand i) 1 && (a.mouDamage.any (fun d => d.source == some h && d.target == i && d.amount == 1) ||
         t.intervened (some h) i 1) == decide (paid.length < b.mouPaid.length)
     else true) &&
    (!mouTag s "guard" || (b.mouHit.any (fun hit => chosen.isSome &&
      let i := if chosen == some 0 then h else chosen.getD 0-1
      (a.mouDamage.head?.any (fun d => d.target == i && d.source == hit.source) ||
        t.intervened hit.source i hit.amount))))

def closingWindow (s : Frame) (a : EventProgram.Closing) :=
  s.pilot.tag == a.tag && s.prompt == 2 && s.phase == 5 &&
  s.owner == s.actor && s.count == 2 && s.generals[s.owner]? == some a.owner &&
  (s.people[s.owner]?.any (fun p => p.life == 0 && p.general == a.owner))

def closingStep (s : Frame) (e : Entry) :=
  let t := e.next
  let offered := (EventProgram.receipt t.pilot.tag).all (closingWindow t)
  offered && (EventProgram.receipt s.pilot.tag).all fun a =>
    let effect := EventProgram.settlement a (e.action.choice == 0) (s.draw.length + s.discard.length)
    let draws := (t.transfers.filter (fun m => m.src == 0 && m.dst == hand s.owner)).length
    closingWindow s a && e.action.kind == 0 && draws == effect.1 &&
      (t.people[s.owner]?).any (fun p => (p.edits.filter (·.kind == 4)).length == effect.2.toNat) &&
      (t.turn > s.turn || t.result != 0 || t.phase == 5 && t.owner == s.owner &&
        t.prompt == 2 && t.pilot.tag != a.tag)

def zhenHero := "msgs-12405-classic"
def zhenChoose (s : Frame) := s.pilot.tag == "zhenChoose"
def zhenShow (s : Frame) := s.pilot.tag == "zhenShow"
def zhenLive (s : Frame) := available s (fun _ => true)
def zhenBlack (id : Nat) := (Deck.card id).suit == 0 || (Deck.card id).suit == 2
def zhenStart (s : Frame) (h i : Nat) :=
  let live := zhenLive s
  let pos := live.idxOf i
  (((live.drop pos)++live.take pos).filter (· != h)).take ((live.length+1)/2)
def zhenReady (s : Frame) (i : Nat) := s.people[i]?.any (fun p => p.life == 0 && !p.hand.isEmpty)
def zhenWindow (s : Frame) (h : Nat) :=
  let ids := s.pilot.zhenExempt
  let rest := s.pilot.zhenRemaining
  let waiting := s.pilot.zhenQueue
  (waiting.isEmpty || (!zhenChoose s && !zhenShow s && s.phase == 0 && s.owner == h && s.prompt == 2 &&
    decide waiting.Nodup && waiting.all (fun i => i != h && i < s.people.length))) &&
  decide ids.Nodup && ids.all (fun id => zhenBlack id && (s.people[h]?.any (fun p => p.hand.contains id))) &&
    (ids.isEmpty || h == s.owner && h < s.people.length) &&
    if !zhenChoose s && !zhenShow s then rest.isEmpty
    else h < s.people.length && s.owner == h && s.phase == 0 && s.prompt == 2 &&
      (s.people[h]?.any (·.life == 0)) &&
      if zhenChoose s then s.actor == h && s.count == (zhenLive s).length+1 && rest.isEmpty
      else !rest.isEmpty && rest.headD h == s.actor && s.actor != h && zhenReady s s.actor &&
        (s.people[s.actor]?.any (fun p => p.hand.length == s.count)) &&
        decide rest.Nodup && rest.all (fun i => i != h && i < s.people.length)
def zhenStep (s : Frame) (e : Entry) :=
  let t := e.next
  let a := e.action
  let h := t.generals.idxOf zhenHero
  let old := s.generals.idxOf zhenHero
  zhenWindow s old && zhenWindow t h &&
    if h >= t.people.length then t.pilot.zhenExempt.isEmpty else
    let chosen := if zhenChoose s && a.kind == 0 then (zhenLive s)[a.choice]? else none
    let card := if zhenShow s && a.kind == 0 then ((s.people[s.actor]?.map (·.hand)).getD [])[a.choice]? else none
    let gain := card.filter zhenBlack
    let rest := if zhenChoose s then (chosen.map (zhenStart s h)).getD [] else
      if zhenShow s then s.pilot.zhenRemaining.drop 1 else s.pilot.zhenQueue
    let remain := rest.dropWhile (fun i => !zhenReady s i)
    let exempt := t.transfers.zipIdx.foldl (fun acc (m,i) =>
      let next := if m.src == hand h && m.dst != m.src then acc.filter (· != m.id) else acc
      if i == 0 then next++gain.toList else next) s.pilot.zhenExempt
    (!zhenChoose s || a.kind == 0) &&
    (!zhenShow s || (card.isSome && t.transfers.head? == card.map (fun id =>
      {id := id, src := hand s.actor, dst := if zhenBlack id then hand h else 1, bottom := false : Routing.Move}))) &&
    (if !t.pilot.zhenQueue.isEmpty then t.turn == s.turn && rest == t.pilot.zhenQueue
     else if t.turn == s.turn && t.phase == 0 then zhenShow t == !remain.isEmpty &&
      (!zhenShow t || t.pilot.zhenRemaining == remain)
      else (t.result != 0 || remain.isEmpty) && (!zhenShow t || t.turn != s.turn)) &&
    (!zhenChoose s || !zhenChoose t || s.turn != t.turn) &&
    t.pilot.zhenExempt == (if t.turn == s.turn then exempt else [])

def chunHero := "msgs-2475-classic"
def chunSkill := "msgs-2475-classic/sk-2476"
def chunRange := chunSkill ++ "/range"
def chunActive (s : Frame) := s.generals[s.owner]? == some chunHero && s.phase == 3
def chunPool (s : Frame) := (s.people[s.owner]?.map fun p => p.hand ++ p.equipment).getD []
def chunPay (s : Frame) := s.pilot.tag == "chunPay"
def chunSlash (s : Frame) := s.pilot.tag == "chunSlash"
def chunTargets (s : Frame) :=
  if !chunActive s then [] else
  match s.people[s.owner]? with
  | none => []
  | some p => (List.range s.people.length).filter (fun i => i != s.owner &&
      (s.people[i]?.any (fun q => q.life == 0 &&
        (!q.hand.isEmpty || !Roster.has q.general "空城") &&
        decide (Intent.distance s s.owner i p q [] <= Intent.reach s s.owner p []))))
def chunWindow (s : Frame) :=
  if !chunPay s && !chunSlash s then s.pilot.chunCost == 0 && s.pilot.chunPicked.isEmpty && s.pilot.chunTargets.isEmpty
  else chunActive s && s.owner == s.actor && s.prompt == 2 && s.flags.contains chunSkill &&
    if chunSlash s then s.count >= 2 && s.followUps == List.range (s.count-1) &&
      s.pilot.chunCost == 0 && s.pilot.chunPicked.isEmpty &&
      s.pilot.chunTargets == chunTargets s && s.count == s.pilot.chunTargets.length+1
    else s.pilot.chunCost > s.pilot.chunPicked.length && s.pilot.chunCost <= 3 &&
      decide s.pilot.chunPicked.Nodup && s.pilot.chunPicked.all (chunPool s).contains &&
      s.count == (chunPool s).length-s.pilot.chunPicked.length && s.pilot.chunTargets.isEmpty

def chunStep (s : Frame) (e : Entry) :=
  let t := e.next
  let a := e.action
  let i := t.generals.idxOf chunHero
  let losses := (t.transfers.filter (fun m => m.src == 4+4*i && m.dst != m.src)).length
  let activation := a.kind == 1 && a.name == chunSkill
  let selected := if chunPay s && a.kind == 0 then
      ((chunPool s).filter fun id => !s.pilot.chunPicked.contains id)[a.choice]? else none
  let ids := if selected.isSome then s.pilot.chunPicked ++ selected.toList else []
  let final := chunPay s && ids.length == s.pilot.chunCost
  let draws := min 3 (s.draw.length+s.discard.length)
  let cost := min (3-s.pilot.chunLost) ((chunPool s).length+draws)
  let empty := activation && cost == 0
  let range := empty || final && ids.all (fun id => let f := Intent.family (Deck.face id); f != "锦囊" && f != "延时")
  let slash := empty || final && ids.all (fun id => Intent.family (Deck.face id) != "基本")
  t.pilot.chunLost == (if i < t.people.length then min 3 (s.pilot.chunLost+losses) else 0) &&
    chunWindow s && chunWindow t &&
    (t.flags.contains chunSkill == (s.turn == t.turn && (s.flags.contains chunSkill || activation))) &&
    (t.flags.contains chunRange == (s.turn == t.turn && (s.flags.contains chunRange || range))) &&
    (chunSlash t == (slash && t.turn == s.turn && t.result == 0 && !(chunTargets t).isEmpty)) &&
    (if activation then
      chunActive s && s.actor == s.owner && !s.flags.contains chunSkill &&
      ((t.transfers.filter (fun m => m.src == 0 && m.dst == hand s.owner)).length == draws || t.result != 0) &&
      (cost == 0 || (chunPay t && t.pilot.chunCost == cost && t.pilot.chunPicked.isEmpty))
    else if chunPay s then selected.isSome &&
      if final then !chunPay t &&
        (t.transfers.filter (fun m => m.dst == 1 && (m.src == hand s.owner || m.src == 4+4*s.owner))).map (·.id) == ids
      else chunPay t && s.turn == t.turn && t.transfers.isEmpty &&
        t.pilot.chunCost == s.pilot.chunCost && t.pilot.chunPicked == ids
    else !chunPay t) &&
    (!chunSlash s || (a.kind == 0 && !chunSlash t && (t.modes.contains 3 == (a.choice < s.count-1))))

def xiaHero := "msgs-14396-classic"
def xiaPlan (s : Frame) := s.pilot.tag == "xiaPlan"
def xiaSlash (s : Frame) := s.pilot.tag == "xiaSlash"
def xiaRecover (s : Frame) := s.pilot.tag == "xiaRecover"
def xiaOpts (mask : Nat) := [1,2,3].filter (fun i => (mask / (2^(i-1)))%2 == 1)
def xiaSkip (mask : Nat) := [1,2,3,4].filter (fun i => (xiaOpts mask).any (fun c => i == c || i == c+1))
def xiaEligible (s : Frame) (h prev : Nat) :=
  (available s (fun p => !p.hand.isEmpty || !Roster.has p.general "空城")).filter (fun i => i != h && i+1 != prev)
def xiaMasks (s : Frame) (h : Nat) :=
  let n := (xiaEligible s h 0).length
  if n == 0 then [] else if n == 1 then [1,2,4] else [1,2,3,4,5,6,7]
def xiaMenu (s : Frame) (h : Nat) := (xiaEligible s h s.pilot.xiaPrev).flatMap (fun i => [i*3,i*3+1,i*3+2])
def xiaWindow (s : Frame) (h : Nat) :=
  let x := s.pilot
  x.xiaMask <= 7 && x.xiaPrev <= s.people.length && x.xiaNext <= (xiaOpts x.xiaMask).length &&
    (x.xiaMask != 0 || x.xiaNext == 0 && x.xiaPrev == 0 && x.xiaSkips.isEmpty) &&
    (x.xiaHarm == 0 && x.xiaMask == 0 || s.owner == h) &&
    (xiaSkip x.xiaMask).all x.xiaSkips.contains &&
    (x.xiaMask == 0 || s.phase == 0 || x.xiaNext == (xiaOpts x.xiaMask).length) &&
    (!(s.owner == h && s.prompt == 3 && x.xiaSkips.contains 3) && !(s.owner == h && s.prompt == 4 && x.xiaSkips.contains 4)) &&
    if !xiaPlan s && !xiaSlash s && !xiaRecover s then x.xiaMenus.isEmpty
    else h < s.people.length && s.owner == h && s.actor == h && s.prompt == 2 &&
      (s.people[h]?.any (·.life == 0)) &&
      if xiaPlan s then s.phase == 0 && x.xiaMask == 0 && x.xiaMenus == xiaMasks s h &&
        s.count == x.xiaMenus.length+1 && !x.xiaMenus.isEmpty
      else if xiaSlash s then s.phase == 0 && x.xiaMask > 0 && x.xiaNext < (xiaOpts x.xiaMask).length &&
        x.xiaMenus == xiaMenu s h && s.count == x.xiaMenus.length && s.followUps == List.range x.xiaMenus.length
      else s.phase == 5 && (s.people[h]?.any (fun p => decide ((x.xiaHarm : Int) >= p.hp))) &&
        s.count == 2 && x.xiaMenus.isEmpty

def xiaHitsOK (s t : Frame) :=
  let hits := t.pilot.xiaHits
  decide (hits.map (fun r => (r.target,r.index))).Nodup &&
    hits.all (fun r => (r.source.isNone || r.source.any (· < t.people.length)) &&
      s.turn <= r.turn && r.turn <= t.turn && r.amount > 0 &&
      (t.people[r.target]?.any (fun p => p.changes[r.index]? == some ⟨0,r.amount⟩))) &&
    t.people.zipIdx.all (fun (p,i) => p.changes.zipIdx.all (fun (d,j) => d.kind != 0 ||
      hits.any (fun r => r.target == i && r.index == j)))

def xiaStep (s : Frame) (e : Entry) :=
  let t := e.next
  let a := e.action
  let h := t.generals.idxOf xiaHero
  let old := s.generals.idxOf xiaHero
  let selected := if xiaPlan s && a.kind == 0 then s.pilot.xiaMenus[a.choice]?.getD 0 else 0
  let healing := xiaRecover s && a.kind == 0 && a.choice == 0
  let harm := (if s.turn == t.turn then s.pilot.xiaHarm else 0) +
    (t.pilot.xiaHits.filter (fun r => r.source == some h && r.turn == t.turn)).foldl (fun n r => n+r.amount) 0
  let mask := if selected != 0 then selected else s.pilot.xiaMask
  xiaWindow s old && xiaWindow t h &&
    if h >= t.people.length then t.pilot.xiaHits.isEmpty && t.pilot.xiaHarm == 0 else
    xiaHitsOK s t && t.pilot.xiaHarm == (if t.owner == h then harm else 0) &&
      (!healing || match s.people[h]?,t.people[h]? with
       | some p,some q => (q.changes.filter (fun d => d.kind == 2 && d.amount == 1)).length == (if p.hp < p.cap then 1 else 0)
       | _,_ => false) &&
      (!xiaPlan s || a.kind == 0) && (!xiaRecover s || a.kind == 0) &&
      (!xiaSlash s || a.kind == 0 && s.pilot.xiaMenus[a.choice]?.isSome && t.modes.contains 3) &&
      if s.turn != t.turn then selected == 0 && t.pilot.xiaMask == 0 else
      t.pilot.xiaMask == mask &&
      if selected != 0 then t.pilot.xiaNext == 0 && t.pilot.xiaPrev == 0 && xiaSlash t
      else if xiaSlash s then
        let target := (s.pilot.xiaMenus[a.choice]?.getD 0)/3
        let n := s.pilot.xiaNext+1
        let option := (xiaOpts mask)[s.pilot.xiaNext]?.getD 0
        t.pilot.xiaPrev == target+1 &&
          (t.pilot.xiaNext == n || t.pilot.xiaNext == (xiaOpts mask).length && ((xiaEligible t h (target+1)).isEmpty || !(t.people[h]?.any (·.life == 0)))) &&
          (option == 1 || !(t.prompt == 5 && t.demand == 1 && t.actor == target))
      else t.pilot.xiaPrev == s.pilot.xiaPrev &&
        (t.pilot.xiaNext == s.pilot.xiaNext || t.pilot.xiaNext == (xiaOpts mask).length && ((xiaEligible t h s.pilot.xiaPrev).isEmpty || !(t.people[h]?.any (·.life == 0)))) &&
        (!xiaPlan s || !xiaPlan t)

def handOrder := EventProgram.subscription "closing"
def haoHero := (handOrder.map EventProgram.RecordPlan.versionKey).getD ""
def haoChoose (s : Frame) := s.pilot.tag == "haoChoose"
def haoPay (s : Frame) := s.pilot.tag == "haoPay"
def haoTargets (s : Frame) (h : Nat) := (available s (fun _ => true)).filter (· != h)
def haoWindow (s : Frame) (h : Nat) :=
  if haoChoose s then h < s.people.length && s.owner == h && s.actor == h &&
    s.prompt == 2 && s.phase == 5 && (s.people[h]?.any (·.life == 0)) &&
    s.count == (haoTargets s h).length+1 && s.pilot.haoCost == 0 && s.pilot.haoPicked.isEmpty
  else if !haoPay s then s.pilot.haoCost == 0 && s.pilot.haoPicked.isEmpty
  else match s.people[s.actor]? with
    | none => false
    | some p => h < s.people.length && s.prompt == 2 && s.phase == 5 && p.life == 0 &&
      s.pilot.haoCost <= p.hand.length && s.pilot.haoCost > s.pilot.haoPicked.length &&
      decide s.pilot.haoPicked.Nodup && s.pilot.haoPicked.all p.hand.contains &&
      s.count == p.hand.length-s.pilot.haoPicked.length

def haoBoundaries (s t : Frame) : List (Nat × Nat) :=
  let b := t.ticks.foldl (fun (st : Nat × List Bool × List (Nat × Nat)) tick =>
    let (turn,live,out) := st
    if tick.kind == 4 then (turn,live.set tick.value false,out)
    else if tick.kind == 0 || tick.kind == 1 && live[tick.value]?.getD false then
      (turn+1,live,out++[(turn+1,tick.value)])
    else st) (s.turn,s.people.map (·.life != 2),[(s.turn,s.owner)])
  b.2.2

def haoCountAt (s t : Frame) (i pos : Nat) : Int :=
  ((s.people[i]?.map (·.hand.length)).getD 0 : Int) +
  (t.transfers.take pos).foldl (fun n m => n + bit (m.dst == hand i) - bit (m.src == hand i)) 0

def haoStockAt (s t : Frame) (pos : Nat) : Int :=
  (s.draw.length+s.discard.length : Int) + (t.transfers.take pos).foldl
    (fun n m => n + bit (m.dst == 0 || m.dst == 1) - bit (m.src == 0 || m.src == 1)) 0

def haoDelta (owner target : Int) : Int :=
  EventProgram.handDelta owner target ((handOrder.map EventProgram.RecordPlan.cap).getD 0)

theorem hao_above_cap_discards_only_excess : haoDelta 7 8 = -1 := by decide
theorem hao_above_cap_no_forced_discard : haoDelta 7 6 = 0 := by decide

def haoOrdered (s t : Frame) (h : Nat) (bounds : List (Nat × Nat))
    (orders : List HaoOrder) (stop last : Nat) (pending : Option Nat) :
    List HaoReceipt → Option (List HaoOrder × Option Nat)
  | [] => some (orders,pending)
  | r :: rs => do
    let o ← orders.find? (fun o => o.turn == r.orderTurn && o.target == r.target)
    let stage := EventProgram.orderStage h o.target o.turn r.closing r.turn o.ownDone (!r.expired)
    let own := stage == "first"
    let other := stage == "last"
    let dead := [s.people[h]?,t.people[h]?,s.people[r.target]?,t.people[r.target]?].any
      (fun p => p.any (·.life == 2))
    if !(r.target < t.people.length && r.start >= stop && r.stop >= r.start &&
      r.stop <= t.transfers.length && r.turn >= last && bounds.contains (r.turn,r.closing) &&
      (r.turn != t.turn || t.phase == 5) && (if r.expired then dead else own || other)) then none else
    let d := if r.expired then 0 else haoDelta (haoCountAt s t h r.start) (haoCountAt s t r.target r.start)
    let slice := (t.transfers.drop r.start).take (r.stop-r.start)
    let valid := if d > 0 then
      slice.all (fun m => m.src == 0 && m.dst == hand r.target || m.src == 1 && m.dst == 0) &&
      (slice.filter (fun m => m.dst == hand r.target)).length == (min d (haoStockAt s t r.start)).toNat
      else slice.isEmpty
    if !(d == r.delta && valid && (d >= 0 || pending.isNone && t.actor == r.target)) then none else
    let next := orders.flatMap (fun a => if a != o then [a] else
      if r.expired || other then [] else [{a with ownDone := true}])
    haoOrdered s t h bounds next r.stop r.turn (if d < 0 then some (-d).toNat else pending) rs

def haoStep (s : Frame) (e : Entry) :=
  let t := e.next
  let a := e.action
  let h := t.generals.idxOf haoHero
  let b := s.generals.idxOf haoHero
  haoWindow s b && haoWindow t h &&
    if h >= t.people.length then s.pilot.haoOrders.isEmpty && t.pilot.haoOrders.isEmpty && t.pilot.haoReceipts.isEmpty else
    let selected := if haoChoose s && a.kind == 0 then (haoTargets s h)[a.choice]? else none
    let added := if selected.isSome then [{target := selected.getD 0,turn := s.turn,ownDone := false : HaoOrder}] else []
    let orders := s.pilot.haoOrders ++ added
    let card := if haoPay s && a.kind == 0 then
      ((s.people[s.actor]?.map (fun p => p.hand.filter (fun id => !s.pilot.haoPicked.contains id))).getD [])[a.choice]? else none
    let ids := s.pilot.haoPicked ++ card.toList
    (!haoChoose s || a.kind == 0 && (selected.isNone || !s.pilot.haoOrders.any (fun o => o.turn == s.turn))) &&
    (!haoPay s || card.isSome) &&
    if haoPay s && ids.length < s.pilot.haoCost then
      t.turn == s.turn && haoPay t && t.actor == s.actor && t.pilot.haoCost == s.pilot.haoCost &&
        t.pilot.haoPicked == ids && t.pilot.haoOrders == orders && t.pilot.haoReceipts.isEmpty && t.transfers.isEmpty
    else (!haoPay s || (((t.transfers.filter fun m => m.src == hand s.actor && m.dst == 1).take ids.length).map (·.id) == ids)) &&
      let bounds := haoBoundaries s t
      match haoOrdered s t h bounds orders 0 0 none t.pilot.haoReceipts with
      | none => false
      | some (remaining,pending) =>
        haoPay t == pending.isSome &&
        (pending.isNone || (t.pilot.haoCost == pending.getD 0 && t.pilot.haoPicked.isEmpty)) &&
        t.pilot.haoOrders == remaining &&
        (t.result != 0 || !remaining.any fun o => bounds.any fun (n,i) =>
          n < t.turn && (if !o.ownDone then n == o.turn && i == h else n > o.turn && i == o.target))

def louHero := "msgs-14393-classic"
def sandKey := louHero ++ "/sk-14394"
def jiyuKey := louHero ++ "/sk-14395"
def secondKey := jiyuKey ++ "/second"
def sandBonus (s : Frame) := (s.flags.filter (· == "guansha/14393")).length
def louGroup (id : Nat) := if (Deck.card id).family == 2 then 1 else (Deck.card id).family
def louActive (s : Frame) (h : Nat) :=
  h < s.people.length && s.owner == h && s.actor == h && s.phase == 3 && (s.people[h]?.map Person.life).getD 2 == 0
def louIDs (ids : List Nat) := decide ids.Nodup && ids.all (fun id => id < 162)
def louFrame (s : Frame) :=
  let h := s.generals.idxOf louHero
  let ids := s.pilot.louPending
  let m := s.pilot.louMenu
  louIDs ids && louIDs m && (!s.pilot.louResponse || s.prompt == 5 && ([1,3,4].contains s.demand || s.borrowUse)) &&
    if h >= s.people.length then !s.pilot.louSpent && ids.isEmpty && m.isEmpty && sandBonus s == 0 && !s.pilot.louResponse
    else (ids.isEmpty || s.owner == h && s.flags.contains jiyuKey) &&
      (m.isEmpty || louActive s h && s.prompt == 2 && s.count == m.length+1 && m == (s.people[h]?.map Person.hand).getD []) &&
      (sandBonus s == 0 || s.owner == h && s.pilot.louSpent)

def louStep (s : Frame) (e : Entry) :=
  let t := e.next
  let c := e.action
  let h := s.generals.idxOf louHero
  let stay := s.turn == t.turn
  let old := s.pilot.louPending
  let now := t.pilot.louPending
  let opts := s.pilot.louMenu
  let next := t.pilot.louMenu
  let replacing := c.kind == 1 && c.name == sandKey
  let invoke := c.kind == 1 && c.name == jiyuKey
  louFrame s && louFrame t && t.pilot.louSpent == (s.pilot.louSpent || replacing) &&
    (stay || now.isEmpty) && (!stay || replacing || sandBonus t == sandBonus s) &&
    if h >= s.people.length then !replacing && !invoke && opts.isEmpty && next.isEmpty && now.isEmpty
    else
      match s.people[h]? with
      | none => false
      | some p =>
        let own := hand h
        let gifts := (t.transfers.filter fun m => m.src == 2 && m.dst == own).map (·.id)
        let hit := fun id src => t.transfers.any (fun m => m.id == id && m.src == src && m.dst == 1)
        let fromDeck := louIDs gifts && gifts.all s.draw.contains
        if replacing then
          louActive s h && s.prompt == 3 && !s.pilot.louSpent && opts.isEmpty && next.isEmpty &&
            p.hand.length+p.equipment.length > 0 && p.hand.all (fun id => hit id own) &&
            p.equipment.all (fun id => hit id (own+1)) && gifts.length == p.hand.length+p.equipment.length &&
            fromDeck && gifts.all (fun id => louGroup id == 0) &&
            (!stay || sandBonus t == (gifts.map Deck.face).eraseDups.length && now == old)
        else if invoke then
          louActive s h && s.prompt == 3 && stay && !s.flags.contains jiyuKey && opts.isEmpty && !p.hand.isEmpty &&
            next == p.hand && t.prompt == 2 && t.transfers.isEmpty && now == old
        else if !opts.isEmpty then
          louActive s h && c.kind == 0 && stay && next.isEmpty &&
            if c.choice == opts.length then t.transfers.isEmpty && now == old && !t.flags.contains jiyuKey
            else match opts[c.choice]? with
              | none => false
              | some id =>
                let expected := [0,1,3].filter (fun f => f != louGroup id && s.draw.any (fun i => louGroup i == f))
                let again := s.flags.contains secondKey
                hit id own && fromDeck && t.flags.contains jiyuKey && gifts.map louGroup == expected &&
                  t.flags.contains secondKey == again && now == (if again then [] else gifts)
        else next.isEmpty &&
          if !stay then now.isEmpty else
            let usingCard := louActive s h && s.flags.contains jiyuKey && !old.isEmpty &&
              (c.kind == 2 || c.kind == 6 && s.pilot.louResponse)
            let left := if usingCard then old.filter (fun id => !c.costs.contains id) else old
            let unlocked := usingCard && left.isEmpty
            now == left && (!unlocked || !t.flags.contains jiyuKey && t.flags.contains secondKey) &&
              t.flags.contains secondKey == (s.flags.contains secondKey || unlocked) &&
              (unlocked || t.flags.contains jiyuKey == s.flags.contains jiyuKey)

def walk (s : Frame) (tickets : Tickets) : List Entry → Bool
  | [] => true
  | e :: es => louStep s e && xiaStep s e && closingStep s e && mouStep s e && zhenStep s e && chunStep s e && haoStep s e && conversionStep s e && mountedStep s e && commandStep s e && forcedReplyStep s e && raidStep s e && allocationStep s e tickets && Transfer.accepts s e.next e.action && walk e.next (issue s e tickets) es

def giftName (i : Nat) := Gift.normalized (Deck.face i)

-- Carry the target and ordered private selections through the trace. The
-- receiver's hand is sampled before the batch, never between its cards.
def inspectedGiftWalk (s : Frame) (target : Nat) (ids : List Nat) : List Entry → Bool
  | [] => true
  | e :: es =>
    let t := e.next
    let plan := (s.generals[s.actor]?.bind fun v => Gift.byTrigger v "activate").filter (·.payment == "absentNames")
    let key := (plan.map Gift.Plan.key).getD ""
    let tag := s.pilot.tag
    let n := e.action.choice
    let own := s.actor == s.owner && plan.isSome
    let keep := privateStep s t
    let handAt := fun i : Nat => (s.people[i]?.map (·.hand)).getD []
    let held := (handAt target).map giftName
    let opts := (handAt s.owner).filter fun i => !ids.contains i && !held.contains (giftName i)
    let seats := (available s (fun _ => true)).filter (· != s.owner)
    let selected := tag == "guoGift" && n < opts.length
    let valid :=
      if e.action.kind == 1 && (Gift.action e.action.name).any (·.payment == "absentNames") then
        own && e.action.name == key && keep && t.pilot.tag == "guoView"
      else if tag == "guoView" then
        own && keep && s.count == seats.length + 1 &&
          if n == seats.length then !t.flags.contains key && t.pilot.tag == ""
          else t.flags.contains key && t.pilot.tag == "guoGift"
      else if tag == "guoGift" then
        own && s.flags.contains key && s.count == opts.length + (if ids.isEmpty then 1 else 2) &&
          if selected then keep && t.pilot.tag == "guoGift"
          else if n == opts.length && !ids.isEmpty then
            t.pilot.tag == "guoRefill" && t.transfers.map (·.id) == ids &&
              t.transfers.all (fun m => m.src == hand s.owner && m.dst == hand target)
          else keep && t.pilot.tag == ""
      else if tag == "guoRefill" then
        let count := Gift.refill (ids.map Deck.face) (handAt s.owner).length
        own && s.count == 2 && t.pilot.tag == "" &&
          (t.transfers.filter (fun m => m.src == 0 && m.dst == hand s.owner)).length ==
            (if n == 0 then min count (s.draw.length + s.discard.length) else 0)
      else !["guoView","guoGift","guoRefill"].contains t.pilot.tag
    valid && inspectedGiftWalk t (if tag == "guoView" then seats[n]?.getD 0 else target)
      (if tag == "guoView" then [] else if selected then ids ++ [opts[n]?.getD 0] else ids) es

def returnGiftWalk (s : Frame) (cards : List Nat) : List Entry → Bool
  | [] => true
  | e :: es =>
    let t := e.next
    let fresh := t.transfers.filter fun m => e.action.kind != 3 && m.dst == 1 && (m.src == hand s.owner || m.src == hand s.owner + 1)
    let valid := if s.pilot.tag == "guoReturn" then
      s.generals[s.actor]?.any Gift.mayReturn && s.phase == 5 && s.prompt == 2 &&
      e.action.kind == 0 && s.count == s.pilot.returns.length + 1 &&
      s.pilot.returns.all (fun id => cards.contains id && s.discard.contains id) &&
      match s.pilot.returns[e.action.choice]? with
      | none => t.transfers.all (fun m => m.src != 1 || m.dst != hand s.owner)
      | some id => t.pilot.tag == "guoUse" && t.pilot.returns == [id] && t.transfers.length == 1 && t.transfers.all (fun m =>
        m.id == id && m.src == 1 && m.dst == hand s.owner && !m.bottom)
    else if s.pilot.tag == "guoUse" then
      s.actor == s.owner && s.phase == 5 && s.prompt == 2 && e.action.kind == 0 &&
      match s.pilot.returns with
      | [id] => e.action.choice + 1 == s.count || t.transfers.any (fun m =>
        m.id == id && m.src == hand s.owner && m.dst == 2)
      | _ => false
    else t.pilot.tag != "guoUse"
    valid && returnGiftWalk t (if t.turn == s.turn then cards ++ fresh.map (·.id) else []) es

-- Reconstruct both private menus from the authenticated frame. Commands
-- carry only indices, so no extra private material enters the save format.
def giftFlags (s : Frame) := s.flags.filter Gift.tracked

def giftCards (p : Person) (a : Gift.Plan) (ids : List Nat) :=
  if a.payment == "single" then Gift.attacks p.hand (fun i => Targeting.tag (Deck.face i))
  else
    let pool := (p.hand ++ p.equipment).filter fun i => !ids.contains i
    let paid := (ids.map fun i => (Deck.card i).rank).sum
    pool.filter fun i => paid ≤ a.goal &&
      Gift.usable (a.goal-paid) (Deck.card i).rank ((pool.erase i).map fun j => (Deck.card j).rank)

def giftPaid (s t : Frame) (a : Gift.Plan) (ids : List Nat) (target : Nat) :=
  let flag := Gift.paymentFlag a target
  let moves := t.transfers.filter (fun m => m.dst == hand target &&
    (m.src == hand s.owner || m.src == hand s.owner + 1))
  !s.flags.contains flag && t.flags == s.flags ++ [flag] &&
    moves.map (·.id) == ids &&
    match s.people[target]?, t.people[target]? with
    | some p, some q => q.hp == (if a.reward == "heal" then min (p.hp+a.amount) p.cap else p.hp)
    | _, _ => false

def giftWalk (s : Frame) (key : String) (ids : List Nat) : List Entry → Bool
  | [] => key == ""
  | e :: es =>
    let t := e.next
    let a := e.action
    let stay := t.owner == s.owner && t.actor == s.owner && t.turn == s.turn && t.phase == 3
    let keep := stay && privateStep s t && t.flags == s.flags
    if key == "" then
      if a.kind == 1 && (Gift.simple a.name).isSome then
        keep && t.prompt == 2 && giftWalk t a.name [] es
      else (if s.turn == t.turn then giftFlags s == giftFlags t else (giftFlags t).isEmpty) &&
        giftWalk t "" [] es
    else
      match s.people[s.owner]?, Gift.simple key with
      | some p, some plan =>
        let ready := if plan.payment == "rankSum" then
          (ids.map fun i => (Deck.card i).rank).sum == plan.goal else ids.length == 1
        let options := if ready then (available s (fun _ => true)).filter fun i =>
          i != s.owner && !s.flags.contains (Gift.paymentFlag plan i)
          else giftCards p plan ids
        p.general == plan.version && a.kind == 0 && s.actor == s.owner && s.prompt == 2 && !options.isEmpty &&
          s.count == options.length + 1 &&
          if a.choice == options.length then keep && t.prompt == 3 && giftWalk t "" [] es
          else match options[a.choice]? with
          | none => false
          | some i =>
            if ready then stay && giftPaid s t plan ids i && giftWalk t "" [] es
            else keep && t.prompt == 2 && giftWalk t key (ids ++ [i]) es
      | _,_ => false

def check (s : Frame) (es : List Entry) := s.pilot.silenced.isEmpty && s.pilot.silenceTarget?.isNone &&
  Intercept.walk s none es && Challenge.walk s none es && ActionProgram.walk s none es && gearWalk s none es && giftWalk s "" [] es && walk s [] es && returnGiftWalk s [] es && inspectedGiftWalk s 0 [] es
end OpenSha.PilotReplay
