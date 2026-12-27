import OpenSha.ContestReplay
import OpenSha.Atlas
import OpenSha.Fleet
import OpenSha.Pilot
import OpenSha.Rong

namespace OpenSha.RankedSkills

-- Seat identities are absent in pairs. Marker 4 cannot grant a lord skill.
-- The contest trace supplies the team result, while the skill projection
-- also contains the hidden cards and continuation fields.
structure Record where
  game : Contest.Replay.Record
  initial : Frame
  moves : List Entry
  deriving Lean.FromJson

def same (s : Frame) (c : Contest.Replay.Snapshot) : Bool :=
  s.revision == c.revision && s.first == c.first && s.actor == c.actor &&
  s.round == c.round && s.result == c.result && (s.prompt == 1) == c.draft &&
  s.people.length == c.seats.length && s.cards.length == 162 && Inventory.board s == c.locations &&
  (s.people.zip c.seats).all fun (a,b) =>
    a.role == 4 && a.general == b.general && a.vitals == b.vitals

def aligned (s : Frame) : List Entry → List Contest.Replay.Step → Bool
  | [], [] => true
  | e :: es, t :: ts =>
    e.action.actor == t.actor && e.action.stamp == t.stamp &&
    (if s.prompt == 1 then t.pick == some e.action.choice else t.pick.isNone) &&
    Kernel.authorizes s e.action && e.next.transfers == t.moves &&
    same e.next t.next && aligned e.next es ts
  | _, _ => false

def verify (r : Record) (complete : Bool) :=
  let s := r.initial
  let es := r.moves
  r.game.ranked.isSome && Contest.Replay.verify r.game complete &&
    same s r.game.initial && aligned s es r.game.steps &&
    Fleet.check s none es && Atlas.check s es && Rong.walk s .idle es &&
    s.pilot == {} && PilotReplay.check s es

theorem contest_verified (r : Record) (h : verify r true) :
    Contest.Replay.verify r.game true ∧ aligned r.initial r.moves r.game.steps := by
  simp only [verify,Bool.and_eq_true] at h
  exact ⟨h.1.1.1.1.1.1.1.2,h.1.1.1.1.1.2⟩

end OpenSha.RankedSkills
