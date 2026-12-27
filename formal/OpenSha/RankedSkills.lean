import OpenSha.ContestReplay
import OpenSha.Atlas
import OpenSha.Fleet
import OpenSha.Pilot
import OpenSha.Rong

import OpenSha.Kernel

namespace OpenSha.RankedSkills.Cai

def hero := "msgs-3807-classic"

structure Play where
  actor : Nat
  card : Nat
  face : String
  targets : List Nat
  deriving Lean.FromJson, DecidableEq

structure Row where
  stage : String
  branch : String
  actor : Option Nat
  patient : Option Nat
  cards : List Nat
  faces : List String
  targets : List (List Nat)
  played : Option Play
  deriving Lean.FromJson, DecidableEq

structure Payment where
  helper : Nat
  patient : Nat
  paid : List Nat

structure State where
  round : Option Nat := none
  pending : Option Payment := none
  turn : Nat := 0
  names : List String := []
  used : Nat := 0

def remember (s : Frame) (a : Command) (w : State) : State :=
  let name := Intent.effective a
  if s.phase == 3 && s.actor == s.owner && s.generals[s.actor]? == some hero &&
      (a.kind == 2 || (a.kind == 6 && (s.demand == 4 || s.borrowUse))) &&
      ["基本","锦囊"].contains (Intent.family name) then
    if w.turn == s.turn then {w with names := (w.names ++ [name]).take 2}
    else {w with turn := s.turn, names := [name], used := 0}
  else w

def quiet (r : Row) := r.branch.isEmpty && r.actor.isNone && r.played.isNone

def helpers (s : Frame) (patient : Nat) :=
  (List.range s.people.length).filter fun i =>
    i != s.actor && i != patient && s.people[i]?.any (·.life == 0)

theorem helper_excludes_both {s : Frame} {patient i : Nat} (h : i ∈ helpers s patient) :
    i ≠ s.actor ∧ i ≠ patient := by
  simp [helpers] at h
  exact h.2.1

def choose (s : Frame) (e : Entry) (r : Row) (w : State) : Option State := do
  let patient ← r.patient
  let t := e.next
  let seats := helpers s patient
  guard (s.generals[s.actor]? == some hero && s.people[patient]?.any (fun p => p.life == 1 && p.pending) &&
    w.round != some s.round && !seats.isEmpty && s.count == seats.length+1 &&
    r.cards.isEmpty && r.faces.isEmpty && r.targets.isEmpty && r.played.isNone)
  if e.action.choice == seats.length then
    guard (quiet r)
    return w
  let helper ← seats[e.action.choice]?
  let draws := t.transfers.filter (fun x => x.src == 0 && x.dst == 3+4*helper)
  guard (r.actor == some s.actor && r.branch == "draw" &&
    draws.length == min 4 (s.draw.length+s.discard.length) &&
    t.actor == helper && t.prompt == 2 && t.turn == s.turn)
  return {w with round := some s.round, pending := some ⟨helper,patient,[]⟩}

def peach (s : Frame) (cards : List Nat) :=
  cards.length == 4 && decide (cards.map (Intent.suit s)).Nodup &&
    Intent.gate s "@canRespond" "桃" && Intent.gate s "@canSave" "桃"

theorem four_suits {s : Frame} {cards : List Nat} (h : peach s cards) :
    cards.length = 4 ∧ (cards.map (Intent.suit s)).Nodup := by
  simp [peach] at h
  exact h.1.1

def pay (s : Frame) (e : Entry) (r : Row) (w : State) (p : Payment) : Option State := do
  let t := e.next
  let helper ← s.people[p.helper]?
  let pool := helper.hand ++ helper.equipment
  let left := pool.filter (fun id => !p.paid.contains id)
  guard (r.stage == "pay" && r.patient == some p.patient && s.actor == p.helper &&
    helper.life == 0 && s.people[p.patient]?.any (fun q => q.life == 1 && q.pending) &&
    r.cards == left && s.count == left.length && r.faces.isEmpty && r.targets.isEmpty)
  let card ← left[e.action.choice]?
  let paid := p.paid ++ [card]
  if paid.length < min 4 pool.length then
    guard (quiet r && t.actor == s.actor && t.turn == s.turn && t.prompt == 2 &&
      t.transfers.isEmpty && t.people == s.people.map (fun q => {q with changes := [], edits := []}))
    return {w with pending := some {p with paid}}
  let costs := (t.transfers.filter (fun x => x.src != 6+4*s.actor)).take paid.length
  guard (costs.map (·.id) == paid && costs.all (fun x => x.dst == 1 &&
    (x.src == 3+4*s.actor || x.src == 4+4*s.actor)) &&
    r.actor == some (s.generals.idxOf hero))
  if peach s paid then
    guard (r.branch == "peach" && r.played == some ⟨s.actor,paid.headD 162,"桃",[p.patient]⟩ &&
      t.people[p.patient]?.any (fun q => q.changes.any (fun d => d.kind == 2 && d.amount == 1)))
  else guard (r.branch == "discard" && r.played.isNone)
  return {w with pending := none}

