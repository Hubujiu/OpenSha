import Std
import Lean.Data.Json
import OpenSha.IdentityPool
import OpenSha.IdentityReceipt

/-!
An isolated build relates four different inputs: the original catalog, the
ordered source reviews, the submitted plan, and the observed build and games.
No part of a candidate may grant itself the status of an existing version.

The host supplies the trusted reviews and the original catalog. Rule bodies
are canonical JSON strings. We check their exact identity, their decoded
bindings and the source receipts. The meaning of the original prose, the
correctness of the compiler, and the execution of a match are separate issues.
-/
namespace OpenSha.IdentityAdmission

structure Program where
  id : Nat
  owner : String
  key : String
  skillId : String
  point : String
  boundSkill : String
  boundGeneral : String
  body : String
  deriving Lean.FromJson, DecidableEq

structure Reference where
  material : String
  mode : String
  generalPageId : Nat
  generalRevision : Nat
  skillPageId : Nat
  skillRevision : Nat
  types : List String
  ruleFingerprint : String
  deriving Lean.FromJson, DecidableEq

structure Slot where
  key : String
  reference : Reference
  rules : List Program
  deriving Lean.FromJson, DecidableEq

structure Hero where
  versionKey : String
  profileKey : String
  name : String
  profile : String
  printed : List String
  skills : List Slot
  deriving Lean.FromJson, DecidableEq

/-- Retain even the old editions with no explicit profile revision. -/
structure Edition where
  hero : Hero
  revision : Option Nat
  formats : List (List String)
  capabilities : List (List String)
  deriving Lean.FromJson, DecidableEq

structure Source where
  versionKey : String
  skillId : String
  ordinal : String
  derived : Bool
  profileSha256 : String
  skillSha256 : String
  receipt : String
  deriving Lean.FromJson, DecidableEq

structure Review where
  hero : Hero
  declared : Bool
  revision : Nat
  mode : String
  sources : List Source
  sourceDigest : String
  heroDigest : String
  deriving Lean.FromJson, DecidableEq

structure Atom where
  operation : String
  id : String
  deriving Lean.FromJson

structure Permit where
  review : Review
  formats : List (List String)
  /-- One independently inspected operation set per new rule, in slot order. -/
  operations : List (List String)
  deriving Lean.FromJson

structure Claim where
  review : Review
  installed : Bool
  deriving Lean.FromJson

/-- Projected from the accepted replay, including games with no new skill witness. -/
structure Opening where
  roles : List Nat
  actors : List Nat
  initialOrder : List Nat
  deriving Lean.FromJson, DecidableEq

structure Game where
  seed : Nat
  keys : List String
  seats : List String
  opening : Opening
  steps : Nat
  commands : Nat
  sha256 : String
  traceSha256 : String
  deriving Lean.FromJson, DecidableEq

structure Command where
  stamp : Nat
  actor : Nat
  body : String
  deriving Lean.FromJson, DecidableEq

/-- A slot's reported use. The command issuer may be a helper or peer. -/
structure Witness where
  versionKey : String
  key : String
  program : Nat
  point : String
  seed : Nat
  trace : Nat
  revision : Nat
  actor : Nat
  command : Command
  sha256 : String
  receipt : IdentityReceipt.Report
  deriving Lean.FromJson, DecidableEq

/-- Independently read from accepted.ndjson. Trace numbering is one-based,
    while moves and seats are zero-based. -/
structure Frame where
  trace : Nat
  index : Nat
  nextRevision : Nat
  people : List String
  command : Command
  physical : IdentityReceipt.Frame
  deriving Lean.FromJson

structure Replay where
  games : Nat
  steps : Nat
  commands : Nat
  rejected : Nat
  deriving Lean.FromJson

