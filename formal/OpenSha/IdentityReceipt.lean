import OpenSha.Physical
import OpenSha.Health
import OpenSha.Routing

/-!
An admission receipt is a claim made by the live skill observer. The other
input is a projection of an already replayed command, obtained independently
from the accepted match. The checker reads the reviewed rule body, never a
display label or a general's identity, to interpret a physical payment.
-/
namespace OpenSha.IdentityReceipt
open Lean (Json toJson)

structure Strike where
  source : Nat
  card : Nat
  claimed : Bool
  deriving Lean.FromJson, DecidableEq

inductive Outcome where
  | injured (hit amount effect target : Nat) (cards : List Nat) (attack : Option Strike)
  | retrial (old card : Nat) (zone : String)
  | recruit (effect helper : Nat) (need : String) (cards : List Nat)
  | contest (target : Nat) (cards : List Nat)
  | equipment (target price card : Nat)
  | health (target price hp : Nat)
  deriving Lean.FromJson, DecidableEq

structure Report where
  event : Nat
  branch : String
  outcome : Outcome
  deriving Lean.FromJson, DecidableEq

structure Person where
  hand : List Nat
  equipment : List Nat
  role : Nat
  life : Nat
  hp : Int
  cap : Nat
  damage : Option Nat
  priorChanges : List Health.Delta
  changes : List Health.Delta
  deriving Lean.FromJson, DecidableEq

structure Order where
  name : String
  actor : Nat
  stamp : Nat
  kind : Nat
  choice : Nat
  costs : List Nat
  targets : List Nat
  deriving Lean.FromJson, DecidableEq

structure Frame where
  actor : Nat
  prompt : Nat
  owner : Nat
  phase : Nat
  count : Nat
  demand : Nat
  aidedTarget : Nat
  pointOffer : List Nat
  resolving : List Nat
  people : List Person
  action : Order
  recent : List Order
  pile : Nat
  priorTransfers : List Routing.Move
  transfers : List Routing.Move
  flags : List String
  afterFlags : List String
  deriving Lean.FromJson

/-- The type determines which physical IDs were asserted. An HP price has
    no card, a replacement has two distinct physical legs. -/
def cards : Outcome → List Nat
  | .injured _ _ _ _ ids attack =>
    if let some a := attack then if a.claimed then a.card :: ids else ids else ids
  | .recruit _ _ _ ids | .contest _ ids => ids
  | .retrial old card _ => [old,card]
  | .equipment _ _ card => [card]
  | .health .. => []

def Charged (owner : Nat) (f : Frame) (o : Outcome) : Prop :=
  match o with
  | .health _ _ hp => 0 < hp ∧ ∃ p ∈ f.people, f.people[owner]? = some p ∧
      Health.Delta.mk 1 hp ∈ p.changes
  | _ => (cards o) ≠ [] ∧ (cards o).Nodup ∧ ∀ id ∈ cards o,
      id < Deck.physical.length ∧ ∃ m ∈ f.transfers,
        m.id = id ∧ m.src ≠ m.dst ∧ m.bottom = false

instance (owner : Nat) (f : Frame) (o : Outcome) : Decidable (Charged owner f o) := by
  cases o <;> unfold Charged <;> infer_instance

private def hand (i : Nat) := 3+4*i
private def gear (i : Nat) := 4+4*i

private def route (f : Frame) (id src dst : Nat) : Bool :=
  f.transfers.contains ⟨id,src,dst,false⟩

private def issued (f : Frame) (ago owner kind : Nat) (name : String) : Bool :=
  match f.recent[ago-1]? with
  | some a => a.stamp + ago == f.action.stamp && a.actor == owner && a.kind == kind && a.name == name
  | none => false

