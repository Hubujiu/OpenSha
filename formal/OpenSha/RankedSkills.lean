import OpenSha.ContestReplay
import OpenSha.Atlas
import OpenSha.Fleet
import OpenSha.Pilot
import OpenSha.Rong

import OpenSha.Kernel
import OpenSha.Chen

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
  s.pilot.duOwner == c.duOwner && s.pilot.duHolder == c.duHolder && s.pilot.duCards == c.duCards &&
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

def duHero := "msgs-3776-classic"
def duPostFlag := duHero ++ "/sk-3778"
def duFlags (s : Frame) := s.flags.filter (·.startsWith "andong/")
def duHeart (id : Nat) := (Deck.card id).suit == 1

def duBountySame (s t : Frame) :=
  s.pilot.duOwner == t.pilot.duOwner && s.pilot.duHolder == t.pilot.duHolder && s.pilot.duCards == t.pilot.duCards

def duHitSame (s t : Frame) :=
  s.pilot.duSource == t.pilot.duSource && s.pilot.duTarget == t.pilot.duTarget &&
  s.pilot.duAmount == t.pilot.duAmount && s.pilot.duSlash == t.pilot.duSlash && s.pilot.duCard == t.pilot.duCard

def duAlive (s : Frame) (a : Nat) := s.people[a]?.any (fun (p : Person) => p.life == 0)
def duDamage (s : Frame) (a n : Nat) :=
  s.people[a]?.any (fun (p : Person) => p.changes.any (fun (d : Health.Delta) => d.kind == 0 && d.amount == n))
def duTargets (s : Frame) (a : Nat) := (List.range s.people.length).filter (fun j => j != a && duAlive s j)
def duHearts (s : Frame) (a : Nat) :=
  ((s.people[a]?.map (fun (p : Person) => p.hand ++ p.equipment)).getD []).filter duHeart
def duHitOK (t : Frame) :=
  match t.pilot.duSource,t.pilot.duTarget,t.pilot.duAmount,t.pilot.duSlash with
  | some i,some j,some n,some _ => i != j && duAlive t i && duAlive t j && n>0 &&
    t.pilot.duCard.all (fun id => t.resolving.contains id)
  | _,_,_,_ => false

def duIncoming (s : Frame) (e : Entry) (a : Nat) : Bool :=
  let t := e.next
  let c := e.action
  let tag := t.pilot.tag
  if tag == "duOffer" then
    duHitOK t && t.pilot.duTarget == some a && t.actor == a && t.prompt == 2 && t.count == 2
  else if tag == "duAnswer" then
    s.pilot.tag == "duOffer" && c.kind == 0 && c.choice == 0 &&
    duHitOK t && duHitSame s t && t.pilot.duSource == some t.actor && t.prompt == 2 && t.count == 2
  else if tag == "duInspect" then
    s.pilot.tag == "duAnswer" && c.kind == 0 && c.choice == 0 &&
    duHitOK t && duHitSame s t && t.actor == a && t.prompt == 2 && t.count == 1
  else if tag == "duPost" then
    t.actor == a && t.owner == a && t.phase == 3 && t.ticks.contains ⟨2,3⟩ &&
    t.pilot.duCards.isNone && !t.flags.contains duPostFlag && !(duHearts t a).isEmpty &&
    t.count == (duTargets t a).length+1
  else if tag == "duClaim" then
    match t.pilot.duTarget,t.pilot.duAmount,t.pilot.duCards,t.pilot.duCard with
    | some j,some n,some cards,some id =>
      duHitOK t && t.pilot.duSource == some t.actor && t.pilot.duSlash == some true &&
      t.pilot.duOwner == some a && t.pilot.duHolder == some j && t.count == cards.length+1 &&
      ["杀","火杀","雷杀"].contains (Deck.face id) && duDamage t j n
    | _,_,_,_ => false
  else true

def duFlagCheck (s : Frame) (e : Entry) :=
  let t := e.next
  let previous := if s.turn == t.turn then duFlags s else []
  let flag := "andong/" ++ toString s.actor
  let fresh := s.pilot.tag == "duAnswer" && e.action.kind == 0 && e.action.choice == 1 && s.turn == t.turn
  duFlags t == (if fresh && !previous.contains flag then previous ++ [flag] else previous)

def duClear (t : Frame) :=
  t.pilot.duOwner.isNone && t.pilot.duHolder.isNone && t.pilot.duCards.isNone

def duAttachment (m : Routing.Move) := m.src >= 43 || m.dst >= 43

def duTransferPair (id src dst : Nat) : List Routing.Move := [⟨id,src,2,false⟩,⟨id,2,dst,false⟩]

def duBountyStep (s : Frame) (e : Entry) (a : Nat) : Bool :=
  let t := e.next
  let c := e.action
  let tag := s.pilot.tag
  let attached := t.transfers.filter duAttachment
  match s.pilot.duHolder,s.pilot.duCards with
  | some j,some cards =>
    if t.people[j]?.any (fun (p : Person) => p.life == 2) then
      duClear t && (if duAlive s a && duAlive t a then
        attached == cards.map (fun id => ⟨id,43+j,2,false⟩) &&
        cards.all (fun id => t.transfers.any (fun (m : Routing.Move) => m == ⟨id,2,3+4*a,false⟩))
        else attached == cards.map (fun id => ⟨id,43+j,1,false⟩))
    else if tag == "duClaim" then
      s.pilot.duOwner == some a && s.pilot.duSource == some s.actor && s.pilot.duTarget == some j &&
      s.pilot.duSlash == some true && c.kind == 0 && s.count == cards.length+1 &&
      match cards[c.choice]? with
      | none => c.choice == cards.length && attached.isEmpty && duBountySame s t
      | some id =>
        let remain := cards.filter (· != id)
        (t.transfers.take 2) == duTransferPair id (43+j) (3+4*s.actor) &&
        attached == [⟨id,43+j,2,false⟩] &&
        (if remain.isEmpty then duClear t
         else t.pilot.duOwner == some a && t.pilot.duHolder == some j && t.pilot.duCards == some remain)
    else attached.isEmpty && duBountySame s t
  | none,none =>
    if tag == "duPost" then
      let cards := duHearts s a
      let seats := duTargets s a
      s.actor == a && s.owner == a && s.phase == 3 && c.kind == 0 && !cards.isEmpty &&
      s.count == seats.length+1 &&
      match seats[c.choice]? with
      | none => c.choice == seats.length && attached.isEmpty && duClear t
      | some j =>
        let held := (s.people[a]?.map Person.hand).getD []
        t.transfers == cards.flatMap (fun id => duTransferPair id
          (if held.contains id then 3+4*a else 4+4*a) (43+j)) &&
        t.pilot.duOwner == some a && t.pilot.duHolder == some j && t.pilot.duCards == some cards &&
        (t.turn != s.turn || t.flags.contains duPostFlag)
    else attached.isEmpty && duClear t
  | _,_ => false

