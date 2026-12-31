import OpenSha.JudgmentBook
import OpenSha.SuitBook
import OpenSha.CollectionBook
import OpenSha.DecisionBook
import OpenSha.StrikeBook
import OpenSha.StagedBook
import OpenSha.ProgressBook
import OpenSha.OfferBook
import OpenSha.SetBook
import OpenSha.TransferBook
import OpenSha.InterceptBook
import OpenSha.ChallengeBook
import OpenSha.HistoryBook
import OpenSha.ActionBook
import OpenSha.QueryBook
import OpenSha.State
import OpenSha.Targeting

namespace OpenSha

structure Command where
  stamp : Nat
  actor : Nat
  kind : Nat
  choice : Nat
  costs : List Nat
  targets : List Nat
  name : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

namespace Gift.Recovery

def following (s : Frame) := s.pilot.tag == "followPhysical"

def physicalChoice (s : Frame) (c : Command) : Option Nat := do
  guard (c.kind == 0 && following s)
  let w ← s.pilot.recovery?
  let row ← w.menu[c.choice]?
  row.head?

end Gift.Recovery

namespace Progress
open Conversions

def discountFor (a : Plan) := (promotion a.version).filter fun b => b.source == a.key

def discounted (s : Frame) (seat : Nat) (a : Plan) :=
  s.pilot.paymentTracks.any fun row =>
    row.owner == seat && row.program == a.id &&
    (discountFor a).any fun b => row.discount == b.id && row.uses >= b.threshold

theorem price_source {s seat a} (h : discounted s seat a) :
    ∃ row ∈ s.pilot.paymentTracks, row.owner = seat ∧ row.program = a.id ∧
      ∃ b, discountFor a = some b ∧ row.discount = b.id ∧ b.threshold ≤ row.uses := by
  cases eq : discountFor a <;> simp [discounted, eq, and_assoc] at h ⊢
  exact h

def paid (owner : Nat) (awake : Bool) (owned : List Nat) (c : Command) : Bool :=
  (tagged c.choice).any fun a =>
    classify c.actor owner c.choice a.wire c.kind && basic c.name &&
    c.costs.all (· < Deck.table.size) &&
    material (price a awake) owned c.costs (fun id => (Deck.card id).family == 0)

theorem paid_nodup {owner awake owned c} (h : paid owner awake owned c) : c.costs.Nodup := by
  unfold paid at h
  cases eq : tagged c.choice with
  | none => simp [eq] at h
  | some a =>
    rw [eq] at h
    exact (material_scope ((Bool.and_eq_true _ _).mp h).2).2.1

def receipts (c : Command) : List Receipt :=
  match c.costs with
  | [a,b] => issuePair c.name a b
  | _ => issue c.kind c.name c.costs

end Progress

namespace Intent
open Targeting

def held (p : Person) (id : Nat) := p.hand.contains id || p.storage.contains id
def ownedKeys (s : Frame) (i : Nat) (p : Person) :=
  Roster.publicSkills p.general p.awakened p.returned (s.pilot.silenced.contains i)

def has (s : Frame) (i : Nat) (p : Person) (skill : String) := (ownedKeys s i p).contains skill

def queries (s : Frame) (i : Nat) (p : Person) (point : String) (xs : Query.Facts) :=
  Query.run Query.book (ownedKeys s i p) point xs
def weapon (p : Person) (paid : List Nat := []) :=
  ((p.equipment.find? (fun i => Deck.gear i == "weapon" && !paid.contains i)).map Deck.face).getD ""

def effective (c : Command) : String :=
  if c.name = "" then Deck.face (c.costs.headD 162) else c.name

/-- Gates may refuse an otherwise legal action. Approval never supplies
missing materials, a living target, or a response window. Card identities
are resolved on the host. The query sees a face and never a private id. -/
def family (name : String) : String :=
  match (Deck.rows.find? (·.name == name)).map Deck.Row.family with
  | some 0 => "基本"
  | some 1 => "锦囊"
  | some 2 => "延时"
  | some 3 => "装备"
  | _ => ""

def gateFor (s : Frame) (actor : Nat) (point name : String) :=
  if s.book.any (·.point == point) then
    let e := Ruleset.Signal.mk point actor none name (family name) 1 none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,1⟩ 1 = 1)
  else true

def gate (s : Frame) := gateFor s s.actor

/-- A protected item can block replacement only in its own slot. -/
def replacement (s : Frame) (name : String) :=
  let slot := Deck.slot name
  slot.isEmpty || !s.book.any (·.point == "@canReplace") ||
    ((s.people[s.actor]?.map Person.equipment).getD []).all fun id =>
      Deck.gear id != slot || gate s "@canReplace" (Deck.face id)

def policy (s : Frame) (c : Command) : Bool :=
  let name := if c.kind = 3 then "铁索连环" else effective c
  c.costs.all (fun id => gate s "@canPay" (Deck.face id)) &&
    if c.kind == 2 then gate s "@canUse" name && replacement s name
    else if c.kind == 3 then gate s "@canRecast" name
    else gate s "@canRespond" name && (s.demand != 4 || gate s "@canSave" name) &&
      (name != "无懈可击" || gate s "@canCounter" name) &&
      (s.slashReply != 1 || gateFor s s.owner "@canUse" name)

theorem payment_policy {s : Frame} {c : Command} (h : policy s c) :
    ∀ id ∈ c.costs, gate s "@canPay" (Deck.face id) := by
  exact List.all_eq_true.mp ((Bool.and_eq_true _ _).mp h).1

def suit (s : Frame) (id : Nat) : Int :=
  let c := Deck.card id
  if s.book.any (·.point == "@suit") then
    let e := Ruleset.Signal.mk "@suit" s.actor none c.name (family c.name) c.suit none
    Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,3⟩ c.suit
  else c.suit

def comparisonRank (s : Frame) (seat id : Nat) : Nat :=
  let c := Deck.card id
  if s.book.any (·.point == "@rank") then
    let e := Ruleset.Signal.mk "@rank" seat none c.name (family c.name) c.rank none
    (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨1,13⟩ c.rank).toNat
  else c.rank