structure Observation where
  source : String
  versions : Nat
  initial : Nat
  games : List Game
  witnesses : List Witness
  frames : List Frame
  lineDigests : List String
  steps : Nat
  negative : Nat
  cold : Nat
  commands : Nat
  forged : Nat
  lean : Replay
  deriving Lean.FromJson

structure Request where
  production : List Edition
  permits : List Permit
  atoms : List Atom
  schema : Nat
  scope : String
  source : String
  digest : String
  baseline : List String
  claims : List Claim
  additions : List String
  staged : List Edition
  observed : Observation
  deriving Lean.FromJson

def keys (es : List Edition) := es.map fun e => e.hero.versionKey
def slots (es : List Edition) := es.flatMap fun e => e.hero.skills
def ruleIds (es : List Edition) := (slots es).flatMap fun s => s.rules.map Program.id
def Permit.hero (p : Permit) := p.review.hero
def Claim.key (c : Claim) := c.review.hero.versionKey

/-- Selection is a stable filter of reviewed sources. File order has no role. -/
def selected (q : Request) :=
  q.permits.filter fun p => (q.claims.map Claim.key).contains p.hero.versionKey

def fresh (q : Request) :=
  (selected q).filter fun p => !(keys q.production).contains p.hero.versionKey

def version (r : Reference) := "msgs-" ++ toString r.generalPageId ++ "-classic"
def skillId (r : Reference) := "sk-" ++ toString r.skillPageId
def qualified (h : Hero) (s : Slot) := h.versionKey ++ "/" ++ skillId s.reference

def digestOK (s : String) : Bool :=
  s.length == 64 && s.toList.all (fun c => c.isDigit || ('a' ≤ c && c ≤ 'f'))

/-- Every installed or newly compiled program identifies the skill slot.
    Historical general-bound tables are reserved for replay outside admission. -/
def Bound (h : Hero) (s : Slot) (p : Program) : Prop :=
  0 < p.id ∧ p.body ≠ "" ∧ (p.skillId = "" ∨ p.skillId = skillId s.reference) ∧
  ((p.owner = h.versionKey ∧ p.key = s.key ∧ p.boundSkill = "" ∧ p.boundGeneral = "") ∨
   (p.owner = "" ∧ p.key = "" ∧ p.boundSkill = s.key ∧ p.boundGeneral = ""))

instance (h : Hero) (s : Slot) (p : Program) : Decidable (Bound h s p) := by
  unfold Bound
  infer_instance

def slotOK (e : Edition) (s : Slot) : Bool :=
  let r := s.reference
  r.mode == "经典" && r.generalPageId > 0 && r.generalRevision > 0 &&
    r.skillPageId > 0 && r.skillRevision > 0 && version r == e.hero.versionKey &&
    (e.revision.isNone || e.revision == some r.generalRevision) &&
    r.material == "biligame-msgs:skill:" ++ toString r.skillPageId ++ ":" ++
      toString r.generalPageId ++ ":%E7%BB%8F%E5%85%B8" &&
    !r.types.isEmpty && digestOK r.ruleFingerprint && s.key != "" &&
    !s.rules.isEmpty && s.rules.all (fun p => decide (Bound e.hero s p))

def editionOK (atoms : List String) (e : Edition) : Bool :=
  let h := e.hero
  h.versionKey == h.profileKey && h.name != "" && h.profile != "" &&
    !h.skills.isEmpty && decide (h.printed = h.skills.map Slot.key) &&
    h.skills.all (slotOK e) &&
    e.formats.map List.length == h.skills.map (fun s => s.rules.length) &&
    e.formats.flatten.all (· != "") &&
    e.capabilities.length == e.formats.flatten.length &&
    e.capabilities.all fun ids =>
      !ids.isEmpty && decide ids.Nodup && ids.all atoms.contains

-- These histories survive suspension or a turn boundary, and currently
-- have just one slot each in the wire state. Count the grants *before*
-- taking a union of capabilities. Owner-indexed records are independent.
def reservations (es : List Edition) : List String :=
  es.flatMap fun e => e.capabilities.flatMap fun cs =>
    cs.filter (["events.actualRecovery", "card.discardRefund", "history.bookmarkCard",
      "zones.postAll"].contains ·)

