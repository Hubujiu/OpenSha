import OpenSha.StockBook
import OpenSha.ReserveBook
import OpenSha.ReactionBook
import OpenSha.GiftBook
import OpenSha.FieldBook
import OpenSha.QueryBook
import OpenSha.Ruleset.MarkLedger
import Lean.Data.Json
import OpenSha.Checks
import OpenSha.Cards
import OpenSha.Health
import OpenSha.Usage
import OpenSha.Physical
import OpenSha.Release
import OpenSha.LocalDraft
import OpenSha.Routing
import OpenSha.Schedule
import OpenSha.Windows
import OpenSha.Status

namespace OpenSha
open Checks Identity

def bit (b : Bool) : Int := if b then 1 else 0

/-- Data at a decision boundary. Identity ids and physical card ids are
retained; artwork, hand sort order, unrelated UI state and timers are not. -/
structure Person where
  role : Nat
  hp : Int
  cap : Nat
  life : Nat
  hand : List Nat
  equipment : List Nat
  delays : List Nat
  delayKinds : List Nat
  storage : List Nat
  treasure : Bool
  status : Status.Flags
  pending : Bool
  won : Bool
  base : Nat
  changes : List Health.Delta
  general : String
  slots : List String
  edits : List Status.Change
  fields : List Nat := []
  escrow? : Option (List Nat) := none
  awakened : Bool := false
  returned : Bool := false
  patients : List Nat := []
  aiding : Bool := false
  heldExempt? : Option (List Nat) := none
  equipmentExits? : Option Nat := none
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

namespace Person
def heldExempt (p : Person) := p.heldExempt?.getD []
def equipmentExits (p : Person) := p.equipmentExits?.getD 0
def escrow (p : Person) := p.escrow?.getD []
def flags (p : Person) := p.status.linked || p.status.faceDown || p.status.shield != 0
def privateCards (p : Person) := p.hand ++ p.equipment ++ p.storage
def owned (p : Person) := p.privateCards ++ p.delays ++ p.fields ++ p.escrow
def alive (p : Person) := p.life != 2
def vitals (p : Person) : Health.Vitals := ⟨p.hp,p.cap,p.life⟩

def loadout (p : Person) (rs : List Conversions.Receipt) : Bool :=
  (p.slots == p.equipment.map Deck.gear) && decide p.slots.Nodup &&
  decide ("" ∉ p.slots) && (p.treasure == p.slots.contains "treasure") &&
  (p.delays.zip p.delayKinds).all (fun d => Conversions.delay rs d.1 d.2) &&
  (p.general == "" || Roster.identityNames.contains p.general) && (p.base == Roster.base p.general)

structure Loadout (p : Person) (rs : List Conversions.Receipt) : Prop where
  correspondence : p.slots = p.equipment.map Deck.gear
  unique : p.slots.Nodup
  equipped : "" ∉ p.slots
  treasure : p.treasure = p.slots.contains "treasure"
  delay : ∀ pair ∈ p.delays.zip p.delayKinds, Conversions.delay rs pair.1 pair.2 = true
  known : p.general = "" ∨ p.general ∈ Roster.identityNames
  base : p.base = Roster.base p.general

theorem loadout_iff (p : Person) (rs : List Conversions.Receipt) : p.loadout rs = true ↔ p.Loadout rs := by
  simp only [loadout, Bool.and_eq_true, beq_iff_eq, List.all_eq_true, Bool.or_eq_true,
    List.contains_iff, decide_eq_true_eq, and_assoc]
  constructor
  · rintro ⟨a,b,c,d,e,f,g⟩; exact ⟨a,b,c,d,e,f,g⟩
  · rintro ⟨a,b,c,d,e,f,g⟩; exact ⟨a,b,c,d,e,f,g⟩

def check (p : Person) (res : Nat) (rs : List Conversions.Receipt) : Bool :=
  decide (person.code.eval [p.hp,p.cap,p.life,p.owned.length,bit p.flags,bit p.pending,
    res,p.role,p.storage.length,bit p.treasure] = 1) &&
  (p.won == decide (winner.code.eval [res,p.role,p.life] = 1)) &&
  (p.delays.length == p.delayKinds.length) && decide p.delayKinds.Nodup && p.loadout rs

def Safe (p : Person) (res : Nat) (rs : List Conversions.Receipt) : Prop :=
  PersonOK p.hp p.cap p.life p.owned.length (bit p.flags) (bit p.pending) res p.role
    p.storage.length (bit p.treasure) ∧
  (p.won = true ↔ Won res p.role p.life) ∧
  p.delays.length = p.delayKinds.length ∧ p.delayKinds.Nodup ∧ p.Loadout rs

theorem check_iff (p : Person) (res : Nat) (rs : List Conversions.Receipt) : p.check res rs = true ↔ p.Safe res rs := by
  simp only [check, Safe, Bool.and_eq_true, decide_eq_true_eq, person_iff, beq_iff_eq, loadout_iff,
    and_assoc]
  have b := Bool.eq_iff_iff (a := p.won) (b := decide (winner.code.eval [res,p.role,p.life] = 1))
  simp only [decide_eq_true_eq, winner_iff] at b
  rw [b]

theorem equipment_only {p : Person} {res id : Nat} {rs : List Conversions.Receipt} (ok : p.Safe res rs)
    (h : id ∈ p.equipment) : Deck.gear id ≠ "" := by
  have l := ok.2.2.2.2
  intro eq
  apply l.equipped
  rw [l.correspondence]
  exact List.mem_map.mpr ⟨id,h,eq⟩

theorem storage_backed {p : Person} {res : Nat} {rs : List Conversions.Receipt} (ok : p.Safe res rs)
    (h : p.storage ≠ []) : ∃ id ∈ p.equipment, Deck.gear id = "treasure" := by
  have l := ok.2.2.2.2
  have stored := ok.1.2.1
  have has : p.treasure = true := by
    rcases stored with a|b
    · exact (h (List.length_eq_zero_iff.mp (by omega))).elim
    · simpa [bit] using b
  rw [l.treasure,l.correspondence,List.contains_iff,List.mem_map] at has
  exact has

