import OpenSha
import Lean

open Lean

-- Check the transitive dependencies, including implicit generated lemmas.
-- There is no exception here for admitted proofs or external evaluation.
run_cmd do
  let env ← getEnv
  let mut checked := 0
  for (name, info) in env.constants do
    if (`OpenSha).isPrefixOf name && info.isTheorem then
      let deps ← collectAxioms name
      for ax in deps do
        unless #[`propext, `Classical.choice, `Quot.sound].contains ax do
          throwError "untrusted axiom {ax} in {name}"
      checked := checked + 1
  if checked = 0 then throwError "no theorems imported"
  logInfo m!"Audited {checked} theorem declarations (including generated lemmas)."

#print axioms OpenSha.Kernel.prefix_safe
#print axioms OpenSha.Kernel.validated_match
#print axioms OpenSha.Kernel.history_progress
#print axioms OpenSha.Kernel.openings_exist
#print axioms OpenSha.Kernel.no_revival
#print axioms OpenSha.Health.run_preserves
#print axioms OpenSha.Kernel.all_proposals_safe
#print axioms OpenSha.Kernel.cards_after_replay
#print axioms OpenSha.wire_correct
#print axioms OpenSha.Kernel.turn_budget
#print axioms OpenSha.Usage.one_turn
#print axioms OpenSha.Person.equipment_only
#print axioms OpenSha.Person.storage_backed
#print axioms OpenSha.Selection.completed
#print axioms OpenSha.Selection.chosen
#print axioms OpenSha.Kernel.generals_fixed
#print axioms OpenSha.Kernel.can_only_save_self_with_wine
#print axioms OpenSha.Kernel.no_proactive_reply
#print axioms OpenSha.Kernel.legal_slash
#print axioms OpenSha.Kernel.slash_in_range
#print axioms OpenSha.Kernel.paid_slash
#print axioms OpenSha.Routing.no_double_spend
#print axioms OpenSha.Kernel.no_teleport
#print axioms OpenSha.Kernel.charged_cards_move
#print axioms OpenSha.Schedule.insert_lifo
#print axioms OpenSha.Schedule.forward
#print axioms OpenSha.Kernel.no_phase_holes
#print axioms OpenSha.Kernel.death_cannot_be_undone
#print axioms OpenSha.Kernel.game_safety
#print axioms OpenSha.Kernel.verified
#print axioms OpenSha.Frame.responding_to_inner
#print axioms OpenSha.Windows.priority_once
#print axioms OpenSha.Status.no_second_release
#print axioms OpenSha.Status.shield_nonincreasing
#print axioms OpenSha.Kernel.status_stable
#print axioms OpenSha.Piles.every_draw
#print axioms OpenSha.Piles.recycle_only_when_empty
#print axioms OpenSha.Kernel.safe_run
#print axioms OpenSha.Kernel.stream_safety
#print axioms OpenSha.Kernel.end_play_bound
#print axioms OpenSha.Kernel.closing_decreases
#print axioms OpenSha.Kernel.slash_blocks_keji
#print axioms OpenSha.Kernel.no_events_after_win
#print axioms OpenSha.Kernel.decisive_death
#print axioms OpenSha.Kernel.decisive_cleanup
#print axioms OpenSha.Kernel.uncredited_no_reward
#print axioms OpenSha.Kernel.reward_for_rebel
#print axioms OpenSha.Kernel.penalty_for_loyalist
#print axioms OpenSha.Kernel.penalty_spares_delays

-- Quantified extension contracts, independent of the example content.
#print axioms OpenSha.Ruleset.execution_order
#print axioms OpenSha.Ruleset.higher_source_wins
#print axioms OpenSha.Ruleset.queue_exact
#print axioms OpenSha.Ruleset.queue_unique
#print axioms OpenSha.Ruleset.no_reentry
#print axioms OpenSha.Ruleset.program_canonical
#print axioms OpenSha.Ruleset.modifier_pure
#print axioms OpenSha.Ruleset.Modifiers.query_canonical
#print axioms OpenSha.Ruleset.Modifiers.stronger_limits_survive
#print axioms OpenSha.Ruleset.Modifiers.fixed_cannot_change
#print axioms OpenSha.Ruleset.Modifiers.cannot_override_prohibition
#print axioms OpenSha.Ruleset.Process.runs_bind
#print axioms OpenSha.Ruleset.Process.deterministic
#print axioms OpenSha.Ruleset.Process.completion
#print axioms OpenSha.Ruleset.Cursor.only_owner
#print axioms OpenSha.Ruleset.Cursor.blocked
#print axioms OpenSha.Ruleset.Cursor.one_step
#print axioms OpenSha.Ruleset.extension_safe
#print axioms OpenSha.Ruleset.protected_execution
#print axioms OpenSha.Ruleset.well_bracketed
#print axioms OpenSha.Ruleset.executable_authority
#print axioms OpenSha.Ruleset.cannot_forge_mark
#print axioms OpenSha.Ruleset.Arena.take_origin
#print axioms OpenSha.Ruleset.Arena.exact_draw
#print axioms OpenSha.Ruleset.Arena.one_location
#print axioms OpenSha.Ruleset.Arena.sandbox_safe
#print axioms OpenSha.Ruleset.Arena.sandbox_canonical
#print axioms OpenSha.Ruleset.inspect_safe
#print axioms OpenSha.Ruleset.Transfer.draw_exact
#print axioms OpenSha.Ruleset.Transfer.heal_capped
#print axioms OpenSha.Ruleset.Transfer.judgement_once
#print axioms OpenSha.Ruleset.Replay.simple_result
#print axioms OpenSha.Ruleset.Replay.accepted_step
#print axioms OpenSha.Ruleset.Replay.check_sound
#print axioms OpenSha.Kernel.active_once
#print axioms OpenSha.Kernel.reply_matches
#print axioms OpenSha.Kernel.complete_contract
#print axioms OpenSha.Usage.cancelled_drink
#print axioms OpenSha.Ruleset.Portable.order_wire
#print axioms OpenSha.Ruleset.Portable.clamp_wire