def catalogOK (q : Request) : Bool :=
  decide (keys q.staged).Nodup &&
    decide ((slots q.staged).map Slot.key).Nodup &&
    decide ((slots q.staged).map fun s => s.reference.skillPageId).Nodup &&
    decide (ruleIds q.staged).Nodup && decide (reservations q.staged).Nodup &&
    q.staged.all (editionOK (q.atoms.map Atom.id))

def reviewed (r : Review) : Bool :=
  let h := r.hero
  r.mode == "经典" && r.revision > 0 && digestOK r.sourceDigest && digestOK r.heroDigest &&
    h.skills.all (fun s => s.reference.generalRevision == r.revision) &&
    r.sources.map Source.ordinal == (List.range h.skills.length).map (fun i => toString (i+1)) &&
    r.sources.map Source.skillId == h.skills.map (fun s => skillId s.reference) &&
    r.sources.all fun s => s.versionKey == h.versionKey && !s.derived &&
      digestOK s.profileSha256 && digestOK s.skillSha256 && digestOK s.receipt

/-- The host presents the atomic registry in capability-ID order. Keep
    exactly the operations reachable in this particular rule. -/
def required (atoms : List Atom) (ops : List String) :=
  (atoms.filter fun a => ops.contains a.operation).map Atom.id

def NewEdition (atoms : List Atom) (e : Edition) (p : Permit) : Prop :=
  e.capabilities = p.operations.map (required atoms) ∧
  (∀ op ∈ p.operations.flatten, op ∈ atoms.map Atom.operation) ∧
  p.review.declared = true ∧ e.revision = some p.review.revision ∧
    (∀ s ∈ e.hero.skills, s.key = qualified e.hero s ∧ ∀ a ∈ s.rules, a.boundGeneral = "") ∧
    ∀ k ∈ e.formats.flatten, k ∈ ["action", "challenge", "query", "event", "library"]

instance (atoms : List Atom) (e : Edition) (p : Permit) : Decidable (NewEdition atoms e p) := by
  unfold NewEdition
  infer_instance

def matchesPermit (q : Request) (p : Permit) (e : Edition) : Bool :=
  decide (e.hero = p.hero) && decide (e.formats = p.formats) &&
    ((keys q.production).contains p.hero.versionKey || decide (NewEdition q.atoms e p))

def planOK (q : Request) : Bool :=
  q.schema == 1 && q.scope == "isolated-identity-build" &&
    digestOK q.source && q.source == q.digest && q.observed.source == q.source &&
    q.baseline == keys q.production && !q.claims.isEmpty &&
    decide (q.claims.map Claim.key).Nodup &&
    decide (q.permits.map fun p => p.hero.versionKey).Nodup &&
    decide (q.claims.map Claim.review = (selected q).map Permit.review) &&
    q.claims.all (fun c => c.installed == (keys q.production).contains c.key) &&
    q.additions == (fresh q).map (fun p => p.hero.versionKey)

def buildOK (q : Request) : Bool :=
  decide (q.staged.take q.production.length = q.production) &&
    decide ((q.staged.drop q.production.length).map Edition.hero = (fresh q).map Permit.hero) &&
    (selected q).all (fun p => reviewed p.review && q.staged.any (matchesPermit q p))

/-- Five candidates give one row per physical seat. Picks start at the lord.
    Reuse the pool's random stream with the staged keys, which may include
    versions outside the production roster. -/
def OpeningMatches (g : Game) : Prop :=
  g.seats = IdentityPool.sampled g.seed g.keys ∧
  g.opening.roles = IdentityPool.roles g.seed ∧
  g.opening.actors = IdentityPool.seatOrder g.seed ∧
  g.opening.initialOrder = IdentityPool.deck g.seed g.keys.length