def recall (s : Frame) (e : Entry) (r : Row) (w : State) : Option State := do
  let name ← w.names[w.used]?
  let i := e.action.choice
  guard (s.phase == 5 && s.turn == w.turn && s.owner == s.actor && s.generals[s.actor]? == some hero &&
    r.patient.isNone && s.count > 1 && r.cards.length+1 == s.count &&
    r.faces == List.replicate r.cards.length name && r.targets.length == r.cards.length &&
    r.cards.all s.activeHand.contains)
  if i == r.cards.length then
    guard (quiet r)
    return {w with used := w.names.length}
  let card ← r.cards[i]?
  let targets ← r.targets[i]?
  guard (r.actor == some s.actor && r.branch == (if w.used == 0 then "first" else "second") &&
    r.played == some ⟨s.actor,card,name,targets⟩ &&
    -- Harvest opens its market from the deck before paying the hand card.
    (e.next.transfers.find? (fun m => m.src != 0 || m.dst != 2)).any (fun x => x.id == card && x.src == 3+4*s.actor && x.dst == 2))
  return {w with used := w.used+1}

def step (s : Frame) (e : Entry) (r : Row) (w : State) : Option State := do
  if w.pending.isNone && r.stage == "" then
    guard (r == ⟨"","",none,none,[],[],[],none⟩)
    return remember s e.action w
  guard (s.prompt == 2 && e.action.kind == 0 && e.action.actor == s.actor)
  if let some p := w.pending then pay s e r w p
  else if r.stage == "choose" then choose s e r w
  else if r.stage == "commit" then recall s e r w
  else none

def walk (s : Frame) (w : State) : List Entry → List Row → Bool
  | [], [] => s.result == 0 || w.pending.isNone
  | e :: es, r :: rs =>
    match step s e r w with
    | some next => walk e.next next es rs
    | none => false
  | _, _ => false

def check (version : Option String) (s : Frame) (es : List Entry) (rows : Option (List Row)) :=
  if version == some hero then rows.any (walk s {} es) else rows.isNone

end OpenSha.RankedSkills.Cai

namespace OpenSha.RankedSkills

-- Seat identities are absent in pairs. Marker 4 cannot grant a lord skill.
-- The contest trace supplies the team result, while the skill projection
-- also contains the hidden cards and continuation fields.
structure Record where
  game : Contest.Replay.Record
  initial : Frame
  moves : List Entry
  cai : Option (List Cai.Row)
  deriving Lean.FromJson

def same (s : Frame) (c : Contest.Replay.Snapshot) : Bool :=
  s.revision == c.revision && s.first == c.first && s.actor == c.actor &&
  s.round == c.round && s.result == c.result && (s.prompt == 1) == c.draft &&
  s.people.length == c.seats.length && s.cards.length == 162 && Inventory.board s == c.locations &&
  (s.people.zip c.seats).all fun (a,b) =>
    a.role == 4 && a.general == b.general && a.vitals == b.vitals

-- The shared selection check requires the chosen payment as a prefix.
-- No other move may quietly give the slash away on take, pass or decline.
def slashDisposition (s : Frame) (e : Entry) :=
  let choice := e.action.choice
  s.pilot.tag != "loyalty" ||
    (choice+1 < s.count && (s.pilot.dodges.isEmpty || choice%2 == 1)) ||
    !e.next.transfers.any (fun m => m.src == 2 && Routing.kind m.dst == 3 && s.pilot.slash.contains m.id)

-- A separate ranked-only check for the fixed classic Jie Guo Jia pilot.
-- Menu ordering is reconstructed from actual hand, living seats and resolving cards.
-- The published host trace identifies the tagged decision window; this does not
-- prove that a host can never omit an entire trigger window.
def guojiaTag (s : Frame) :=
  ["h4Envy", "h4Draw", "h4Gift0", "h4Gift1"].contains s.pilot.tag