def red (s : Frame) (id : Nat) := suit s id == 1 || suit s id == 3

/-- Index zero preserves the physical name. Positive aliases cannot
create equipment or alter the ownership ledger of the original card. -/
def aliasOf (s : Frame) (p : Person) (id : Nat) :=
  let raw := Deck.face id
  if let some a := (Decision.filterFace p.general).filter (fun a => has s s.actor p a.key) then
    Decision.asFace a true p.hp.toNat raw
  else if (Strike.lookup p.general).any (fun (candidate : Strike.Program) => candidate.scope == "onlyTarget" && has s s.actor p candidate.key) &&
      weapon p == "" && (raw == "火杀" || raw == "雷杀") then "杀"
  else if held p id && s.book.any (·.point == "@cardName") then
    let e := Ruleset.Signal.mk "@cardName" s.actor none raw (family raw) 0 none
    let code := Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,21⟩ 0
    if 0 < code then (((Deck.rows.take 21)[code.toNat-1]?).map Deck.Row.name).getD raw else raw
  else raw

theorem no_alias_equipment : ∀ r ∈ Deck.rows.take 21, r.family ≠ 3 := by
  have ok : (Deck.rows.take 21).all (·.family != 3) = true := by decide
  simpa only [List.all_eq_true,bne_iff_ne] using ok

def recast (s : Frame) (p : Person) (c : Command) :=
  match c.costs with
  | [i] => c.name == "" && held p i && aliasOf s p i == "铁索连环"
  | _ => false

def observedMaterial (s : Frame) (p : Person) (i : Nat) (face : String) : Query.Facts :=
  let zone := if p.hand.contains i then "hand" else if p.storage.contains i then "storage"
    else if p.equipment.contains i then "equipment" else ""
  [("zone",zone),("face",face),("shape",if tag face == 1 then "attack" else "other"),
   ("suit",(["♠","♥","♣","♦"][(suit s i).toNat]?).getD ""),
   ("color",if red s i then "red" else "black"),
   ("printedColor",if Deck.red i then "red" else "black"),
   ("turn",if s.owner == s.actor then "own" else "other"),
   ("window",if s.demand == 4 then "rescue" else "other")]

def viewAs (s : Frame) (p : Person) (i : Nat) (face name : String) :=
  (held p i || p.equipment.contains i) &&
    (queries s s.actor p "viewAs" (observedMaterial s p i face)).any (·.value == name)

theorem view_as_owned {s : Frame} {p : Person} {i : Nat} {face name : String}
    (h : viewAs s p i face name) : held p i = true ∨ i ∈ p.equipment := by
  simpa using (Bool.and_eq_true _ _).mp h |>.1

/-- Evaluate the weapon after payment and the attack on its declared face.
    Historical games retain their original menus. -/
def fanConversion (s : Frame) (p : Person) (kind id : Nat) (face : String) (converted : Bool) :=
  if s.reviewed? == some true then
    (kind == 2 || (kind == 6 && s.borrowUse)) && weapon p [id] == "朱雀羽扇" &&
      (face == "杀" || converted)
  else weapon p == "朱雀羽扇" && face == "杀"

theorem fan_use_only {s : Frame} (p : Person) (id : Nat) (face : String) (converted : Bool)
    (active : s.reviewed? = some true) (reply : s.borrowUse = false) :
    fanConversion s p 6 id face converted = false := by
  simp [fanConversion,active,reply]

theorem fan_after_payment {s : Frame} {p : Person} {id : Nat} (kind : Nat) (face : String)
    (converted : Bool) (active : s.reviewed? = some true) (lost : weapon p [id] ≠ "朱雀羽扇") :
    fanConversion s p kind id face converted = false := by
  simp [fanConversion,active,lost]

/-- Conversion has to be witnessed by the physical cards and an actual
skill or weapon. Ownership and disjointness are checked by the outer gate. -/
def ordinaryMaterial (s : Frame) (p : Person) (c : Command) : Bool :=
  c.choice == 0 &&
  match c.costs with
  | [i] =>
    let face := aliasOf s p i
    if c.name = "" then held p i && face == Deck.face i
    else if c.name = face then held p i && face != Deck.face i
    else viewAs s p i face c.name ||
      (c.name == "火杀" && fanConversion s p c.kind i face (viewAs s p i face "杀"))
  | [i,j] => weapon p == "丈八蛇矛" && c.name == "杀" && held p i && held p j
  | _ => false

theorem explicit_source_not_spear {s : Frame} {p : Person} {c : Command}
    (h : c.choice ≠ 0) : ordinaryMaterial s p c = false := by
  simp [ordinaryMaterial,h]

theorem physical_or_spear {s : Frame} {p : Person} {c : Command}
    (ok : ordinaryMaterial s p c) :
    c.costs.length = 1 ∨
    (c.costs.length = 2 ∧ weapon p = "丈八蛇矛" ∧ c.name = "杀" ∧
      ∀ i ∈ c.costs, held p i = true) := by
  unfold ordinaryMaterial at ok
  rw [Bool.and_eq_true] at ok
  have ok := ok.2
  split at ok
  · left; simp_all only [List.length_singleton]
  · rename_i i j h
    simp only [Bool.and_eq_true, beq_iff_eq] at ok
    right
    simp [h,ok.1.1.1,ok.1.1.2,ok.1.2,ok.2]
  · contradiction

def material (s : Frame) (p : Person) (c : Command) :=
  ordinaryMaterial s p c || (Progress.tagged c.choice).any fun a =>
    p.general == a.version && has s s.actor p a.key &&
    Progress.paid s.actor (Progress.discounted s s.actor a) (p.hand ++ p.equipment) c

theorem tagged_owner {s : Frame} {p : Person} {c : Command} {a : Progress.Plan}
    (source : Progress.tagged c.choice = some a) (valid : material s p c) :
    p.general = a.version ∧ has s s.actor p a.key := by
  have nonzero : c.choice ≠ 0 := by
    intro h
    simp [h,Progress.no_default] at source
  simp [material,source,ordinaryMaterial,nonzero] at valid
  exact valid.1