instance (g : Game) : Decidable (OpeningMatches g) := by
  unfold OpeningMatches
  infer_instance

def gameOK (q : Request) (g : Game) : Bool :=
  g.keys.length == 5 && decide g.keys.Nodup && g.keys.all (keys q.staged).contains &&
    g.seats.length == 5 && decide g.seats.Nodup && g.seats.all g.keys.contains &&
    g.seed < 4294967296 && 5 < g.steps && g.steps ≤ 3000 && g.steps ≤ g.commands && digestOK g.sha256 &&
    digestOK g.traceSha256 && decide (OpeningMatches g)

def AddedSlot (q : Request) (w : Witness) : Prop :=
  ∃ p ∈ fresh q, p.hero.versionKey = w.versionKey ∧
    ∃ s ∈ p.hero.skills, s.key = w.key ∧
      ∃ a ∈ s.rules, a.id = w.program ∧ a.point = w.point

instance (q : Request) (w : Witness) : Decidable (AddedSlot q w) := by
  unfold AddedSlot
  infer_instance

/-- Obtain a helper's faction from the checked catalog and the draft, not
    from the reported skill or the action's display name. -/
def factionsAt (q : Request) (w : Witness) : List String :=
  match q.observed.games[w.trace-1]? with
  | none => []
  | some game => game.seats.map fun key =>
    ((q.staged.find? (fun e => e.hero.versionKey == key)).bind fun e => do
      let profile ← (Lean.Json.parse e.hero.profile).toOption
      (profile.getObjValAs? String "faction").toOption).getD ""

def Confirmed (q : Request) (w : Witness) (f : Frame) : Prop :=
  ((Lean.Json.parse f.command.body).toOption.bind fun j =>
    (Lean.fromJson? (α := IdentityReceipt.Order) j).toOption) = some f.physical.action ∧
  ∃ e ∈ q.staged, e.hero.versionKey = w.versionKey ∧
    ∃ pair ∈ (e.hero.skills.flatMap Slot.rules).zip e.capabilities,
      pair.1.id = w.program ∧ pair.1.key = w.key ∧ pair.1.point = w.point ∧
      IdentityReceipt.check w.point w.key pair.1.body w.program w.actor w.command.actor w.revision
        pair.2 (factionsAt q w) f.physical w.receipt = true

instance (q : Request) (w : Witness) (f : Frame) : Decidable (Confirmed q w f) := by
  unfold Confirmed
  infer_instance

def Linked (q : Request) (w : Witness) : Prop :=
  0 < w.trace ∧ w.actor < 5 ∧ w.command.actor < 5 ∧ w.command.stamp = w.revision ∧
  w.command.body ≠ "" ∧
  (∃ g ∈ q.observed.games, q.observed.games[w.trace-1]? = some g ∧
    q.observed.lineDigests[w.trace-1]? = some g.traceSha256 ∧
    g.sha256 = w.sha256 ∧ g.seed = w.seed ∧ w.revision < g.steps ∧
    g.seats[w.actor]? = some w.versionKey) ∧
  ∃ f ∈ q.observed.frames, f.trace = w.trace ∧ f.index = w.revision ∧
    f.command = w.command ∧ f.nextRevision = w.revision+1 ∧
    f.people.length = 5 ∧ f.people[w.actor]? = some w.versionKey ∧ Confirmed q w f

instance (q : Request) (w : Witness) : Decidable (Linked q w) := by
  unfold Linked
  infer_instance

def obligations (q : Request) :=
  (fresh q).flatMap fun p => p.hero.skills.map Slot.key

def Coverage (q : Request) : Prop :=
  let o := q.observed
  o.witnesses.map Witness.key = obligations q ∧
  (o.witnesses.map Witness.key).Nodup ∧
  o.frames.length = o.witnesses.length ∧
  o.lineDigests = o.games.map Game.traceSha256 ∧
  o.lineDigests.Nodup ∧
  ∀ w ∈ o.witnesses, AddedSlot q w ∧ Linked q w

