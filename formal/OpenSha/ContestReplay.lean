import OpenSha.Contest
import OpenSha.Routing
import OpenSha.Roster
import OpenSha.Health
import OpenSha.Endowment
import OpenSha.Physical

/-!
A second, executable checker for competitive matches. The projection
intentionally omits hidden deck order and artwork. It covers ownership,
team assignment, reserve substitution, decision priority, trophy totals
and the winning side. It does not claim to reconstruct skill triggers.
-/
namespace OpenSha.Contest.Replay
open Lean

structure Fighter where
  team : Nat
  life : Nat
  hp : Int
  cap : Nat
  general : String
  partner : String
  lord : Bool
  reserve : List String
  entering : String
  visible : Bool
  tokens : Nat
  changes : List Health.Delta
  deriving FromJson

def Fighter.present (s : Fighter) := s.life != 2 || !s.entering.isEmpty
def Fighter.roster (s : Fighter) :=
  ([s.general,s.partner,s.entering] ++ s.reserve).filter (· != "")
def Fighter.vitals (s : Fighter) : Health.Vitals := ⟨s.hp,s.cap,s.life⟩
def Fighter.valid (p : Plan) (draft : Bool) (s : Fighter) :=
  s.life ≤ 2 && s.hp ≤ (s.cap : Int) && (s.life == 0) == decide (0 < s.hp) &&
  (draft || (!s.general.isEmpty && (!s.partner.isEmpty == p.partner))) &&
  s.reserve.length ≤ p.bench && s.reserve.all (· != "") && (s.entering.isEmpty || s.life == 2) &&
  (!draft || (s.life == 0 && s.cap == 4 && s.hp == 4 && s.changes.isEmpty))

structure Snapshot where
  revision : Nat
  first : Nat
  actor : Nat
  result : Nat
  winners : List Nat
  round : Nat
  leaders : List Nat
  order : List Nat
  cursor : Nat
  anchor : Nat
  cells : List Nat
  offers : List Nat
  bonds : Nat
  betrayal : List Nat
  locations : Array Nat
  draft : Bool
  seats : List Fighter
  duOwner : Option Nat := none
  duHolder : Option Nat := none
  duCards : Option (List Nat) := none
  deriving FromJson

structure Step where
  actor : Nat
  stamp : Nat
  pick : Option Nat
  moves : List Routing.Move
  next : Snapshot
  deriving FromJson

/-- Only the private ranked replay carries the seed and the four offers.
The pool is indexed by physical seat, independently of the first player. -/
structure Ranked where
  versionKey : String
  scenario : String
  seed : Nat
  pool : List (List String)
  deriving FromJson

structure Record where
  ranked : Option Ranked
  mode : String
  initial : Snapshot
  steps : List Step
  deriving FromJson

/-- The scope is fixed by the record, never by an individual frame. -/
structure Scope extends Plan where
  ranked : Option Ranked

local instance : Coe Scope Plan := ⟨Scope.toPlan⟩

-- Identity additions never implicitly become eligible for ranked pairs.
def Ranked.versions : List (String × Nat) := [
  ("msgs-4743-classic",35663), ("msgs-4367-classic",33910),
  ("msgs-13237-classic",38562), ("msgs-3670-classic",38095),
  ("msgs-3807-classic",41430), ("msgs-12409-classic",35968), ("msgs-17464-classic",40681), ("msgs-3833-classic",41427),
  ("msgs-3998-classic",31044), ("msgs-2973-classic",27963), ("msgs-3525-classic",38004),
  ("msgs-3521-classic",38176), ("msgs-2048-classic",34830), ("msgs-1065-classic",35226), ("msgs-2153-classic",34070), ("msgs-3990-classic",8111), ("msgs-2762-classic",26947), ("msgs-13406-classic",41760), ("msgs-2828-classic",38309), ("msgs-2797-classic",37907), ("msgs-2468-classic",24282), ("msgs-263-classic",33703), ("msgs-3776-classic",7577), ("msgs-3956-classic",22338), ("msgs-2846-classic",33756), ("msgs-1532-classic",41621), ("msgs-3170-classic",27145), ("msgs-3338-classic",33890), ("msgs-3004-classic",41422), ("msgs-1990-classic",34822)]