def guojiaCheck (s : Frame) (e : Entry) :=
  if !guojiaTag s then true else
  let t := e.next
  let c := e.action
  let hand := 3 + 4*s.actor
  let owned := s.people[s.actor]?
  let alive := (List.range s.people.length).filter fun i =>
    i != s.actor && s.people[i]?.any (fun x => x.life == 0)
  let options := (owned.map (·.hand)).getD [] |>.flatMap fun card =>
    alive.map fun seat => (card,seat)
  let received := t.transfers.filter fun m => m.src == 2 && m.dst == hand
  let drawn := t.transfers.filter fun m => m.src == 0 && m.dst == hand
  let gifted := t.transfers.filter fun m => m.src == hand && alive.any (fun i => m.dst == 3+4*i)
  let own := owned.any (fun p => p.general == "msgs-2048-classic" && p.life == 0)
  own && s.prompt == 2 && c.kind == 0 && c.actor == s.actor &&
  if s.pilot.tag == "h4Envy" then
    s.count == 2 && (if c.choice == 0 then
      s.resolving.getLast?.any (fun id => received.head?.any (fun m => m.id == id))
      else received.isEmpty)
  else if s.pilot.tag == "h4Draw" then
    s.count == 2 && (if c.choice == 0 then
      drawn.length == min 2 (s.draw.length+s.discard.length) &&
      (t.pilot.tag != "h4Gift1")
      else drawn.isEmpty && t.pilot.tag != "h4Gift0" && t.pilot.tag != "h4Gift1")
  else
    s.count == options.length + 1 &&
    match options[c.choice]? with
    | none => gifted.isEmpty && t.pilot.tag != "h4Gift0" && t.pilot.tag != "h4Gift1"
    | some (card,seat) => gifted.head?.any (fun m => m.id == card && m.dst == 3+4*seat) &&
      (if s.pilot.tag == "h4Gift1" then t.pilot.tag != "h4Gift0" && t.pilot.tag != "h4Gift1"
       else t.pilot.tag != "h4Gift0")

def dianCheck (s : Frame) (e : Entry) :=
  if s.pilot.tag != "h4Assault" then true else
  let t := e.next
  let c := e.action
  match s.people[s.actor]? with
  | none => false
  | some p =>
    let options : List (Option Nat × Nat) := ([none] ++ ((p.hand ++ p.equipment).filter (fun id => Deck.gear id == "weapon")).map some).flatMap fun (card : Option Nat) =>
      let paid := card.toList
      (List.range s.people.length).filterMap fun seat => do
        let q : Person ← s.people[seat]?
        guard (seat != s.actor && q.life == 0 && !s.flags.contains ("msgs-1065-classic/sk-4656-" ++ toString seat) &&
          decide (Intent.distance s s.actor seat p q paid ≤ Intent.reach s s.actor p paid))
        return (card,seat)
    p.general == "msgs-1065-classic" && p.life == 0 && s.actor == s.owner && s.phase == 3 && s.prompt == 2 && c.kind == 0 && c.actor == s.actor &&
    s.count == options.length+1 &&
    match options[c.choice]? with
    | none => t.flags == s.flags && t.people[s.actor]?.any (fun (q : Person) => q.changes.isEmpty)
    | some (card,seat) =>
      t.flags.contains ("msgs-1065-classic/sk-4656-" ++ toString seat) &&
      t.people[seat]?.any (fun (q : Person) => q.changes.any (fun d => d.kind == 0 && d.amount == 1)) &&
      (match card with
      | none => t.people[s.actor]?.any (fun (q : Person) => q.changes.any (fun d => d.kind == 1 && d.amount == 1))
      | some id => t.transfers.any (fun m => m.id == id && m.dst == 1 && (m.src == 3+4*s.actor || m.src == 4+4*s.actor)))