def duAndongStep (s : Frame) (e : Entry) (a : Nat) : Bool :=
  let t := e.next
  let c := e.action
  let tag := s.pilot.tag
  if !["duOffer","duAnswer","duInspect"].contains tag then true else
  match s.pilot.duSource,s.pilot.duTarget,s.pilot.duAmount with
  | some i,some j,some n =>
    j == a && c.kind == 0 && duHitOK s &&
    if tag == "duOffer" then s.actor == a && s.count == 2 &&
      (if c.choice == 0 then t.pilot.tag == "duAnswer" && t.transfers.isEmpty
       else c.choice == 1 && duDamage t a n)
    else if tag == "duAnswer" then s.actor == i && s.count == 2 &&
      (if c.choice == 0 then t.pilot.tag == "duInspect" && t.transfers.isEmpty
       else c.choice == 1 && !duDamage t a n &&
         (s.people[a]?.map Person.hp) == (t.people[a]?.map Person.hp))
    else
      let hearts := ((s.people[i]?.map Person.hand).getD []).filter duHeart
      let paid := t.transfers.filter (fun (m : Routing.Move) => m.src == 3+4*i && m.dst == 3+4*a)
      s.actor == a && s.count == 1 && c.choice == 0 && duDamage t a n &&
      paid.map (fun (m : Routing.Move) => m.id) == hearts
  | _,_,_ => false

def duCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let a := s.generals.idxOf duHero
  if !s.generals.contains duHero && !t.generals.contains duHero then true else
  decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
  if a >= s.people.length then duClear t else
  duIncoming s e a && duFlagCheck s e && duBountyStep s e a && duAndongStep s e a &&
  (if s.prompt == 4 && s.flags.contains ("andong/" ++ toString s.actor) then
    e.action.costs.all (fun id => !duHeart id) else true)

def xiHero := "msgs-3956-classic"
def xiAidFlag (seq : Nat) := xiHero ++ "/sk-3963/" ++ toString seq
def xiPlanFlag (seq : Nat) := xiHero ++ "/sk-3964/" ++ toString seq
def xiFresh (s t : Frame) := t.pilot.xiHealth.filter (fun (h : XiHealth) => h.seq > s.pilot.xiSeq.getD 0)
def xiEvent (s : Frame) (seq : Nat) := s.pilot.xiHealth.find? (fun (h : XiHealth) => h.seq == seq)
def xiAlive (s : Frame) (a : Nat) := s.people[a]?.any (fun (p : Person) => p.life == 0)
def xiNotDead (s : Frame) (a : Nat) := s.people[a]?.any (fun (p : Person) => p.life != 2)
def xiSeats (s : Frame) := (List.range s.people.length).filter (xiAlive s)

def xiEvents (s t : Frame) : Bool :=
  let prev := s.pilot.xiSeq.getD 0
  let now := t.pilot.xiSeq.getD 0
  let fresh := xiFresh s t
  let newJudged := t.pilot.xiJudged.filter (fun (h : XiJudgment) => h.seq > prev)
  t.pilot.xiSeq.isSome && prev <= now &&
  decide (t.pilot.xiHealth.map XiHealth.seq).Nodup &&
  decide (t.pilot.xiJudged.map XiJudgment.seq).Nodup &&
  t.pilot.xiHealth.all (fun (h : XiHealth) =>
    h.seq <= now && h.amount > 0 && h.actor < t.people.length && [0,2].contains h.kind &&
    (h.seq > prev || s.pilot.xiHealth.contains h)) &&
  t.pilot.xiJudged.all (fun (h : XiJudgment) => h.seq <= now && h.card < 162 &&
    (h.seq > prev || s.pilot.xiJudged.contains h)) &&
  newJudged.all (fun (h : XiJudgment) =>
    s.resolving.contains h.card || t.transfers.any (fun (m : Routing.Move) => m.id == h.card && m.dst == 2)) &&
  (t.people.zipIdx).all (fun ((p : Person),i) =>
    (fresh.filter (fun h => h.actor == i)).map (fun h => (h.kind,h.amount)) ==
    (p.changes.filter (fun d => [0,2].contains d.kind)).map (fun d => (d.kind,d.amount)))

def xiMirrors (s t : Frame) (a j : Nat) : Bool :=
  let newHealth := xiFresh s t
  let newSources := (newHealth.filter (fun (h : XiHealth) => h.actor == j)).map XiHealth.seq
  let sources := s.pilot.xiPending ++ newSources
  let consumed := t.pilot.xiMirrored.map XiMirror.source
  let pending := t.pilot.xiPending
  let receipts := t.pilot.xiMirrored
  let all := pending ++ consumed
  decide all.Nodup &&
  all.all sources.contains &&
  (if xiNotDead t a && t.result == 0 then
    sources.all (fun seq => all.contains seq ||
      (xiEvent t seq).any (fun (h : XiHealth) => h.turn != t.turn || h.kind == 0 && !xiNotDead t j))
   else true) &&
  receipts.all (fun (r : XiMirror) =>
    match xiEvent t r.source,s.people[a]? with
    | some h,some p =>
      let after := (receipts.filter (fun rr => rr.seq > r.seq)).map XiMirror.seq
      let next := after.headD (t.pilot.xiSeq.getD 0 + 1)
      let actual := newHealth.filter (fun x => x.actor == a && x.seq > r.seq && x.seq < next && x.kind == h.kind)
      let prior := newHealth.filter (fun x => x.actor == a && x.seq < r.seq)
      let hp := prior.foldl (fun n x => n + (if x.kind == 2 then (x.amount : Int) else -(x.amount : Int))) p.hp
      let healed := min h.amount ((p.cap : Int)-hp).toNat
      h.actor == j && h.seq < r.seq && r.seq > s.pilot.xiSeq.getD 0 &&
      (h.turn != t.turn || t.flags.contains (xiAidFlag h.seq)) &&
      if h.kind == 0 then
        xiAlive t j && actual.any (fun x => x.amount == h.amount && x.source.isNone && x.nature == "normal")
      else if healed == 0 then actual.isEmpty else actual.any (fun x => x.amount == healed)
    | _,_ => false) &&
  (if s.turn == t.turn then
    t.flags.filter (·.startsWith (xiHero ++ "/sk-3963/")) ==
      (s.flags.filter (·.startsWith (xiHero ++ "/sk-3963/"))) ++ consumed.map xiAidFlag
   else true)