theorem dead_has_no_cards {p : Person} {res : Nat} {rs : List Conversions.Receipt} (ok : p.Safe res rs) (dead : p.life = 2) :
    p.hand = [] ∧ p.equipment = [] ∧ p.storage = [] ∧ p.delays = [] ∧ p.flags = false := by
  have h := dead_empty ok.1 (by omega)
  simp only [owned, privateCards, List.length_append, bit] at h
  simp only [← List.length_eq_zero_iff]
  have f : p.flags = false := by cases hb : p.flags <;> simp_all
  exact ⟨by omega, by omega, by omega, by omega, f⟩

theorem living_hp {p : Person} {res : Nat} {rs : List Conversions.Receipt} (ok : p.Safe res rs) (alive : p.life = 0) :
    1 ≤ p.hp ∧ p.hp ≤ p.cap := by
  have h := ok.1
  unfold PersonOK at h
  omega

theorem dying_is_suspended {p : Person} {rs : List Conversions.Receipt} (ok : p.Safe 0 rs) (dying : p.life = 1) :
    p.hp ≤ 0 ∧ 0 < p.cap ∧ p.pending = true := by
  have h := dying_has_rescue ok.1 (by omega) rfl
  simpa [bit] using h

end Person

/-- A death identifies its credited source, if any, and the half-open
slice of the transfer log occupied by the immediate reward or penalty. -/
structure Death where
  victim : Nat
  credit : Option Nat
  start : Nat
  stop : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure TurnHit where
  source : Option Nat
  target : Nat
  amount : Nat
  turn : Nat
  index : Nat
  deriving Lean.FromJson,Lean.ToJson,Repr,DecidableEq
structure PhaseReceipt where
  id : Nat
  actor : Nat
  stage : String
  choice : Nat
  branch : String
  target : Option Nat
  face : Option String
  blocked : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure PhaseAccount where
  mask : Nat
  cursor : Nat
  prior : Option Nat
  skipped : List Nat
  harm : Nat
  menu : List Nat
  program : Nat
  note : Option PhaseReceipt
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure PendingHit where
  source : Option Nat
  target : Nat
  amount : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DamageTicket where
  owner : Nat
  id : Nat
  amount : Nat
  source : Option Nat
  index : Nat
  cards : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure TicketUse where
  owner : Nat
  id : Nat
  reason : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ClaimBalance where
  owner : Nat
  meter : Option Nat
  round : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ClaimWindow where
  id : Nat
  owner : Nat
  stage : String
  choices : List Nat
  ticket : Option Nat
  target : Option Nat
  cards : List Nat
  paid : List Nat
  hit : Option PendingHit
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ClaimReceipt where
  id : Nat
  owner : Nat
  stage : String
  choice : Nat
  branch : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ClaimLedger where
  seats : List ClaimBalance
  pending : List DamageTicket
  created : List DamageTicket
  consumed : List TicketUse
  window : Option ClaimWindow
  note : Option ClaimReceipt
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure HandOrder where
  target : Nat
  turn : Nat
  ownDone : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure HandSettlement where
  target : Nat
  orderTurn : Nat
  turn : Nat
  closing : Nat
  start : Nat
  stop : Nat
  delta : Int
  expired : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure StockReceipt where
  program : Nat
  owner : Nat
  turn : Nat
  seq : Nat
  paid : List Nat
  got : List Nat
  before : Nat
  after : Nat
  stop : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure StockWindow where
  program : Nat
  menu : List Nat
  spent : List Nat
  pending : List Nat
  response : Bool
  rng : Nat
  clock : Nat
  note : Option StockReceipt
  deriving Lean.ToJson, Repr, DecidableEq

instance : Lean.FromJson StockWindow where
  fromJson? j := do
    let x : StockWindow := ⟨← j.getObjValAs? Nat "program", ← j.getObjValAs? (List Nat) "menu",
      ← j.getObjValAs? (List Nat) "spent", ← j.getObjValAs? (List Nat) "pending",
      ← j.getObjValAs? Bool "response", ← j.getObjValAs? Nat "rng", ← j.getObjValAs? Nat "clock",
      ← Lean.fromJson? (← j.getObjVal? "note")⟩
    unless Lean.toJson x == j do throw "noncanonical pile search window"
    return x

structure ReuseTicket where
  program : Nat
  owner : Nat
  card : Nat
  seq : Nat
  turn : Nat
  move : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DelayAim where
  program : Nat
  owner : Nat
  card : Nat
  target : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DelayAttack where
  program : Nat
  owner : Nat
  target : Nat
  card : Nat
  seq : Nat
  turn : Nat
  depth : Nat
  hits : Nat
  launched : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DelayResult where
  attack : DelayAttack
  limit : Nat
  start : Nat
  stop : Nat
  draw : Nat
  expired : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DelayWindow where
  program : Nat
  card : Nat
  current : Nat
  clock : Nat
  menu : List Nat
  issued : List ReuseTicket
  waiting : List ReuseTicket
  expired : List Nat
  aims : List DelayAim
  pending : Option DelayAttack
  result : Option DelayResult
  declared : Option DelayAim
  skipped : Bool
  deriving Lean.ToJson, Repr, DecidableEq

/-- Even a declined choice carries explicit empty fields. A missing receipt
    must never decode as a refusal or a completed continuation. -/
instance : Lean.FromJson DelayWindow where
  fromJson? j := do
    let x : DelayWindow := ⟨← j.getObjValAs? Nat "program", ← j.getObjValAs? Nat "card",
      ← j.getObjValAs? Nat "current", ← j.getObjValAs? Nat "clock", ← j.getObjValAs? (List Nat) "menu",
      ← j.getObjValAs? (List ReuseTicket) "issued", ← j.getObjValAs? (List ReuseTicket) "waiting",
      ← j.getObjValAs? (List Nat) "expired", ← j.getObjValAs? (List DelayAim) "aims",
      ← Lean.fromJson? (← j.getObjVal? "pending"), ← Lean.fromJson? (← j.getObjVal? "result"),
      ← Lean.fromJson? (← j.getObjVal? "declared"), ← j.getObjValAs? Bool "skipped"⟩
    unless Lean.toJson x == j do throw "noncanonical delayed-trick window"
    return x

