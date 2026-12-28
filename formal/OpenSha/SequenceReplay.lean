import OpenSha.ReactionReplay
import OpenSha.SequenceBook

namespace OpenSha.Sequence

def info (s : Frame) := s.series?.getD ⟨[],[],none,none,none,none⟩
def menu (s : Frame) := (info s).menu?
def live (s : Frame) := s.people.zipIdx.filterMap fun (p,i) => if p.life == 0 then some i else none
def hand (i : Nat) := 3 + 4*i

def eligible (s : Frame) (p : Person) :=
  (p.hand ++ p.equipment).filter fun id => Reaction.canDiscard s s.actor (some id)

def ledger (xs : List SeriesLedger) (id owner : Nat) :=
  (xs.find? (fun x => x.id == id && x.owner == owner)).getD ⟨id,owner,0,0,0,0,0,[]⟩

def update (xs : List SeriesLedger) (r : SeriesLedger) :=
  r :: xs.filter (fun x => x.id != r.id || x.owner != r.owner)

def validDebt (s : Frame) : Bool := Id.run do
  let some d := (info s).due? | return !((menu s).any (·.stage == "pay"))
  let some a := lookup d.id | return false
  let some owner := s.people[d.owner]? | return false
  let r := ledger (info s).ledger d.id d.owner
  if a.kind != "intervention" || owner.general != a.version || r.round != s.round ||
      d.depth == 0 || d.turn != s.turn || d.helper == d.owner || d.helper == d.patient ||
      s.people[d.helper]?.isNone || s.people[d.patient]?.isNone then return false
  let some w := menu s | return s.depth > d.depth
  return w.stage == "pay" && d == ⟨w.id,w.owner,w.helper,w.patient,s.turn,s.depth⟩

def valid (s : Frame) : Bool := Id.run do
  if !validDebt s then return false
  let some w := menu s | return s.pilot.declaration.isNone
  let some a := lookup w.id | return false
  let some p := s.people[w.owner]? | return false
  if a.version != p.general || p.life == 2 || s.prompt != 2 || w.choices.isEmpty then return false
  let r := ledger (info s).ledger w.id w.owner
  if a.kind == "repeat" then
    let some d := s.pilot.declaration | return false
    return w.stage == "commit" && r.turn == s.turn && r.position == d.position && r.names == d.prior &&
      declaration a p.hand d.cards d.prior d.position d.name && Intent.has s w.owner p a.key &&
      s.phase == 5 && s.actor == w.owner && s.owner == w.owner && p.life == 0 &&
      w.patient == 0 && w.event == 0 && w.helper == 0 && w.selected.isEmpty &&
      s.count == w.choices.length+1 && w.choices == d.cards && w.targets.length == w.choices.length &&
      w.targets.all (fun row => decide row.Nodup && row.all (live s).contains) &&
      decide (w.choices.zip w.targets).Nodup
  if s.pilot.declaration.isSome || s.count != w.choices.length || !w.targets.isEmpty ||
    !decide w.choices.Nodup || !(s.people[w.patient]?).any (·.life == 1) then return false
  if w.stage == "choose" then
    let choices := helpers (live s) w.owner w.patient
    return s.actor == w.owner && Intent.has s w.owner p a.key && w.event > 0 &&
      available s.round w.event r.round r.denied && w.helper == 0 && w.selected.isEmpty &&
      !choices.isEmpty && w.choices == choices.map Nat.succ ++ [0]
  let some payer := s.people[w.helper]? | return false
  let pool := eligible s payer
  return w.stage == "pay" && w.event == 0 && s.actor == w.helper && w.helper != w.patient &&
    w.owner != w.helper && payer.life == 0 && r.round == s.round &&
    w.selected.length < price a pool.length && decide w.selected.Nodup && w.selected.all pool.contains &&
    w.choices == pool.filter (fun id => !w.selected.contains id)