def xiPlanCount (s : Frame) (seq : Nat) :=
  (s.flags.filter (· == xiPlanFlag seq)).length

def xiPlans (s : Frame) (e : Entry) (a : Nat) : Bool :=
  let t := e.next
  let active := t.pilot.xiOffers
  let old := s.pilot.xiOffers
  let available := old ++ ((xiFresh s t).filter (fun (h : XiHealth) => h.actor == a && h.kind == 0)).map XiHealth.seq
  let ids := available.eraseDups
  active.all available.contains &&
  active.all (fun seq => (xiEvent t seq).any (fun (h : XiHealth) =>
    h.actor == a && h.kind == 0 && h.turn == t.turn &&
    (active.filter (· == seq)).length + xiPlanCount t seq <= h.amount)) &&
  (if t.result == 0 && xiNotDead t a then
    ids.all (fun seq => (xiEvent t seq).any (fun (h : XiHealth) =>
      h.turn != t.turn || (active.filter (· == seq)).length + xiPlanCount t seq == h.amount))
   else true) &&
  (if s.turn == t.turn then
    let prior := s.flags.filter (·.startsWith (xiHero ++ "/sk-3964/"))
    t.flags.filter (·.startsWith (xiHero ++ "/sk-3964/")) ==
      prior ++ (if s.pilot.tag == "xiJudge" then (s.pilot.xiJudgeSeq.map xiPlanFlag).toList else [])
   else true)

def xiBlackOptions (s : Frame) (a : Nat) : List (Nat × Option Nat) :=
  (xiSeats s).flatMap fun j =>
    match s.people[j]? with
    | none => []
    | some p =>
      (if j == a then p.hand.map (fun id => (j,some id)) else if p.hand.isEmpty then [] else [(j,none)]) ++
      (p.equipment ++ p.delays).map (fun id => (j,some id))

def xiMenu (s : Frame) (e : Entry) (a : Nat) : Bool :=
  let t := e.next
  let c := e.action
  let tag := s.pilot.tag
  let next := t.pilot.tag
  let plan := s.pilot.xiPlan
  let after := t.pilot.xiPlan
  (if next == "xiChoose" then s.prompt == 1 && t.turn == 1 && t.phase == 0 && t.actor == a &&
    t.count == (xiSeats t).length-1 && t.pilot.xiTarget.isNone else true) &&
  (if next == "xiJudge" then
    t.actor == a && t.prompt == 2 && t.count == 2 && after.isNone &&
    t.pilot.xiJudgeSeq.any (fun seq => t.pilot.xiOffers.contains seq &&
      (xiEvent t seq).any (fun (h : XiHealth) => h.kind == 0 && h.actor == a && xiPlanCount t seq < h.amount))
   else t.pilot.xiJudgeSeq.isNone) &&
  (if next == "xiEnvy" then t.actor == a && t.prompt == 2 && t.count == 2 &&
    t.pilot.xiJudgeCard.any (fun id => t.resolving.contains id && (t.pilot.xiJudged.getLast?).any
      (fun (j : XiJudgment) => j.card == id) &&
      (if after.isSome then after == some (if [0,2].contains (Deck.card id).suit then "black" else "red") else true))
   else t.pilot.xiJudgeCard.isNone) &&
  (if next == "xiRed" then after == some "red" && t.actor == a && t.count == (xiSeats t).length
   else if next == "xiBlack" then after == some "black" && t.actor == a && t.count == (xiBlackOptions t a).length
   else true) &&
  (if tag == "xiChoose" then
    let opts := (xiSeats s).filter (· != a)
    s.turn == 1 && s.phase == 0 && s.actor == a && c.kind == 0 &&
    s.pilot.xiTarget.isNone && s.count == opts.length && t.pilot.xiTarget == opts[c.choice]? &&
    t.pilot.xiTarget.isSome
   else s.pilot.xiTarget == t.pilot.xiTarget) &&
  (if tag == "xiJudge" then
    s.actor == a && c.kind == 0 && plan.isNone && s.pilot.xiJudgeSeq.isSome &&
    if c.choice == 0 then after.isSome &&
      t.transfers.any (fun (m : Routing.Move) => m.src == 0 && m.dst == 2)
    else c.choice == 1 && after.isNone
   else if tag == "xiEnvy" then
    match s.pilot.xiJudgeCard with
    | none => false
    | some id =>
      s.actor == a && c.kind == 0 && after == plan &&
      if c.choice == 0 then t.transfers.any (fun (m : Routing.Move) => m == ⟨id,2,3+4*a,false⟩)
      else c.choice == 1 && !t.transfers.any (fun (m : Routing.Move) => m.id == id && m.dst == 3+4*a)
   else if tag == "xiRed" then
    s.actor == a && c.kind == 0 && plan == some "red" && after.isNone &&
    match (xiSeats s)[c.choice]? with
    | none => false
    | some j =>
      let n := if s.pilot.xiTarget == some j then 2 else 1
      ((t.transfers.filter (fun (m : Routing.Move) => m.src == 0)).take n).map Routing.Move.dst == List.replicate n (3+4*j)
   else if tag == "xiBlack" then
    s.actor == a && c.kind == 0 && plan == some "black" && after.isNone &&
    match (xiBlackOptions s a)[c.choice]? with
    | none => false
    | some (j,card) =>
      match s.people[j]?,t.transfers.head? with
      | some p,some m => m.dst == 1 &&
        match card with
        | none => m.src == 3+4*j && p.hand.contains m.id
        | some id => m.id == id &&
          ((m.src == 3+4*j && j == a && p.hand.contains id) ||
           (m.src == 4+4*j && p.equipment.contains id) || (m.src == 5+4*j && p.delays.contains id))
      | _,_ => false
   else if plan == some "waiting" then after == plan || (next == "xiEnvy" && after.isSome)
   else after == plan)

def xiCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let a := s.generals.idxOf xiHero
  if !s.generals.contains xiHero && !t.generals.contains xiHero then true else
  decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
  if t.prompt == 1 then t.pilot.xiSeq.isNone else
  xiEvents s t &&
  if s.prompt == 1 then t.pilot.tag == "xiChoose" && t.pilot.xiTarget.isNone && xiMenu s e (t.generals.idxOf xiHero) else
    xiMenu s e a && xiPlans s e a &&
    match s.pilot.xiTarget with
    | none => t.pilot.xiPending.isEmpty && t.pilot.xiMirrored.isEmpty
    | some j => xiMirrors s t a j

-- Classic Guo Huai uses the exact play-phase receipt, never a raw hand
-- size or a count of cards discarded by unrelated responders.
def jingceHero := "msgs-2846-classic"
def jingceKey := jingceHero ++ "/sk-2847"
def jingceMarks (s : Frame) := s.flags.filter (·.startsWith (jingceKey ++ "/"))
def jingceEligible (s : Frame) (a : Nat) :=
  s.owner == a && s.phase == 3 && !s.flags.contains jingceKey &&
    (s.people[a]?).any (fun p => p.life == 0 && p.hp > 0 && decide (p.hp ≤ Int.ofNat (jingceMarks s).length))
def jingceUse (s : Frame) (c : Command) (a : Nat) :=
  s.owner == a && s.phase == 3 && c.actor == a &&
    (c.kind == 2 || (c.kind == 6 && (s.demand == 4 || s.borrowUse ||
      ["闪","无懈可击"].contains (Intent.effective c))))
def jingceCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let c := e.action
  if !s.generals.contains jingceHero then
    jingceMarks t == [] && !t.flags.contains jingceKey && t.pilot.tag != "jingce2846"
  else
    let a := s.generals.idxOf jingceHero
    let before := jingceMarks s
    let after := jingceMarks t
    let spend := s.pilot.tag == "jingce2846"
    let offer := c.kind == 4 && c.actor == a && s.prompt == 3 && jingceEligible s a
    decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
    decide after.Nodup &&
    (if s.turn != t.turn then after.isEmpty && !t.flags.contains jingceKey else
      after.take before.length == before &&
      after.length == before.length + (if jingceUse s c a then 1 else 0) &&
      t.flags.contains jingceKey == (s.flags.contains jingceKey || spend)) &&
    (t.pilot.tag == "jingce2846") == offer &&
    (if offer then t.phase == 3 && t.turn == s.turn && t.owner == a &&
      t.prompt == 2 && t.actor == a && t.count == 2 && t.transfers.isEmpty
    else true) &&
    (if spend then jingceEligible s a && c.kind == 0 && c.actor == a && c.choice < 2 &&
      let n := if c.choice == 0 then min 2 (s.draw.length + s.discard.length) else 0
      (t.transfers.filter (fun (m : Routing.Move) => m.src == 0 && m.dst == 3+4*a)).length == n
    else true)

-- Independent exact classic Sun Zi/Liu Fang rank contract. No ordinary
-- status code was repurposed: nine is admitted only by the physical
-- spade payment proof tied to the current private target ballot.
def sunLiuHero := "msgs-1532-classic"
def sunLiuGui := sunLiuHero ++ "/sk-1549"
def sunLiuJiyu := sunLiuHero ++ "/sk-1550"
def sunLiuA (s : Frame) := s.pilot.sunLiuAudit.getD {}
def sunLiuOwner (s : Frame) := (s.people[s.owner]?).any (fun p => p.general == sunLiuHero && p.life == 0)
def sunLiuTargets (s : Frame) :=
  s.people.zipIdx.filterMap fun (p,i) =>
    if p.life == 0 && !p.hand.isEmpty && !s.flags.contains ("jiyu/target/" ++ toString i) then some i else none
def sunLiuGuiReady (s : Frame) :=
  sunLiuOwner s && s.phase == 5 && s.actor == s.owner && (sunLiuA s).scraps.length >= 2 &&
    decide (((sunLiuA s).scraps.map (fun i => (Deck.card i).suit)).Nodup) && !s.flags.contains sunLiuGui
def sunLiuCard (s : Frame) (c : Command) : Option Nat :=
  match s.people[s.actor]? with
  | none => none
  | some p =>
    if sunLiuOwner s && s.phase == 3 && s.prompt == 2 && s.pilot.tag == "sunLiuPay" &&
      c.kind == 0 && !s.flags.contains "jiyu/stop" && (sunLiuTargets s).contains s.actor &&
      (sunLiuA s).cards == p.hand && (sunLiuA s).cards.length == s.count
    then (sunLiuA s).cards[c.choice]? else none
def sunLiuRun (rs : List Conversions.Receipt) (cards : List Nat) : Status.Flags → List Status.Change → Option Status.Flags
  | p, [] => some p
  | p, m::ms =>
    if m.kind == 9 then sunLiuRun rs cards {p with faceDown := !p.faceDown} ms
    else (Status.step rs cards p m).bind (fun q => sunLiuRun rs cards q ms)
def sunLiuStatus (s : Frame) (e : Entry) (a : Nat) : Bool :=
  let t := e.next
  let spade := (sunLiuCard s e.action).filter (fun i => (Deck.card i).suit == 0)
  (s.people.zip t.people).zipIdx.all (fun ((p,q),i) =>
    (q.edits.filter (·.kind == 9)).map Status.Change.value ==
      (if i == a then spade.toList else []) &&
    (sunLiuRun (Kernel.inUse s e.action) (Kernel.activeCards s t) p.status q.edits).map (Status.final q.life) == some q.status)
def sunLiuPlayable (s : Frame) (a : Nat) : Bool :=
  let seats := List.range s.people.length
  let aims := [[]] ++ seats.map (fun j => [j]) ++ seats.flatMap (fun i => (seats.filter (· != i)).map (fun j => [i,j]))
  let q := {s with actor := a, prompt := 3, demand := 0}
  (s.people[a]?).any (fun p => p.hand.any fun id => aims.any fun target =>
    Kernel.authorizes q ⟨s.revision,a,2,0,[id],target,""⟩)