def atlasRank : List Nat → Nat
  | [i] => (Deck.card i).rank
  | _ => 0

def multiple (s : Frame) (p : Person) (paid : List Nat) :=
  (SelectionSet.rankFor p.general).any fun a =>
    has s s.actor p a.key && (SelectionSet.relation a s.atlasRank (atlasRank paid)).1

theorem multiple_iff (s : Frame) (p : Person) (paid : List Nat) :
    multiple s p paid ↔ ∃ a, SelectionSet.rankFor p.general = some a ∧ has s s.actor p a.key ∧
      SelectionSet.validRank s.atlasRank ∧ SelectionSet.validRank (atlasRank paid) ∧
      a.multiple ∧ atlasRank paid % s.atlasRank = 0 := by
  cases h : SelectionSet.rankFor p.general <;> simp [multiple,h,SelectionSet.relation,and_assoc]

def repeatDrink (s : Frame) (c : Command) :=
  s.usage.drank && (s.people[s.actor]?.map fun p => multiple s p c.costs).getD false

def halberd (p : Person) (c : Command) :=
  weapon p == "方天画戟" && p.hand.length == 1 && p.hand == c.costs

theorem halberd_iff (p : Person) (c : Command) :
    halberd p c = true ↔ weapon p = "方天画戟" ∧ ∃ i, p.hand = [i] ∧ c.costs = [i] := by
  simp only [halberd,Bool.and_eq_true,beq_iff_eq]
  constructor
  · rintro ⟨⟨w,n⟩,e⟩
    obtain ⟨i,h⟩ := List.length_eq_one_iff.mp n
    exact ⟨w,i,h,e.symm.trans h⟩
  · rintro ⟨w,i,h,k⟩
    exact ⟨⟨w,by simp [h]⟩,h.trans k.symm⟩

def living (s : Frame) : List Nat :=
  (List.range s.people.length).filter (fun i => (s.people[i]?.map Person.alive).getD false)
/-- A consumed item loses both its printed value and all passive
bindings for the target query. Hand costs do not remove unrelated items. -/
def afterPayment (s : Frame) (a : Nat) (p : Person) (paid : List Nat) : Ruleset.View :=
  let v := s.rulesView
  let remaining := (p.equipment.filter (fun id => !paid.contains id)).map Deck.face
  match v.people[a]? with
  | none => v
  | some seat => {v with people := v.people.set a {seat with equipment := remaining}}

def quotaBonus (s : Frame) (p : Person) : Nat :=
  (Field.bonus p.general s.flags).getD (if Transfer.records p.general then s.pilot.extra else 0)

def quotaBase (s : Frame) (p : Person) : Nat :=
  Field.quotaBase 1 (Field.penalty s.flags) (s.phase == 3) + quotaBonus s p

/-- The source of unlimited use is an authenticated pure query. Physical
equipment has already been filtered by the proposed payment. -/
def unlimited (s : Frame) (p : Person) (paid : List Nat) :=
  let base : Nat := if multiple s p paid || weapon p paid == "诸葛连弩" then 1 else 0
  let e := Ruleset.Signal.mk "@unlimitedUse" s.owner none "杀" "基本" base none
  Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
    (afterPayment s s.owner p paid) e ⟨0,1⟩ base == 1

/-- All slash natures share one counter. None means truly unlimited;
every explicit numerical upper cut is checked before physical payment. -/
def quota (s : Frame) (p : Person) (paid : List Nat) : Option Int :=
  let e := Ruleset.Signal.mk "@cardUsable" s.owner none "杀" "基本" (quotaBase s p) none
  Ruleset.Modifiers.quota s.book (Ruleset.pool s.book s.people.length)
    (afterPayment s s.owner p paid) e (unlimited s p paid)

def ordinary (s : Frame) (p : Person) (paid : List Nat) :=
  match quota s p paid with
  | none => true
  | some n => decide ((s.usage.attacks : Int) < n)

def chargedTargets (s : Frame) (c : Command) :=
  if c.kind == 6 && s.slashReply == 1 then [s.aidedTarget] else c.targets

def extraAgainst (s : Frame) (p : Person) (c : Command) (target : Nat) :=
  let e := Ruleset.Signal.mk "@cardUsableTarget" s.owner (some target) (effective c) "基本" 0 none
  decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
    (afterPayment s s.owner p c.costs) e ⟨0,1⟩ 0 = 1)

def extra (s : Frame) (p : Person) (c : Command) :=
  s.book.any (·.point == "@cardUsableTarget") && !(chargedTargets s c).isEmpty &&
    (chargedTargets s c).all (extraAgainst s p c)

def extended (s : Frame) (p : Person) (c : Command) :=
  unlimited s p c.costs || quotaBonus s p > 0 ||
    (quota s p c.costs).any (fun n => decide ((quotaBase s p : Int) < n)) ||
    (!ordinary s p c.costs && extra s p c)

def historyCredit (s : Frame) (a : Nat) : Nat :=
  if s.owner != a then 0 else
  match s.people[a]? with
  | none => 0
  | some p => UseHistory.rangeCredit UseHistory.book p.general s.flags

def extraNearTargets (s : Frame) (p : Person) (c : Command) : Nat :=
  let extra := UseHistory.extra UseHistory.book p.general
  if extra == 0 || s.actor != s.owner then 0 else
  let ok := (living s).all (fun t => if t == s.actor then true else
    match s.people[t]? with
    | none => false
    | some q =>
      let seats := living s
      let i := seats.idxOf s.actor
      let j := seats.idxOf t
      let gap := max i j - min i j
      let horse := p.equipment.any (fun id => Deck.gear id == "offensive" && !c.costs.contains id)
      let d := Rules.distance.eval [gap,seats.length-gap,bit (q.slots.contains "defensive"),bit horse]
      max 1 (d - historyCredit s s.actor) == 1)
  if ok then extra else 0