structure PendingJudgment where
  program : Nat
  owner : Nat
  target : Nat
  paid : Nat
  card : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure JudgmentReward where
  program : Nat
  owner : Nat
  target : Nat
  paid : Nat
  card : Nat
  wanted : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure JudgmentEntry where
  program : Nat
  owner : Nat
  target : Nat
  paid : Nat
  card : Nat
  kind : Nat
  old : Nat
  actor : Nat
  draw : Nat
  start : Nat
  «end» : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure OrientationTicket where
  program : Nat
  owner : Nat
  actor : Nat
  seq : Nat
  turn : Nat
  edit : Nat
  kind : String
  active : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure OrientationResult where
  owner : Nat
  seq : Nat
  result : String
  start : Nat
  stop : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure JudgmentLedger where
  program : Nat
  cards : List Nat
  targets : List Nat
  paid : Nat
  retrials : List Nat
  pending : List PendingJudgment
  rewards : List JudgmentReward
  journal : List JudgmentEntry
  issued : List OrientationTicket
  waiting : List OrientationTicket
  answered : List OrientationResult
  current : Nat
  clock : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ComparePending where
  owner : Nat
  target : Nat
  first : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure CompareResult where
  owner : Nat
  target : Nat
  cards : List Nat
  ranks : List Nat
  winner : Nat
  loser : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DamageEvidence where
  seq : Nat
  actor : Nat
  source : Nat
  amount : Nat
  revision : Nat
  index : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure EquipmentTicket where
  seq : Nat
  actor : Nat
  card : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure Acquisition where
  seq : Nat
  actor : Nat
  target : Nat
  card : Nat
  rngBefore : Nat
  rngAfter : Nat
  equip : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure SourceWard where
  owner : Nat
  source : Nat
  opened : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure WardExpiry where
  owner : Nat
  source : Nat
  opened : Nat
  closed : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure Prevention where
  owner : Nat
  source : Nat
  turn : Nat
  amount : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure LossEvidence where
  owner : Nat
  actor : Nat
  turn : Nat
  seq : Nat
  card : Nat
  kind : String
  revision : Nat
  index : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure RandomDiscard where
  owner : Nat
  card : Nat
  rngBefore : Nat
  rngAfter : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure TurnGrant where
  owner : Nat
  turn : Nat
  target : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure OfferCost where
  source : Nat
  target : Nat
  turn : Nat
  cost : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq
structure OfferOutcome where
  source : Nat
  target : Nat
  turn : Nat
  cost : Nat
  branch : Nat
  gear : Nat
  drawStart : Nat
  drawEnd : Nat
  drawAvailable : Nat
  drawn : Nat
  hitIndex : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Declaration where
  name : String
  prior : List String
  position : Nat
  cards : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Interruption extends PendingHit where
  route : String
  index : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure AwakeningProof where
  patient : Nat
  «prefix» : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure TransferTicket where
  claim? : Option String := none
  materials? : Option (List Nat) := none
  id : Nat
  stage : String
  owner : Nat
  source : Option Nat
  target : Nat
  card : Option Nat
  menu : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SetTicket where
  id : Nat
  stage : String
  owner : Nat
  count : Nat
  cards : List Nat
  targets : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure CollectionWindow where
  id : Nat
  owner : Nat
  stage : String
  cost : Nat
  selected : List Nat
  seats : List Nat
  choices : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure CollectionNote where
  id : Nat
  actor : Nat
  seq : Nat
  branch : String
  seats : List Nat
  cards : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SeriesMenu where
  id : Nat
  owner : Nat
  helper : Nat
  patient : Nat
  event : Nat
  stage : String
  selected : List Nat
  choices : List Nat
  targets : List (List Nat)
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SeriesLedger where
  id : Nat
  owner : Nat
  round : Nat
  denied : Nat
  turn : Nat
  seq : Nat
  position : Nat
  names : List String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SeriesPlay where
  owner : Nat
  turn : Nat
  seq : Nat
  card : Nat
  name : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SeriesReceipt where
  id : Nat
  owner : Nat
  seq : Nat
  helper : Nat
  patient : Nat
  cards : List Nat
  targets : List Nat
  face : String
  branch : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SeriesDebt where
  id : Nat
  owner : Nat
  helper : Nat
  patient : Nat
  turn : Nat
  depth : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SeriesProof where
  ledger : List SeriesLedger
  played : List SeriesPlay
  menu? : Option SeriesMenu := none
  notice? : Option SeriesReceipt := none
  due? : Option SeriesDebt := none
  empty? : Option SeriesReceipt := none
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DecisionMenu where
  id : Nat
  stage : String
  actor : Nat
  target : Nat
  row : Nat
  column : Nat
  count : Nat
  cards : List Nat
  choices : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure StrikeMenu where
  owner : Nat
  target : Nat
  serial : Nat
  stage : String
  plan : Nat
  choices : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure StrikeNote where
  owner : Nat
  target : Nat
  serial : Nat
  kind : String
  user : Nat
  card : Nat
  suit : Nat
  cue : String
  bonus : Nat
  shown : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure StrikeLock where
  owner : Nat
  target : Nat
  serial : Nat
  suits : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure StrikeBank where
  owner : Nat
  suits : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure StrikeLedger where
  menu? : Option StrikeMenu := none
  banks : List StrikeBank
  locks : List StrikeLock
  notes : List StrikeNote
  evading : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure RewardLedger where
  owner : Nat
  pending : Nat
  stage : String
  menu : List Nat
  cue : String
  exits : List Nat
  start? : Option Nat := none
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ReserveWindow where
  id : Nat
  stage : String
  owner : Nat
  target : Nat
  ref : Nat
  count : Nat
  selected : List Nat
  menu : List (List Nat)
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Pledge where
  owner : Nat
  receiver : Nat
  card : Nat
  turn : Nat
  lost : Bool
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ReactionWindow where
  id : Nat
  stage : String
  index : Nat
  ref : Nat
  seats : List Nat
  menu : List (List Nat)
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Relation where
  id : Nat
  actor : Nat
  target : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SuitTrack where
  actor : Nat
  program : Nat
  turn : Nat
  last : Nat
  suits : List Nat
  pending : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

/-- A request names its query and phase. The answer records that
    request, the deciding seat and the branch reached on resumption. -/