def sunLiuFlags (s : Frame) := s.flags.filter fun f => f.startsWith "jiyu/" || f == sunLiuGui || f == sunLiuJiyu
def sunLiuCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let c := e.action
  let a := s.generals.idxOf sunLiuHero
  let x := sunLiuA s
  let y := sunLiuA t
  if s.prompt == 1 then t.pilot.sunLiuAudit.isSome == (t.prompt != 1 && t.generals.contains sunLiuHero)
  else if !s.generals.contains sunLiuHero then t.pilot.sunLiuAudit.isNone && (sunLiuFlags t).isEmpty &&
    t.people.all (fun p => p.edits.all (·.kind != 9))
  else
    let paid := sunLiuCard s c
    let spade := paid.any (fun id => (Deck.card id).suit == 0)
    let scraps := if s.turn == t.turn && s.owner == a then x.scraps else []
    let newScraps := if s.turn == t.turn && s.owner == a && s.phase == 4 && s.actor == a && s.prompt == 4 && c.kind == 5
      then scraps ++ c.costs else scraps
    let ask := c.kind == 1 && c.name == sunLiuJiyu
    let select := s.pilot.tag == "sunLiuTarget" && c.kind == 0 && c.choice+1 < s.count
    let enteredDeath := (s.people.zip t.people).any (fun (p,q) => p.life != 2 && q.life == 2)
    let pending := (spade || x.pending) && s.turn == t.turn && t.phase == 3 && t.result == 0 &&
      ((t.prompt == 5 && t.demand == 4) || (t.prompt == 2 && t.pilot.tag == "" && enteredDeath))
    let budget := (paid.isSome || x.pending) && !pending && s.turn == t.turn && t.result == 0 &&
      t.phase == 3 && sunLiuOwner t
    let newFlag := match paid with
      | none => []
      | some id => [sunLiuJiyu,"jiyu/target/" ++ toString s.actor,"jiyu/" ++ toString a ++ "/" ++ toString (Deck.card id).suit]
    let guiUse := s.pilot.tag == "sunLiuGui"
    let paidScraps := x.scraps ++ (if c.kind == 5 && s.actor == a then c.costs else [])
    let guiRequired := s.owner == a && s.phase == 4 && c.kind == 5 && (t.phase != 4 || s.turn != t.turn) &&
      paidScraps.length >= 2 && decide ((paidScraps.map (fun i => (Deck.card i).suit)).Nodup) &&
      sunLiuOwner s && !s.flags.contains sunLiuGui
    let extra := (if budget && !sunLiuPlayable t a then ["jiyu/stop"] else []) ++
      (if guiUse && c.choice+1 < s.count then [sunLiuGui] else [])
    s.pilot.sunLiuAudit.isSome && t.pilot.sunLiuAudit.isSome &&
    decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
    y.scraps == newScraps &&
    (if s.turn == t.turn && c.kind == 5 && s.owner == a && s.phase == 4 then
      c.costs.all (fun id => t.transfers.contains ⟨id,3+4*a,1,false⟩) else true) &&
    y.pending == pending &&
    sunLiuFlags t == (if s.turn == t.turn then sunLiuFlags s ++ newFlag ++ extra else []) &&
    (if ask then sunLiuOwner s && s.phase == 3 && s.actor == a && !x.pending &&
      t.pilot.tag == "sunLiuTarget" && t.prompt == 2 && t.actor == a && y.targets == sunLiuTargets s &&
      t.count == y.targets.length+1 else t.pilot.tag != "sunLiuTarget") &&
    (t.pilot.tag == "sunLiuTarget" || y.targets.isEmpty) &&
    (if select then sunLiuOwner s && x.targets == sunLiuTargets s && s.count == x.targets.length+1 &&
      match x.targets[c.choice]? with
      | none => false
      | some target => t.pilot.tag == "sunLiuPay" && t.prompt == 2 && t.actor == target && t.owner == a &&
        (s.people[target]?).any (fun p => y.cards == p.hand) && y.cards.length == t.count
      else t.pilot.tag != "sunLiuPay") &&
    (t.pilot.tag == "sunLiuPay" || y.cards.isEmpty) &&
    (if s.pilot.tag == "sunLiuPay" then
      match paid with
      | none => false
      | some id => (t.transfers.filter (fun m => m == ⟨id,3+4*s.actor,1,false⟩)).length == 1 &&
        (t.people[s.actor]?).any (fun p => (p.changes.filter (·.kind == 1)).map (·.amount) == (if spade then [1] else []))
      else true) &&
    (t.pilot.tag == "sunLiuGui") == guiRequired &&
    (if t.pilot.tag == "sunLiuGui" then sunLiuGuiReady t && t.prompt == 2 &&
      (t.people[a]?).any (fun p => t.count == 2+(decide (p.hp < (p.cap : Int))).toNat) else true) &&
    (if guiUse then sunLiuGuiReady s && c.kind == 0 &&
      (s.people[a]?).any (fun p => s.count == 2+(decide (p.hp < (p.cap : Int))).toNat) &&
      (t.people[a]?).any (fun p =>
        let draws := (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*a)).length
        let heals := (p.changes.filter (·.kind == 2)).map (·.amount)
        if c.choice == 0 then draws == min 1 (s.draw.length+s.discard.length) && heals.isEmpty
        else if c.choice == 1 && s.count == 3 then draws == 0 && heals == [1]
        else c.choice+1 == s.count && draws == 0 && heals.isEmpty)
      else true) && sunLiuStatus s e a