def targetLimit (s : Frame) (p : Person) (c : Command) : Int :=
  let base : Nat := if halberd p c then 3 else UseHistory.expand 1 (extraNearTargets s p c)
  if s.book.any (·.point == "@selectTarget") then
    let e := Ruleset.Signal.mk "@selectTarget" s.actor none (effective c) "基本" base none
    Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      (afterPayment s s.actor p c.costs) e ⟨1,3⟩ base
  else base

def admitted (s : Frame) (c : Command) :=
  (s.people[s.owner]?.map (fun p => ordinary s p c.costs || extra s p c)).getD false

theorem extra_all_targets {s : Frame} {c : Command} {p : Person}
    (seat : s.people[s.owner]? = some p) (spent : ordinary s p c.costs = false)
    (ok : admitted s c) : chargedTargets s c ≠ [] ∧
      ∀ target ∈ chargedTargets s c, extraAgainst s p c target = true := by
  simp [admitted,seat,spent,extra,List.all_eq_true] at ok
  exact ⟨ok.1.2,ok.2⟩

def bounds (s : Frame) (p : Person) (c : Command) :=
  if c.kind == 2 && tag (effective c) == 1 then
    admitted s c && decide ((c.targets.length : Int) ≤ targetLimit s p c)
  else if c.kind == 6 && s.slashReply == 1 then admitted s c
  else true

def shapeArgs (s : Frame) (p : Person) (c : Command) : List Int :=
  [tag (effective c),c.targets.length,p.hp,p.cap,bit (s.usage.drank && !multiple s p c.costs),s.usage.attacks,
    bit (extended s p c),bit (halberd p c || s.book.any (·.point == "@selectTarget") || decide (extraNearTargets s p c > 0))]

theorem ordinary_quota (s : Frame) (p : Person) (paid : List Nat) (n : Int)
    (h : quota s p paid = some n) :
    ordinary s p paid = decide ((s.usage.attacks : Int) < n) := by simp [ordinary,h]

theorem unlimited_quota (s : Frame) (p : Person) (paid : List Nat)
    (h : quota s p paid = none) : ordinary s p paid = true := by simp [ordinary,h]

def reach (s : Frame) (a : Nat) (p : Person) (paid : List Nat) : Int :=
  let base : Int := max 1 (Deck.weapon (weapon p paid))
  let e := Ruleset.Signal.mk "@reach" a none "" "" base.toNat none
  Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
    (afterPayment s a p paid) e ⟨1,65535⟩ base

theorem reach_positive (s : Frame) (a : Nat) (p : Person) (paid : List Nat) :
    1 ≤ reach s a p paid := Ruleset.Modifiers.distance_positive _ _ _ _ _ (by decide) _

def distance (s : Frame) (a t : Nat) (p q : Person) (paid : List Nat) : Int :=
  if Offer.book.any (fun x => Offer.ownerRange p.general x a s.owner s.flags t s.turn) then 1 else
  let seats := living s
  let i := seats.idxOf a
  let j := seats.idxOf t
  let gap := max i j - min i j
  let horse := p.equipment.any (fun id => Deck.gear id == "offensive" && !paid.contains id)
  let base := Rules.distance.eval [gap,seats.length - gap,bit (q.slots.contains "defensive"),
    bit horse]
  let e := Ruleset.Signal.mk "@distance" a (some t) "" "" base.toNat none
  let d := Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) (afterPayment s a p paid) e ⟨1,65535⟩ base
  let wounded := Intercept.distance d p.general (!(s.pilot.silenced.contains a)) p.hp p.cap
  let actual := if a == s.owner && s.phase == 3 then max 1 (wounded - s.pilot.range) else wounded
  if historyCredit s a = 0 then actual else max 1 (actual - historyCredit s a)

def remaining (s : Frame) (t : Nat) (q : Person) (c : Command) :=
  (q.hand.filter (fun id => s.actor != t || !c.costs.contains id)).length

def duplicate (q : Person) (k : Nat) :=
  (k == 11 && q.delayKinds.contains 2) || (k == 12 && q.delayKinds.contains 0) ||
    (k == 13 && q.delayKinds.contains 1)

/-- An attack tests generic reach first, then its particular face. Both
queries see the same view with the consumed equipment removed. -/
def rangeGate (s : Frame) (v : Ruleset.View) (a t : Nat) (point name : String) (base : Bool) :=
  if s.book.any (·.point == point) then
    let e := Ruleset.Signal.mk point a (some t) name (family name) base.toNat none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
       v e ⟨0,1⟩ base.toNat = 1)
  else base

def attackReach (s : Frame) (c : Command) (a t : Nat) (p q : Person) (paid : List Nat) : Int :=
  let r := reach s a p paid
  if s.book.any (fun k => k.point == "@inRange" || k.point == "@targetInRange" || k.point == "@attackDistance") then
    let d := distance s a t p q paid
    let v := afterPayment s a p paid
    let event := Ruleset.Signal.mk "@attackDistance" a (some t) "" "" d.toNat none
    let gap := Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) v event ⟨1,65535⟩ d
    let attack := rangeGate s v a t "@inRange" "" (decide (gap ≤ r))
    let name := if a = s.actor then effective c else "杀"
    if rangeGate s v a t "@targetInRange" name attack then max r d else 0
  else r

theorem standard_reach (s : Frame) (c : Command) (a t : Nat) (p q : Person) (paid : List Nat)
    (h : s.book.any (fun k => k.point == "@inRange" || k.point == "@targetInRange" || k.point == "@attackDistance") = false) :
    attackReach s c a t p q paid = reach s a p paid := by
  simp [attackReach,h]

def blockedBySkill (s : Frame) (t : Nat) (q : Person) (k : Nat) (name : String) (hand : Nat) :=
  !(queries s t q "prohibit" [("face",name),("shape",if k == 1 then "attack" else
    if k == 7 then "challenge" else "other"),("hand",if hand == 0 then "empty" else "nonempty")]).isEmpty