-- Fixed intersection from H3 ccbddd3. Never repool existing ranked saves.
def Ranked.s12Keys := ["msgs-3807-classic","msgs-12409-classic","msgs-17464-classic","msgs-3998-classic","msgs-2048-classic","msgs-3004-classic","msgs-1990-classic"]
def Ranked.s12Standard := ["刘备","关羽","张飞","诸葛亮","赵云","司马懿","夏侯惇","张辽",
  "许褚","郭嘉","甄姬","孙权","甘宁","黄盖","周瑜","孙尚香","吕布","貂蝉"]
def Ranked.poolNames (key : String) :=
  if s12Keys.contains key then Roster.names.filter s12Standard.contains else Roster.names

theorem s12_count : (Ranked.poolNames "msgs-3807-classic").length = 18 := by decide

def Ranked.keys := versions.map Prod.fst

theorem ranked_roster : ∀ k ∈ Ranked.keys, k ∈ Roster.pilot.map Roster.Hero.name := by decide

def Ranked.scenarioId (key : String) (rev : Nat) :=
  "contest-pairs-pilot-1-" ++ key ++ "-" ++ toString rev

-- The random draw for first seat precedes Fisher-Yates. At most 26 names
-- are shuffled, so the host's scaled integer is exactly representable.
def Ranked.draw (state : Nat) := (1664525 * state + 1013904223) % 4294967296

def Ranked.deal (r : Ranked) : Nat × List (List String) := Id.run do
  let mut state := draw r.seed
  let first := state * 4 / 4294967296
  let mut names := (poolNames r.versionKey).toArray.push r.versionKey
  for i in (List.range (names.size - 1)).reverse do
    state := draw state
    names := names.swapIfInBounds (i+1) (state * (i+2) / 4294967296)
  let pool := (List.range 4).map fun seat =>
    (names.toList.drop (((seat + 4 - first) % 4) * 3)).take 3
  return (first,pool)

def Ranked.valid (r : Ranked) (mode : String) (first : Nat) :=
  mode == "pairs" && versions.any (fun (key,rev) =>
    key == r.versionKey && scenarioId key rev == r.scenario) && r.seed < 4294967296 &&
    r.deal == (first,r.pool)

theorem ranked_scope {r : Ranked} {mode : String} {first : Nat}
    (h : r.valid mode first) :
    mode = "pairs" ∧ (∃ k ∈ Ranked.versions,
      k.1 = r.versionKey ∧ Ranked.scenarioId k.1 k.2 = r.scenario) ∧ r.seed < 4294967296 ∧
      r.deal = (first,r.pool) := by
  simpa [Ranked.valid,List.contains_iff_mem,and_assoc] using h

def Scope.allowed (p : Scope) (name : String) :=
  Roster.names.contains name ||
    (p.key == "pairs" && p.ranked.any (fun r => Ranked.keys.contains name && r.versionKey == name))

theorem legacy_roster (p : Scope) (name : String) (old : p.ranked = none) :
    p.allowed name ↔ name ∈ Roster.names := by
  simp [Scope.allowed,old,List.contains_iff_mem]

def Ranked.pick (r : Ranked) (s : Snapshot) (index : Nat) : Option String := do
  let row ← r.pool[s.actor]?
  if row.length != 3 then none else row[index]?

def Ranked.step (r : Ranked) (s : Snapshot) (e : Step) : Bool :=
  let before := s.seats.map Fighter.general
  let after := e.next.seats.map Fighter.general
  if s.draft then
    match e.pick with
    | none => false
    | some i =>
      s.revision < 4 && s.actor == (s.first + s.revision) % 4 &&
      before[s.actor]? == some "" && i < 3 &&
      (r.pick s i).any (fun name => after == before.set s.actor name) &&
      e.next.draft == decide (s.revision < 3) &&
      (!e.next.draft || (e.moves.isEmpty && e.next.locations.all (· == 0)))
  else e.pick.isNone && before == after