-- Classic Cao Xiu: a selected Qingxi payment always belongs to a
-- committed physical slash and to the exact weapon equipped by its source.
def caoxiuHero := "msgs-3170-classic"
def caoxiuA (s : Frame) := s.pilot.caoXiuAudit.getD {}
def caoxiuSlash (face : String) := ["杀","火杀","雷杀"].contains face
def caoxiuNature (face : String) := if face == "火杀" then "fire" else if face == "雷杀" then "thunder" else "normal"
def caoxiuLive (s : Frame) (a : Nat) := (s.people[a]?).any (·.life == 0)
def caoxiuWeapon (s : Frame) (a : Nat) := (s.people[a]?).bind fun p => p.equipment.find? (fun i => Deck.gear i == "weapon")
def caoxiuPlayNew (s : Frame) (c : Command) (a : Nat) : Option CaoXiuPlay :=
  if c.actor == a && caoxiuSlash (Intent.effective c) && (c.kind == 2 || c.kind == 6 && s.borrowUse) then
    let targets := if c.kind == 2 then c.targets else (caoxiuA s).borrowTarget.toList
    if targets.isEmpty then none else
      some ⟨c.costs.headD 162,c.costs,targets,Intent.effective c,
        (if s.owner == a && s.usage.wine then 1 else 0),
        targets.filter (fun t => (s.people[t]?).any (·.hand.isEmpty))⟩
  else none
def caoxiuBorrowNew (c : Command) (a : Nat) : Option CaoXiuBorrow :=
  if c.kind == 2 && Intent.effective c == "借刀杀人" then
    match c.targets with
    | [i,j] => if i == a then some ⟨c.costs.headD 162,c.actor,j⟩ else none
    | _ => none
  else none
def caoxiuSources (s t : Frame) (c : Command) (a : Nat) :=
  let x := caoxiuA s
  let y := caoxiuA t
  let plays := (x.plays ++ (caoxiuPlayNew s c a).toList).filter (fun r => r.materials.any t.resolving.contains)
  let borrows := (x.borrows ++ (caoxiuBorrowNew c a).toList).filter (fun r => t.resolving.contains r.card)
  y.plays == plays && y.borrows == borrows &&
    decide (plays.map CaoXiuPlay.card).Nodup &&
    (if t.borrowUse && t.actor == a then y.borrowTarget.isSome &&
      borrows.any (fun r => y.borrowTarget == some r.target) else y.borrowTarget.isNone)
def caoxiuCore (b : CaoXiuBill) := {b with selected := [], candidates := []}
def caoxiuBillOK (s : Frame) (b : CaoXiuBill) (a : Nat) :=
  b.source == a && b.source != b.target && caoxiuLive s a && caoxiuLive s b.target &&
    caoxiuWeapon s a == some b.weapon && b.materials.all s.resolving.contains &&
    (caoxiuA s).plays.any (fun r => r.card == b.card && r.materials == b.materials && r.targets.contains b.target &&
      caoxiuSlash r.face && b.nature == caoxiuNature r.face &&
      b.ignoreArmor == (Deck.face b.weapon == "青釭剑") &&
      b.damage == 1+r.bonus+(if Deck.face b.weapon == "古锭刀" && r.empty.contains b.target then 1 else 0))
def caoxiuCount (b : CaoXiuBill) := Deck.weapon (Deck.face b.weapon)
def caoxiuMenu (s : Frame) (b : CaoXiuBill) :=
  match s.people[b.target]? with
  | some p =>
    let n := caoxiuCount b
    decide b.selected.Nodup && b.selected.all p.hand.contains && b.selected.length <= n &&
    b.candidates == (if b.selected.length < n && p.hand.length >= n then p.hand.filter (fun i => !b.selected.contains i) else []) &&
    s.prompt == 2 && s.actor == b.target &&
    s.count == (if b.selected.length == n then 2 else b.candidates.length+1)
  | none => false
def caoxiuDamage (s t : Frame) (b : CaoXiuBill) (boost : Bool) :=
  match s.people[b.target]?,t.people[b.target]? with
  | some p,some q =>
    let n := (b.damage + boost.toNat) - p.status.shield
    let armor := (p.equipment.find? (fun i => Deck.gear i == "armor")).map Deck.face
    let amount := if b.ignoreArmor || armor.isNone then n else
      (Rules.armor.eval [n,((armor == some "藤甲" && b.nature == "fire").toNat),((armor == some "白银狮子").toNat)]).toNat
    (q.changes.filter (fun (h : Health.Delta) => h.kind == 0)).map Health.Delta.amount == (if amount == 0 then [] else [amount])
  | _,_ => false
def caoxiuCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let c := e.action
  let a := s.generals.idxOf caoxiuHero
  let x := caoxiuA s
  let y := caoxiuA t
  let stage := s.pilot.tag
  let next := t.pilot.tag
  if s.prompt == 1 then t.pilot.caoXiuAudit.isSome == (t.prompt != 1 && t.generals.contains caoxiuHero) &&
    y.plays.isEmpty && y.borrows.isEmpty && y.bill.isNone
  else if !s.generals.contains caoxiuHero then t.pilot.caoXiuAudit.isNone && next != "qingxiOffer" && next != "qingxiPay"
  else
    s.pilot.caoXiuAudit.isSome && t.pilot.caoXiuAudit.isSome &&
    decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
    caoxiuSources s t c a &&
    (if next == "qingxiOffer" then
      y.bill.any (fun b => caoxiuBillOK t b a && b.selected.isEmpty && b.candidates.isEmpty &&
       t.prompt == 2 && t.actor == a && t.count == 2 && stage != "qingxiPay" &&
       (t.people[b.target]?).any (fun p => (p.changes.filter (·.kind == 0)).isEmpty))
      else true) &&
    (if next == "qingxiPay" then y.bill.any (fun b => caoxiuBillOK t b a && caoxiuMenu t b) else true) &&
    (if stage == "qingxiOffer" then
      x.bill.any (fun b => caoxiuBillOK s b a && c.actor == a && c.kind == 0 &&
      if c.choice == 0 then next == "qingxiPay" && y.bill.any (fun n => caoxiuCore n == caoxiuCore b && n.selected.isEmpty) && t.transfers.isEmpty
      else c.choice == 1 && next != "qingxiPay" && caoxiuDamage s t b false)
    else if stage == "qingxiPay" then
      x.bill.any (fun b => caoxiuBillOK s b a && caoxiuMenu s b && c.actor == b.target && c.kind == 0 &&
        if c.choice+1 == s.count then next != "qingxiPay" && caoxiuDamage s t b true
        else if b.selected.length == caoxiuCount b then
          c.choice == 0 && next != "qingxiPay" &&
          t.transfers.take (b.selected.length+1) == (b.selected.map (fun id => ⟨id,3+4*b.target,1,false⟩)) ++ [⟨b.weapon,4+4*a,1,false⟩] &&
          caoxiuDamage s t b false
        else match b.candidates[c.choice]? with
        | none => false
        | some id => next == "qingxiPay" && t.transfers.isEmpty &&
          y.bill.any (fun q => caoxiuCore q == caoxiuCore b && q.selected == b.selected ++ [id]))
    else next != "qingxiPay") &&
    (["qingxiPay","qingxiOffer"].contains next || y.bill.isNone)