theorem empty_block (s : Frame) (t : Nat) (q : Person) (name : String) (h : has s t q "空城") :
    blockedBySkill s t q 1 name 0 = true := by
  let r : Query.Clause := ⟨100009,"msgs-359-classic","空城","prohibit",
    [⟨"shape",["attack","challenge"]⟩,⟨"hand",["empty"]⟩],"yes",""⟩
  have mem : r ∈ Query.book := by decide
  have ok : Query.eligible (ownedKeys s t q) "prohibit"
      [("face",name),("shape","attack"),("hand","empty")] r = true := by
    simp [Query.eligible,r,Query.holds,has] at h ⊢
    exact h
  have nonempty := List.ne_nil_of_mem (List.mem_filter.mpr ⟨mem,ok⟩)
  simpa [blockedBySkill,queries,Query.run] using nonempty

def targetArgs (s : Frame) (c : Command) (k a t : Nat) (p q : Person) : List Int :=
  let paid := if a = s.actor then c.costs else []
  let hand := if s.reviewed? = some true ∧ (k = 10 ∨ (a ≠ s.actor ∧ k = 1))
    then q.hand.length else remaining s t q c
  let d := distance s a t p q paid
  let limited := k == 6 || k == 13
  let name := if a == s.actor then effective c else "杀"
  let blocked := blockedBySkill s t q k name hand
  let far := !(queries s a p "unlimitedRange"
    [("face",name),("shape",if limited then "trick" else "other")]).isEmpty
  let relief := a == s.owner && s.phase == 3 && (Collection.discount p.general).any fun rule =>
    has s a p rule.key && Collection.scope rule s.flags (family name)
  let view := afterPayment s a p paid
  let allowed := rangeGate s view a t "@targetInRange"
    (effective c) (far || relief || decide (d ≤ 1))
  [k,bit (a == t),hand,q.hand.length + q.equipment.length + q.delays.length,
   bit (q.slots.contains "weapon"),bit blocked,bit blocked,
   bit allowed,(if limited then 2 else d),attackReach s c a t p q paid,bit (duplicate q k)]

def allows (s : Frame) (c : Command) (k a t : Nat) : Bool :=
  match s.people[a]?, s.people[t]? with
  | some p, some q => decide (target.code.eval (targetArgs s c k a t p q) = 1)
  | _, _ => false

def targets (s : Frame) (c : Command) : Bool :=
  let k := tag (effective c)
  if k = 8 then
    match c.targets with
    | [a,t] => allows s c k s.actor a && allows s c 1 a t
    | _ => false
  else c.targets.all (allows s c k s.actor)

def providers (s : Frame) (p : Person) :=
  let need := if s.prompt == 3 then "playSlash" else
    if s.demand == 1 then "evade" else if s.demand == 2 then "slash" else ""
  queries s s.actor p "recruit" [("lord",if p.role == 0 then "yes" else "no"),("need",need)]

def assists (s : Frame) (r : Query.Clause) (entry : Person × Nat) :=
  entry.2 != s.actor && entry.1.life != 2 &&
    (Roster.lookup entry.1.general).any (fun h => h.faction == r.value)

/-- Before asking another seat to provide an attack, the requester must
    have a legal target for an ordinary attack without paying a card.
    The helper's actual materials are checked later, on their own turn. -/
def recruitTarget (s : Frame) (p : Person) (i : Nat) :=
  let c : Command := ⟨s.revision,s.actor,2,0,[],[i],"杀"⟩
  (s.people[i]?.map Person.life == some 0) && i != s.actor &&
    (ordinary s p [] || extra s p c) && allows s c 1 s.actor i

def canRecruitAttack (s : Frame) (p : Person) :=
  s.actor == s.owner && gate s "@canUse" "杀" &&
    (List.range s.people.length).any (recruitTarget s p)

def canAsk (s : Frame) (p : Person) (name : String) :=
  !name.startsWith "rule#" && s.callAllowed && (s.prompt != 3 || canRecruitAttack s p) &&
    ((providers s p).head?).any (fun r =>
    r.key == name && s.people.zipIdx.any (assists s r))

theorem recruit_has_target {s : Frame} {p : Person} {name : String}
    (play : s.prompt = 3) (ok : canAsk s p name = true) :
    s.actor = s.owner ∧ gate s "@canUse" "杀" = true ∧
    ∃ i ∈ List.range s.people.length, recruitTarget s p i = true := by
  have allowed : canRecruitAttack s p = true := by
    have h := ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ok).1).2
    simpa [play] using h
  simpa [canRecruitAttack,List.any_eq_true,and_assoc] using allowed

theorem recruit_has_helper {s : Frame} {p : Person} {name : String}
    (ok : canAsk s p name = true) : ∃ r ∈ providers s p, r.key = name ∧
      ∃ t ∈ s.people.zipIdx, t.2 ≠ s.actor ∧ t.1.life ≠ 2 ∧
        ∃ h, Roster.lookup t.1.general = some h ∧ h.faction = r.value := by
  unfold canAsk at ok
  cases h : providers s p with
  | nil => simp [h] at ok
  | cons r rest =>
    simp [h,assists,List.any_eq_true,and_assoc] at ok
    obtain ⟨_,_,_,key,a,i,mem,other,alive,shown⟩ := ok
    refine ⟨r,by simp,key,(a,i),mem,other,alive,?_⟩
    cases g : Roster.lookup a.general with
    | none => simp [g] at shown
    | some hero =>
      simp [g] at shown
      exact ⟨hero,rfl,shown⟩

def activatedName (id : Nat) := "rule#" ++ toString id

def canInvoke (s : Frame) (id : Nat) :=
  s.actor == s.owner && !s.flags.contains (activatedName id) &&
    Ruleset.enabled s.book s.rulesView ⟨"主动发动",s.actor,none,"","",id,none⟩ false ⟨s.actor,id⟩

def discardableBy (s : Frame) (actor target id : Nat) : Bool :=
  let n := Deck.face id
  if s.book.any (·.point == "@canDiscard") then
    let e := Ruleset.Signal.mk "@canDiscard" actor (some target) n (family n) 1 none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,1⟩ 1 = 1)
  else true

