import OpenSha.FieldReplay

namespace OpenSha.Progress

def valid (s : Frame) : Bool := Id.run do
  let some w := s.pilot.reward? | return s.people.all (!·.aiding)
  let some p := s.people[w.owner]? | return false
  let some a := atPoint p.general "healed" | return false
  let some b := growth p.general | return false
  if p.aiding != (w.stage == "aid") || s.people.zipIdx.any (fun (q,j) => q.aiding && j != w.owner) then return false
  if w.stage == "" then return w.menu.isEmpty
  if s.prompt != 2 || s.actor != w.owner || w.menu.length != s.count || p.life != 0 then return false
  if w.stage == "aid" then
    return !p.returned && s.phase == 3 && w.menu == [1,2,0] && Intent.has s w.owner p a.key
  return w.stage == "loss" && p.returned && w.pending > 0 && w.menu == [3,0] && Intent.has s w.owner p b.grant

def cue (t : Frame) := (t.pilot.reward?.map (·.cue)).getD ""
def selected (s t : Frame) (c : Command) : Bool := Id.run do
  let some w := s.pilot.reward? | return cue t == ""
  if w.stage == "" then return cue t == ""
  if c.kind != 0 || c.actor != w.owner then return false
  let some choice := w.menu[c.choice]? | return false
  if choice == 0 then return cue t == ""
  let some p := s.people[w.owner]? | return false
  if choice == 3 then
    let some a := growth p.general | return false
    return cue t == a.grant ++ "/derived" && Field.drawn s t w.owner a.amount 0
  let some a := atPoint p.general "healed" | return false
  return cue t == a.key ++ "/printed" && (if choice == 1 then Field.drawn s t s.owner a.amount 0
    else Field.drawn s t w.owner a.alternate 0)

def pending (s : Frame) := (s.pilot.reward?.map (·.pending)).getD 0
def exits (s : Frame) := (s.pilot.reward?.map (·.exits)).getD []
def consume (s : Frame) := (s.pilot.reward?.any fun w => w.stage == "loss").toNat

def transferred (s t : Frame) : Bool := Id.run do
  let some (q,i) := t.people.zipIdx.find? (fun (p,_) => (growth p.general).isSome) |
    return s.pilot.reward?.isNone && t.pilot.reward?.isNone
  if !s.pilot.reward?.all (·.owner == i) || !t.pilot.reward?.all (·.owner == i) then return false
  let some p := s.people[i]? | return false
  let start := t.pilot.reward?.bind (·.start?)
  if (!p.returned && q.returned) != start.isSome || start.getD 0 > t.transfers.length then return false
  let losses := t.transfers.zipIdx.filterMap fun (m,j) =>
    if q.returned && j >= start.getD 0 && exit m.src m.dst (4+4*i) then some j else none
  if q.life == 0 && !s.pilot.silenced.contains i && !t.pilot.silenced.contains i then
    return exits t == losses
  return decide ((exits t).Sublist losses)

def step (s t : Frame) (c : Command) :=
  valid s && valid t && selected s t c && transferred s t &&
  pending t + consume s == pending s + (exits t).length

theorem ledger_exact {s t c} (ok : step s t c) :
    pending t + consume s = pending s + (exits t).length :=
  beq_iff_eq.mp ((Bool.and_eq_true _ _).mp ok).2

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

end OpenSha.Progress