def advance (s : Frame) (c : Command) : List SeriesLedger := Id.run do
  let rows := (info s).ledger
  let some w := menu s | return rows
  let r := ledger rows w.id w.owner
  if w.stage == "choose" then
    return update rows (if w.choices[c.choice]? == some 0 then {r with denied := w.event}
      else {r with round := s.round})
  if w.stage == "commit" && c.choice < w.choices.length then
    return update rows {r with position := r.position+1}
  return rows

def record (s t : Frame) (xs : List SeriesLedger) (v : SeriesPlay) : Option (List SeriesLedger) := do
  let p ← t.people[v.owner]?
  let a ← repeated p.general
  let prior := ledger xs a.id v.owner
  guard (s.turn ≤ v.turn && v.turn ≤ t.turn && prior.turn ≤ v.turn && prior.seq < v.seq)
  guard (t.transfers.any fun m => m.id == v.card && m.dst == 2)
  let old := prior.turn == v.turn
  let names := if old then prior.names else []
  let added := remember a names v.name (Intent.family v.name)
  guard (added != names)
  return update xs {prior with turn := v.turn, seq := v.seq, names := added, position := if old then prior.position else 0}

def requiredPlay (s t : Frame) (c : Command) : Bool := Id.run do
  if s.phase != 3 || s.owner != c.actor || c.kind != 2 then return true
  let some p := s.people[s.actor]? | return false
  let some a := repeated p.general | return true
  let r := ledger (info s).ledger a.id s.actor
  let name := Intent.effective c
  if !Intent.has s s.actor p a.key || !a.families.contains (Intent.family name) ||
      (r.turn == s.turn && r.names.length ≥ a.cues.length) then return true
  return (info t).played.any fun u => u.owner == c.actor && u.turn == s.turn &&
    u.name == name && some u.card == c.costs.head?

def history (s t : Frame) (c : Command) : Bool :=
  ((info t).played.foldlM (record s t) (advance s c)).any fun rows =>
    rows.mergeSort (fun x y => x.id < y.id || (x.id == y.id && x.owner ≤ y.owner)) == (info t).ledger &&
    requiredPlay s t c

def mayRescue (s : Frame) (w : SeriesMenu) (cards : List Nat) (name : String) : Bool := Id.run do
  let some player := s.people[w.helper]? | return false
  let some active := s.people[s.owner]? | return false
  if active.life != 2 && Intent.has s s.owner active "完杀" && w.helper != s.owner && w.helper != w.patient then
    return false
  let payer := {player with hand := player.hand.filter (!cards.contains ·),
                             equipment := player.equipment.filter (!cards.contains ·)}
  let after := {s with people := s.people.set w.helper payer, discard := s.discard ++ cards}
  return Intent.gate after "@canRespond" name && Intent.gate after "@canSave" name

def clear (t : Frame) := (info t).due?.isNone && (info t).empty?.isNone

/-- The post-gain window can suspend the price. The debt must still exist at
the saved depth. Zero payable cards require a separate, non-healing receipt. -/
def continuation (s t : Frame) (a : Program) (d : SeriesDebt) (grant : Bool) : Bool := Id.run do
  let n := if grant then min a.draw (s.draw.length + s.discard.length) else 0
  let drawn := (t.transfers.filter (fun x => x.src != 1 || x.dst != 0)).take n
  if drawn.length != n || drawn.any (fun x => x.src != 0 || x.dst != hand d.helper || x.bottom) then return false
  if let some next := (info t).due? then
    return (info t).empty?.isNone && d == next && !((menu t).any fun w => !w.selected.isEmpty)
  let some z := (info t).empty? |
    return t.result != 0 || d.turn != t.turn || (t.people[d.helper]?).any (·.life != 0)
  let some p := s.people[d.helper]? | return false
  let payer := {p with hand := p.hand ++ drawn.map Routing.Move.id}
  let after := {s with actor := d.helper, people := s.people.set d.helper payer, draw := (s.draw ++ s.discard).drop n, discard := []}
  return z.id == d.id && z.owner == d.owner && z.helper == d.helper && z.patient == d.patient &&
    some z.branch == a.cues[1]? && z.seq > ((info t).notice?.map SeriesReceipt.seq).getD 0 &&
    z.cards.isEmpty && z.targets.isEmpty && z.face.isEmpty && (eligible after payer).isEmpty

