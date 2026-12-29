import OpenSha.FieldReplay
import OpenSha.Impact

namespace OpenSha.Reaction

def branch (s : Frame) (w : ReactionWindow) : Option Branch := do
  let p ← s.people[s.actor]?
  let a ← byId w.id
  guard (a.version == p.general)
  if a.point == "freshSuit" then
    let k ← s.pilot.suitTrack?
    guard (k.turn == s.turn && k.actor == s.actor && k.program == w.id && s.actor == s.owner &&
      s.phase == 3 && k.suits.length == w.index && k.pending.getLast? == some w.ref)
    a.branches.find? (·.index == w.index)
  else
    guard (a.point == "injuredPoint" && w.ref < 162 && w.index == (!Intent.red s w.ref).toNat)
    color a (!Intent.red s w.ref)

def canDiscard (s : Frame) (j : Nat) (id : Option Nat) :=
  if s.book.any (·.point == "@canDiscard") then
    let name := (id.map Deck.face).getD ""
    let e := Ruleset.Signal.mk "@canDiscard" s.actor (some j) name (Intent.family name) 1 none
    decide (Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
      s.rulesView e ⟨0,1⟩ 1 = 1)
  else true

def rows (s : Frame) (op : String) : List (List Nat) :=
  s.people.zipIdx.flatMap fun (t,j) =>
    if t.life != 0 then []
    else if op != "discard" then
      if op != "damage" || j != s.actor then [[j+1]] else []
    else
      let hand := if j == s.actor then t.hand.filter (!s.handRestriction ·) else t.hand
      let candidates := options (s.actor == j) hand (t.equipment ++ t.delays)
      (candidates.filter (canDiscard s j)).map fun id => [j+1,(id.map (·+1)).getD 0]

def expected (s : Frame) (w : ReactionWindow) : Option (List (List Nat)) := do
  let p ← s.people[s.actor]?
  let a ← byId w.id
  guard (s.prompt == 2 && p.life == 0 && !s.pilot.silenced.contains s.actor &&
    p.general == a.version && (w.stage == "cancel" || w.seats.isEmpty))
  match w.stage with
  | "bind" =>
    guard (a.point == "opening" && w.index == 0 && w.ref == 0 && s.turn == 1 && s.phase == 0 &&
      !(s.pilot.relations?.getD []).any (·.actor == s.actor))
    return s.people.zipIdx.filterMap fun (t,i) =>
      if legitimate s.actor i (t.life == 0) then some [i+1] else none
  | "cancel" =>
    guard (a.point == "targeted" && w.ref < s.people.length && w.index < 162 &&
      original w.seats s.actor a.minimum && w.seats.all (· < s.people.length))
    return [[1],[]]
  | "judge" =>
    let spent := s.flags.count (a.key ++ "/" ++ toString w.index)
    guard (a.point == "injuredPoint" && w.index > 0 && canResolve w.ref spent false)
    return [[1],[]]
  | "impose" =>
    guard (a.point == "injured" && w.index > 0 && w.ref > 0 && s.people[w.ref-1]?.any (·.life == 0) &&
      !s.flags.contains (a.key ++ "/event/" ++ toString w.index))
    return [[1],[2],[3],[]]
  | "resolve" =>
    let b ← branch s w
    let menu := rows s b.op
    guard (!menu.isEmpty)
    return if a.point == "freshSuit" then menu ++ [[]] else menu
  | _ => none

def valid (s : Frame) (w : ReactionWindow) :=
  w.menu.length == s.count && expected s w == some w.menu

theorem ordered_menu {s w} (ok : valid s w) :
    w.menu.length = s.count ∧ expected s w = some w.menu := by simpa [valid] using ok

def removed (s t : Frame) (i code : Nat) : Bool := Id.run do
  let some p := s.people[i]? | return false
  let card := code - 1
  let cargo := if code != 0 && p.equipment.contains card && Deck.gear card == "treasure" then
    p.storage.map fun id => Routing.Move.mk id (6+4*i) 1 false else []
  let some m := t.transfers[cargo.length]? | return false
  if m.dst != 1 || m.bottom || t.transfers.take cargo.length != cargo then return false
  if code == 0 then return p.hand.contains m.id && m.src == 3+4*i
  let src := if p.hand.contains card then 3 else if p.equipment.contains card then 4 else 5
  return m.id == card && m.src == src + 4*i

-- During rescue the outer use is still pending. A counter resolves inside
-- its chain before the interrupted card. Ordinary replies add no use.
def useStep (s : Frame) (c : Command) :=
  s.actor == s.owner && s.phase == 3 && !s.pilot.silenced.contains s.actor &&
    Kernel.committedUse s c
theorem no_duel_use {s : Frame} {c : Command} (reply : c.kind = 6) (duel : s.demand = 2) (out : s.borrowUse = false) :
    useStep s c = false := by simp [useStep,Kernel.committedUse,Kernel.directUse,reply,duel,out]

theorem selected_use {s : Frame} {c : Command} (choice : c.kind = 0) (selected : c.choice ∈ s.followUps)
    (own : s.actor = s.owner) (play : s.phase = 3) (live : s.actor ∉ s.pilot.silenced) :
    useStep s c = true := by
  simp [useStep, Kernel.committedUse, own, play, choice, List.contains_iff_mem, selected, own ▸ live]

