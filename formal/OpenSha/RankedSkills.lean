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

def aligned (s : Frame) : List Entry → List Contest.Replay.Step → Bool
  | [], [] => true
  | e :: es, t :: ts =>
    e.action.actor == t.actor && e.action.stamp == t.stamp &&
    (if s.prompt == 1 then t.pick == some e.action.choice else t.pick.isNone) &&
    Kernel.authorizes s e.action && e.next.transfers == t.moves && slashDisposition s e &&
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
