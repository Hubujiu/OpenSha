import OpenSha.SetReplay

namespace OpenSha.Distribution

-- A resumed queue must name the instruction that issued each receipt,
-- even when no cards remain and its transfer span is empty.
def credit (s : Frame) (x : DrawTask) :=
  x.seat < s.people.length && x.count > 0 && (
    SelectionSet.actions.any (fun a => a.id == x.id && a.effect == "draw" && a.amount == x.count) ||
    SelectionSet.ranks.any (fun a => a.id == x.id && a.draws == x.count) ||
    Offer.book.any (fun a => a.id == x.id && a.timing == "ownerEnd" &&
      a.clauses.any fun row => row.ops.any fun op =>
        op.name == "draw" && op.arg == "each" && op.amount == x.count))

def issue (s : Frame) (c : Command) : List DrawTask := Id.run do
  if c.kind != 0 then return []
  if let some w := s.pilot.offer? then
    if w.stage == "seats" && w.menu[c.choice]? == some 301 then
      let some a := Offer.book.find? (·.id == w.id) | return []
      let some row := a.clauses.head? | return []
      let some d := row.ops.find? (·.name == "draw") | return []
      return (SelectionSet.order s.people.length s.owner w.paid).map fun i => ⟨a.id,i,d.amount⟩
  let some w := s.pilot.group? | return []
  if w.stage != "select" || c.choice+2 != s.count then return []
  let some a := SelectionSet.actions.find? (·.id == w.id) | return []
  let some m := SelectionSet.selecting s a w | return []
  if a.effect != "draw" || !m.ready then return []
  return (SelectionSet.order s.people.length s.owner w.targets).map fun i => ⟨a.id,i,a.amount⟩

def supply (m : Routing.Move) : Int :=
  (if m.dst < 2 then 1 else 0) - (if m.src < 2 then 1 else 0)

def movesOK (t : Frame) (cursor left : Nat) (task : DrawTask) (v : DistributionVisit) : Bool :=
  let prior := (t.transfers.drop cursor).take (v.start-cursor)
  let free := (left : Int) + (prior.map supply).sum
  let moves := (t.transfers.drop v.start).take (v.stop-v.start)
  v.id == task.id && v.seat == task.seat && cursor <= v.start && v.start <= v.stop && v.stop <= t.transfers.length &&
    moves.all (fun m => !m.bottom && (m.src == 1 && m.dst == 0 || m.src == 0 && m.dst == 3+4*task.seat)) &&
    ((moves.filter (·.src == 0)).length : Int) == min (task.count : Int) free

def walk (t : Frame) (left cursor : Nat) (tasks : List DrawTask) (pending : List DrawTask) :
    List DistributionVisit → Bool
  | [] => pending == tasks
  | v :: vs =>
    match tasks with
    | [] => false
    | x :: xs =>
      let span := (t.transfers.drop cursor).take (v.stop-cursor)
      let available := ((left : Int) + (span.map supply).sum).toNat
      movesOK t cursor left x v && walk t available v.stop xs pending vs

theorem draw_visits {t left cursor tasks pending vs} (ok : walk t left cursor tasks pending vs) :
    vs.map DistributionVisit.seat ++ pending.map DrawTask.seat = tasks.map DrawTask.seat := by
  induction vs generalizing left cursor tasks with
  | nil => simp [walk] at ok; simp [ok]
  | cons v vs ih =>
    cases tasks with
    | nil => simp [walk] at ok
    | cons x xs =>
      simp only [walk,Bool.and_eq_true] at ok
      have h := ok.1
      simp only [movesOK,Bool.and_eq_true,beq_iff_eq] at h
      simp [h.1.1.1.1.1.2,ih ok.2]

theorem ordered_suffix {t left cursor tasks pending vs} (ok : walk t left cursor tasks pending vs) :
    pending = tasks.drop vs.length := by
  induction vs generalizing left cursor tasks with
  | nil => simpa [walk] using ok
  | cons v vs ih =>
    cases tasks with
    | nil => simp [walk] at ok
    | cons x xs =>
      simp only [walk,Bool.and_eq_true] at ok
      simpa using ih ok.2

-- A named cancellation can interrupt the rank reward before the first
-- transfer. Exactly one ticket is prepended, and answering either way
-- redeems it via the ordinary recipient and transfer-span checks.
def resumeRank (s : Frame) (c : Command) (opened prior : List DrawTask)
    (held : Option DrawTask) (vs : List DistributionVisit) : Bool := Id.run do
  let some x := prior.head? | return true
  if !s.people[x.seat]?.any (fun p => (SelectionSet.rankFor p.general).any (·.id == x.id)) then return true
  return (s.pilot.reserve?.any fun w => w.stage == "cut" && w.target == x.seat) &&
    c.kind == 0 && c.actor == s.actor && c.choice < 2 && !vs.isEmpty && opened.isEmpty && held.isNone

def check (s t : Frame) (c : Command) :=
  let opened := issue s c
  let held := SelectionSet.heldRankDraw s t c
  let prior := s.pilot.queuedDraws?.getD []
  let tasks := opened ++ held.toList ++ prior
  let pending := t.pilot.queuedDraws?.getD []
  let vs := t.pilot.visits?.getD []
  (held.isNone || (opened.isEmpty && vs.isEmpty)) &&
    resumeRank s c opened prior held vs &&
  (opened.isEmpty || vs.head?.any (fun v => v.start == 0)) &&
    ((pending.isEmpty || t.prompt != 0 && t.turn == s.turn && pending.length <= t.depth) &&
      tasks.all (credit s)) &&
    walk t (s.draw.length+s.discard.length) 0 tasks pending vs

theorem pending_credit {s t c x} (ok : check s t c)
    (mem : x ∈ t.pilot.queuedDraws?.getD []) : credit s x := by
  simp only [check, Bool.and_eq_true] at ok
  rw [ordered_suffix ok.2] at mem
  exact List.all_eq_true.mp ok.1.2.2 x (List.mem_of_mem_drop mem)

theorem held_rank_exact {s t c task} (ok : check s t c)
    (held : SelectionSet.heldRankDraw s t c = some task) :
    t.pilot.queuedDraws?.getD [] = task :: s.pilot.queuedDraws?.getD [] := by
  simp [check,held] at ok
  have empty := ok.1.1.1.1
  have span := ok.2
  simpa [empty.1,empty.2,walk] using span

end OpenSha.Distribution