def recorded (s t : Frame) (c : Command) : Option SuitTrack := Id.run do
  let old := s.pilot.suitTrack?
  if !useStep s c then return old
  let some p := s.people[s.actor]? | return old
  let some a := atPoint p.general "freshSuit" | return old
  let prev := old.filter fun k => k.turn == s.turn
  let last := (prev.map (·.last+1)).getD 0
  let suits := (prev.map SuitTrack.suits).getD []
  let pending := (prev.map SuitTrack.pending).getD []
  let some costs := Kernel.committedCosts s t c | return old
  let size := costs.length
  let ink := (Intent.suit s (costs.headD 162)).toNat
  let new := size == 1 && !suits.contains ink
  return some ⟨s.actor,a.id,s.turn,last,if new then suits ++ [ink] else suits,
    if new then pending ++ [last] else pending⟩

/-- Each material settles above its post-use offer. A still-processing
    cost that never left the zone rules out early release of its parent. -/
def settling (s t : Frame) (c : Command) : Bool :=
  useStep s c && (s.people[s.actor]?.bind fun p => atPoint p.general "freshSuit").isSome &&
    (Kernel.committedCosts s t c).any fun costs => costs.any fun id =>
      t.resolving.contains id && !t.transfers.any fun m => m.id == id && m.src == 2

def holdsOffers (s t : Frame) (c : Command) : Bool :=
  if settling s t c then
    match recorded s t c, t.pilot.suitTrack? with
    | some k, some v => k.pending == v.pending &&
       !(t.pilot.reaction?.any fun w => w.stage == "resolve" && w.id == v.program)
    | _, _ => false
  else true

def progress (s t : Frame) (c : Command) : Bool := Id.run do
  let some k := recorded s t c | return t.pilot.suitTrack?.isNone
  let some v := t.pilot.suitTrack? | return false
  if {k with pending := v.pending} != v then return false
  let mut rest := k.pending
  if let some w := s.pilot.reaction? then
    if w.stage == "resolve" && w.id == k.program then
      let some xs := pop rest w.ref | return false
      rest := xs
  if rest.take v.pending.length != v.pending then return false
  if let some w := t.pilot.reaction? then
    if w.stage == "resolve" && w.id == k.program then return v.pending == rest && rest.getLast? == some w.ref
  return v.pending.isEmpty || t.result != 0 || t.turn == v.turn && t.phase == 3 && t.prompt != 3

def history (s t : Frame) (c : Command) := holdsOffers s t c && progress s t c

theorem settling_preserves {s t : Frame} {c : Command} {k v : SuitTrack}
    (ok : history s t c) (busy : settling s t c)
    (before : recorded s t c = some k) (after : t.pilot.suitTrack? = some v) :
    k.pending = v.pending ∧ ¬(t.pilot.reaction?.any fun w =>
      w.stage == "resolve" && w.id == v.program) := by
  have kept := (Bool.and_eq_true_iff.mp ok).1
  simpa [holdsOffers, busy, before, after] using kept

def settle (s t : Frame) (w : ReactionWindow) (a : Plan) (choice : List Nat) : Bool := Id.run do
  if w.stage == "judge" then
    let key := a.key ++ "/" ++ toString w.index
    return t.turn != s.turn || t.flags.count key == s.flags.count key + 1
  let n :: rest := choice | return true
  if w.stage == "cancel" then return Field.drawn s t s.actor a.reward 0
  if w.stage != "resolve" then return true
  let some b := branch s w | return false
  let i := n-1
  let some p := t.people[i]? | return false
  match b.op with
  | "damage" => return p.changes.any (fun x => x.kind == 0 && x.amount == b.amount) ||
      t.intervened (some s.actor) i b.amount
  | "discard" => return removed s t i (rest.headD 0)
  | "draw" =>
    let linked := (s.pilot.relations?.getD []).any fun r => r.actor == s.actor && r.target == i
    return Field.drawn s t i (reward b linked).2 0
  | _ => return false

def cue (s : Frame) (w : ReactionWindow) (a : Plan) (choice : List Nat) : Option String := do
  let n :: _ := choice | none
  let name ← if w.stage == "impose" then ["basic","trick","equipment"][n-1]?
    else if w.stage != "resolve" then some a.activation
    else do
      let b ← branch s w
      let linked := (s.pilot.relations?.getD []).any fun r => r.actor == s.actor && r.target + 1 == n
      pure (reward b linked).1
  return toString s.actor ++ "/" ++ a.key ++ "/" ++ name

theorem decline_quiet (s w a) : cue s w a [] = none := by simp [cue]

def step (s t : Frame) (c : Command) : Bool := Id.run do
  if !history s t c || !t.pilot.reaction?.all (valid t) then return false
  if s.pilot.reaction?.isNone && t.pilot.reactionCue?.isSome then return false
  let mut links := s.pilot.relations?.getD []
  let mut flags := s.flags.filter restrictionFlag
  if let some w := s.pilot.reaction? then
    if !valid s w || c.kind != 0 || c.actor != s.actor then return false
    let some a := byId w.id | return false
    let some choice := w.menu[c.choice]? | return false
    if w.stage == "bind" then links := links ++ [⟨w.id,s.actor,choice.headD 0 - 1⟩]
    if w.stage == "impose" then
      flags := flags ++ [a.key ++ "/event/" ++ toString w.index]
      if let some n := choice.head? then
        let flag := familyFlag a s.turn (w.ref-1) (n-1)
        if !flags.contains flag then flags := flags ++ [flag]
    if cue s w a choice != t.pilot.reactionCue? || !settle s t w a choice then return false
  return links == t.pilot.relations?.getD [] &&
    (if s.turn == t.turn then flags else []) == t.flags.filter restrictionFlag

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

end OpenSha.Reaction