-- Exact rank-only judgement authorization; the ordinary status pack is unchanged.
def chenRun (rs : List Conversions.Receipt) (cards : List Nat) : Status.Flags → List Status.Change → Option Status.Flags
  | p, [] => some p
  | p, m::ms =>
    if m.kind == 8 then chenRun rs cards {p with faceDown := !p.faceDown} ms
    else (Status.step rs cards p m).bind (fun q => chenRun rs cards q ms)

def chenStatus (s : Frame) (e : Entry) :=
  (s.people.zip e.next.people).all (fun (p,q) =>
    (q.edits.filter (·.kind == 8)).map Status.Change.value == (Chen.flip s e.next p).toList &&
    (chenRun (Kernel.inUse s e.action) (Kernel.activeCards s e.next) p.status q.edits).map (Status.final q.life) == some q.status)

def chenTicketKinds : Status.Flags → List Status.Change → List (String × Bool)
  | _, [] => []
  | p, m::ms =>
    if m.kind == 0 then
      let next := !p.linked
      (if next then [("link",true)] else []) ++ chenTicketKinds {p with linked := next} ms
    else if m.kind == 1 then chenTicketKinds {p with linked := false} ms
    else if m.kind == 2 || m.kind == 8 then
      [("flip",!p.faceDown)] ++ chenTicketKinds {p with faceDown := !p.faceDown} ms
    else chenTicketKinds p ms

def chenFaen (s : Frame) (e : Entry) :=
  let t := e.next
  let a := s.generals.idxOf Chen.version
  let x := Chen.audit s
  let y := Chen.audit t
  let fresh := y.faEvents.filter (fun (f : ChenFaTicket) => f.seq > x.seq)
  x.seq <= y.seq && decide (y.faEvents.map ChenFaTicket.seq).Nodup &&
  y.faEvents.all (fun f => f.seq <= y.seq && (f.kind == "flip" || f.kind == "link" && f.active)) &&
  (s.people.zip t.people).zipIdx.all (fun ((p,q),i) =>
    (fresh.filter (fun f => f.target == i)).map (fun f => (f.kind,f.active)) == chenTicketKinds p.status q.edits) &&
  decide (y.faOffers.map ChenFaTicket.seq).Nodup &&
  y.faOffers.all (fun f => (x.faOffers.contains f || fresh.contains f) && y.faEvents.contains f &&
    f.turn == t.turn && (t.people[f.target]?).any (fun p => p.life == 0)) &&
  (x.faOffers ++ fresh).all (fun f =>
    if (t.people[a]?).any (fun p => p.life == 0) && (t.people[f.target]?).any (fun p => p.life == 0) &&
      f.turn == t.turn && (s.pilot.tag != "chenFaen" || x.faMenu != some f.seq)
    then y.faOffers.contains f else true) &&
  (if t.pilot.tag == "chenFaen" then t.prompt == 2 && t.actor == a && t.count == 2 &&
     y.faMenu.any (fun id => y.faOffers.any (fun f => f.seq == id && (t.people[f.target]?).any (fun p => p.life == 0)))
   else y.faMenu.isNone) &&
  (if s.pilot.tag == "chenFaen" then
     e.action.kind == 0 && e.action.actor == a && e.action.choice < 2 &&
     x.faMenu.any (fun id => (x.faOffers.find? (fun f => f.seq == id)).any (fun f =>
       !y.faOffers.contains f && (s.turn != t.turn || t.flags.contains ("msgs-3338-classic/sk-3340/" ++ toString id)) &&
       (if e.action.choice == 0 && s.draw.length + s.discard.length > 0 then
         t.transfers.any (fun m => m.src == 0 && m.dst == 3+4*f.target) else true)))
   else true)

def chenRankCheck (s : Frame) (e : Entry) :=
  let t := e.next
  if s.prompt == 1 then t.pilot.chenAudit.isSome == (t.prompt != 1 && t.generals.contains Chen.version) &&
    (Chen.audit t).journal.isEmpty
  else if !s.generals.contains Chen.version then t.pilot.chenAudit.isNone &&
    !["chenPay","chenTarget","chenRetrial","chenFaen"].contains t.pilot.tag &&
    t.people.all (fun p => !p.edits.any (·.kind == 8))
  else s.pilot.chenAudit.isSome && t.pilot.chenAudit.isSome &&
    decide (s.book = Ruleset.standard.rules ∧ t.book = Ruleset.standard.rules) &&
    Chen.ledgerMatches s t e.action && chenStatus s e && chenFaen s e

-- SP Sun's two optional answers have different draw counts and recipients.
-- The current owner after an automatic turn advance may differ from the
-- awakening seat. Check the ordered turn and preparation tickets instead.
def spSun := "msgs-3004-classic"

def sunPrepared (s t : Frame) (a : Nat) : Bool :=
  (s.owner == a && s.phase == 0 && t.ticks.contains ⟨2,0⟩) ||
  (t.ticks.zip (t.ticks.drop 1)).any fun (x,y) => x == ⟨0,a⟩ && y == ⟨2,0⟩

