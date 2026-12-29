import OpenSha.AtomicTransfers
import OpenSha.AtomicMaterials
import OpenSha.AtomicPiles
import OpenSha.AtomicSamples
import OpenSha.AtomicWindows
import OpenSha.AtomicStatus
import Lean

open Lean OpenSha.AtomicCommands

run_cmd do
  let env ← getEnv
  for required in #[`OpenSha.AtomicCommands.discard_iff, `OpenSha.AtomicCommands.claim_iff,
      `OpenSha.AtomicCommands.recover_iff, `OpenSha.AtomicCommands.recover_race,
      `OpenSha.AtomicCommands.unique_owner, `OpenSha.AtomicCommands.claim_race,
      `OpenSha.AtomicCommands.discard_spent, `OpenSha.AtomicCommands.dying_can_recover,
      `OpenSha.AtomicCommands.preserves_count, `OpenSha.AtomicCommands.replay_refinement,
      `OpenSha.AtomicCommands.replay_frame, `OpenSha.AtomicTransfers.gift_preflight,
      `OpenSha.AtomicTransfers.gift_all_or_none, `OpenSha.AtomicTransfers.gift_order,
      `OpenSha.AtomicTransfers.gift_refines, `OpenSha.AtomicTransfers.denied_stable,
      `OpenSha.AtomicTransfers.private_opaque, `OpenSha.AtomicTransfers.private_owned,
      `OpenSha.AtomicTransfers.public_deterministic, `OpenSha.AtomicTransfers.take_authority,
      `OpenSha.AtomicTransfers.take_refines,
      `OpenSha.AtomicMaterials.rejected, `OpenSha.AtomicMaterials.unique_charges,
      `OpenSha.AtomicMaterials.cargo_exact, `OpenSha.AtomicMaterials.cargo_followed_rejected,
      `OpenSha.AtomicMaterials.hand_keeps_cargo, `OpenSha.AtomicMaterials.escrow_excluded,
      `OpenSha.AtomicMaterials.exact_processing, `OpenSha.AtomicMaterials.routing,
      `OpenSha.AtomicPiles.split_first, `OpenSha.AtomicPiles.extracted,
      `OpenSha.AtomicPiles.sampled, `OpenSha.AtomicPiles.sample_rng,
      `OpenSha.AtomicPiles.search_piles, `OpenSha.AtomicPiles.search_miss,
      `OpenSha.AtomicPiles.search_owner, `OpenSha.AtomicPiles.expired,
      `OpenSha.AtomicPiles.skip_restored, `OpenSha.AtomicPiles.exposed,
      `OpenSha.AtomicPiles.extracted_route, `OpenSha.AtomicPiles.search_route,
      `OpenSha.AtomicPiles.placed_iff, `OpenSha.AtomicPiles.no_market,
      `OpenSha.AtomicPiles.stale_use, `OpenSha.AtomicPiles.no_repeat,
      `OpenSha.AtomicPiles.placed_piles, `OpenSha.AtomicPiles.placed_route,
      `OpenSha.AtomicSamples.no_candidate, `OpenSha.AtomicSamples.draw_index,
      `OpenSha.AtomicSamples.blind_singleton, `OpenSha.AtomicSamples.expired,
      `OpenSha.AtomicSamples.hand_only, `OpenSha.AtomicSamples.owned_source,
      `OpenSha.AtomicSamples.gain_permitted, `OpenSha.AtomicSamples.discard_payable,
      `OpenSha.AtomicSamples.public_singleton, `OpenSha.AtomicSamples.priority_private,
      `OpenSha.AtomicSamples.no_hidden_id, `OpenSha.AtomicSamples.deferred_exact,
      `OpenSha.AtomicWindows.resume_suffix, `OpenSha.AtomicWindows.resume_progress,
      `OpenSha.AtomicWindows.no_repeat, `OpenSha.AtomicWindows.paid_once,
      `OpenSha.AtomicWindows.accepted_final, `OpenSha.AtomicWindows.ordered,
      `OpenSha.AtomicWindows.open_iff,
      `OpenSha.AtomicWindows.source_death, `OpenSha.AtomicWindows.one_payment,
      `OpenSha.AtomicWindows.final_switch, `OpenSha.AtomicWindows.invasion_ends,
      `OpenSha.AtomicWindows.debt_bounded, `OpenSha.AtomicWindows.query_bounded,
      `OpenSha.AtomicWindows.priority, `OpenSha.AtomicWindows.exhausted,
      `OpenSha.AtomicWindows.recovered, `OpenSha.AtomicStatus.distinct_codes, `OpenSha.AtomicStatus.submit_iff,
      `OpenSha.AtomicStatus.step_refines, `OpenSha.AtomicStatus.release_once,
      `OpenSha.AtomicStatus.expired, `OpenSha.AtomicStatus.paid_source,
      `OpenSha.AtomicStatus.judgment_source, `OpenSha.AtomicStatus.restore_order,
      `OpenSha.AtomicStatus.rejected_no_effect, `OpenSha.AtomicStatus.replay_refines,
      `OpenSha.AtomicStatus.shield_balance] do
    unless ((env.find? required).map (·.isTheorem)).getD false do
      throwError "Missing atomic theorem {required}"
  for (name, info) in env.constants do
    if info.isTheorem && ((`OpenSha.AtomicCommands).isPrefixOf name ||
        (`OpenSha.AtomicWindows).isPrefixOf name ||
        (`OpenSha.AtomicSamples).isPrefixOf name || (`OpenSha.AtomicPiles).isPrefixOf name || (`OpenSha.AtomicMaterials).isPrefixOf name ||
        (`OpenSha.AtomicTransfers).isPrefixOf name || (`OpenSha.AtomicStatus).isPrefixOf name) then
      for ax in ← collectAxioms name do
        unless #[`propext, `Classical.choice, `Quot.sound].contains ax do
          throwError "Untrusted axiom {ax} in {name}"

namespace AtomicChecks

def inspect (b : Board) (r : Request) : String :=
  match authorize b r.op r.seat r.card with
  | .invalid => "invalid"
  | .expired => "expired"
  | .commit _ => "commit"

def verdicts (b : Board) : List Request → List String
  | [] => []
  | r :: rest =>
    inspect b r :: verdicts (OpenSha.AtomicCommands.apply b (authorize b r.op r.seat r.card)) rest

def settle (b : Board) (r : OpenSha.AtomicTransfers.Receipt) : Except String Json := do
  let some after := OpenSha.Routing.run b.life.size b.zones r.moves
    | throw "Invalid transfer routing"
  return Json.mkObj [("verdict", toJson r.verdict), ("moves", toJson r.moves), ("rng", toJson r.rng),
    ("published", toJson r.published), ("zones", toJson after)]

def inventory (s : OpenSha.AtomicPiles.Supply) (r : OpenSha.AtomicPiles.Receipt)
    (expected : Option (Array Nat) := none) : Except String Json := do
  let some after := OpenSha.Routing.run s.board.life.size s.board.zones r.moves
    | throw "Invalid pile routing"
  if let some zones := expected then
    unless after = zones do throw "Unexpected ownership after search"
  unless OpenSha.Piles.run ⟨s.stock.reverse,s.waste.reverse,false⟩ r.moves =
      some ⟨r.stock.reverse,s.waste.reverse,false⟩ do
    throw "Invalid pile order"
  return Json.mkObj [("completed", toJson r.completed), ("committed", toJson r.committed),
    ("selected", toJson r.selected), ("stock", toJson r.stock), ("processing", toJson r.processing),
    ("moves", toJson r.moves), ("rng", toJson r.rng), ("zones", toJson after)]

def check (json : Json) : Except String Json := do
  let domain := (json.getObjValAs? String "domain").toOption
  if domain = some "checkpoint" then
    let c ← json.getObjValAs? OpenSha.AtomicWindows.Checkpoint "checkpoint"
    return Json.mkObj [("host",toJson (OpenSha.AtomicWindows.host c)),("gates",toJson (OpenSha.AtomicWindows.gates c))]
  if domain = some "sample" || domain = some "sampleArea" then
    let s ← json.getObjValAs? OpenSha.AtomicSamples.Scope "scope"
    unless s.board.life.size ≤ 10 ∧ OpenSha.AtomicSamples.Valid s do
      throw "Unbacked sample scope"
    if domain = some "sample" then
      let q ← json.getObjValAs? OpenSha.AtomicSamples.Sample "query"
      return toJson (OpenSha.AtomicSamples.sample s q)
    let area ← json.getObjValAs? OpenSha.AtomicSamples.Area "query"
    return toJson (OpenSha.AtomicSamples.priority s area)
  if domain = some "search" || domain = some "placement" then
    let s ← json.getObjValAs? OpenSha.AtomicPiles.Supply "supply"
    if s.board.life.size > 10 then throw "Too many seats"
    if domain = some "search" then
      let q ← json.getObjValAs? OpenSha.AtomicPiles.Query "query"
      unless s.stock.Nodup ∧ (∀ id ∈ s.stock, s.board.zones[id]? = some 0) do
        throw "Invalid initial stock"
      return ← inventory s (OpenSha.AtomicPiles.search s q) (some (OpenSha.AtomicPiles.after s q))
    let p ← json.getObjValAs? OpenSha.AtomicPiles.Placement "placement"
    return ← inventory s (OpenSha.AtomicPiles.place s p)
  if domain = some "material" then
    let w ← json.getObjValAs? OpenSha.AtomicMaterials.Wallet "wallet"
    let r ← json.getObjValAs? OpenSha.AtomicMaterials.Order "order"
    if w.board.life.size > 10 then throw "Too many seats"
    let paid := decide (OpenSha.AtomicMaterials.Payable w r)
    let moves := OpenSha.AtomicMaterials.moves w r
    let some after := OpenSha.Routing.run w.board.life.size w.board.zones moves
      | throw "Invalid payment route"
    return Json.mkObj [("paid", toJson paid), ("moves", toJson moves),
      ("processing", toJson (moves.filterMap OpenSha.AtomicMaterials.announced)), ("zones", toJson after)]
  if domain = some "status" then
    let scope ← json.getObjValAs? OpenSha.AtomicStatus.Scope "scope"
    let initial ← json.getObjValAs? OpenSha.Status.Flags "initial"
    let steps ← json.getObjValAs? (List OpenSha.AtomicStatus.Request) "steps"
    let trace := OpenSha.AtomicStatus.replay scope initial steps
    unless OpenSha.Status.runGranted scope.receipts scope.active initial trace.edits = some trace.status do
      throw "Invalid status replay"
    return toJson trace
  let b ← json.getObjValAs? Board "board"
  if b.life.size > 10 then throw "Too many seats"
  match domain with
  | some "rescue" =>
    let q ← json.getObjValAs? OpenSha.AtomicWindows.Rescue "rescue"
    return toJson (OpenSha.AtomicWindows.ticket b q)
  | some "duel" =>
    let d ← json.getObjValAs? OpenSha.AtomicWindows.Duel "duel"
    let count ← json.getObjValAs? Nat "count"
    unless 1 ≤ count ∧ count ≤ 4 do throw "Invalid response count"
    let verdict := OpenSha.AtomicWindows.openDuel b d
    let next := if verdict = .active then OpenSha.AtomicWindows.paidDuel d count else none
    return Json.mkObj [("verdict",toJson verdict),("next",toJson next)]
  | some "gift" => return ← settle b (OpenSha.AtomicTransfers.gift b (← json.getObjValAs? Nat "actor")
      (← json.getObjValAs? Nat "target") (← json.getObjValAs? Nat "rng")
      (← json.getObjValAs? (List Nat) "cards"))
  | some "take" => return ← settle b (OpenSha.AtomicTransfers.take b
      (← json.getObjValAs? OpenSha.AtomicTransfers.Pick "pick"))
  | some _ => throw "Unknown transfer family"
  | none => pure ()
  let steps ← json.getObjValAs? (List Request) "steps"
  let (after, moves) := replay b steps
  return Json.mkObj [("verdicts", toJson (verdicts b steps)), ("moves", toJson moves),
    ("zones", toJson after.zones)]

end AtomicChecks

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    match Json.parse line >>= AtomicChecks.check with
    | .error msg => throw (IO.userError msg)
    | .ok result => output.putStrLn result.compress
  return 0
