import OpenSha.Mission
import OpenSha.Ruleset.Replay

/-!
One JSON request per game. The mission model consumes only the plan and
the scheduled predicate hits. The public rule interpreter and mark ledger
consume the actual pack and observation stream independently of that model.
-/
open Lean OpenSha OpenSha.Ruleset

namespace MissionChecks

structure Input where
  owner : Nat
  window : Mission.Window
  deriving FromJson

structure Segment where
  before : List Key
  after : List Key
  journal : List Observation
  deriving FromJson

structure Run where
  plan : Mission.Plan
  windows : List (List Input)
  pack : Pack
  seats : Nat
  cards : Nat
  segments : List Segment
  deriving FromJson

structure Boundary where
  paused : Bool
  closed : Bool
  awaiting : Option Key
  view : Option View
  deriving ToJson

-- Each event has one independent input per owner in turn order. All owners
-- use the opening marks. Later events see the marks from this prediction.
def forecast (p : Mission.Plan) (held : List Key) : List (List Input) → List (List Key)
  | [] => []
  | event :: rest =>
    let writes := event.flatMap (fun i =>
      Mission.writes (Mission.decideWindow p i.owner held i.window) i.owner)
    writes :: forecast p (writes.reverse ++ held) rest

-- Retain the real interpreter cursor across decisions and supply the
-- remaining tape for effects whose return occurs in a later segment.
def inspect (r : Run) (s : Replay.State) :
    List Segment → List Observation → Option (List Boundary)
  | [], _ => some []
  | seg :: tail, future => do
    let t ← Replay.walk r.pack.rules r.seats r.cards s seg.journal future
    let cut : Boundary := ⟨t.paused, t.closed, t.awaiting.map Prod.fst, t.awaiting.map Prod.snd⟩
    return cut :: (← inspect r t tail (future.drop seg.journal.length))

def report (r : Run) : Except String Json := do
  let some last := r.segments.getLast? | throw "missing runtime segments"
  let stream := r.segments.flatMap Segment.journal
  let ledger := MarkLedger.check r.pack.rules r.seats
  let bundle : Replay.Bundle := ⟨r.pack, r.seats, r.cards, stream⟩
  return Json.mkObj [
    ("writes", toJson (forecast r.plan [] r.windows)),
    ("checks", toJson (r.segments.map fun c => ledger c.before c.after c.journal)),
    ("whole", toJson (ledger [] last.after stream)),
    ("replay", toJson (Replay.check bundle)),
    ("cuts", toJson (inspect r {} r.segments stream))]

end MissionChecks

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let r ← IO.ofExcept (Json.parse line >>= fromJson? >>= MissionChecks.report)
    output.putStrLn r.compress
  return 0