instance (q : Request) : Decidable (Coverage q) := by
  unfold Coverage
  dsimp only
  infer_instance

/-- Host observations, menu widths read from the original lines, and
    the result of validating every menu against the staged Lean catalog. -/
def MenuTotals (o : Observation) : Prop :=
  o.commands ≥ o.steps ∧ o.commands = (o.games.map Game.commands).sum ∧
    o.lean.commands = o.commands

instance (o : Observation) : Decidable (MenuTotals o) := by
  unfold MenuTotals
  infer_instance

def gamesOK (q : Request) : Bool :=
  let o := q.observed
  o.versions == q.staged.length && o.initial == (slots q.staged).length &&
    !o.games.isEmpty && decide (o.games.map Game.seed).Nodup &&
    decide (o.games.map Game.sha256).Nodup &&
    o.steps == (o.games.map Game.steps).sum && decide (MenuTotals o) &&
    o.cold ≥ 3 * o.games.length && o.forged > q.claims.length &&
    o.lean.games == o.games.length && o.lean.steps == o.steps && o.lean.rejected == o.negative &&
    (q.claims.all fun c => o.games.any fun g => g.keys.contains c.key) && decide (Coverage q) &&
    -- Avoid reshuffling every deck for an already rejected receipt.
    o.games.all (gameOK q)

def check (q : Request) : Bool := planOK q && catalogOK q && buildOK q && gamesOK q

def Plan (q : Request) : Prop :=
  q.schema = 1 ∧ q.scope = "isolated-identity-build" ∧
  digestOK q.source = true ∧ q.source = q.digest ∧ q.observed.source = q.source ∧
  q.baseline = keys q.production ∧ q.claims ≠ [] ∧
  (q.claims.map Claim.key).Nodup ∧ (q.permits.map fun p => p.hero.versionKey).Nodup ∧
  q.claims.map Claim.review = (selected q).map Permit.review ∧
  (∀ c ∈ q.claims, c.installed = (keys q.production).contains c.key) ∧
  q.additions = (fresh q).map (fun p => p.hero.versionKey)

def Catalog (q : Request) : Prop :=
  (keys q.staged).Nodup ∧ ((slots q.staged).map Slot.key).Nodup ∧
  ((slots q.staged).map fun s => s.reference.skillPageId).Nodup ∧
  (ruleIds q.staged).Nodup ∧ (reservations q.staged).Nodup ∧
  ∀ e ∈ q.staged, editionOK (q.atoms.map Atom.id) e = true

def Build (q : Request) : Prop :=
  q.staged.take q.production.length = q.production ∧
  (q.staged.drop q.production.length).map Edition.hero = (fresh q).map Permit.hero ∧
  ∀ p ∈ selected q, reviewed p.review = true ∧
    ∃ e ∈ q.staged, e.hero = p.hero ∧ e.formats = p.formats ∧
      (p.hero.versionKey ∈ keys q.production ∨ NewEdition q.atoms e p)

def Trials (q : Request) : Prop :=
  let o := q.observed
  o.versions = q.staged.length ∧ o.initial = (slots q.staged).length ∧
  o.games ≠ [] ∧ (o.games.map Game.seed).Nodup ∧ (o.games.map Game.sha256).Nodup ∧
  o.steps = (o.games.map Game.steps).sum ∧ MenuTotals o ∧
  o.cold ≥ 3 * o.games.length ∧ o.forged > q.claims.length ∧
  o.lean.games = o.games.length ∧ o.lean.steps = o.steps ∧ o.lean.rejected = o.negative ∧
  (∀ c ∈ q.claims, ∃ g ∈ o.games, c.key ∈ g.keys) ∧ Coverage q ∧
  ∀ g ∈ o.games, gameOK q g = true