def discardableByOwner (s : Frame) := discardableBy s s.actor s.actor

def discardableCards (s : Frame) (actor target : Nat) (cards : List Nat) : List Nat :=
  cards.filter (discardableBy s actor target)

def pricePool (s : Frame) (p : Person) (a : SelectionSet.Plan) :=
  if a.price == "" then [] else
    (p.hand ++ p.equipment).filter fun id =>
      let name := Deck.face id
      discardableByOwner s id && (!a.payable || (gate s "@canPay" name && gate s "@discardable" name))

def groupSeats (s : Frame) (a : SelectionSet.Plan) :=
  let indices := (List.range s.people.length).filter fun i => s.people[i]?.any fun p =>
    SelectionSet.fits a.seats (p.life == 0) p.equipment.length p.status.linked p.hp p.cap
  if a.cyclic then SelectionSet.order s.people.length s.owner indices else indices

def groupReady (s : Frame) (p : Person) (a : SelectionSet.Plan) :=
  p.general == a.version && s.actor == s.owner && has s s.actor p a.key && s.phase == 3 &&
    p.life == 0 && (!a.once || !s.flags.contains a.key) &&
    SelectionSet.ready a ((p.cap : Int)-p.hp).toNat (pricePool s p a).length (groupSeats s a).length

theorem group_owner {s : Frame} {p : Person} {a : SelectionSet.Plan} (h : groupReady s p a) :
    p.general = a.version ∧ s.actor = s.owner ∧ has s s.actor p a.key = true := by
  simp only [groupReady, Bool.and_eq_true, beq_iff_eq] at h
  exact ⟨h.1.1.1.1.1.1, h.1.1.1.1.1.2, h.1.1.1.1.2⟩

def giftCards (s : Frame) (p : Person) (a : Gift.Plan) :=
  let owned := if a.payment == "rankSum" then p.hand ++ p.equipment else p.hand
  let pool := owned.filter (fun i => gate s "@canGift" (Deck.face i))
  if a.payment == "single" then Gift.attacks pool (fun i => tag (Deck.face i)) else pool

def giftTargets (s : Frame) (a : Gift.Plan) :=
  s.people.zipIdx.filterMap fun (q,i) =>
    if i != s.actor && q.life == 0 && !s.flags.contains (Gift.paymentFlag a i) then some i else none

def giftReady (s : Frame) (p : Person) (a : Gift.Plan) :=
  p.general == a.version && s.owner == s.actor && s.phase == 3 && p.life == 0 &&
  has s s.actor p a.key && !(giftTargets s a).isEmpty &&
  if a.payment == "rankSum" then
    Gift.possible a.goal ((giftCards s p a).map (fun i => (Deck.card i).rank))
  else if a.payment == "single" then !(giftCards s p a).isEmpty
  else a.payment == "absentNames"

def actionCards (s : Frame) (p : Person) (a : ActionProgram.Plan) :=
  if a.most == 0 then [] else
  let xs := p.hand ++ if a.includeGear then p.equipment else []
  if a.pay == "give" then xs.filter (fun i => gate s "@canGift" (Deck.face i)) else xs

def actionSeats (s : Frame) (a : ActionProgram.Plan) (chosen : List Nat) :=
  if chosen.length >= a.count then [] else
    let seats := s.people.zipIdx.filterMap fun (q,i) =>
      if q.life == 0 && (!a.other || i != s.actor) &&
        (!a.injured || q.hp < q.cap) &&
        (a.gender == "any" || (Roster.lookup q.general).any (fun h => h.gender == a.gender)) &&
        (!a.freeTreasure || i == s.actor || !q.treasure)
      then some i else none
    let exposed := fun i => (s.people[i]?).any (fun q =>
      !blockedBySkill s i q 7 "决斗" q.hand.length)
    match a.duel with
    | none => seats.filter (fun i => !chosen.contains i)
    | some d => ActionProgram.duelCandidates d seats chosen exposed

def canStart (s : Frame) (p : Person) (a : ActionProgram.Plan) :=
  s.actor == s.owner && s.phase == 3 &&
    (if a.equipment then p.equipment.any (fun i => Deck.face i == a.key) else has s s.actor p a.key) &&
    p.hand.length >= a.minHand && (actionCards s p a).length >= a.least &&
    (a.count == 0 || !(actionSeats s a []).isEmpty)

/-- Ordinary attack reach for a skill, before any card-specific target
    override. The equipment view has already been debited for this price. -/
def threatensAfter (s : Frame) (a t : Nat) (p q : Person) (paid : List Nat) :=
  let d := distance s a t p q paid
  let v := afterPayment s a p paid
  let e := Ruleset.Signal.mk "@attackDistance" a (some t) "" "" d.toNat none
  let gap := Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) v e ⟨1,65535⟩ d
  rangeGate s v a t "@inRange" "" (decide (gap ≤ reach s a p paid))

def challengeOffers (s : Frame) (p : Person) (a : Challenge.Plan) :
    List (Challenge.Price × List Nat × Nat) :=
  if p.general != a.versionKey || p.life != 0 || s.actor != s.owner || s.phase != 3 ||
    !has s s.actor p a.key || s.flags.contains a.key then [] else
  a.prices.flatMap fun price =>
    let costs := if price.kind == "discardSlot" then
      ((p.hand ++ p.equipment).filter (fun k => Deck.gear k == price.slot)).map (fun k => [k])
      else [[]]
    costs.flatMap fun paid =>
      s.people.zipIdx.filterMap fun (q,i) =>
        let peer := !p.hand.isEmpty && !q.hand.isEmpty && !has s i q "谦节"
        let near := !a.filters.contains "afterCostRange" || threatensAfter s s.owner i p q paid
        if Challenge.allowed a (q.life == 0) (i != s.owner) (s.flags.contains (Challenge.mark a i))
            peer (decide (q.hp > p.hp)) near then some (price,paid,i) else none