structure PhaseWindow where
  request : List Nat := []
  answer : List Nat := []
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure PaymentTrack where
  owner : Nat
  program : Nat
  uses : Nat
  discount : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure ReturnWindow where
  possible : List Nat
  required : List Nat
  menu : List (List Nat)
  played : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure GiftChoice where
  id : Nat
  stage : String
  other : Nat
  paid : List Nat
  shown : List Nat
  menu : List (List Nat)
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure GiftMark where
  program : Nat
  owner : Nat
  target : Nat
  id : Nat
  turn : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure GiftReward where
  id : Nat
  owner : Nat
  start : Nat
  stop : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure FieldWindow where
  id : Nat
  stage : String
  bound : Nat
  given : List Nat
  taken : List Nat
  menu : List (List Nat)
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure OfferWindow where
  id : Nat
  stage : String
  owner : Nat
  target : Nat
  paid : List Nat
  menu : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DrawTask where
  id : Nat
  seat : Nat
  count : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure DistributionVisit where
  id : Nat
  seat : Nat
  start : Nat
  stop : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Inspection where
  id : Nat
  actor : Nat
  target : Nat
  turn : Nat
  depth : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

-- Increase elaboration depth only for deriving the private frame codecs.
set_option maxRecDepth 2048 in
structure SuitResult where
  program : Nat
  actor : Nat
  branch : String
  target : Option Nat
  card : Option Nat
  playable : List Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure SuitWindow where
  program : Nat
  scraps : List Nat
  menu : List Nat
  note : Option SuitResult
  deriving Lean.ToJson, Repr, DecidableEq

/-- A nullable receipt is a required field. A missing field must not stand
for an explicit decline, even on a frame without a suit choice. -/
instance : Lean.FromJson SuitWindow where
  fromJson? j := do
    let x : SuitWindow := ⟨← j.getObjValAs? Nat "program", ← j.getObjValAs? (List Nat) "scraps",
      ← j.getObjValAs? (List Nat) "menu", ← Lean.fromJson? (← j.getObjVal? "note")⟩
    unless Lean.toJson x == j do throw "noncanonical suit window"
    return x

structure Pilot where
  queuedDraws? : Option (List DrawTask) := none
  visits? : Option (List DistributionVisit) := none
  decision? : Option DecisionMenu := none
  claims? : Option (List Nat) := none
  consumed? : Option (List Nat) := none
  issued? : Option (List Nat) := none
  strike? : Option StrikeLedger := none
  reward? : Option RewardLedger := none
  reserve? : Option ReserveWindow := none
  reserveCue? : Option String := none
  namedCards? : Option (List (List Nat)) := none
  polarity? : Option (List Nat) := none
  pledges? : Option (List Pledge) := none
  reactionCue? : Option String := none
  reaction? : Option ReactionWindow := none
  relations? : Option (List Relation) := none
  suitTrack? : Option SuitTrack := none
  giftChoice? : Option GiftChoice := none
  giftRefill? : Option Bool := none
  gifts? : Option (List GiftMark) := none
  giftRewards? : Option (List GiftReward) := none
  field? : Option FieldWindow := none
  offer? : Option OfferWindow := none
  inspection? : Option Inspection := none
  group? : Option SetTicket := none
  transfer? : Option TransferTicket := none
  declaration : Option Declaration := none
  interruptions? : Option (List Interruption) := none
  awaitingPrepare? : Option Bool := none
  collection? : Option CollectionWindow := none
  collectionNotes? : Option (List CollectionNote) := none
  paidEquipment? : Option Nat := none
  silenced? : Option (List Nat) := none
  silenceTarget? : Option Nat := none
  awakeningProof : Option AwakeningProof := none
  offerCosts : List OfferCost := []
  offerOutcomes : List OfferOutcome := []
  paymentChoices : List Nat := []
  -- Mechanism evidence is versioned at the transcript boundary.
  lossChoices : List Nat := []
  lossPromptTurn : Nat := 0
  lossDoneTurn : Nat := 0
  shieldGrants : List TurnGrant := []
  comparison2Targets : List Nat := []
  comparison2Cards : List Nat := []
  comparison2Pending : List ComparePending := []
  comparison2Results : List CompareResult := []
  sourceWards : List SourceWard := []
  prevented : List Prevention := []
  expiredWards : List WardExpiry := []
  discardLosses : List LossEvidence := []
  sampledDiscards : List RandomDiscard := []
  comparisonSeed : Nat := 0
  gateTurn : Nat := 0
  gatePaid : List Nat := []
  materialBan : List Nat := []
  gateMenu : List Nat := []
  damageEvidence : List DamageEvidence := []
  closedDamage : List Nat := []
  acquisitions : List Acquisition := []
  pendingDamage : List Nat := []
  equipmentTickets : List EquipmentTicket := []
  damageRequest : Nat := 0
  damageChoices : List Nat := []
  damageSeed : Nat := 0
  compareTargets : List Nat := []
  compareCards : List Nat := []
  comparePending : List ComparePending := []
  compareResults : List CompareResult := []
  judgment : JudgmentLedger := ⟨0,[],[],0,[],[],[],[],[],[],[],0,0⟩
  suitWindow : SuitWindow := ⟨0,[],[],none⟩
  delayWindow : DelayWindow := ⟨0,0,0,0,[],[],[],[],[],none,none,none,false⟩
  claimLedger? : Option ClaimLedger := none
  applied? : Option (List TurnHit) := none
  handOrders : List HandOrder := []
  handSettlements : List HandSettlement := []
  handCost : Nat := 0
  handPicked : List Nat := []
  stockWindow : StockWindow := ⟨0,[],[],[],false,0,0,none⟩
  phaseAccount? : Option PhaseAccount := none
  paymentTracks : List PaymentTrack := []
  tag : String := ""
  shown : Nat := 0
  spent : Bool := false
  blocked : Bool := false
  range : Nat := 0
  cost : List Nat := []
  lockedAttack : Nat := 0
  raidCard : Nat := 0
  hit : Nat := 0
  settled : Bool := false
  added : List Nat := []
  candidates : List Nat := []
  extra : Nat := 0
  boost : Bool := false
  banned : List Nat := []
  slash : List Nat := []
  returns : List Nat := []
  recovery? : Option ReturnWindow := none
  dodges : List Nat := []
  aims : List Nat := []
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

-- Sparse additions leave the existing replay wire legible. Absent evidence
-- represents an empty queue, never an authorization.
def Pilot.interruptions (p : Pilot) := p.interruptions?.getD []
def Pilot.awaitingPrepare (p : Pilot) := p.awaitingPrepare?.getD false
def Pilot.collectionNotes (p : Pilot) := p.collectionNotes?.getD []
def Pilot.paidEquipment (p : Pilot) := p.paidEquipment?.getD 0
def Pilot.silenced (p : Pilot) := p.silenced?.getD []