private def atKey (j : Json) (name : String) : Json := (j.getObjVal? name).toOption.getD .null
private def items (j : Json) : List Json := ((j.getArr?).toOption.getD #[]).toList
private def item (j : Json) (i : Nat) : Json := (items j)[i]?.getD .null

private def allows (body : Json) (key value : String) : Bool :=
  (items (atKey body "conditions")).any fun c =>
    atKey c "fact" == .str key && (items (atKey c "allowed")).contains (.str value)

/-- Read the clause of the selected branch directly from the reviewed
    compiled blocks. A capability alone cannot vouch for a requested amount. -/
private def announced (body : Json) (branch : String) (op : Json → Bool) : Bool :=
  (items (atKey body "blocks")).any fun block =>
    let steps := items block
    steps.contains (.arr #[.str "announce",.str branch]) && steps.any op

private def drawn (f : Frame) (target count : Nat) : List Nat :=
  ((f.transfers.filter fun m => m.src == 0 && m.dst == hand target && !m.bottom).take count).map Routing.Move.id

/-- The live observer reads the damage event. Here the accepted play
    command, original material, movement and direct debit must agree. -/
def directAttack (f : Frame) (owner amount : Nat) (a : Strike) :=
  a.source < f.people.length && a.source != owner &&
  ["杀","雷杀","火杀"].contains (Deck.face a.card) &&
  issued f 1 a.source 2 "" &&
  f.recent.head?.any (fun c => c.targets == [owner] && c.costs == [a.card]) &&
  f.priorTransfers.contains ⟨a.card,hand a.source,2,false⟩ && f.resolving.contains a.card &&
  f.people[owner]?.any (fun p => p.priorChanges.contains ⟨0,amount⟩)

def recovered (f : Frame) (owner : Nat) (a : Strike) (ids : List Nat) :=
  a.claimed && f.transfers.take (ids.length + 1) ==
    ⟨a.card,2,hand owner,false⟩ :: ids.map (fun id => ⟨id,0,hand owner,false⟩)

private def sourceOK (body : Json) (grants : List String) (f : Frame)
    (owner amount target : Nat) (branch : String) (ids : List Nat) (attack : Option Strike) :=
  if grants.contains "card.claim" then
    owner == target && announced body branch (· == .arr #[.str "claim",.str "availableCosts"]) &&
    attack.any (fun a => directAttack f owner amount a && recovered f owner a ids)
  else if grants.contains "card.take" then
    attack.any (fun a => !a.claimed && a.source == target && directAttack f owner amount a)
  else attack.isNone

private def afterHit (body : Json) (grants : List String) (program owner : Nat)
    (r : Report) (f : Frame) (hit amount effect target : Nat) (ids : List Nat) (attack : Option Strike) : Bool :=
  match f.people[owner]?, f.people[target]? with
  | some p, some t =>
    0 < hit && hit < r.event && r.event < effect && 0 < amount && p.damage == some amount &&
    f.actor == owner && t.life == 0 && !ids.isEmpty &&
    sourceOK body grants f owner amount target r.branch ids attack &&
    (!grants.contains "flow.perPoint" ||
      match f.pointOffer with
      | [id,left] => id == program && 0 < left && left ≤ amount
      | _ => false) &&
    if grants.contains "card.take" then
      owner != target && announced body r.branch (fun op =>
        op == .arr #[.str "take",.str "source",.str "selected",.str "obtain"]) &&
      match ids with
      | [id] => (t.hand.contains id && route f id (hand target) (hand owner)) ||
        (t.equipment.contains id && route f id (gear target) (hand owner))
      | _ => false
    else grants.contains "card.draw" && announced body r.branch (fun op =>
      let qty := if grants.contains "hand.drawDeficit" then
          if item op 0 == .str "drawTo" && item op 1 == .str "recipient" && item op 2 == .str "maxHp" then
            min t.cap ((item op 3).getNat?.toOption.getD 0) - t.hand.length
          else 0
        else if owner == target && item op 0 == .str "draw" && item op 1 == .str "owner" then
          (item op 2).getNat?.toOption.getD 0
        else 0
      ids.length == min qty f.pile && ids == drawn f target ids.length)
  | _,_ => false

private def replaced (body : Json) (owner : Nat) (f : Frame) (old card : Nat) (zone : String) : Bool :=
  match f.people[owner]? with
  | none => false
  | some p =>
    let value := atKey body "value"
    let src := if zone == "hand" then hand owner else gear owner
    let dst := if value == .str "obtain" then hand owner else 1
    f.actor == owner && f.resolving.contains old && allows body "zone" zone &&
    ((zone == "hand" && p.hand.contains card) || (zone == "equipment" && p.equipment.contains card)) &&
    (value == .str "obtain" || value == .str "discard") &&
    f.transfers.take 2 == [⟨old,2,dst,false⟩,⟨card,src,2,false⟩]

private def recruited (body : Json) (owner : Nat) (key : String) (factions : List String)
    (f : Frame) (helper : Nat) (need : String) (ids : List Nat) : Bool :=
  match f.people[owner]?, f.people[helper]?, factions[helper]? with
  | some p, some h, some faction =>
    f.prompt == 5 && f.demand == 1 && need == "evade" && f.aidedTarget == owner &&
    p.role == 0 && h.life == 0 && owner != helper && f.action.kind == 6 && f.actor == helper &&
    allows body "lord" "yes" && allows body "need" need && atKey body "value" == .str faction &&
    issued f 1 owner 1 key && f.action.costs == ids && ids.all h.hand.contains &&
    f.transfers.take ids.length == ids.map (fun id => ⟨id,hand helper,2,false⟩)
  | _,_,_ => false

private def activation (body : Json) (key : String) (owner target ago : Nat) (f : Frame) : Bool :=
  let mark := if atKey body "frequency" == .str "target" then key ++ "-" ++ toString target else key
  f.owner == owner && f.phase == 3 && owner != target && f.people[target]?.any (·.life == 0) &&
    issued f ago owner 1 key && !f.flags.contains mark && f.afterFlags.contains mark

-- A comparison may instead open a target menu. For admission select a
-- completed direct branch, including an actual debit of the reviewed size.
private def damage (body : Json) (branch src dst : String) (victim : Nat) (f : Frame) :=
  (items (atKey body "body")).any fun row =>
    let ops := items (item row 1)
    let op := item (item row 1) 0
    let n := (item op 3).getNat?.toOption.getD 0
    item row 0 == .str branch && ops.length == 1 && n > 0 &&
      op == .arr #[.str "damage",.str src,.str dst,toJson n] &&
      f.people[victim]?.any (fun p => p.changes.head? == some ⟨0,n⟩)

private def contested (body : Json) (owner : Nat) (key branch : String) (f : Frame)
    (target : Nat) (ids : List Nat) : Bool :=
  match ids, f.people[owner]?, f.people[target]?, f.recent.head? with
  | [first,second], some p, some t, some pick =>
    let won := (Deck.card first).rank > (Deck.card second).rank
    activation body key owner target 3 f && f.actor == target &&
    atKey (atKey body "compare") "settle" == .str "payment" &&
    issued f 2 owner 0 "" && issued f 1 owner 0 "" &&
    p.hand[pick.choice]? == some first && t.hand[f.action.choice]? == some second &&
    (!(items (atKey body "filters")).contains (.str "higherHp") || t.hp > p.hp) &&
    !won && item (atKey body "announce") 1 == .str branch &&
    damage body "notWin" "target" "owner" owner f &&
    f.transfers.take 2 == [⟨first,hand owner,1,false⟩,⟨second,hand target,1,false⟩]
  | _,_,_,_ => false

private def paid (body : Json) (owner : Nat) (key branch : String) (f : Frame)
    (target price : Nat) (kind : String) (value : Json) : Bool :=
  let cost := item (atKey body "prices") price
  activation body key owner target 1 f && f.actor == owner &&
    item cost 0 == .str kind && item cost 1 == value && item cost 2 == .str branch &&
    damage body "paid" "owner" "target" target f

private def semantics (point key : String) (program owner : Nat) (body : Json)
    (grants factions : List String) (f : Frame) (r : Report) : Bool :=
  let pick := f.prompt == 2 && f.action.kind == 0 && f.action.choice < f.count && f.action.costs.isEmpty
  match r.outcome with
  | .injured hit amount effect target ids attack =>
    pick && point == "injured" && afterHit body grants program owner r f hit amount effect target ids attack
  | .retrial old card zone =>
    pick && point == "retrial" && r.branch == "retrial" && grants.contains "judgement.replace" &&
      replaced body owner f old card zone
  | .recruit effect helper need ids =>
    point == "recruit" && grants.contains "response.recruit" && r.branch == "" && r.event < effect &&
      recruited body owner key factions f helper need ids
  | .contest target ids =>
    pick && point == "play" && grants.contains "choice.compareRanks" && grants.contains "health.damage" &&
      contested body owner key r.branch f target ids
  | .equipment target price card =>
    pick && point == "play" && grants.contains "cost.discard" && grants.contains "health.damage" &&
      paid body owner key r.branch f target price "discardSlot" (.str (Deck.gear card)) &&
      f.people[owner]?.any fun p => (p.hand.contains card && route f card (hand owner) 1) ||
        (p.equipment.contains card && route f card (gear owner) 1)
  | .health target price hp =>
    pick && point == "play" && grants.contains "health.lose" && grants.contains "health.damage" &&
      paid body owner key r.branch f target price "hp" (toJson hp)

def check (point key raw : String) (program owner issuer stamp : Nat) (grants factions : List String)
    (f : Frame) (r : Report) : Bool :=
  f.actor == issuer && f.action.actor == issuer && f.action.stamp == stamp && f.people.length == 5 &&
    r.event > 0 && decide (Charged owner f r.outcome) &&
    (Json.parse raw).toOption.any (fun body => semantics point key program owner body grants factions f r)

variable {point key raw : String} {program owner issuer stamp : Nat} {grants factions : List String}
  {f : Frame} {r : Report}

theorem physical (h : check point key raw program owner issuer stamp grants factions f r = true) :
    Charged owner f r.outcome := by
  simp only [check,Bool.and_eq_true,decide_eq_true_eq] at h
  exact h.1.2

/-- A claim and draw receipt must account for the material of the prior
    attack before any asserted draw. A draw alone cannot pass. -/
theorem recovery_order (h : check point key raw program owner issuer stamp grants factions f r = true)
    {hit amount effect target : Nat} {ids : List Nat} {attack : Option Strike}
    (eq : r.outcome = .injured hit amount effect target ids attack) (grant : "card.claim" ∈ grants) :
    ∃ a, attack = some a ∧ directAttack f owner amount a = true ∧ a.claimed = true ∧
      f.transfers.take (ids.length+1) =
        ⟨a.card,2,hand owner,false⟩ :: ids.map (fun id => ⟨id,0,hand owner,false⟩) := by
  have g : grants.contains "card.claim" = true := by simpa using grant
  simp only [check,Bool.and_eq_true] at h
  have accepted := h.2
  cases parse : (Json.parse raw).toOption with
  | none => simp [parse] at accepted
  | some body =>
    simp only [parse,Option.any_some,semantics,eq,Bool.and_eq_true] at accepted
    have hitOK := accepted.2
    unfold afterHit at hitOK
    split at hitOK
    · simp only [Bool.and_eq_true] at hitOK
      have ok := hitOK.1.1.2
      simp only [sourceOK,g,if_true,Bool.and_eq_true] at ok
      cases attack with
      | none => simp at ok
      | some a =>
        simp only [Option.any_some,Bool.and_eq_true,recovered,beq_iff_eq] at ok
        exact ⟨a,rfl,ok.2.1,ok.2.2⟩
    · contradiction

theorem moved (h : check point key raw program owner issuer stamp grants factions f r = true)
    {id : Nat} (mem : id ∈ cards r.outcome) :
    id < Deck.physical.length ∧ ∃ m ∈ f.transfers, m.id = id ∧ m.src ≠ m.dst ∧ m.bottom = false := by
  have pay := physical h
  cases eq : r.outcome <;> rw [eq] at pay mem
  all_goals first | exact pay.2.2 id mem | simp [cards] at mem

theorem debit (h : check point key raw program owner issuer stamp grants factions f r = true)
    {target price hp : Nat} (eq : r.outcome = .health target price hp) :
    0 < hp ∧ ∃ p ∈ f.people, f.people[owner]? = some p ∧ Health.Delta.mk 1 hp ∈ p.changes := by
  have pay := physical h
  rw [eq] at pay
  exact pay

end OpenSha.IdentityReceipt