-- These checks bind real menu and card-payment transitions, not a theorem that
-- an adversarial host cannot omit the complete skill window.
def xunCheck (s : Frame) (e : Entry) := Id.run do
  let tag := s.pilot.tag
  if !["h4XunTarget","h4XunFirst","h4XunSecond","h4XunVictim","h4XunDraw"].contains tag then return true
  let t := e.next
  let c := e.action
  let hero := "msgs-2153-classic"
  let k := hero++"/sk-4658"
  let a := s.generals.idxOf hero
  let some p := s.people[a]? | return false
  if p.general != hero || p.life != 0 || s.prompt != 2 || c.kind != 0 || c.actor != s.actor then return false
  let alive := (List.range s.people.length).filter fun i => s.people[i]?.any (·.life == 0)
  let hit := fun i => t.people[i]?.any (fun (q : Person) => q.changes.any (fun d => d.kind == 0 && d.amount == 1))
  if tag == "h4XunDraw" then
    if s.actor != a || s.count != alive.length+1 then return false
    match alive[c.choice]? with
    | none => return !(t.transfers.any (fun m => m.src == 0 && Routing.kind m.dst == 3))
    | some i =>
      let some q := s.people[i]? | return false
      let drawn := t.transfers.filter fun m => m.src == 0 && Routing.kind m.dst == 3
      let n := min 2 (s.draw.length+s.discard.length)
      let bonus := if q.hand.length+n < q.cap && s.draw.length+s.discard.length > n then 1 else 0
      return drawn.map (·.dst) == List.replicate n (3+4*i) ++ List.replicate bonus (3+4*a)
  if s.owner != a || s.phase != 3 then return false
  if tag == "h4XunTarget" then
    let eligible := alive.filter fun i => i != a && s.people[i]?.any (fun q => q.hp > p.hp && !q.hand.isEmpty && !Intent.has q "谦节")
    if s.actor != a || s.flags.contains k || p.hand.isEmpty || s.count != eligible.length+1 then return false
    match eligible[c.choice]? with
    | none => return !t.flags.contains k && t.pilot.tag != "h4XunFirst" && t.transfers.isEmpty
    | some i => return t.pilot.tag == "h4XunFirst" && t.pilot.xunTarget == some [i] && t.actor == a && t.transfers.isEmpty
  let [i] := s.pilot.xunTarget.getD [] | return false
  let some q := s.people[i]? | return false
  if i == a || q.life != 0 then return false
  if tag == "h4XunFirst" then
    let some card := p.hand[c.choice]? | return false
    return s.actor == a && q.hp > p.hp && !s.flags.contains k && s.count == p.hand.length &&
      t.pilot.tag == "h4XunSecond" && t.actor == i && t.pilot.xunTarget == some [i] && t.pilot.xunCard == some [card] && t.transfers.isEmpty
  let victims := alive.filter fun j => j != i && s.people[j]?.any (fun r => decide (Intent.distance s i j q r [] ≤ Intent.reach s i q []))
  if tag == "h4XunVictim" then
    let some j := victims[c.choice]? | return false
    return s.actor == a && s.flags.contains k && s.count == victims.length && hit j
  let [card] := s.pilot.xunCard.getD [] | return false
  let some other := q.hand[c.choice]? | return false
  if s.actor != i || q.hp <= p.hp || s.flags.contains k || !p.hand.contains card || s.count != q.hand.length then return false
  let paid := t.transfers.filter fun m => m.dst == 1 && (m.id == card || m.id == other)
  let win := (Deck.card card).rank > (Deck.card other).rank
  return paid.map (fun m => (m.id,m.src)) == [(card,3+4*a),(other,3+4*i)] && t.flags.contains k &&
    (if win then (if victims.isEmpty then t.pilot.tag != "h4XunVictim" else t.pilot.tag == "h4XunVictim" && t.pilot.xunTarget == some [i])
     else hit a && t.pilot.tag != "h4XunVictim")

-- Li Tong deposits only from the authenticated owner's own hand/equipment,
-- through the table. This checks observed physical deposits, not that an
-- arbitrary producer can never omit a complete trigger or the release event.
def fengDepositCheck (s : Frame) (e : Entry) :=
  let a := s.generals.idxOf "msgs-3990-classic"
  if a >= s.people.length then true else
  let zone := 43+a
  let ms := e.next.transfers
  (ms.zipIdx).all fun (m,i) =>
    m.dst != zone || (s.actor == a && s.prompt == 2 && e.action.kind == 0 &&
      e.action.actor == a && m.src == 2 &&
      (ms.take i).any (fun k => k.id == m.id && k.dst == 2 &&
         (k.src == 3+4*a || k.src == 4+4*a)))

-- 17 ordinary ABBA starting draws precede Mi Zhu's dynamic cap bonus.
-- The observation follows the existing initial-deal schedule, not identity lord status.
def miOpeningCheck (s : Frame) (e : Entry) :=
  let t := e.next
  let a := t.generals.idxOf "msgs-2762-classic"
  if s.prompt != 1 || t.prompt == 1 || a >= t.people.length then true else
  match t.people[a]? with
  | none => false
  | some p => ((t.transfers.drop 17).take p.cap).map (fun m => (m.src,m.dst)) == List.replicate p.cap (0,3+4*a)

-- Exact DSL binding for Wu Ban; no generic pack promotion or mutable host rule.
def wuKey := "msgs-13406-classic/sk-13408"
def wuRules : Ruleset.Library := [
  ⟨134081,"@targetInRange",.skill wuKey,⟨0,0,false⟩,[.isActor .owner,.isCard "杀"],some (.fix 1),.skip⟩,
  ⟨134082,"@targetInRange",.skill wuKey,⟨0,0,false⟩,[.isActor .owner,.isCard "火杀"],some (.fix 1),.skip⟩,
  ⟨134083,"@targetInRange",.skill wuKey,⟨0,0,false⟩,[.isActor .owner,.isCard "雷杀"],some (.fix 1),.skip⟩,
  ⟨134084,"@cardUsable",.skill wuKey,⟨0,0,false⟩,[.isActor .owner],some (.add 1),.skip⟩]