structure RefundWindow where
  program : Nat := 0
  owner : Nat := 0
  anchor : Nat := 0
  used : List Nat := []
  initial : Nat := 0
  card : Nat := 0
  eligible : Bool := false
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure CounterTicket where
  program : Nat
  owner : Nat
  source : Nat
  amount : Nat
  turn : Nat
  index : Nat
  seq : Nat
  stage : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure CounterTrace where
  seq : Nat
  op : String
  value : Nat
  card : Nat
  stamp : Nat
  pos : Nat
  roll : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure CounterWindow where
  clock : Nat
  rng : Nat
  menu : List Nat
  pending : List CounterTicket
  steps : List CounterTrace
  deriving Lean.ToJson, Repr, DecidableEq

instance : Lean.FromJson CounterWindow where
  fromJson? j := do
    let w : CounterWindow := ⟨← j.getObjValAs? Nat "clock", ← j.getObjValAs? Nat "rng",
      ← j.getObjValAs? (List Nat) "menu", ← j.getObjValAs? (List CounterTicket) "pending",
      ← j.getObjValAs? (List CounterTrace) "steps"⟩
    unless Lean.toJson w == j do throw "noncanonical response window"
    return w

def CounterWindow.empty : CounterWindow := ⟨0,0,[],[],[]⟩

structure Frame where
  revision : Nat
  turn : Nat
  phase : Nat
  owner : Nat
  first : Nat
  result : Nat
  prompt : Nat
  actor : Nat
  count : Nat
  depth : Nat
  people : List Person
  draw : List Nat
  discard : List Nat
  resolving : List Nat
  market : List Nat
  usage : Usage.State
  modes : List Nat
  bonuses : Nat
  pool : List (List String)
  demand : Nat
  patient : Nat
  flags : List String
  callAllowed : Bool
  slashReply : Nat
  aidedTarget : Nat
  followUps : List Nat
  transfers : List Routing.Move
  initialOrder : List Nat
  ticks : List Schedule.Tick
  round : Nat
  anchor : Nat
  extra : Bool
  extras : List Nat
  receipts : List Conversions.Receipt
  windows : List Windows.Window
  phaseWindow : PhaseWindow
  deaths : List Death
  book : Ruleset.Library
  ruleMarks : List Ruleset.Key
  journal : List Ruleset.Observation
  atlasRank : Nat
  atlasWine : Nat
  borrowUse : Bool
  decisionBranch : String
  decisionTarget : Nat
  pilot : Pilot
  -- Keep new optional ledgers on the outer frame. Pilot already reaches
  -- the small-object allocator boundary on the pinned native toolchain.
  series? : Option SeriesProof := none
  counterWindow : CounterWindow := .empty
  refund : RefundWindow := {}
  -- v1 and archived transcripts are frozen at zero. ReplayWire requires
  -- an explicit edition in every v2 frame, including opening and terminal.
  ruleEdition? : Option Nat := none
  -- In v2 an empty list means no open damage-point prompt.
  pointOffer? : Option (List Nat) := none
  -- Historical frames omit the key. The interpreter still reconstructs
  -- the pending question from its own cursor in every edition.
  ruleAnswer? : Option Ruleset.Key := none
  -- Absent in all historical layouts, true for the reviewed release.
  reviewed? : Option Bool := none
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

namespace Frame

def ruleEdition (s : Frame) := s.ruleEdition?.getD 0

/-- Distinguish use by the submitting player from a card provided for another seat. -/
def userReplies (s : Frame) : Bool :=
  s.borrowUse || s.demand == 3 || s.demand == 4 ||
    s.ruleEdition == 1 && s.demand == 1 && s.actor == s.aidedTarget

theorem direct_evasion_use {s : Frame} (current : s.ruleEdition = 1)
    (evade : s.demand = 1) (own : s.actor = s.aidedTarget) : s.userReplies := by
  simp [userReplies, current, evade, own]

theorem assisted_evasion_response {s : Frame} (evade : s.demand = 1)
    (other : s.actor ≠ s.aidedTarget) (free : s.borrowUse = false) : s.userReplies = false := by
  simp [userReplies, evade, other, free]

theorem duel_response {s : Frame} (duel : s.demand = 2) (free : s.borrowUse = false) :
    s.userReplies = false := by simp [userReplies, duel, free]

def clock (s : Frame) : Schedule.Clock :=
  ⟨s.turn, s.owner, if s.turn = 0 then 0 else s.phase+1, s.round, s.anchor,
    s.extra, s.extras, s.people.map Person.alive⟩

def inPlay (s : Frame) := s.draw ++ s.discard ++ s.resolving ++ s.people.flatMap Person.owned
def excluded (s : Frame) := if s.reviewed? = some true then Deck.excluded else []
def openingDeck (s : Frame) := if s.reviewed? = some true then Deck.standardExtra else List.range 162
def cards (s : Frame) := s.excluded ++ s.inPlay
def generals (s : Frame) := s.people.map Person.general
def roles (s : Frame) := s.people.map Person.role
def live (s : Frame) := s.people.filter Person.alive
def livingRole (s : Frame) (r : Nat) := (s.live.map Person.role).count r
def firstRole (s : Frame) := s.roles[s.first]?.getD 4
def lordAlive (s : Frame) := bit ((s.people[s.first]?.map Person.alive).getD false)
def activeLife (s : Frame) := (s.people[s.actor]?.map Person.life).getD 3
def activeHand (s : Frame) := (s.people[s.actor]?.map Person.hand).getD []
def activeHP (s : Frame) := (s.people[s.actor]?.map Person.hp).getD 0

def rulesView (s : Frame) : Ruleset.View :=
  let players := s.people.zipIdx.map fun (p,i) =>
    Ruleset.PublicSeat.mk p.alive p.hp p.cap p.hand.length p.general
      (p.equipment.map Deck.face) p.status.linked p.status.faceDown ""
      (Roster.publicSkills p.general p.awakened p.returned (s.pilot.silenced.contains i)) false
  ⟨players,s.owner,s.turn,s.extra,s.ruleMarks,s.result != 0,
    s.draw.length + s.discard.length,s.resolving,s.extras⟩

/-- At least one card for the mandatory identity discard. This keeps
the last-hand reaction out of the countdown. No cap is applied to damage. -/
def pileBonus (s : Frame) : Nat :=
  match s.people[s.actor]? with
    | some p => Gift.bonus p.general p.cap + Field.allowance p.general p.fields.length +
        (if s.actor == s.owner then Stock.bonus p.general s.flags else 0)
    | none => 0