theorem ranked_pick {r : Ranked} {s : Snapshot} {e : Step}
    (draft : s.draft) (h : r.step s e) :
    s.actor = (s.first + s.revision) % 4 ∧ ∃ i < 3, e.pick = some i ∧
      ∃ name, r.pick s i = some name ∧
        e.next.seats.map Fighter.general = (s.seats.map Fighter.general).set s.actor name := by
  cases hp : e.pick with
  | none => simp [Ranked.step,draft,hp] at h
  | some i =>
    simp only [Ranked.step,draft,if_true,hp,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at h
    refine ⟨h.1.1.1.1.1.2, i, h.1.1.1.2, rfl, ?_⟩
    have picked := h.1.1.2
    cases hn : r.pick s i with
    | none => simp [hn] at picked
    | some name => exact ⟨name,rfl,by simpa [hn] using picked⟩

theorem ranked_frozen {r : Ranked} {s : Snapshot} {e : Step}
    (done : s.draft = false) (h : r.step s e) :
    e.pick = none ∧ s.seats.map Fighter.general = e.next.seats.map Fighter.general := by
  simpa [Ranked.step,done] using h

def score (s : Snapshot) (team : Nat) :=
  ((s.seats.filter (·.team == team)).map Fighter.tokens).sum

def eligible (p : Plan) (s : Snapshot) (atRound : Bool) : List Nat := Id.run do
  let living := s.seats.filter Fighter.present
  let teams := (living.map Fighter.team).eraseDups
  if p.key == "siege" && !s.betrayal.isEmpty then return [0]
  if p.key == "reserves" || p.key == "squads" then
    if let some body := s.seats.find? (fun f => !f.present) then
      return [if body.team == 0 then 1 else 0]
  let leaders := (s.leaders.filterMap (fun i => s.seats[i]?)).filter Fighter.present
  let flags := (leaders.map Fighter.team).eraseDups
  if p.goal == "captain" then return flags
  if p.goal == "court" && !living.any Fighter.lord then
    return [if living.length == 1 && teams == [2] then 2 else 1]
  if p.goal == "triad" then
    if flags.isEmpty then return if teams == [2] then [2] else []
    return if teams.contains 2 then flags ++ [2] else flags
  if p.goal == "race" && atRound then
    if let some team := (List.range 4).find? (fun t => 4 ≤ score s t) then return [team]
  return teams

def winningSeats (s : Snapshot) := s.seats.zipIdx.filterMap fun (player,i) =>
  if player.team+2 == s.result then some i else none

def gridStart := [5,9,10,14,15,19]

def occupied (s : Snapshot) :=
  (s.seats.zip s.cells).filterMap fun (f,cell) => if f.life == 2 then none else some cell

def gridOk (p : Plan) (s : Snapshot) : Bool :=
  if !p.grid then s.cells.isEmpty else
  s.cells.length == s.seats.length && s.cells.all (· < 25) &&
  (!s.draft || gridStart.zipIdx.all (fun (pos,i) => s.cells[(i+s.first)%6]? == some pos)) &&
  decide (occupied s).Nodup

def manhattan (a b : Nat) :=
  (a%5-b%5) + (b%5-a%5) + (a/5-b/5) + (b/5-a/5)

/-- Distance alone is insufficient for two steps. Both routes through a
diagonal may be blocked. A row break is never a horizontal edge. -/
def walk (s : Snapshot) (a b : Nat) :=
  let blocks := occupied s
  a < 25 && b < 25 && !blocks.contains b && 1 ≤ manhattan a b && manhattan a b ≤ 2 &&
  (manhattan a b == 1 || (List.range 25).any (fun m =>
    !blocks.contains m && manhattan a m == 1 && manhattan m b == 1))

theorem walk_safe {s : Snapshot} {a b : Nat} (h : walk s a b) :
    a < 25 ∧ b < 25 ∧ b ∉ occupied s ∧ 1 ≤ manhattan a b ∧ manhattan a b ≤ 2 ∧
    (manhattan a b = 1 ∨ ∃ m < 25, m ∉ occupied s ∧ manhattan a m = 1 ∧ manhattan m b = 1) := by
  simp [walk,List.contains_iff_mem,and_assoc] at h
  exact h

def motion (p : Plan) (s t : Snapshot) := !p.grid ||
  ((s.cells.zip t.cells).zipIdx.all fun ((src,dst),i) =>
    src == dst || (!s.draft && (s.seats[i]?.map Fighter.general) != (t.seats[i]?.map Fighter.general)) ||
      (i == s.actor && walk s src dst))

def checkBid (s : Snapshot) : Bool :=
  let high := s.offers.foldl max 0
  let leader := s.offers.findIdx (· == high)
  !s.offers.isEmpty && s.offers.length ≤ 3 && (s.offers.length == 3 || high == 3) &&
    s.first == leader && s.leaders == [leader] &&
    s.offers.zipIdx.all (fun (b,i) =>
      let prev := (s.offers.take i).foldl max 0
      prev < 3 && b ≤ 3 && (b == 0 || prev < b))

def alliance (p : Plan) (s : Snapshot) : Bool :=
  let maxCharge := if p.key == "siege" then 3 else if p.key == "pact" then 1 else 0
  s.bonds ≤ maxCharge && (!s.draft || s.bonds == maxCharge) &&
    match s.betrayal with
    | [] => true
    | [a,b] => p.key == "siege" && s.bonds == 0 && a != b &&
      (s.seats[a]?.map Fighter.team) == some 1 && (s.seats[b]?.map Fighter.team) == some 1 &&
      (s.seats[a]?.map Fighter.life) == some 0 && (s.seats[b]?.map Fighter.life) == some 2
    | _ => false

def formation (p : Plan) (s : Snapshot) :=
  let turn := fun i => (i+s.first)%p.teams.length
  s.order == p.order.map turn && s.cursor < s.order.length &&
    (s.result != 0 || s.round == 0 || s.order[s.cursor]? == some s.anchor) &&
    (p.hidden || p.goal == "court" || p.goal == "triad" ||
      (s.leaders == p.leaders.map turn && p.teams.zipIdx.all (fun (team,i) =>
        (s.seats[turn i]?.map Fighter.team) == some team)))

def trapSeat (p : Scope) (s : Snapshot) (z : Nat) :=
  z >= 43 && p.key == "pairs" && p.ranked.any (fun r => ["msgs-3998-classic","msgs-3990-classic","msgs-263-classic"].contains r.versionKey &&
    s.seats[z-43]?.any (fun f => f.general == r.versionKey && f.life != 2))

-- Cross-seat reward attachments have a specific owner, holder and physical
-- card set. Neither a hero name alone nor a heart-shaped card grants a zone.
def duBountyOk (p : Scope) (s : Snapshot) :=
  match s.duOwner,s.duHolder,s.duCards with
  | none,none,none => true
  | some a,some j,some cards =>
    p.key == "pairs" && p.ranked.any (fun (r : Ranked) => r.versionKey == "msgs-3776-classic") &&
    a != j && s.seats[a]?.any (fun (f : Fighter) => f.general == "msgs-3776-classic") &&
    s.seats[j]?.any (fun (f : Fighter) => f.life != 2) &&
    !cards.isEmpty && decide cards.Nodup &&
    cards.all (fun id => s.locations[id]? == some (43+j) && (Deck.card id).suit == 1) &&
    (s.locations.toList.filter (· == 43+j)).length == cards.length
  | _,_,_ => false

def duZone (p : Scope) (s : Snapshot) (z : Nat) :=
  duBountyOk p s && s.duHolder.any (fun j => z == 43+j)

def duCardAt (p : Scope) (s : Snapshot) (z id : Nat) :=
  duZone p s z && s.duCards.any (fun xs => xs.contains id)

-- Validate intermediate moves as well as the final board. A detour via a
-- different seat's hidden pile must fail even if it leaves no visible change.
def scopedMove (p : Scope) (s t : Snapshot) (m : Routing.Move) :=
  (m.src < 43 && m.dst < 43) || (!m.bottom &&
    ((m.src == 2 && trapSeat p s m.dst) || (trapSeat p s m.src && m.dst == 1) ||
     (m.src == 2 && duCardAt p t m.dst m.id) ||
     (duCardAt p s m.src m.id &&
       (m.dst == 2 || m.dst == 1 && t.seats[m.src-43]?.any (fun (f : Fighter) => f.life == 2)))))

def manifest (p : Scope) (s : Snapshot) : Bool :=
  let n := p.teams.length
  let names := s.seats.flatMap Fighter.roster
  gridOk p s && formation p s && alliance p s &&
    (if p.key == "auction" then checkBid s else s.offers.isEmpty) &&
    s.first < n && s.seats.length == n && s.seats.all (Fighter.valid p s.draft) &&
    (s.seats.map Fighter.team).mergeSort == p.teams.mergeSort &&
    (s.seats.map Fighter.tokens).sum == (if p.goal == "race" then 5 else 0) &&
    names.eraseDups.length == names.length && names.all p.allowed &&
    (p.ranked.isNone || (s.seats.all (fun f => f.entering.isEmpty && f.partner.isEmpty &&
      f.reserve.isEmpty && !f.lord && f.visible) &&
      (!s.draft || (s.actor == (s.first + s.revision) % 4 && s.round == 0)))) &&
    s.leaders.all (· < n) && s.leaders.eraseDups == s.leaders &&
    s.leaders.length == (if p.key == "stratagem" then 1 else p.leaders.length) &&
    (p.goal != "court" || (s.seats.filter Fighter.lord).length == 1 &&
      s.leaders.all (fun i => (s.seats[i]?.map Fighter.lord) == some true)) &&
    (p.goal != "captain" && p.goal != "triad" ||
      (s.leaders.filterMap fun i => s.seats[i]?.map Fighter.team).mergeSort == [0,1]) &&
    s.locations.size == (if p.key == "tandem" then 157 else 162) &&
    duBountyOk p s && s.locations.all (fun z => trapSeat p s z || duZone p s z || z < 3+4*n &&
      (z < 3 || ((s.seats[(z-3)/4]?.map Fighter.life) != some 2))) &&
    (if s.result == 0 then s.actor < n && (s.seats[s.actor]?.map Fighter.life) != some 2
      else s.actor == n && !s.draft && !s.locations.contains 2)

def valid (p : Scope) (s : Snapshot) (atRound : Bool) :=
  let sides := eligible p s atRound
  manifest p s && (p.ranked.isNone || !sides.isEmpty) &&
    s.result == decideWinner sides && s.winners == winningSeats s

-- Elimination is checked after EACH death. A single death removes at most
-- one distinct team, even if seat order changes. A one-team list ends the match,
-- so no further death may be processed from it.
theorem ranked_death_preserves_side {before after : List Nat}
    (playing : decideWinner before = 0)
    (single : before.length ≤ after.length + 1) :
    after ≠ [] ∧ decideWinner after ≠ 1 := by
  have live := (live_contest before).mp playing
  have positive : 0 < after.length := by omega
  match after with
  | [] => simp at positive
  | [_] => simp [decideWinner]
  | _::_::_ => simp [decideWinner]

theorem ranked_no_draw {p : Scope} {s : Snapshot} {b : Bool}
    (ranked : p.ranked.isSome) (ok : valid p s b) : s.result ≠ 1 := by
  simp only [valid,Bool.and_eq_true,beq_iff_eq] at ok
  have present := ok.1.1.2
  have notNone : p.ranked.isNone = false := by
    cases h : p.ranked <;> simp [h] at ranked ⊢
  rw [notNone] at present
  rw [ok.1.2]
  cases h : eligible p s b with
  | nil => simp [h] at present
  | cons a rest => cases rest <;> simp [decideWinner]

theorem no_grid_collision {p : Scope} {s : Snapshot} {b : Bool}
    (h : valid p s b) (grid : p.grid) : (occupied s).Nodup := by
  have validGrid : gridOk p s := by
    simp only [valid,manifest,Bool.and_eq_true] at h
    exact by repeat first | assumption | replace h := h.1
  simp [gridOk,grid] at validGrid
  exact validGrid.2

def opening (p : Scope) (s : Snapshot) :=
  (p.ranked.all (fun r => r.valid p.key s.first)) &&
  s.revision == 0 && s.round == 0 && s.result == 0 && s.draft &&
    s.locations.all (· == 0) && s.seats.all (fun a => a.life == 0 && a.general.isEmpty) &&
    valid p s false

def onClock (s : Snapshot) (e : Step) := decide (admits.code.eval
    [s.result,s.revision,e.next.revision,s.actor,e.actor,e.stamp] = 1)

def initialVitals (p : Plan) (s : Snapshot) (i : Nat) (f : Fighter) : Health.Vitals :=
  let main := Roster.base f.general
  let base := if p.partner then (main + Roster.base f.partner) / 2 else main
  let cap := if p.key == "surge" then 10
    else if p.key == "court" then base + (i == s.first).toNat
    else if p.key == "stratagem" || !s.leaders.contains i then base
    else base + max 1 p.hostBonus
  ⟨cap,cap,0⟩

-- The private ranked projection additionally checks the patient list and
-- preparation tick. No other fighter or game can use a growth instruction.
def growthPair (ds : List Health.Delta) :=
  ((ds.dropWhile (·.kind != 5)).take 2) == [⟨5,1⟩,⟨2,1⟩]

def returnGrant (p : Scope) (a b : Fighter) : Bool :=
  p.key == "pairs" && p.ranked.any (·.versionKey == "msgs-3004-classic") &&
  a.general == "msgs-3004-classic" && a.life == 0 && a.cap == 3 && b.cap == 4 &&
  growthPair b.changes

/-- A substitution may occur partway through one decision. The prefix
belongs to the previous occupant up to and including its death. -/
def healthy (p : Scope) (s t : Snapshot) (i : Nat) (a b : Fighter) : Bool :=
  let fresh := initialVitals p t i b
  if s.draft && !t.draft then decide (Health.run fresh b.changes = some b.vitals)
  else if a.general == b.general || s.draft then decide (Endowment.run a.vitals b.changes (returnGrant p a b) = some b.vitals)
  else
    let count := if a.life == 2 then 0 else b.changes.findIdx (·.kind == 4) + 1
    (Health.run a.vitals (b.changes.take count)).any (·.life == 2) &&
      decide (Health.run fresh (b.changes.drop count) = some b.vitals)

def waiting (s : Snapshot) :=
  s.seats.flatMap fun f => (if f.entering.isEmpty then [] else [f.entering]) ++ f.reserve

def replaced (s t : Snapshot) :=
  ((s.seats.zip t.seats).filter (fun (a,b) => a.general != b.general)).length

def paid (s t : Snapshot) (team : Nat) (name : String) :=
  s.seats.any (fun f => f.team == team && f.reserve.contains name) &&
    !t.seats.any (fun f => f.reserve.contains name)

def substitute (s t : Snapshot) (a b : Fighter) :=
  a.partner == b.partner && b.reserve.isSuffixOf a.reserve &&
    (a.general == b.general ||
      if a.entering.isEmpty then paid s t a.team b.general else b.general == a.entering) &&
    (a.entering.isEmpty || a.general != b.general || b.entering == a.entering) &&
    (b.entering.isEmpty || a.entering == b.entering || paid s t a.team b.entering)

def settled (s t : Snapshot) :=
  !t.draft && (waiting s).length == (waiting t).length + replaced s t &&
    (waiting t).all (waiting s).contains &&
    (t.seats.flatMap Fighter.roster).all (s.seats.flatMap Fighter.roster).contains &&
    (s.seats.zip t.seats).all (fun (a,b) => substitute s t a b)

def stable (p : Scope) (s t : Snapshot) :=
  (s.seats.map Fighter.team) == (t.seats.map Fighter.team) &&
    (s.first == t.first && s.leaders == t.leaders && motion p s t &&
    s.offers == t.offers && t.bonds ≤ s.bonds &&
    (s.seats.map Fighter.lord) == (t.seats.map Fighter.lord) && s.round ≤ t.round &&
    ((s.seats.zip t.seats).zipIdx.all fun ((a,b),i) =>
      (!a.visible || b.visible) && healthy p s t i a b) &&
    (if s.draft then t.draft || (waiting t).length == p.bench * t.seats.length
      else settled s t))

def accepts (p : Scope) (s : Snapshot) (e : Step) :=
  (onClock s e && e.moves.all (scopedMove p s e.next) && (match p.ranked with
    | none => e.pick.isNone
    | some r => r.step s e)) && stable p s e.next &&
    Routing.run s.seats.length s.locations e.moves == some e.next.locations &&
    valid p e.next (s.round < e.next.round)

def run (p : Scope) : Snapshot → List Step → Option Snapshot
  | s,[] => some s
  | s,e::es => if accepts p s e then run p e.next es else none

theorem step_sound {p : Scope} {s : Snapshot} {e : Step} (h : accepts p s e = true) :
    s.result = 0 ∧ s.revision + 1 = e.next.revision ∧ s.actor = e.actor ∧ s.revision = e.stamp ∧
    s.seats.map Fighter.team = e.next.seats.map Fighter.team ∧
    Routing.Transfers s.seats.length s.locations e.moves e.next.locations ∧
    valid p e.next (s.round < e.next.round) := by
  simp only [accepts,onClock,Bool.and_eq_true,decide_eq_true_eq,beq_iff_eq] at h
  obtain ⟨⟨⟨⟨⟨clock,_⟩,_⟩,teams⟩,moves⟩,ok⟩ := h
  rw [admits_iff] at clock
  simp only [stable,Bool.and_eq_true,beq_iff_eq] at teams
  exact ⟨by omega,by omega,by omega,by omega,teams.1,Routing.run_iff.mp moves,ok⟩

theorem terminal_absorbing {p : Scope} {s : Snapshot} {e : Step} {es : List Step}
    (h : s.result ≠ 0) : run p s (e::es) = none := by
  rw [run]
  split
  · rename_i a; exact False.elim (h (step_sound a).1)
  · rfl

theorem paid_step {p : Scope} {s : Snapshot} {e : Step}
    (h : accepts p s e) (started : s.draft = false) :
    e.next.draft = false ∧ (waiting s).length = (waiting e.next).length + replaced s e.next ∧
    (∀ name ∈ waiting e.next, name ∈ waiting s) ∧
    (∀ name ∈ e.next.seats.flatMap Fighter.roster, name ∈ s.seats.flatMap Fighter.roster) := by
  simp only [accepts,stable,Bool.and_eq_true] at h
  have last := h.1.1.2.2.2
  simp only [started,Bool.false_eq_true,if_false,settled,Bool.and_eq_true,
    Bool.not_eq_true,beq_iff_eq,List.all_eq_true,List.contains_iff_mem] at last
  exact ⟨by simpa using last.1.1.1.1,last.1.1.1.2,last.1.1.2,last.1.2⟩

/-- Across an arbitrary accepted suffix after drafting, eliminated names
cannot return and every replacement decreases the unused reserve. -/
theorem reserve_history {p : Scope} {s t : Snapshot} {es : List Step}
    (started : s.draft = false) (h : run p s es = some t) :
    t.draft = false ∧ (waiting t).length ≤ (waiting s).length ∧
    (∀ name ∈ waiting t, name ∈ waiting s) ∧
    (∀ name ∈ t.seats.flatMap Fighter.roster, name ∈ s.seats.flatMap Fighter.roster) := by
  induction es generalizing s with
  | nil =>
    simp [run] at h
    subst t
    exact ⟨started,Nat.le_refl _,fun _ m => m,fun _ m => m⟩
  | cons e es ih =>
    rw [run] at h
    split at h
    · rename_i accepted
      obtain ⟨live,cost,reserve,roster⟩ := paid_step accepted started
      obtain ⟨last,size,subset,remain⟩ := ih live h
      exact ⟨last,by omega,fun n m => reserve n (subset n m),fun n m => roster n (remain n m)⟩
    · contradiction

theorem health_ledger {p : Scope} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general) :
    Endowment.run a.vitals b.changes (returnGrant p a b) = some b.vitals := by
  simp only [accepts,stable,Bool.and_eq_true] at h
  have hb := List.all_eq_true.mp h.1.1.2.2.1.2 _ seat
  simp [healthy,started,same] at hb
  exact hb.2