-- loadPack(true, source) prepends the generated standard library and sorts
-- by id. The current complete sequence is already strictly ascending; this
-- theorem fails if either source library changes its ordering or IDs.
def wuExpectedBook : Ruleset.Library := Ruleset.standard.rules ++ wuRules
theorem wuBook_order : wuExpectedBook.map (·.id) =
    [1,2,3,4,5,6,7,8,134081,134082,134083,134084] := by decide

def wuCheck (s : Frame) (e : Entry) :=
  let t := e.next
  let a := s.generals.idxOf "msgs-13406-classic"
  if !s.generals.contains "msgs-13406-classic" && !t.generals.contains "msgs-13406-classic" then true else
  decide (s.book = wuExpectedBook ∧ t.book = wuExpectedBook) &&
  (if s.owner == a && s.actor == a && s.phase == 3 && e.action.kind == 2 &&
      ["杀","火杀","雷杀"].contains (Intent.effective e.action) && t.turn == s.turn then
    (t.flags.filter (· == wuKey)).length == min 2 ((s.flags.filter (· == wuKey)).length+1)
   else true)

-- Mao Jie uses the unmodified base book. Reconstruct visible target order
-- and physical discard sources (none denotes a foreign blind hand).
def maoDiscardOptions (s : Frame) (a : Nat) : List (Nat × Option Nat) :=
  (List.range s.people.length).flatMap fun i =>
    match s.people[i]? with
    | none => []
    | some p =>
      if p.life != 0 then [] else
      (if i == a then p.hand.map (fun id => (i,some id))
       else if p.hand.isEmpty then [] else [(i,none)]) ++
      (p.equipment ++ p.delays).map (fun id => (i,some id))

def maoMenu (s : Frame) (e : Entry) (a : Nat) :=
  let t := e.next
  let tag := s.pilot.tag
  let suits := s.pilot.maoSuits.getD []
  let expected := if tag == "maoDraw" then 2 else if tag == "maoDiscard" then 3 else 4
  let targets := (List.range s.people.length).filter fun i =>
    s.people[i]?.any (·.life == 0) && (tag != "maoDamage" || i != a)
  let opts : List (Nat × Option Nat) := if tag == "maoDiscard" then maoDiscardOptions s a
    else targets.map (fun i => (i,none))
  s.prompt == 2 && s.owner == a && s.actor == a && s.phase == 3 &&
  e.action.kind == 0 && e.action.actor == a && suits.length == expected &&
  decide suits.Nodup && suits.all (· < 4) && s.count == opts.length+1 &&
  match opts[e.action.choice]? with
  | none => e.action.choice == opts.length && t.transfers.isEmpty && t.people.all (fun p => p.changes.isEmpty)
  | some (i,card) =>
    if tag == "maoDraw" then
      (t.transfers.filter fun m => m.src == 0 && m.dst == 3+4*i).length ==
        min 2 (s.draw.length+s.discard.length)
    else if tag == "maoDamage" then
      i != a && t.people[i]?.any (fun p => p.changes.any (fun d => d.kind == 0 && d.amount == 1))
    else
      match s.people[i]? with
      | none => false
      | some p =>
        let removed := t.transfers.filter fun m => m.dst == 1 &&
          [3+4*i,4+4*i,5+4*i].contains m.src
        match removed with
        | [m] =>
          match card with
          | none => i != a && m.src == 3+4*i && p.hand.contains m.id
          | some id => id == m.id &&
            ((m.src == 3+4*i && i == a && p.hand.contains id) ||
             (m.src == 4+4*i && p.equipment.contains id) ||
             (m.src == 5+4*i && p.delays.contains id))
        | _ => false

def maoCheck (s : Frame) (e : Entry) :=
  let t := e.next
  let hero := "msgs-2828-classic"
  let a := s.generals.idxOf hero
  if !s.generals.contains hero && !t.generals.contains hero then true else
  decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
  (if ["maoDraw","maoDiscard","maoDamage"].contains s.pilot.tag then maoMenu s e a else true) &&
  (if s.owner == a && s.actor == a && s.phase == 3 && e.action.kind == 2 &&
      e.action.costs.length == 1 && t.turn == s.turn && t.phase == 3 then
    let after := t.pilot.maoSuits.getD []
    (s.pilot.maoSuits.getD []).all after.contains &&
      after.contains (Intent.suit s (e.action.costs.headD 162)).toNat &&
      decide after.Nodup && after.all (· < 4)
   else true)