def baseAllowance (s : Frame) : Int :=
  let base := s.activeHP.toNat + s.pileBonus
  if s.book.any (·.point == "@handLimit") then
    let e := Ruleset.Signal.mk "@handLimit" s.actor none "" "" base none
    Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) s.rulesView e ⟨1,65535⟩ base
  else base

def handGate (s : Frame) (point : String) (id : Nat) (initial : Bool) :=
  if s.book.any (·.point == point) then
    let c := Deck.card id
    let family := ["基本","锦囊","延时","装备"][c.family]?.getD ""
    let e := Ruleset.Signal.mk point s.actor none c.name family initial.toNat none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) s.rulesView e
      ⟨0,1⟩ initial.toNat = 1)
  else initial

def exempt (s : Frame) (id : Nat) :=
  (s.actor == s.owner && (s.people[s.actor]?).any fun p => p.heldExempt.contains id) ||
  Reserve.suitExempt s.flags s.actor (Deck.card id).suit ||
  s.handGate "@ignoredHand" id false

def handRestriction (s : Frame) (id : Nat) :=
  Reaction.restricted s.flags s.turn s.actor (Deck.card id).family

def removable (s : Frame) (id : Nat) := !s.exempt id && s.handGate "@discardable" id true && !s.handRestriction id
def choices (s : Frame) := s.activeHand.filter s.removable

/-- Exempt cards do not count towards excess. Protected cards count,
but can never create a debt larger than the available payment set. -/
def allowance (s : Frame) : Int :=
  max (s.baseAllowance + (s.activeHand.filter s.exempt).length)
    ((s.activeHand.length : Int) - s.choices.length)

theorem allowance_positive (s : Frame) (live : 0 < s.activeHP) : 1 ≤ s.allowance := by
  suffices h : 1 ≤ s.baseAllowance by unfold allowance; omega
  unfold baseAllowance
  split
  · exact Ruleset.Modifiers.distance_positive _ _ _ _ _ (by decide) _
  · dsimp; omega

def validRoles (s : Frame) : Bool :=
  decide (layout.code.eval [s.people.length,s.roles.count 0,s.roles.count 1,
    s.roles.count 2,s.roles.count 3,s.firstRole] = 1)
def validResult (s : Frame) : Bool :=
  decide (outcome.eval [s.lordAlive,s.live.length,s.livingRole 2,s.livingRole 3] = s.result)
def validBoundary (s : Frame) : Bool :=
  decide (boundary.code.eval [s.phase,s.owner,s.turn,s.people.length,s.prompt,s.actor,
    s.activeLife,s.count,s.activeHand.length,s.allowance,s.depth,s.resolving.length,s.result] = 1)

/-- Historical records dealt disjoint rows. The reviewed table has one
    ranking per seat. Every ranking contains exactly the unchosen versions. -/
def ProperPool (s : Frame) : Prop :=
  if s.reviewed? = some true then
    (∀ row ∈ s.pool, row.Nodup ∧ row.length = Roster.reviewedNames.length - s.revision ∧
      ∀ k ∈ row, k ∉ s.generals) ∧
    s.actor = (LocalDraft.order s.first)[s.revision]?.getD 5 ∧
    s.count = LocalDraft.width (s.roles[s.actor]?.getD 4) (Roster.reviewedNames.length - s.revision) ∧
    0 < s.count
  else
    (∀ row ∈ s.pool, row.length = s.count) ∧ s.pool.flatten.Nodup ∧
    (1 ≤ s.count ∧ s.count ≤ 3) ∧ s.actor = (s.first + s.revision) % s.people.length

instance (s : Frame) : Decidable s.ProperPool := by
  unfold ProperPool
  infer_instance

def validDraft (s : Frame) : Bool :=
  if s.prompt = 1 then
    s.pool.length == s.people.length && decide s.ProperPool &&
    s.pool.flatten.all Roster.identityNames.contains && decide (s.revision < s.people.length) &&
    s.generals[s.actor]? == some "" && s.generals.count "" + s.revision == s.people.length &&
    s.people.all (fun p => p.hp == 4 && p.cap == 4 && p.changes.isEmpty && p.status == Status.cleared && p.edits.isEmpty) &&
    s.draw.length == s.openingDeck.length && s.phase == 0 && s.depth == 0 && s.usage == Usage.fresh &&
    s.modes.isEmpty && s.bonuses == 0
  else s.pool.isEmpty

def DraftOK (s : Frame) : Prop :=
  if s.prompt = 1 then
    s.pool.length = s.people.length ∧ s.ProperPool ∧
    (∀ name ∈ s.pool.flatten, name ∈ Roster.identityNames) ∧ s.revision < s.people.length ∧
    s.generals[s.actor]? = some "" ∧ s.generals.count "" + s.revision = s.people.length ∧
    (∀ p ∈ s.people, p.hp = 4 ∧ p.cap = 4 ∧ p.changes = [] ∧ p.status = Status.cleared ∧ p.edits = []) ∧
    s.draw.length = s.openingDeck.length ∧ s.phase = 0 ∧ s.depth = 0 ∧ s.usage = Usage.fresh ∧
    s.modes = [] ∧ s.bonuses = 0
  else s.pool = []

theorem validDraft_iff (s : Frame) : s.validDraft = true ↔ s.DraftOK := by
  unfold validDraft DraftOK
  split <;> simp only [Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq, List.all_eq_true,
    List.contains_iff, List.isEmpty_iff, and_assoc]

def validDemand (s : Frame) : Bool :=
  (if s.prompt = 5 then decide (1 ≤ s.demand ∧ s.demand ≤ 4) else s.demand == 0) &&
  if s.demand = 4 then (s.people[s.patient]?.map Person.life) == some 1 else s.patient == 0

def DemandOK (s : Frame) : Prop :=
  (if s.prompt = 5 then 1 ≤ s.demand ∧ s.demand ≤ 4 else s.demand = 0) ∧
  if s.demand = 4 then (s.people[s.patient]?.map Person.life) = some 1 else s.patient = 0

theorem validDemand_iff (s : Frame) : s.validDemand = true ↔ s.DemandOK := by
  by_cases reply : s.prompt = 5 <;> by_cases rescue : s.demand = 4 <;>
    simp [validDemand,DemandOK,reply,rescue]