def paid (s t : Frame) (w : SeriesMenu) (a : Program) (last : Nat) : Bool := Id.run do
  let some p := s.people[w.helper]? | return false
  let cards := w.selected ++ [last]
  if cards.length < price a (eligible s p).length then
    return (info s).due?.isSome && (info s).due? == (info t).due? && (info t).empty?.isNone &&
      (info t).notice?.isNone && (menu t).any (fun n => n.stage == "pay" && n.id == w.id &&
      n.owner == w.owner && n.helper == w.helper && n.patient == w.patient && n.selected == cards) &&
      t.transfers.isEmpty && t.turn == s.turn && t.phase == s.phase && t.depth == s.depth &&
      t.people.all (fun q => q.changes.isEmpty && q.edits.isEmpty)
  let some r := (info t).notice? | return false
  let route := cards.map fun id => Routing.Move.mk id
    (if p.hand.contains id then hand w.helper else hand w.helper+1) 1 false
  let moves := t.transfers.filter (fun x => x.src != hand w.helper+3)
  let suits := cards.map fun id => (Intent.suit s id).toNat
  let save := complete a.price suits && mayRescue s w cards a.face
  return clear t && r.helper == w.helper && r.patient == w.patient && r.cards == cards &&
    moves.take route.length == route && some r.branch == a.cues[if save then 2 else 1]? &&
    r.face == (if save then a.face else "") && r.targets == (if save then [w.patient] else [])

def resolved (s t : Frame) (c : Command) : Bool := Id.run do
  let out := (info t).notice?
  let stage := (menu t).map SeriesMenu.stage
  let some w := menu s |
    if let some d := (info s).due? then
      return out.isNone && (lookup d.id).any fun a =>
        a.kind == "intervention" && continuation s t a d false
    else return clear t && out.isNone && stage != some "pay"
  let some a := lookup w.id | return false
  if c.kind != 0 || s.actor != c.actor || c.choice ≥ s.count ||
      out.any (fun r => r.id != w.id || r.owner != w.owner || r.seq == 0) then return false
  if a.kind == "repeat" then
    if !clear t then return false
    let some card := w.choices[c.choice]? | return out.isNone && stage != some "commit"
    let some d := s.pilot.declaration | return false
    let some r := out | return false
    return a.cues[d.position]? == some r.branch && r.face == d.name && r.helper == 0 && r.patient == 0 &&
      r.cards == [card] && w.targets[c.choice]? == some r.targets &&
      t.transfers.contains ⟨card,hand s.actor,2,false⟩
  let some code := w.choices[c.choice]? | return false
  if w.stage == "choose" then
    if code == 0 then return clear t && out.isNone && stage != some "pay"
    let some r := out | return false
    return some r.branch == a.cues[0]? && r.patient == w.patient && r.helper+1 == code &&
      r.seq > w.event && r.cards.isEmpty && r.face.isEmpty && r.targets.isEmpty &&
      continuation s t a ⟨w.id,w.owner,r.helper,w.patient,s.turn,s.depth⟩ true
  return paid s t w a code

def step (s : Frame) (e : Entry) :=
  valid s && valid e.next && resolved s e.next e.action && history s e.next e.action

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e && walk e.next es

def check (s : Frame) (es : List Entry) :=
  s.series?.isNone && s.pilot.declaration.isNone && walk s es

theorem first_step {s : Frame} {e : Entry} {es : List Entry} (h : walk s (e::es)) :
    step s e ∧ walk e.next es := by simpa [walk] using h

theorem history_follows {s : Frame} {e : Entry} (h : step s e) :
    history s e.next e.action := (Bool.and_eq_true _ _ |>.mp h).2

end OpenSha.Sequence