def sunCheck (s : Frame) (e : Entry) (ledger : Contest.Replay.Snapshot) : Bool :=
  let t := e.next
  let c := e.action
  let a := t.generals.idxOf spSun
  let aid := s.pilot.tag == "spSunAid"
  let loss := s.pilot.tag == "spSunLoss"
  let offer := t.pilot.tag == "spSunAid"
  let gear := t.pilot.tag == "spSunLoss"
  if !t.generals.contains spSun || t.prompt == 1 then !offer && !gear &&
    t.people.all (fun q => !q.returned && !q.aiding && q.patients.isEmpty)
  else match s.people[a]?, t.people[a]? with
  | some p, some q =>
    let awake := !p.returned && q.returned
    let add := aid && c.choice == 0 && !p.patients.contains s.owner && zhongDraw t s.owner > 0
    let n := if aid then (if c.choice == 0 then 2 else if c.choice == 1 then 1 else 0)
             else if loss && c.choice == 0 then 2 else 0
    let target := if aid && c.choice == 0 then s.owner else a
    let dropped := t.transfers.any (fun m => m.src == 4+4*a && m.dst != m.src)
    let healed := t.phase == 3 && (t.people[t.owner]?).any (fun v => v.changes.any (·.kind == 2))
    (t.people.zip ledger.seats).all (fun (v,w) => v.changes == w.changes) &&
    t.people.zipIdx.all (fun (v,i) => i == a || !v.aiding && !v.returned && v.patients.isEmpty) &&
    q.patients == (if add then p.patients ++ [s.owner] else p.patients) &&
    q.aiding == offer && (s.prompt != 1 || !q.returned) && (!p.returned || q.returned) &&
    (offer == (healed && !q.returned && q.life == 0 && t.result == 0)) &&
    (gear == (p.returned && dropped && q.life == 0 && t.result == 0)) &&
    (!(offer || gear) || (t.prompt == 2 && t.actor == a && t.count == (if offer then 3 else 2))) &&
    (if aid || loss then s.actor == a && c.kind == 0 && c.choice < s.count &&
      ((aid && p.aiding && !p.returned) || (loss && p.returned)) &&
      zhongDraw t target == min n (s.draw.length + s.discard.length) &&
      t.transfers.all (fun m => m.src != 0 || m.dst == 3+4*target) &&
      Kernel.deckOrder s t
    else true) &&
    (if s.prompt == 1 then true else
      Kernel.balanced false s.people.length p q &&
      (awake == (p.life == 0 && !p.returned && sunPrepared s t a &&
        p.patients.any fun j => (s.people[j]?).any fun v => v.life == 0 && v.hp < (v.cap : Int))) &&
      (!awake || Contest.Replay.growthPair q.changes))
  | _, _ => false

-- H4B 34822 / 20562. The accepted answer drains before the next seat draws.
def renWindow (s : Frame) :=
  s.prompt == 2 && s.phase == 5 && s.owner == s.actor && s.count == 2 &&
    s.generals[s.owner]? == some "msgs-1990-classic" &&
    s.people[s.owner]?.any (fun p => p.life == 0 && !p.status.faceDown)

def renRun (rs : List Conversions.Receipt) (cards : List Nat) : Status.Flags → List Status.Change → Option Status.Flags
  | p, [] => some p
  | p, m::ms =>
    if m.kind == 4 then renRun rs cards {p with faceDown := !p.faceDown} ms
    else (Status.step rs cards p m).bind (fun q => renRun rs cards q ms)

def renCheck (s : Frame) (e : Entry) : Bool :=
  let t := e.next
  let a := t.generals.idxOf "msgs-1990-classic"
  let answer := s.pilot.tag == "jushou"
  let accept := answer && e.action.choice == 0
  let n := if accept then min 3 (s.draw.length+s.discard.length) else 0
  if !t.generals.contains "msgs-1990-classic" || t.prompt == 1 then
    !answer && t.pilot.tag != "jushou" && t.people.all (fun p => p.edits.all (·.kind != 4))
  else
    (s.prompt == 1 || Kernel.scheduled s t) &&
    (t.pilot.tag == "jushou") == renWindow t &&
    (!answer || (renWindow s && e.action.actor == a && e.action.kind == 0 && e.action.choice < 2 &&
      Kernel.deckOrder s t && (t.turn > s.turn || t.result != 0) &&
      (t.transfers.take n).all (fun m => m.src == 0 && m.dst == 3+4*a) &&
      s.people[a]?.any (fun p => t.people[a]?.any (fun q =>
        q.hand == p.hand ++ ((t.transfers.filter (·.src == 0)).take n).map (·.id))) &&
      (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*a)).length == n)) &&
    (s.people.zip t.people).zipIdx.all (fun ((p,q),i) =>
      let skip := i == a && p.status.faceDown && t.ticks.contains ⟨0,a⟩
      (q.edits.filter (·.kind == 4)).map Status.Change.value == (if accept && i == a then [0] else []) &&
      (q.edits.filter (·.kind == 2)).map Status.Change.value == (if skip then [0] else []) &&
      (!skip || ((t.ticks.dropWhile (· != ⟨0,a⟩)).drop 1).take 6 == (List.range 6).map (fun j => ⟨2,j⟩)) &&
      (renRun (Kernel.inUse s e.action) (Kernel.activeCards s t) p.status q.edits).map (Status.final q.life) == some q.status)

def aligned (s : Frame) : List Entry → List Contest.Replay.Step → Bool
  | [], [] => true
  | e :: es, t :: ts =>
    e.action.actor == t.actor && e.action.stamp == t.stamp &&
    (if s.prompt == 1 then t.pick == some e.action.choice else t.pick.isNone) &&
    Kernel.authorizes s e.action && e.next.transfers == t.moves && slashDisposition s e && guojiaCheck s e && dianCheck s e && xunCheck s e && fengDepositCheck s e && miOpeningCheck s e && wuCheck s e && maoCheck s e && dengCheck s e && brothersCheck s e && zhongCheck s e && duCheck s e && xiCheck s e && jingceCheck s e && sunLiuCheck s e && caoxiuCheck s e && chenRankCheck s e && renCheck s e && sunCheck s e t.next &&
    t.moves.all (fun m => !(m.src == 1 && Routing.kind m.dst == 3) ||
      -- PilotReplay.selection separately binds every dodge to the preceding
      -- physical response ticket, ballot index and eligible recipient.
      (s.pilot.tag == "loyalty" && PilotReplay.loyal s && Kernel.reclaim s e.next) ||
      (s.pilot.tag == "guoReturn" && s.generals[s.actor]? == some "msgs-17464-classic" &&
       s.pilot.returns[e.action.choice]? == some m.id && m.dst == 3+4*s.owner)) &&
    same e.next t.next && aligned e.next es ts
  | _, _ => false

theorem ren_checked {s : Frame} {e : Entry} {es : List Entry} {t : Contest.Replay.Step}
    {ts : List Contest.Replay.Step} (h : aligned s (e :: es) (t :: ts)) : renCheck s e := by
  simp only [aligned,Bool.and_eq_true] at h
  exact h.1.1.1.1.2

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