-- 急盟: exact source and mandatory, physical HP-sized return. No hidden
-- hand identity is supplied by the choice. 率言 uses the existing Closing
-- contract, including the recalculated compulsory discard after the gift.
def dengPactOptions (s : Frame) (a : Nat) : List (Nat × Option Nat) :=
  (List.range s.people.length).flatMap fun i =>
    match s.people[i]? with
    | none => []
    | some p => if i == a || p.life != 0 then [] else
      (if p.hand.isEmpty then [] else [(i,none)]) ++ p.equipment.map (fun id => (i,some id))

def dengPactCheck (s : Frame) (e : Entry) (a : Nat) :=
  let t := e.next
  let opts := dengPactOptions s a
  s.prompt == 2 && s.actor == a && s.owner == a && s.phase == 3 &&
  e.action.kind == 0 && s.count == opts.length+1 &&
  match opts[e.action.choice]? with
  | none => e.action.choice == opts.length && t.transfers.isEmpty && t.pilot.tag != "dengReturn"
  | some (j,card) =>
    match s.people[j]?, t.people[a]? with
    | some p, some q =>
      let paid := t.transfers.filter (fun m => m.dst == 3+4*a &&
        (m.src == 3+4*j || m.src == 4+4*j))
      let n := min q.hp.toNat (q.hand.length+q.equipment.length)
      match paid with
      | [m] =>
        (match card with
         | none => m.src == 3+4*j && p.hand.contains m.id
         | some id => m.src == 4+4*j && m.id == id && p.equipment.contains id) &&
        t.pilot.tag == "dengReturn" && t.actor == a && t.turn == s.turn &&
        t.pilot.dengTarget == some j && t.pilot.dengSelected == some [] &&
        t.pilot.dengCount == some n && n > 0
      | _ => false
    | _, _ => false

def dengReturnCheck (s : Frame) (e : Entry) (a : Nat) :=
  let t := e.next
  match s.people[a]?, s.pilot.dengTarget, s.pilot.dengSelected, s.pilot.dengCount with
  | some p, some j, some ids, some n =>
    let pool := p.hand ++ p.equipment
    let left := pool.filter (fun id => !ids.contains id)
    s.prompt == 2 && s.actor == a && s.owner == a && s.phase == 3 &&
    e.action.kind == 0 && j != a && s.people[j]?.any (fun (p : Person) => p.life == 0) &&
    n == min p.hp.toNat pool.length && ids.length < n && decide ids.Nodup &&
    ids.all pool.contains && s.count == left.length &&
    match left[e.action.choice]? with
    | none => false
    | some card =>
      let selected := ids ++ [card]
      if selected.length < n then
        t.pilot.tag == "dengReturn" && t.turn == s.turn && t.actor == a &&
        t.pilot.dengTarget == some j && t.pilot.dengCount == some n &&
        t.pilot.dengSelected == some selected && t.transfers.isEmpty
      else
        let pay : List Routing.Move := t.transfers.filter (fun (m : Routing.Move) => m.dst == 3+4*j &&
          (m.src == 3+4*a || m.src == 4+4*a))
        pay.map (fun (m : Routing.Move) => m.id) == selected && pay.all (fun (m : Routing.Move) =>
          (m.src == 3+4*a && p.hand.contains m.id) ||
          (m.src == 4+4*a && p.equipment.contains m.id)) &&
        t.pilot.tag != "dengReturn"
  | _, _, _, _ => false

def dengCheck (s : Frame) (e : Entry) :=
  let t := e.next
  let hero := "msgs-2797-classic"
  let a := s.generals.idxOf hero
  if !s.generals.contains hero && !t.generals.contains hero then true else
  decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
  (if s.pilot.tag == "dengPact" then dengPactCheck s e a
   else if s.pilot.tag == "dengReturn" then dengReturnCheck s e a else true) &&
  (if Closing.stage s || t.pilot.tag == "dengOffer" || (e.action.kind == 4 && Closing.ready s)
   then decide (Closing.Required s t e.action) else true)