theorem check_iff (q : Request) :
    check q = true ↔ Plan q ∧ Catalog q ∧ Build q ∧ Trials q := by
  simp [check,planOK,catalogOK,buildOK,gamesOK,matchesPermit,Plan,Catalog,Build,Trials,
    List.all_eq_true,List.any_eq_true,and_assoc]

variable {q : Request}

theorem old_catalog (ok : check q = true) :
    q.staged.take q.production.length = q.production :=
  ((check_iff q).mp ok).2.2.1.1

theorem exact_append (ok : check q = true) :
    q.staged.map Edition.hero =
      q.production.map Edition.hero ++ (fresh q).map Permit.hero := by
  obtain ⟨old,news,_⟩ := ((check_iff q).mp ok).2.2.1
  rw [← List.take_append_drop q.production.length q.staged,List.map_append,old,news]

theorem append_iff (ok : check q = true) (h : Hero) :
    h ∈ (q.staged.drop q.production.length).map Edition.hero ↔
    ∃ p ∈ q.permits, p.hero.versionKey ∈ q.claims.map Claim.key ∧
      p.hero.versionKey ∉ keys q.production ∧ p.hero = h := by
  rw [((check_iff q).mp ok).2.2.1.2.1]
  simp [fresh,selected,and_assoc,and_left_comm,and_comm]

theorem qualification (ok : check q = true) {c : Claim} (mem : c ∈ q.claims) :
    c.installed = true ↔ c.key ∈ keys q.production := by
  obtain ⟨_,_,_,_,_,_,_,_,_,_,status,_⟩ := ((check_iff q).mp ok).1
  rw [status c mem,List.contains_iff_mem]

theorem reviewed_claim (ok : check q = true) {c : Claim} (mem : c ∈ q.claims) :
    ∃ p ∈ q.permits, p.review = c.review ∧ reviewed c.review = true ∧
      ∃ e ∈ q.staged, e.hero = c.review.hero ∧ e.formats = p.formats := by
  obtain ⟨plan,_,build,_⟩ := (check_iff q).mp ok
  obtain ⟨_,_,_,_,_,_,_,_,_,sourceEq,_,_⟩ := plan
  have row : c.review ∈ (selected q).map Permit.review := by
    rw [← sourceEq]
    exact List.mem_map.mpr ⟨c,mem,rfl⟩
  obtain ⟨p,hp,eq⟩ := List.mem_map.mp row
  obtain ⟨approved,e,he,hero,formats,_⟩ := build.2.2 p hp
  rw [← eq]
  exact ⟨p,(List.mem_filter.mp hp).1,rfl,approved,e,he,hero,formats⟩

private theorem unique_key {es : List Edition} {a b : Edition}
    (unique : (keys es).Nodup) (ma : a ∈ es) (mb : b ∈ es)
    (eq : a.hero.versionKey = b.hero.versionKey) : a = b := by
  induction es with
  | nil => simp at ma
  | cons e es ih =>
    have ⟨head,tail⟩ := List.nodup_cons.mp unique
    rcases List.mem_cons.mp ma with rfl | left <;> rcases List.mem_cons.mp mb with rfl | right
    · rfl
    · exact False.elim (head (List.mem_map.mpr ⟨_,right,eq.symm⟩))
    · exact False.elim (head (List.mem_map.mpr ⟨_,left,eq⟩))
    · exact ih tail left right