def owed (s : Frame) := (Rules.overflow.eval [s.activeHand.length,s.allowance]).toNat
def skipFacts (s : Frame) : Query.Facts :=
  [("phase","discard"),("attacked",if s.flags.contains "usedAttack" then "yes" else "no")]

def skipSource (s : Frame) : Option Nat := do
  let p ← s.people[s.actor]?
  let keys := Roster.publicSkills p.general p.awakened p.returned (s.pilot.silenced.contains s.actor)
  let a ← (Query.run Query.book keys "skipPhase" s.skipFacts).head?
  return a.id

def canSkip (s : Frame) : Bool := s.skipSource.isSome
def asking (s : Frame) : Bool := !s.phaseWindow.request.isEmpty
def skipRequest (s : Frame) := (s.skipSource.map (fun id => [id,4])).getD []

theorem skip_authority {s : Frame} {id : Nat} (h : s.skipSource = some id) :
    ∃ p, s.people[s.actor]? = some p ∧ ∃ a ∈ Query.book, a.id = id ∧ a.point = "skipPhase" ∧
      a.key ∈ Roster.publicSkills p.general p.awakened p.returned (s.pilot.silenced.contains s.actor) := by
  cases seat : s.people[s.actor]? with
  | none => simp [skipSource,seat] at h
  | some p =>
    let keys := Roster.publicSkills p.general p.awakened p.returned (s.pilot.silenced.contains s.actor)
    unfold skipSource at h
    rw [seat] at h
    change ((Query.run Query.book keys "skipPhase" s.skipFacts).head?.bind fun a => some a.id) = some id at h
    cases query : Query.run Query.book keys "skipPhase" s.skipFacts with
    | nil => simp [query] at h
    | cons a xs =>
      have mem : a ∈ Query.run Query.book keys "skipPhase" s.skipFacts := by simp [query]
      obtain ⟨installed,point,skill,_⟩ := Query.enabled_iff.mp mem
      simp [query] at h
      exact ⟨p,rfl,a,installed,h,point,skill⟩

private theorem noUsedClause :
    ∀ c ∈ Query.book, c.point = "skipPhase" →
      c.conditions.all (Query.holds [("phase","discard"),("attacked","yes")]) = false := by decide

theorem used_cannot_skip {s : Frame} (used : s.flags.contains "usedAttack" = true) : s.canSkip = false := by
  have blocked (keys : List String) : Query.run Query.book keys "skipPhase" s.skipFacts = [] := by
    apply List.eq_nil_iff_forall_not_mem.mpr
    intro c h
    obtain ⟨mem,ok⟩ := List.mem_filter.mp h
    simp only [Query.eligible,Bool.and_eq_true,beq_iff_eq] at ok
    have conditions := ok.2
    rw [skipFacts,if_pos used,noUsedClause c mem ok.1.1] at conditions
    contradiction
  unfold canSkip
  cases h : s.people[s.actor]? <;> simp [skipSource,h,blocked]

def activeSkip (s : Frame) :=
  s.canSkip && (s.ruleEdition == 1 || s.owed > 0) && s.phaseWindow.request == s.skipRequest

def contextOK (s : Frame) : Prop :=
  (if s.turn = 0 then s.round = 0 ∧ s.anchor = 0 ∧ s.extra = false ∧ s.extras = [] ∧ s.ticks = [] ∧ s.initialOrder = [] ∧ s.deaths = []
   else 0 < s.round ∧ s.anchor < s.people.length ∧ (s.extra = true ∨ s.owner = s.anchor)) ∧
  (∀ i ∈ s.extras, i < s.people.length) ∧ (s.result ≠ 0 → s.extras = []) ∧
  (s.usage.pending = true → (s.prompt = 2 ∨ s.prompt = 5) ∧ s.usage.wine = false ∧
    ∃ i ∈ s.resolving, Conversions.recognizes s.receipts i "酒" = true) ∧
  (s.usage.pending = true ∨ s.usage.wine = true → s.usage.drank = true) ∧
  (s.slashReply = 0 ∨ ((s.slashReply = 1 ∨ s.slashReply = 2) ∧ s.demand = 2)) ∧
  (if s.slashReply = 1 then s.aidedTarget < s.people.length ∧ s.aidedTarget ≠ s.owner
    else if s.ruleEdition = 1 ∧ s.demand = 1 then s.aidedTarget < s.people.length
    else s.aidedTarget = 0) ∧
  (∀ i ∈ s.followUps, i < s.count ∧ s.prompt = 2) ∧
  (s.asking = true → s.prompt = 2 ∧ s.actor = s.owner ∧ s.phase = 3 ∧ s.count = 2 ∧
    s.activeSkip = true ∧ s.followUps = [] ∧ s.activeLife = 0 ∧ s.resolving = [])

instance (s : Frame) : Decidable s.contextOK := by unfold contextOK; infer_instance

def windowsOK (s : Frame) := Windows.validate s.receipts s.windows s.owner s.demand s.actor s.patient
  s.result s.resolving (s.people.map Person.pending)

def offersChoice : Ruleset.Program → Bool
  | .ask .. => true
  | .seq x y | .branch _ x y => offersChoice x || offersChoice y
  | _ => false

def validRuleAnswer (s : Frame) : Bool :=
  s.ruleAnswer?.all fun k =>
    s.result == 0 && s.prompt == 2 && s.count == 2 && s.actor == k.owner &&
    k.owner < s.people.length && (Ruleset.lookup s.book k).any (fun r =>
      r.replace.isNone && offersChoice r.body)

def Registered (s : Frame) :=
  Ruleset.approved s.book = true ∧ s.ruleMarks.Nodup ∧
  (∀ m ∈ s.ruleMarks, m.owner < s.people.length ∧ Ruleset.MarkLedger.writer s.book m = true) ∧
  (s.prompt = 1 → s.ruleMarks = [] ∧ s.journal = []) ∧
  s.validRuleAnswer = true ∧
  (s.revision = 0 → s.receipts = []) ∧ (s.receipts.map (·.id)).Nodup ∧
  ∀ r ∈ s.receipts, r.kind ≤ 6 ∧ (r.id ∈ s.resolving ∨
    ∃ p ∈ s.people, (r.id,r.kind) ∈ p.delays.zip p.delayKinds)

instance (s : Frame) : Decidable s.Registered := by unfold Registered; infer_instance