-- The historic brothers pilot shares the existing conversion ledger, but the
-- ranked projection also binds each material to its actual physical payment.
def brothersCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let hero := "msgs-2468-classic"
  if !(s.generals.contains hero || t.generals.contains hero) then true else
  decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
  PilotReplay.yizanStep s e &&
  if (e.action.kind == 2 || e.action.kind == 6) && e.action.choice == 2469 then
    let a := e.action.actor
    match s.people[a]? with
    | none => false
    | some p =>
      let paid : List Routing.Move := t.transfers.filter (fun (m : Routing.Move) =>
        m.dst == 2 && (m.src == 3+4*a || m.src == 4+4*a))
      p.general == hero && Yizan.paid a s.pilot.longyuan (p.hand ++ p.equipment) e.action &&
      paid.map (fun (m : Routing.Move) => m.id) == e.action.costs &&
      paid.all (fun (m : Routing.Move) => (m.src == 3+4*a && p.hand.contains m.id) ||
        (m.src == 4+4*a && p.equipment.contains m.id))
  else true

def zhongHero := "msgs-263-classic"
def zhongExpel := zhongHero ++ "/sk-273"
def zhongFlag (seq point : Nat) := zhongHero ++ "/sk-264/" ++ toString seq ++ "/" ++ toString point

def zhongDraw (t : Frame) (a : Nat) :=
  (t.transfers.filter (fun (m : Routing.Move) => m.src == 0 && m.dst == 3+4*a)).length

def zhongIncoming (s t : Frame) (a : Nat) :=
  if t.pilot.tag == "zhongOffer" then
    match t.pilot.zhongHit,t.pilot.zhongPoint,t.pilot.zhongAmount,t.people[a]? with
    | some seq,some point,some amount,some p =>
      t.actor == a && t.prompt == 2 && t.count == 2 && p.life == 0 &&
      point < amount && !t.flags.contains (zhongFlag seq point) &&
      if s.pilot.zhongHit == some seq && ["zhongOffer","zhongStore"].contains s.pilot.tag then
        s.pilot.zhongPoint.map (·+1) == some point && s.pilot.zhongAmount == some amount
      else point == 0 && p.changes.any (fun (d : Health.Delta) => d.kind == 0 && d.amount == amount)
    | _,_,_,_ => false
  else true

def zhongStep (s : Frame) (e : Entry) (a : Nat) (p q : Person) : Bool :=
  let t := e.next
  let c := e.action
  let tag := s.pilot.tag
  let ms := t.transfers
  let zone := 43+a
  let deposited := ms.filter (fun (m : Routing.Move) => m.dst == zone)
  let spent := ms.filter (fun (m : Routing.Move) => m.src == zone)
  let woke := !p.awakened && q.awakened
  let wake := tag == "zhongWake"
  let expel := tag == "zhongExpel"
  (deposited.isEmpty || tag == "zhongStore") &&
  (spent.isEmpty || expel || q.life == 2) &&
  (if p.awakened then q.awakened else woke == wake) &&
  (if t.pilot.tag == "zhongWake" then
    !q.awakened && q.life == 0 && q.fields.length >= 3 && t.phase == 0 && t.actor == a && t.owner == a &&
    t.ticks.contains ⟨2,0⟩ && t.count == (if q.hp < q.cap then 2 else 1)
   else true) &&
  zhongIncoming s t a &&
  (if t.pilot.tag == "zhongStore" then tag == "zhongOffer" && c.kind == 0 && c.choice == 0 else true) &&
  (if t.pilot.tag == "zhongExpel" then c.kind == 1 && c.name == zhongExpel else true) &&
  (if ["zhongOffer","zhongStore"].contains t.pilot.tag then
    t.pilot.zhongHit.isSome && t.pilot.zhongPoint.isSome && t.pilot.zhongAmount.isSome
   else t.pilot.zhongHit.isNone && t.pilot.zhongPoint.isNone && t.pilot.zhongAmount.isNone) &&
  (if tag == "zhongOffer" then
    match s.pilot.zhongHit,s.pilot.zhongPoint,s.pilot.zhongAmount with
    | some seq,some point,some amount =>
      s.actor == a && c.kind == 0 && s.prompt == 2 && s.count == 2 &&
      point < amount && !s.flags.contains (zhongFlag seq point) &&
      if c.choice == 0 then
        t.pilot.tag == "zhongStore" && t.actor == a && t.prompt == 2 &&
        t.pilot.zhongHit == some seq && t.pilot.zhongPoint == some point &&
        t.pilot.zhongAmount == some amount && t.flags.contains (zhongFlag seq point) &&
        zhongDraw t a == 1 && q.fields == p.fields && t.count == q.hand.length
      else c.choice == 1 && !t.flags.contains (zhongFlag seq point) && t.pilot.tag != "zhongStore"
    | _,_,_ => false
  else if tag == "zhongStore" then
    match p.hand[c.choice]? with
    | none => false
    | some id => s.actor == a && s.prompt == 2 && c.kind == 0 && s.count == p.hand.length &&
      q.fields == p.fields ++ [id] && deposited.map (fun (m : Routing.Move) => m.id) == [id] &&
      ms.head? == some ⟨id,3+4*a,2,false⟩ && ms[1]? == some ⟨id,2,zone,false⟩
  else if wake then
    s.actor == a && s.owner == a && s.phase == 0 && !p.awakened && p.fields.length >= 3 &&
    c.kind == 0 && q.cap+1 == p.cap && q.changes.any (fun (d : Health.Delta) => d.kind == 3 && d.amount == 1) &&
    if c.choice == 0 then zhongDraw t a >= 2 && !q.changes.any (fun d => d.kind == 2)
    else c.choice == 1 && p.hp < p.cap && q.changes.any (fun (d : Health.Delta) => d.kind == 2 && d.amount == 1)
  else if c.kind == 1 && c.name == zhongExpel then
    s.actor == a && s.owner == a && s.phase == 3 && p.awakened && !p.fields.isEmpty &&
    !s.flags.contains zhongExpel && t.pilot.tag == "zhongExpel" && t.actor == a && ms.isEmpty
  else if expel then
    let seats := (List.range s.people.length).filter (fun i => s.people[i]?.any (fun (r : Person) => r.life == 0))
    let opts := p.fields.flatMap (fun id => seats.map (fun j => (id,j)))
    s.actor == a && s.owner == a && s.phase == 3 && c.kind == 0 && p.awakened &&
    !s.flags.contains zhongExpel && s.count == opts.length+1 &&
    match opts[c.choice]? with
    | none => c.choice == opts.length && spent.isEmpty && !t.flags.contains zhongExpel
    | some (id,j) =>
      match s.people[j]?, t.people[j]? with
      | some r, some r' =>
        let strike := j != a && r.hand.length+2 > p.hand.length
        spent == [⟨id,zone,1,false⟩] && q.fields == p.fields.filter (· != id) &&
        zhongDraw t j == 2 && (t.turn != s.turn || t.flags.contains zhongExpel) &&
        r'.changes.any (fun (d : Health.Delta) => d.kind == 0 && d.amount == 1) == strike
      | _,_ => false
  else true)

def zhongCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let a := s.generals.idxOf zhongHero
  if !s.generals.contains zhongHero && !t.generals.contains zhongHero then true else
  decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
  if a >= s.people.length then true else
  match s.people[a]?,t.people[a]? with
  | some p,some q => Kernel.awakenedOK p q && zhongStep s e a p q
  | _,_ => false

def aligned (s : Frame) : List Entry → List Contest.Replay.Step → Bool
  | [], [] => true
  | e :: es, t :: ts =>
    e.action.actor == t.actor && e.action.stamp == t.stamp &&
    (if s.prompt == 1 then t.pick == some e.action.choice else t.pick.isNone) &&
    Kernel.authorizes s e.action && e.next.transfers == t.moves && slashDisposition s e && guojiaCheck s e && dianCheck s e && xunCheck s e && fengDepositCheck s e && miOpeningCheck s e && wuCheck s e && maoCheck s e && dengCheck s e && brothersCheck s e && zhongCheck s e &&
    t.moves.all (fun m => !(m.src == 1 && Routing.kind m.dst == 3) ||
      -- PilotReplay.selection separately binds every dodge to the preceding
      -- physical response ticket, ballot index and eligible recipient.
      (s.pilot.tag == "loyalty" && PilotReplay.loyal s && Kernel.reclaim s e.next) ||
      (s.pilot.tag == "guoReturn" && s.generals[s.actor]? == some "msgs-17464-classic" &&
       s.pilot.returns[e.action.choice]? == some m.id && m.dst == 3+4*s.owner)) &&
    same e.next t.next && aligned e.next es ts
  | _, _ => false

def verify (r : Record) (complete : Bool) :=
  let s := r.initial
  let es := r.moves
  r.game.ranked.isSome && Contest.Replay.verify r.game complete &&
    same s r.game.initial && aligned s es r.game.steps &&
    Fleet.check s none es && Atlas.check s es && Rong.walk s .idle es &&
    s.pilot == {} && PilotReplay.check s es &&
    Cai.check (r.game.ranked.map (·.versionKey)) s es r.cai

theorem contest_verified (r : Record) (h : verify r true) :
    Contest.Replay.verify r.game true ∧ aligned r.initial r.moves r.game.steps := by
  simp only [verify,Bool.and_eq_true] at h
  exact ⟨h.1.1.1.1.1.1.1.1.2,h.1.1.1.1.1.1.2⟩

end OpenSha.RankedSkills