theorem new_authorized (ok : check q = true) {e : Edition}
    (mem : e ∈ q.staged.drop q.production.length) :
    ∃ p ∈ q.permits, p.hero = e.hero ∧ reviewed p.review = true ∧ NewEdition q.atoms e p ∧
      e.hero.versionKey ∈ q.claims.map Claim.key ∧ e.hero.versionKey ∉ keys q.production := by
  obtain ⟨p,hp,claimed,absent,eq⟩ :=
    (append_iff ok e.hero).mp (List.mem_map.mpr ⟨e,mem,rfl⟩)
  have sel : p ∈ selected q := List.mem_filter.mpr ⟨hp,List.contains_iff_mem.mpr claimed⟩
  obtain ⟨_,catalog,build,_⟩ := (check_iff q).mp ok
  obtain ⟨approved,x,hx,hero,_,either⟩ := build.2.2 p sel
  have same := unique_key catalog.1 hx (List.mem_of_mem_drop mem)
    (congrArg Hero.versionKey (hero.trans eq))
  rw [same] at either
  exact ⟨p,hp,eq,approved,either.resolve_left absent,eq ▸ claimed,eq ▸ absent⟩

/-- Both directions matter. An otherwise valid capability from another
    program is rejected, as is an omitted operation of the reviewed rule. -/
theorem capability_iff {atoms : List Atom} {e : Edition} {p : Permit}
    (authorized : NewEdition atoms e p) {i : Nat} {ops : List String}
    (atRule : p.operations[i]? = some ops) :
    ∃ ids, e.capabilities[i]? = some ids ∧
      ∀ id, id ∈ ids ↔ ∃ a ∈ atoms, a.operation ∈ ops ∧ a.id = id := by
  refine ⟨required atoms ops,?_,?_⟩
  · rw [authorized.1,List.getElem?_map,atRule]
    rfl
  · intro id
    simp [required,and_assoc]

theorem disjoint_ids (ok : check q = true) (id : Nat) (old : id ∈ ruleIds q.production) :
    id ∉ ruleIds (q.staged.drop q.production.length) := by
  have unique := ((check_iff q).mp ok).2.1.2.2.2.1
  rw [← List.take_append_drop q.production.length q.staged,old_catalog ok] at unique
  simp only [ruleIds,slots,List.flatMap_append,List.Nodup,List.pairwise_append] at unique
  exact fun mem => unique.2.2 id old id mem rfl

theorem unique_reservations (ok : check q = true) : (reservations q.staged).Nodup :=
  ((check_iff q).mp ok).2.1.2.2.2.2.1

theorem disjoint_reservations (ok : check q = true) (id : String)
    (old : id ∈ reservations q.production) :
    id ∉ reservations (q.staged.drop q.production.length) := by
  have unique := unique_reservations ok
  rw [← List.take_append_drop q.production.length q.staged,old_catalog ok] at unique
  simp only [reservations,List.flatMap_append,List.Nodup,List.pairwise_append] at unique
  exact fun mem => unique.2.2 id old id mem rfl

theorem printed_order (ok : check q = true) {e : Edition} (mem : e ∈ q.staged) :
    e.hero.printed = e.hero.skills.map Slot.key := by
  have valid := ((check_iff q).mp ok).2.1.2.2.2.2.2 e mem
  simp only [editionOK,Bool.and_eq_true,decide_eq_true_eq,and_assoc] at valid
  exact valid.2.2.2.2.1

theorem program_bound (ok : check q = true) {e : Edition} (mem : e ∈ q.staged)
    {s : Slot} (printed : s ∈ e.hero.skills) {p : Program} (attached : p ∈ s.rules) :
    Bound e.hero s p := by
  have valid := ((check_iff q).mp ok).2.1.2.2.2.2.2 e mem
  simp only [editionOK,Bool.and_eq_true,and_assoc,List.all_eq_true] at valid
  have slot := valid.2.2.2.2.2.1 s printed
  simp only [slotOK,Bool.and_eq_true,List.all_eq_true,decide_eq_true_eq] at slot
  exact slot.2 p attached