def EditionOK (s : Frame) : Prop :=
  (s.ruleEdition? = none ∧ s.pointOffer? = none ∧ s.reviewed? = none) ∨
    (s.ruleEdition? = some 1 ∧ s.people.length = 5 ∧ s.pointOffer?.isSome ∧
      (s.reviewed? = none ∨ (s.reviewed? = some true ∧
        (∀ k ∈ s.pool.flatten, k ∈ Roster.reviewedNames) ∧
        (∀ k ∈ s.generals, k = "" ∨ k ∈ Roster.reviewedNames))))

instance (s : Frame) : Decidable s.EditionOK := by unfold EditionOK; infer_instance

def check (s : Frame) : Bool :=
  decide s.EditionOK && Cards.check 162 s.cards && s.validRoles && s.validResult && s.validBoundary &&
  s.people.all (·.check s.result s.receipts) && decide s.market.Nodup &&
  s.market.all (fun i => s.resolving.contains i) && s.validDraft && s.validDemand && decide s.contextOK && s.windowsOK && decide s.Registered

def RolesOK (s : Frame) := LayoutSpec s.people.length (s.roles.count 0) (s.roles.count 1)
    (s.roles.count 2) (s.roles.count 3) s.firstRole
def ResultOK (s : Frame) :=
    Identity.result s.lordAlive s.live.length (s.livingRole 2) (s.livingRole 3) = s.result
def PromptOK (s : Frame) := BoundaryOK s.phase s.owner s.turn s.people.length s.prompt s.actor
    s.activeLife s.count s.activeHand.length s.allowance s.depth s.resolving.length s.result

/-- This specification uses lists/permutations and propositions. It does
not define safety by reference to the return value of the checker. -/
structure Safe (s : Frame) : Prop where
  edition : s.EditionOK
  deck : Cards.Conserved 162 s.cards
  roles : s.RolesOK
  outcome : s.ResultOK
  prompt : s.PromptOK
  seats : ∀ p ∈ s.people, p.Safe s.result s.receipts
  marketUnique : s.market.Nodup
  marketInside : ∀ i ∈ s.market, i ∈ s.resolving
  draft : s.DraftOK
  reply : s.DemandOK
  context : s.contextOK
  windows : Windows.Safe s.receipts s.windows s.owner s.demand s.actor s.patient s.result s.resolving
    (s.people.map Person.pending)
  registry : s.Registered

/-- Selecting a general cannot start any rule window while the draft is
    still open. Dealing and its first triggers use a post-draft frame. -/
theorem draft_unmarked {s : Frame} (ok : s.Safe) (draft : s.prompt = 1) :
    s.ruleMarks = [] ∧ s.journal = [] :=
  ok.registry.2.2.2.1 draft

/-- Every candidate and seated general is reviewed. The confirmed SP card
    cannot occur in any pile or player zone, even after a reshuffle. -/
theorem reviewed_scope {s : Frame} (ok : s.Safe) (active : s.reviewed? = some true) :
    (∀ k ∈ s.pool.flatten, k ∈ Roster.reviewedNames) ∧
    (∀ k ∈ s.generals, k = "" ∨ k ∈ Roster.reviewedNames) ∧ 147 ∉ s.inPlay := by
  have unique : s.cards.Nodup := ok.deck.nodup_iff.mpr List.nodup_range
  simp only [cards, excluded, active, ↓reduceIte, Deck.excluded,
    List.cons_append, List.nil_append, List.nodup_cons] at unique
  rcases ok.edition with old | ⟨_,_,_,old | ⟨_,draft,chosen⟩⟩
  · simp [active] at old
  · simp [active] at old
  · exact ⟨draft,chosen,unique.1⟩

theorem check_iff (s : Frame) : s.check = true ↔ s.Safe := by
  simp only [check, Bool.and_eq_true, Cards.check_iff, validRoles, validResult,
    validBoundary, decide_eq_true_eq, layout_iff, outcome_correct, boundary_iff,
    List.all_eq_true, Person.check_iff, List.contains_iff, validDraft_iff, validDemand_iff, windowsOK, Windows.validate_iff, and_assoc]
  constructor
  · rintro ⟨v,a,b,c,d,e,f,g,h,i,j,k,l⟩; exact ⟨v,a,b,c,d,e,f,g,h,i,j,k,l⟩
  · rintro ⟨v,a,b,c,d,e,f,g,h,i,j,k,l⟩; exact ⟨v,a,b,c,d,e,f,g,h,i,j,k,l⟩

theorem responding_to_inner {s : Frame} (ok : s.Safe) (h : s.demand = 3 ∨ s.demand = 4) :
    ∃ w, s.windows.head? = some w ∧ w.seats.head? = some s.actor ∧ w.seats.Nodup ∧
     (if s.demand = 3 then w.kind = 0 ∧ (w.cancelled = true ↔ w.chain.length % 2 = 1)
      else w.kind = 1 ∧ w.subject = s.patient) := by
  have inner := ok.windows.inner
  rw [Windows.top,if_pos h] at inner
  obtain ⟨w,head,seat,row⟩ := inner
  have valid := ok.windows.order w (List.mem_of_mem_head? (by rw [head]; exact rfl))
  refine ⟨w,head,seat,Windows.priority_once valid,?_⟩
  by_cases d : s.demand = 3
  · rw [if_pos d] at row ⊢
    rcases valid.policy with info|other
    · exact info
    · have := other.1; omega
  · rw [if_neg d] at row ⊢
    exact row

theorem ended_empty {s : Frame} (ok : s.Safe) (ended : s.result ≠ 0) :
    s.prompt = 0 ∧ s.depth = 0 ∧ s.resolving = [] := by
  have h := ok.prompt
  unfold PromptOK BoundaryOK at h
  rw [← List.length_eq_zero_iff]
  omega

theorem acting_seat {s : Frame} (ok : s.Safe) (playing : s.result = 0) :
    s.actor < s.people.length ∧ s.activeLife ≠ 2 := by
  have h := ok.prompt
  unfold PromptOK BoundaryOK at h
  omega

theorem spy_only {s : Frame} (ok : s.Safe) :
    s.result = 3 ↔ s.lordAlive = 0 ∧ s.live.length = 1 ∧ s.livingRole 3 = 1 := by
  have h := ok.outcome
  unfold ResultOK at h
  have t := spy_iff s.lordAlive s.live.length (s.livingRole 2) (s.livingRole 3)
  rw [h] at t
  omega

end Frame
end OpenSha
