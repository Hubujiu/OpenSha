import OpenSha.Contest
import OpenSha.Routing
import OpenSha.Roster
import OpenSha.Health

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
  deriving FromJson

structure Step where
  actor : Nat
  stamp : Nat
  moves : List Routing.Move
  next : Snapshot
  deriving FromJson

structure Record where
  mode : String
  initial : Snapshot
  steps : List Step
  deriving FromJson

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

-- Separate S12 pilot transcript. Legacy pairs keep the legacy roster.
def s12 := "pairs-2026-s12-h3"
def chengSeason := "pairs-2026-s12-h3-cheng"
def fourthKey (id : String) := ["msgs-16130-classic","msgs-2325-classic","msgs-2593-classic"].find? (fun k => id == "pairs-2026-s12-h3-" ++ k)
def s12Pool := ["刘备","关羽","张飞","诸葛亮","赵云","司马懿","夏侯惇","张辽",
  "许褚","郭嘉","甄姬","孙权","甘宁","黄盖","周瑜","孙尚香","吕布","貂蝉","msgs-3807-classic"]

def manifest (p : Plan) (s : Snapshot) : Bool :=
  let n := p.teams.length
  let names := s.seats.flatMap Fighter.roster
  gridOk p s && formation p s && alliance p s &&
    (if p.key == "auction" then checkBid s else s.offers.isEmpty) &&
    s.first < n && s.seats.length == n && s.seats.all (Fighter.valid p s.draft) &&
    (s.seats.map Fighter.team).mergeSort == p.teams.mergeSort &&
    (s.seats.map Fighter.tokens).sum == (if p.goal == "race" then 5 else 0) &&
    names.eraseDups.length == names.length && names.all (if p.key == s12 then s12Pool else if p.key == chengSeason || (fourthKey p.key).isSome then s12Pool.map (fun n => if n == "msgs-3807-classic" then (fourthKey p.key).getD "msgs-3998-classic" else n) else Roster.names).contains &&
    s.leaders.all (· < n) && s.leaders.eraseDups == s.leaders &&
    s.leaders.length == (if p.key == "stratagem" then 1 else p.leaders.length) &&
    (p.goal != "court" || (s.seats.filter Fighter.lord).length == 1 &&
      s.leaders.all (fun i => (s.seats[i]?.map Fighter.lord) == some true)) &&
    (p.goal != "captain" && p.goal != "triad" ||
      (s.leaders.filterMap fun i => s.seats[i]?.map Fighter.team).mergeSort == [0,1]) &&
    s.locations.size == (if p.key == "tandem" then 157 else 162) &&
    s.locations.all (fun z => (p.key == chengSeason && z >= 43 && z < 43+n &&
      (s.seats[z-43]?.map Fighter.general == some "msgs-3998-classic") &&
      (s.seats[z-43]?.map Fighter.life != some 2)) || z < 3+4*n &&
      (z < 3 || ((s.seats[(z-3)/4]?.map Fighter.life) != some 2))) &&
    (if s.result == 0 then s.actor < n && (s.seats[s.actor]?.map Fighter.life) != some 2
      else s.actor == n && !s.draft && !s.locations.contains 2)

def valid (p : Plan) (s : Snapshot) (atRound : Bool) :=
  manifest p s && s.result == decideWinner (eligible p s atRound) && s.winners == winningSeats s

theorem no_grid_collision {p : Plan} {s : Snapshot} {b : Bool}
    (h : valid p s b) (grid : p.grid) : (occupied s).Nodup := by
  have validGrid : gridOk p s := by
    simp only [valid,manifest,Bool.and_eq_true] at h
    exact by repeat first | assumption | replace h := h.1
  simp [gridOk,grid] at validGrid
  exact validGrid.2

def opening (p : Plan) (s : Snapshot) :=
  s.revision == 0 && s.round == 0 && s.result == 0 && s.draft &&
    s.locations.all (· == 0) && s.seats.all (fun a => a.life == 0 && a.general.isEmpty) &&
    valid p s false

def onClock (s : Snapshot) (e : Step) := decide (admits.code.eval
    [s.result,s.revision,e.next.revision,s.actor,e.actor,e.stamp] = 1)

def initialVitals (p : Plan) (s : Snapshot) (i : Nat) (f : Fighter) : Health.Vitals :=
  let main := if fourthKey p.key == some f.general && f.general == "msgs-16130-classic" then 4 else if fourthKey p.key == some f.general || (p.key == s12 && f.general == "msgs-3807-classic") || (p.key == chengSeason && f.general == "msgs-3998-classic") then 3 else Roster.base f.general
  let base := if p.partner then (main + Roster.base f.partner) / 2 else main
  let cap := if p.key == "surge" then 10
    else if p.key == "court" then base + (i == s.first).toNat
    else if p.key == "stratagem" || !s.leaders.contains i then base
    else base + max 1 p.hostBonus
  ⟨cap,cap,0⟩