theorem witnessed (ok : check q = true) {c : Claim} (mem : c ∈ q.claims) :
    ∃ g ∈ q.observed.games, c.key ∈ g.keys ∧ g.keys.length = 5 ∧
      g.keys.Nodup ∧ ∀ key ∈ g.keys, key ∈ keys q.staged := by
  obtain ⟨_,_,_,_,_,_,_,_,_,_,_,_,cover,_,every⟩ := ((check_iff q).mp ok).2.2.2
  obtain ⟨g,mg,mc⟩ := cover c mem
  have valid := every g mg
  simp only [gameOK,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq,List.all_eq_true,
    List.contains_iff_mem,and_assoc] at valid
  exact ⟨g,mg,mc,valid.1,valid.2.1,valid.2.2.1⟩

private theorem coverage (ok : check q = true) : Coverage q := by
  obtain ⟨_,_,_,_,_,_,_,_,_,_,_,_,_,covers,_⟩ := ((check_iff q).mp ok).2.2.2
  exact covers

/-- Installed-only batches have no added slots, but still bind every replay in order. -/
theorem replay_digests (ok : check q = true) :
    q.observed.lineDigests = q.observed.games.map Game.traceSha256 ∧
    q.observed.lineDigests.Nodup :=
  ⟨(coverage ok).2.2.2.1,(coverage ok).2.2.2.2.1⟩

theorem replay_command_totals (ok : check q = true) : MenuTotals q.observed := by
  obtain ⟨_,_,_,_,_,_,totals,_⟩ := ((check_iff q).mp ok).2.2.2
  exact totals

theorem replay_openings (ok : check q = true) {g : Game} (mem : g ∈ q.observed.games) :
    OpeningMatches g := by
  obtain ⟨_,_,_,_,_,_,_,_,_,_,_,_,_,_,every⟩ := ((check_iff q).mp ok).2.2.2
  have valid := every g mem
  simp only [gameOK,Bool.and_eq_true,decide_eq_true_eq] at valid
  exact valid.2

theorem witness_iff (ok : check q = true) (key : String) :
    (∃ w ∈ q.observed.witnesses, w.key = key) ↔
    ∃ p ∈ fresh q, ∃ s ∈ p.hero.skills, s.key = key := by
  have same := (coverage ok).1
  rw [← List.mem_map (f := Witness.key),same]
  simp only [obligations,List.mem_flatMap,List.mem_map]

theorem witness_unique (ok : check q = true) {a b : Witness}
    (left : a ∈ q.observed.witnesses) (right : b ∈ q.observed.witnesses)
    (same : a.key = b.key) : a = b := by
  have unique := (coverage ok).2.1
  generalize q.observed.witnesses = ws at left right unique
  induction ws with
  | nil => simp at left
  | cons w ws ih =>
    have ⟨head,tail⟩ := List.nodup_cons.mp unique
    rcases List.mem_cons.mp left with rfl | l <;> rcases List.mem_cons.mp right with rfl | r
    · rfl
    · exact False.elim (head (List.mem_map.mpr ⟨_,r,same.symm⟩))
    · exact False.elim (head (List.mem_map.mpr ⟨_,l,same⟩))
    · exact ih l r tail

theorem witness_linked (ok : check q = true) {w : Witness} (mem : w ∈ q.observed.witnesses) :
    AddedSlot q w ∧ Linked q w :=
  (coverage ok).2.2.2.2.2 w mem

theorem witness_physical (ok : check q = true) {w : Witness} (mem : w ∈ q.observed.witnesses) :
    ∃ f ∈ q.observed.frames, f.trace = w.trace ∧ f.index = w.revision ∧
      f.command = w.command ∧ IdentityReceipt.Charged w.actor f.physical w.receipt.outcome := by
  obtain ⟨_,_,_,_,_,_,f,hf,trace,rev,cmd,_,_,_,_,_,_,_,_,_,_,_,_,evidence⟩ :=
    (witness_linked ok mem).2
  exact ⟨f,hf,trace,rev,cmd,IdentityReceipt.physical evidence⟩

end OpenSha.IdentityAdmission