theorem ordinary_health_ledger {p : Scope} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general)
    (ordinary : returnGrant p a b = false) :
    Health.run a.vitals b.changes = some b.vitals := by
  simpa [ordinary,Endowment.ordinary] using health_ledger h started seat same

theorem no_unlogged_change {p : Scope} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general)
    (empty : b.changes = []) : a.vitals = b.vitals := by
  simpa [empty,Health.run] using ordinary_health_ledger h started seat same (by simp [returnGrant,growthPair,empty])

theorem no_revival {p : Scope} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general)
    (dead : a.life = 2) : b.changes = [] ∧ b.vitals = a.vitals := by
  exact Health.death_stable (by simp [Fighter.vitals,dead]) (ordinary_health_ledger h started seat same (by simp [returnGrant,dead]))

theorem history {p : Scope} {s t : Snapshot} {es : List Step}
    (ok : ∃ b, valid p s b) (h : run p s es = some t) :
    t.revision = s.revision + es.length ∧
    s.seats.map Fighter.team = t.seats.map Fighter.team ∧ ∃ b, valid p t b := by
  induction es generalizing s with
  | nil =>
    simp [run] at h
    subst t
    simp [ok]
  | cons e es ih =>
    rw [run] at h
    split at h
    · rename_i admitted
      obtain ⟨_,stamp,_,_,sides,_,accepted⟩ := step_sound admitted
      obtain ⟨rev,teams,last⟩ := ih ⟨_,accepted⟩ h
      exact ⟨by simp [List.length_cons]; omega,sides.trans teams,last⟩
    · contradiction