/-- A substitution may occur partway through one decision. The prefix
belongs to the previous occupant up to and including its death. -/
def healthy (p : Plan) (s t : Snapshot) (i : Nat) (a b : Fighter) : Bool :=
  let fresh := initialVitals p t i b
  if s.draft && !t.draft then decide (Health.run fresh b.changes = some b.vitals)
  else if a.general == b.general || s.draft then decide (Health.run a.vitals b.changes = some b.vitals)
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

def stable (p : Plan) (s t : Snapshot) :=
  (s.seats.map Fighter.team) == (t.seats.map Fighter.team) &&
    (s.first == t.first && s.leaders == t.leaders && motion p s t &&
    s.offers == t.offers && t.bonds ≤ s.bonds &&
    (s.seats.map Fighter.lord) == (t.seats.map Fighter.lord) && s.round ≤ t.round &&
    ((s.seats.zip t.seats).zipIdx.all fun ((a,b),i) =>
      (!a.visible || b.visible) && healthy p s t i a b) &&
    (if s.draft then t.draft || (waiting t).length == p.bench * t.seats.length
      else settled s t))

def accepts (p : Plan) (s : Snapshot) (e : Step) :=
  onClock s e && stable p s e.next &&
    Routing.run s.seats.length s.locations e.moves == some e.next.locations &&
    valid p e.next (s.round < e.next.round)

def run (p : Plan) : Snapshot → List Step → Option Snapshot
  | s,[] => some s
  | s,e::es => if accepts p s e then run p e.next es else none

theorem step_sound {p : Plan} {s : Snapshot} {e : Step} (h : accepts p s e = true) :
    s.result = 0 ∧ s.revision + 1 = e.next.revision ∧ s.actor = e.actor ∧ s.revision = e.stamp ∧
    s.seats.map Fighter.team = e.next.seats.map Fighter.team ∧
    Routing.Transfers s.seats.length s.locations e.moves e.next.locations ∧
    valid p e.next (s.round < e.next.round) := by
  simp only [accepts,onClock,Bool.and_eq_true,decide_eq_true_eq,beq_iff_eq] at h
  obtain ⟨⟨⟨clock,teams⟩,moves⟩,ok⟩ := h
  rw [admits_iff] at clock
  simp only [stable,Bool.and_eq_true,beq_iff_eq] at teams
  exact ⟨by omega,by omega,by omega,by omega,teams.1,Routing.run_iff.mp moves,ok⟩

theorem terminal_absorbing {p : Plan} {s : Snapshot} {e : Step} {es : List Step}
    (h : s.result ≠ 0) : run p s (e::es) = none := by
  rw [run]
  split
  · rename_i a; exact False.elim (h (step_sound a).1)
  · rfl

theorem paid_step {p : Plan} {s : Snapshot} {e : Step}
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
theorem reserve_history {p : Plan} {s t : Snapshot} {es : List Step}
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

theorem health_ledger {p : Plan} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general) :
    Health.run a.vitals b.changes = some b.vitals := by
  simp only [accepts,stable,Bool.and_eq_true] at h
  have hb := List.all_eq_true.mp h.1.1.2.2.1.2 _ seat
  simp [healthy,started,same] at hb
  exact hb.2

theorem no_unlogged_change {p : Plan} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general)
    (empty : b.changes = []) : a.vitals = b.vitals := by
  simpa [empty,Health.run] using health_ledger h started seat same

theorem no_revival {p : Plan} {s : Snapshot} {e : Step} {a b : Fighter} {i : Nat}
    (h : accepts p s e) (started : s.draft = false)
    (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (same : a.general = b.general)
    (dead : a.life = 2) : b.changes = [] ∧ b.vitals = a.vitals := by
  exact Health.death_stable (by simp [Fighter.vitals,dead]) (health_ledger h started seat same)

theorem history {p : Plan} {s t : Snapshot} {es : List Step}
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

theorem victory_sound {p : Plan} {s : Snapshot} {b : Bool} {team : Nat}
    (ok : valid p s b) (win : s.result = team+2) :
    eligible p s b = [team] ∧ ∀ i, i ∈ s.winners ↔
      ∃ f, (f,i) ∈ s.seats.zipIdx ∧ f.team = team := by
  simp only [valid,Bool.and_eq_true,beq_iff_eq] at ok
  refine ⟨(exclusive_winner _ _).mp (ok.1.2.symm.trans win), ?_⟩
  rw [ok.2]
  intro i
  simp [winningSeats,List.mem_filterMap,win]

def verify (r : Record) (complete : Bool) : Bool := Id.run do
  let key := if r.mode == s12 || r.mode == chengSeason || (fourthKey r.mode).isSome then "pairs" else r.mode
  let some original := plans.find? (·.key == key) | return false
  let p := {original with key := r.mode}
  if !opening p r.initial then return false
  let some last := run p r.initial r.steps | return false
  return !complete || last.result != 0

end OpenSha.Contest.Replay