def offerSeats (s : Frame) (actor : Nat) (p : Person) (a : Offer.Plan) :=
  (List.range s.people.length).filter fun i =>
    s.people[i]?.any fun q => q.life == 0 &&
      if a.target == "woundedSet" then decide (q.hp < (q.cap : Int))
      else i != actor && (a.target == "other" || a.target == "otherHand" && !q.hand.isEmpty ||
        a.target == "rangeOwned" && !(discardableCards s i i (q.hand ++ q.equipment)).isEmpty &&
          distance s actor i p q [] <= reach s actor p [])

def discardableHand (s : Frame) (actor target : Nat) : List Nat :=
  discardableCards s actor target ((s.people[target]?.map Person.hand).getD [])

def offerReady (s : Frame) (p : Person) (a : Offer.Plan) :=
  a.timing == "action" && p.general == a.version && s.actor == s.owner && has s s.owner p a.key &&
    s.phase == 3 && p.life == 0 && Offer.unused a s.flags &&
    (a.spend == "hp" || (if a.spend == "attack" then (discardableHand s s.owner s.owner).any (fun id => tag (Deck.face id) == 1)
      else !(discardableHand s s.owner s.owner).isEmpty)) &&
    !(offerSeats s s.owner p a).isEmpty

theorem offer_authority {s : Frame} {p : Person} {a : Offer.Plan} (ok : offerReady s p a) :
    s.actor = s.owner ∧ p.general = a.version ∧ has s s.owner p a.key ∧ Offer.unused a s.flags := by
  simp only [offerReady, Bool.and_eq_true, beq_iff_eq] at ok
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨_,hv⟩,ho⟩,hk⟩,_⟩,_⟩,hu⟩,_⟩,_⟩ := ok
  exact ⟨ho,hv,hk,hu⟩

def suitTargets (s : Frame) (a : Suit.Program) : List Nat :=
  match s.people[s.owner]? with
  | none => []
  | some p =>
    if p.general != a.version || p.life != 0 || s.phase != 3 || !has s s.owner p a.key ||
        s.flags.contains (Suit.stopped a) then [] else
      s.people.zipIdx.filterMap fun (t,i) =>
        if t.life == 0 && Suit.unused a s.flags s.owner i && !(discardableHand s i i).isEmpty then some i else none

def stockReady (s : Frame) (p : Person) (a : Stock.Program) :=
  a.version == p.general && p.life == 0 && s.actor == s.owner && s.phase == 3 &&
  has s s.actor p a.key && !s.flags.contains a.key &&
  if a.kind == "exchange" then
    Stock.enough (s.pilot.stockWindow.spent.contains a.id) (p.hand.length + p.equipment.length)
      (Stock.candidates s.draw (a.groups.headD 0)).length
  else a.kind == "gather" && !(discardableHand s s.actor s.actor).isEmpty

def activate (s : Frame) (p : Person) (name : String) :=
  if s.prompt = 5 then canAsk s p name
  else if canAsk s p name then true
  else if let some a := (if name.startsWith "rule#" then none else Suit.payment name) then s.actor == s.owner && !(suitTargets s a).isEmpty
  else !s.flags.contains name &&
    (if let some a := Challenge.book.find? (·.key == name) then !(challengeOffers s p a).isEmpty
     else if (ActionProgram.lookup name).isSome then (ActionProgram.lookup name).any (canStart s p)
     else ((Judgment.action name).any fun a => a.version == p.general && has s s.actor p name &&
       s.actor == s.owner && s.phase == 3 &&
       p.hand.any (fun i => Judgment.fresh a s.flags (Judgment.family i)) &&
       s.people.zipIdx.any (fun (t,i) => t.life == 0 && Judgment.allowed a s.flags s.owner i t.hp t.cap)) ||
       (UseHistory.book.any (fun a => a.key == name && a.versionKey == p.general &&
         has s s.actor p name && s.actor == s.owner && s.phase == 3 && UseHistory.ready a s.flags p.hp.toNat p.cap)) ||
       ((Reserve.atPoint p.general "alternate").any fun a => a.key == name && has s s.actor p name &&
         s.actor == s.owner && s.phase == 3 && !(s.pilot.polarity?.getD []).contains s.actor &&
         (p.hand ++ p.equipment).any (fun id => gate s "@canGift" (Deck.face id)) &&
         (Reserve.extreme (s.people.map fun t => if t.life == 0 then some t.hand.length else none)
            a.greatest a.other s.actor).any (· != s.actor)) ||
       ((Stock.key name).any (stockReady s p)) ||
       ((Collection.discount p.general).any fun rule => rule.key == name && has s s.actor p name &&
         s.actor == s.owner && s.phase == 3 && !s.flags.contains name) ||
       (Gift.action name).any (giftReady s p) ||
       ((Staged.equip p.general).any fun a => a.key == name && has s s.actor p name && s.actor == s.owner &&
         s.phase == 3 && !s.pilot.spent &&
         s.people.any (fun t => t.life == 0 && !(Staged.vacancies a.slots t.slots []).isEmpty)) ||
       ((Decision.matrix p.general).any fun a => name == a.key && has s s.actor p name &&
         s.actor == s.owner && s.phase == 3 && p.life == 0 && !s.flags.contains name &&
         (s.people.filter (·.life == 0)).length > 1) ||
       ((Field.byGrant name).any fun a => p.general == a.version && s.actor == s.owner && s.phase == 3 &&
        Field.allowed a p.fields.length p.awakened s.flags
          (s.people.any (fun t => t.life == 0 && (!t.equipment.isEmpty || !t.delays.isEmpty)))) ||
       (Offer.byKey name).any (offerReady s p) ||
       (SelectionSet.action name).any (groupReady s p) ||
       s.book.any fun r => name == activatedName r.id && canInvoke s r.id)

def permitted (s : Frame) (p : Person) (c : Command) :=
  !Transfer.records p.general || s.owner != s.actor || !c.costs.any s.pilot.banned.contains