theorem ranked_history_no_draw {p : Scope} {s t : Snapshot} {es : List Step}
    (ranked : p.ranked.isSome) (ok : ∃ b, valid p s b) (h : run p s es = some t) :
    t.result ≠ 1 := by
  obtain ⟨b,last⟩ := (history ok h).2.2
  exact ranked_no_draw ranked last

theorem victory_sound {p : Scope} {s : Snapshot} {b : Bool} {team : Nat}
    (ok : valid p s b) (win : s.result = team+2) :
    eligible p s b = [team] ∧ ∀ i, i ∈ s.winners ↔
      ∃ f, (f,i) ∈ s.seats.zipIdx ∧ f.team = team := by
  simp only [valid,Bool.and_eq_true,beq_iff_eq] at ok
  refine ⟨(exclusive_winner _ _).mp (ok.1.2.symm.trans win), ?_⟩
  rw [ok.2]
  intro i
  simp [winningSeats,List.mem_filterMap,win]

def verify (r : Record) (complete : Bool) : Bool := Id.run do
  let some p := plans.find? (·.key == r.mode) | return false
  let p : Scope := ⟨p,r.ranked⟩
  if !opening p r.initial then return false
  let some last := run p r.initial r.steps | return false
  return !complete || last.result != 0

end OpenSha.Contest.Replay