def evasionProvider (s : Frame) (p : Person) : Bool :=
  s.ruleEdition != 1 || s.demand != 1 || s.actor == s.aidedTarget ||
  (s.people[s.aidedTarget]?.any fun q =>
    q.life == 0 && p.life != 2 && !s.callAllowed &&
    (queries s s.aidedTarget q "recruit" [("lord",if q.role == 0 then "yes" else "no"),("need","evade")]).head?.any
      (fun a => (Roster.lookup p.general).any (fun h => h.faction == a.value)))

def replyPermission (s : Frame) (p : Person) (c : Command) :=
  evasionProvider s p && (!s.userReplies || permitted s p c)

theorem banned_direct_evasion {s : Frame} {p : Person} {c : Command} {id : Nat}
    (current : s.ruleEdition = 1) (evade : s.demand = 1) (own : s.actor = s.aidedTarget)
    (record : Transfer.records p.general) (active : s.owner = s.actor)
    (paid : id ∈ c.costs) (ban : id ∈ s.pilot.banned) : replyPermission s p c = false := by
  have blocked : c.costs.any s.pilot.banned.contains := List.any_eq_true.mpr ⟨id,paid,by simpa using ban⟩
  simp [replyPermission,Frame.direct_evasion_use current evade own,permitted,active,record,blocked]

def unblockedHand (s : Frame) (p : Person) (c : Command) :=
  !c.costs.any fun i => Reaction.blocks (s.handRestriction i) p.hand i

def suitsAllowed (s : Frame) (p : Person) (c : Command) : Bool :=
  !(c.kind == 2 || (c.kind == 6 && (s.userReplies || s.ruleEdition != 1 && s.demand == 1))) ||
    !(Suit.forOwner p.general "payment").any (fun a =>
      c.costs.any (fun i => s.flags.contains (Suit.mark a s.actor (Deck.card i).suit)))

def materialsAllowed (s : Frame) (c : Command) : Bool :=
  match s.pilot.materialBan with
  | [target,colour] => target != s.actor || s.people[s.owner]?.any fun p =>
      (Intercept.preparation p.general).any fun (_,g) =>
        Intercept.permits g.kinds (if c.kind == 2 then "play" else "respond") colour
          (c.costs.map fun id => (suit s id).toNat % 2)
  | _ => true

def allowedSuit (s : Frame) (c : Command) :=
  s.demand != 1 || !(s.pilot.strike?.any fun ledger =>
    ledger.evading > 0 && ledger.locks.any fun w =>
      Strike.bound w.serial w.target ledger.evading s.actor &&
        Strike.refused w.suits (c.costs.map fun i => (suit s i).toNat))

def cardOrSkill (s : Frame) (p : Person) (c : Command) : Bool :=
  match c.kind with
  | 1 => activate s p c.name
  | 2 => materialsAllowed s c && suitsAllowed s p c && unblockedHand s p c && (permitted s p c && (!s.pilot.blocked || (c.targets.all (· == s.actor) &&
      !["万箭齐发","南蛮入侵","桃园结义","五谷丰登"].contains (effective c)))) &&
      (policy s c && bounds s p c) && material s p c && decide (shape.code.eval (shapeArgs s p c) = 1) && targets s c
  | 3 => policy s c && recast s p c
  | 6 => allowedSuit s c && materialsAllowed s c && suitsAllowed s p c && unblockedHand s p c && (policy s c && (bounds s p c && replyPermission s p c)) && material s p c &&
    decide (reply.code.eval [s.demand,tag (effective c),s.actor,s.patient] = 1)
  | _ => false

def check (s : Frame) (c : Command) : Bool :=
  if c.kind = 1 ∨ c.kind = 2 ∨ c.kind = 3 ∨ c.kind = 6 then
    (s.people[s.actor]?.map (fun p => cardOrSkill s p c)).getD false
  else c.name == ""

/-- Charge the user's budget once, even when an ally supplies the
physical card or several targets share the use. A duel response is free. -/
def debits (s : Frame) (c : Command) : List Nat :=
  let k := tag (effective c)
  if c.kind = 2 ∧ k = 3 then (if repeatDrink s c then [] else [0])
  else if (c.kind = 2 ∧ k = 1) ∨ (c.kind = 6 ∧ s.slashReply = 1) then
    let unlim := (s.people[s.owner]?.map (fun p => extended s p c)).getD false
    [if unlim then 2 else 1]
  else if (Gift.Recovery.physicalChoice s c).any (fun i => tag (Deck.face i) == 3) then [0]
  else if (c.kind = 0 ∧ c.choice ∈ s.followUps) ∨ (c.kind = 6 ∧ s.slashReply = 2) then [3]
  else []

def debitOK (s t : Frame) (c : Command) : Bool :=
  if debits s c = [0] then t.modes == [0] || t.modes == [0,5] || t.modes == [0,6]
  else if debits s c = [] then
    t.modes.isEmpty || (s.usage.pending && (t.modes == [5] || t.modes == [6])) ||
      (s.usage.wine && (t.turn != s.turn || t.phase == 5) && t.modes == [4])
  else t.modes == debits s c

theorem slash_charged {s t : Frame} {c : Command} {p : Person}
    (ok : debitOK s t c) (play : c.kind = 2) (slash : tag (effective c) = 1)
    (actor : s.people[s.owner]? = some p) :
    t.modes = [if extended s p c then 2 else 1] := by
  have h : debits s c = [if extended s p c then 2 else 1] := by
    simp [debits,play,slash,actor]
  cases flag : extended s p c <;> simp [debitOK,h,flag] at ok ⊢ <;> exact ok

theorem drink_charged {s t : Frame} {c : Command}
    (ok : debitOK s t c) (play : c.kind = 2) (drink : tag (effective c) = 3)
    (ordinaryDrink : repeatDrink s c = false) :
    (t.modes = [0] ∨ t.modes = [0,5]) ∨ t.modes = [0,6] := by
  have h : debits s c = [0] := by simp [debits,play,drink,ordinaryDrink]
  simpa [debitOK,h] using ok

end Intent
end OpenSha
