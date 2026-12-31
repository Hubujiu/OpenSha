import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join} from "node:path";
import {availableParallelism} from "node:os";
import assert from "node:assert/strict";
import {plan} from "./ci/plan.mjs";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const node=process.execPath,nsh=process.platform==="win32"?"nsh.exe":"nsh";
const out=".nsh/ci/reports";
mkdirSync(out,{recursive:true});
const pr=process.argv[2]==="--plan";
const suites=pr?JSON.parse(readFileSync(".nsh/ci/plan.json","utf8")):
  process.argv.length>2?process.argv.slice(2):plan(null);
assert.ok(suites.every(k=>["code","proof","art"].includes(k)),"Choose code, proof or art");
assert.ok(Number(process.versions.node.split(".")[0])>=24,"Use Node 24+");
assert.deepEqual(plan(["style-review/masters/portraits/new.png",".agents/skills/opensha-art/references/characters.json"]),["art"]);
assert.deepEqual(plan(["style-review/assets/paper/portrait.webp"]),["art"]);
assert.deepEqual(plan(["style-review/assets/paper/life.webp"]),[]);
assert.deepEqual(plan(["README.md"]),[]);
assert.deepEqual(plan(["docs/roster.md"]),["proof","code"]);
assert.deepEqual(plan(["docs/consolidation/branches.json"]),["code"]);
assert.deepEqual(plan(["docs/consolidation/remote-refs-at-start.json"]),["code"]);
assert.deepEqual(plan(["docs/consolidation/branches.csv"]),["code"]);
for(const file of ["p0/gaps.jsonl","p0/rule-routes.jsonl","api-coverage.csv"])
  assert.deepEqual(plan(["docs/unified/"+file]),["code"]);
const cliTests=["identity-intake","replay-summary","voice-sheet","device-report"].map(name=>"tools/"+name+"/index.test.mjs").concat(
  "tools/identity-intake/screen.test.mjs","tools/identity-intake/bundle.test.mjs","tools/identity-intake/witnesses.test.mjs",
  "tools/branch-consolidation/index.test.mjs",
  "tools/hero-production-handoff/index.test.mjs",
  "tools/hero-production-handoff/discover.test.mjs",
  "tools/tlc-results.test.mjs","tools/effect-runtime.test.mjs",
  "tools/hero-execution/execution.test.mjs","tools/hero-execution/specialist.test.mjs",
  "tools/effect-schema.test.mjs","tools/effect-contracts.test.mjs","tools/effect-stack.test.mjs",
  "tools/skill-dsl.test.mjs","tools/skill-templates.test.mjs","tools/skill-quantities.test.mjs",
  "tools/skill-missions.test.mjs","tools/skill-opening.test.mjs","tools/mission-answers.test.mjs",
  "tools/skill-catalog.test.mjs",
  "tools/skill-actions.test.mjs",
  "tools/skill-events.test.mjs",
  "tools/skill-materials/timing.test.mjs","tools/skill-history.test.mjs","tools/skill-challenges.test.mjs","tools/skill-intercepts.test.mjs",
  "tools/identity-boundary.test.mjs","tools/product-table.test.mjs","tools/pool-interactions.test.mjs",
  "tools/hero-core/index.test.mjs","tools/hero-loadout.test.mjs","tools/hero-bot.test.mjs","tools/hero-ledgers.test.mjs",
  "tools/compile-roster.test.mjs","tools/unified-observations.test.mjs","tools/atomic-projection.test.mjs","tools/atomic-commands.test.mjs","tools/skill-refunds.test.mjs","tools/skill-counters.test.mjs","tools/skill-stocks.test.mjs","tools/skill-delays.test.mjs","tools/skill-judgments.test.mjs","tools/skill-suits.test.mjs","tools/skill-claims.test.mjs","tools/skill-phase-costs.test.mjs","tools/skill-collections.test.mjs","tools/skill-sequences.test.mjs","tools/skill-decisions.test.mjs","tools/skill-strikes.test.mjs","tools/skill-staged.test.mjs","tools/skill-progress.test.mjs","tools/skill-reserves.test.mjs","tools/skill-reactions.test.mjs","tools/skill-gifts.test.mjs","tools/skill-fields.test.mjs","tools/skill-offers.test.mjs","tools/skill-sets.test.mjs","tools/skill-queries.test.mjs","tools/skill-transfers.test.mjs",
  "tools/skill-dsl-review.test.mjs",
  "tools/skill-dsl-portable-isolation.test.mjs",
  "tools/skill-materials/index.test.mjs",
  "tools/skill-materials/review.test.mjs",
  "tools/skill-materials/demand.test.mjs",
  "tools/ability-inventory/index.test.mjs",
  "tools/capability-map/index.test.mjs");
const artTests=["tools/art/margins/index.test.mjs","tools/art/atlas/index.test.mjs"];
for(const file of cliTests)assert.deepEqual(plan([file]),["code"]);
for(const file of artTests)assert.deepEqual(plan([file]),["art"]);
assert.ok(plan(["engine/game.ts"]).includes("proof"));
for(const file of ["hero-execution/index","hero-execution/permissions","hero-execution/specialist","hero-execution/receipts",
  "effect-runtime/record","effect-runtime/coverage","strain","effect-settlement-runtime","quantity-runtime","mission-answers","compile-training","compile-roster","compile-skills","skill-materials/programs","identity-intake/index",
  "identity-intake/compile","identity-intake/preflight","identity-intake/stage","identity-intake/play","identity-intake/product","pool-successors",
  "identity-intake/trials","identity-intake/screen","identity-intake/options","identity-intake/bundle","identity-intake/admission","identity-intake/witnesses"])
  assert.deepEqual(plan(["tools/"+file+".mjs"]),["proof","code"]);
assert.deepEqual(plan(["tools/identity-intake/admission.test.mjs"]),["proof","code"]);
assert.deepEqual(plan(["ui/board.tsx"]),["code"]);
assert.deepEqual(plan(["art/voice/voice1.wav"]),["code"]);

function run(exe,args,log){
  console.log("> "+[exe===node?"node":exe,...args].join(" "));
  const r=spawnSync(exe,args,{windowsHide:true,encoding:"utf8",timeout:20*60_000,maxBuffer:48*1024*1024});
  const output=(r.stdout??"")+(r.stderr??"");
  writeFileSync(join(out,log+".log"),output);
  if(r.error)throw r.error;
  if(r.status!==0){
    if(log==="headless")console.error(output.split(/\r?\n/).filter(line=>/^(✗|error | +at )/.test(line)).slice(0,100).join("\n"));
    // An assertion can print the entire replay catalog after its diagnosis.
    // Keep the failure and the stack visible. The report retains every line.
    console.error(output.length>8500?output.slice(0,1500)+"\n…\n"+output.slice(-7000):output);
    throw Error(log+" failed ("+(r.status??r.signal)+")");
  }
  console.log(output.trim().split(/\r?\n/).slice(log==="lean"?-6:-2).join("\n"));
  return output;
}

for(const suite of ["code","art","proof"].filter(key=>suites.includes(key))){
  const start=Date.now();
  if(suite==="code"){
    run(node,["tools/roster/index.mjs","--check"],"roster");
    run(node,["tools/skill-materials/installed.mjs","--require-aligned"],"noname");
    run(node,["--test","tools/roster/release.test.mjs","tools/roster/play.test.mjs"],"released-behavior");
    const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8",windowsHide:true}).trim();
    const history=JSON.parse(run(node,["tools/branch-consolidation/index.mjs","--candidate",head,
      "--remote-refs","docs/consolidation/remote-refs-at-start.json"],"branch-history"));
    assert.ok(history.verificationPassed&&history.historyPreserved&&history.objectGraphComplete);
    assert.equal(history.deleteReady,false);
    console.log("Preserved "+history.summary.preservedBranches+" branch histories and "+history.objectCount+" complete objects");
    assert.match(run(nsh,["--version"],"compiler"),/nsh 0\.9\.0 \(24aaed6\)/);
    run(nsh,["check"],"typecheck");
    // Catch direct state writes and stale engine snapshots before UI tests.
    run(node,["tools/ability-inventory/atomic-hosts.mjs"],"atomic-hosts");
    run(node,["tools/ability-inventory/index.mjs","--check"],"ability-inventory");
    run(node,["tools/verify-unified-heroes.mjs"],"unified-heroes");
    const report=join(out,"headless.xml");
    // NSH has a wall-clock limit per synchronous JS call. Avoid starving
    // a single full-length replay on machines reporting many logical CPUs.
    run(nsh,["test","--jobs",String(Math.min(4,availableParallelism())),"--junit",report],"headless");
    const xml=readFileSync(report,"utf8");
    assert.ok(xml.includes("<testcase")&&!/<(failure|error|skipped)\b/.test(xml),"Empty or incomplete tests");
    const {cases}=await import("./skill-audit.mjs");
    cases(xml);
    run(node,["tools/ci/audio.mjs"],"audio");
    run(node,["--test",...cliTests],"cli-tests");
    run(node,["tools/compile-skills.mjs","--check"],"skill-compiler");
    run(node,["tools/compile-skills.mjs","--catalog","--require-all","--output",".nsh/ci/installed"],"installed-catalog");
    run(node,["tools/compile-roster.mjs","--check"],"roster-compiler");
    run(node,["tools/compile-training.mjs","--check"],"training-compiler");
    const audit=run(node,["tools/hero-core/index.mjs"],"hero-core");
    const core=JSON.parse(audit.match(/^HERO_CORE (.+)$/m)[1]);
    assert.equal(core.violations,0);
    assert(core.versions>=79&&core.initial>=133&&core.programs>=139);
    const check=run(node,["tools/verify-hero-renaming.mjs"],"hero-renaming");
    const alternate=JSON.parse(check.match(/^RENAMED_HEROES (.+)$/m)[1]);
    assert.equal(alternate.versions,core.versions);
    assert.equal(alternate.bindings,core.initial);
    assert.equal(alternate.programs,core.programs);
    assert(alternate.mismatches===0 && alternate.v3>=124 && alternate.games===alternate.restores);
    run(node,["tools/compile-queries.mjs","--check"],"query-compiler");
    run(node,["tools/compile-actions.mjs","--check"],"action-compiler");
    run(node,["tools/compile-kinds.mjs","--check"],"skill-kinds");
    run(node,["tools/compile-refunds.mjs","--check"],"refund-compiler");
    run(node,["tools/compile-counters.mjs","--check"],"counter-compiler");
    run(node,["tools/compile-stocks.mjs","--check"],"stock-compiler");
    run(node,["tools/compile-delays.mjs","--check"],"delay-compiler");
    run(node,["tools/compile-judgments.mjs","--check"],"judgment-compiler");
    run(node,["tools/compile-suits.mjs","--check"],"suit-compiler");
    run(node,["tools/compile-claims.mjs","--check"],"claim-compiler");
    run(node,["tools/compile-phase-costs.mjs","--check"],"phase-cost-compiler");
    run(node,["tools/compile-collections.mjs","--check"],"collection-compiler");
    run(node,["tools/compile-sequences.mjs","--check"],"sequence-compiler");
    run(node,["tools/compile-decisions.mjs","--check"],"decision-compiler");
    run(node,["tools/compile-strikes.mjs","--check"],"strike-compiler");
    run(node,["tools/compile-staged.mjs","--check"],"staged-compiler");
    run(node,["tools/compile-progress.mjs","--check"],"progress-compiler");
    run(node,["tools/compile-reserves.mjs","--check"],"reserve-compiler");
    run(node,["tools/compile-reactions.mjs","--check"],"reaction-compiler");
    run(node,["tools/compile-gifts.mjs","--check"],"gift-compiler");
    run(node,["tools/compile-fields.mjs","--check"],"field-compiler");
    run(node,["tools/compile-offers.mjs","--check"],"offer-compiler");
    run(node,["tools/compile-sets.mjs","--check"],"set-compiler");
    run(node,["tools/compile-transfers.mjs","--check"],"transfer-compiler");
    run(node,["tools/compile-intercepts.mjs","--check"],"intercept-compiler");
    run(node,["tools/compile-challenges.mjs","--check"],"challenge-compiler");
    run(node,["tools/compile-history.mjs","--check"],"history-compiler");
    run(node,["tools/compile-events.mjs","--check"],"event-compiler");
    run(node,["tools/compile-effect-schema.mjs","--check"],"effect-schema");
    run(node,["tools/compile-effect-authority.mjs","--check"],"effect-authority");
    run(node,["tools/skill-materials/verify.mjs"],"skill-materials");
    run(node,["tools/skill-materials/roster.mjs"],"skill-roster");
    run(node,["tools/skill-materials/capabilities.mjs","--check"],"material-capabilities");
    run(node,["tools/skill-materials/demand.mjs","--check"],"material-demand");
    run(node,["tools/capability-map/index.mjs","--check"],"p0-map");
    run(node,["tools/verify-pool.mjs"],"mixed-pairs");
  }
  if(suite==="proof"){
    const result=run(node,["tools/verify.mjs","--kernel-only"],"lean");
    assert.match(result,/Audited [1-9][0-9]* theorem declarations/);
    for(const t of [
      "Deck.standard_extra_manifest","Frame.reviewed_scope","Kernel.reject_changed_deck","LocalDraft.order_perm",
      "Intent.fan_use_only","Intent.fan_after_payment",
      "ActionProgram.store_limit",
      "ReleasedDraft.ordered_perm","ReleasedDraft.select_valid","ReleasedDraft.released_selection",
      "IdentityPool.shuffle_perm","IdentityPool.shuffle_map","IdentityPool.first_lord",
      "IdentityPool.seat_order_at","IdentityPool.pool_sizes","IdentityPool.pool_unique",
      "IdentityPool.pool_at","IdentityPool.select_iff","IdentityPool.select_slot",
      "IdentityPool.catalog_bound","IdentityPool.rule_projection","IdentityPool.admitted_pool",
      "IdentityPool.admitted_selection","IdentityPool.promoted_opening","IdentityPool.promoted_selection",
      "IdentityPool.authorized_order","IdentityPool.wire_unique","IdentityPool.run_iff",
      "IdentityPool.run_sound","IdentityPool.check_iff",
      "Intent.recruit_has_helper","Intent.recruit_has_target","Intent.halberd_iff",
      "Kernel.Sibling.fork_eq","Kernel.Sibling.checkpoint","SiblingHistory.shared_prefix",
      "MenuDomain.exact_commands","SiblingMenus.audit_exact","IdentityAdmission.replay_digests",
      "IdentityAdmission.replay_openings","IdentityAdmission.replay_command_totals",
      "Training.printed_iff","Training.authority","Training.original","Training.unique_names","Training.limited_owners",
      "EffectTrace.checkpoint_equivalence","EffectTrace.replay_equivalence","EffectTrace.all_steps",
      "Kernel.aligned_answer","Kernel.answer_once","Kernel.selected_costs","Kernel.costs_iff","Reaction.selected_use","Reaction.settling_preserves",
      "Quantities.Expr.affine","Quantities.Expr.fixed_independent","Quantities.Expr.draw_clamp","Quantities.Expr.lower_sound",
      "Kernel.safe_run","Kernel.game_safety","Kernel.complete_contract","Ruleset.Replay.check_sound","Ruleset.Replay.check_marks",
      "SourcePrograms.condition_semantics","SourcePrograms.first_match","SourcePrograms.first_living",
      "SourcePrograms.invoke_semantics","SourcePrograms.omit_living","SourcePrograms.scale_semantics",
      "Ruleset.MarkExamples.legacy_encoding","Ruleset.MarkExamples.invalid_scope","Ruleset.MarkExamples.no_forged_evidence",
      "Ruleset.MarkLedger.exact","Ruleset.MarkLedger.persistent_writer","Kernel.opening_unmarked","Frame.draft_unmarked",
      "Kernel.persistent_mark_iff","Kernel.audited_mark_iff","Mission.closed","Mission.one_step",
      "Mission.earned","Mission.owner_only","Mission.terminal_once",
      "Mission.initial_prefix","Mission.credit_from_guards","Mission.next_prefix",
      "EffectAuthority.unique_kinds","EffectAuthority.admit_iff","EffectAuthority.admitted_program",
      "EffectStack.nested_lifo","EffectStack.no_mint","EffectStack.late_rollback","EffectStack.transaction_safe",
      "EffectPort.all_authorized","EffectPort.reject_transient","EffectPort.rollback","EffectPort.resume","EffectPort.once",
      "EffectRefinement.report","EffectRefinement.snapshot","EffectRefinement.resume","EffectRefinement.once",
      "EffectSettlement.submit_refines","EffectSettlement.late_claim","EffectSettlement.late_debit",
      "EffectSettlement.late_recover","EffectSettlement.check_refines","EffectSettlement.check_rollback",
      "AtomicMaterials.direct_order","AtomicMaterials.exact_processing","AtomicMaterials.routing",
      "AtomicMaterials.cargo_followed_rejected","AtomicMaterials.escrow_excluded",
      "AtomicStatus.replay_refines","AtomicStatus.shield_balance",
      "Kernel.reject_changed_edition","Kernel.proposals_preserve_edition","Kernel.replay_safe",
      "Ruleset.Replay.callback_exact","Ruleset.Replay.one_delivery",
      "Ruleset.Subscription.recipients","Ruleset.Subscription.alive_and_open",
      "Conversions.recognized","Conversions.single_cost","Conversions.delay_source",
      "Conversions.counter_source","Conversions.expires","Kernel.receipt_origin",
      "Ruleset.skill_binding","Ruleset.skill_guard","Ruleset.silence_general",
      "Ruleset.once_in_turn","Ruleset.counterpart","Frame.allowance_positive","Intent.reach_positive",
      "Contest.Replay.step_sound","Contest.Replay.reserve_history","Contest.Replay.no_unlogged_change",
      "Contest.Replay.no_revival","Contest.Replay.victory_sound",
      "Contest.Replay.walk_safe","Contest.Replay.no_grid_collision","Contest.higher_bid_costs_more",
      "Contest.fatigue_safe","Traits.rescue_window","Traits.pair_iff","Traits.refill_once",
      "Kernel.discard_not_protected","Kernel.can_finish_discard",
      "Intent.no_alias_equipment","Intent.ordinary_quota","Intent.extra_all_targets","Kernel.slash_bounds","Intent.standard_reach","Kernel.paid_material_allowed","Attachments.disjoint","Attachments.extra_exact","Attachments.consumes","Attachments.no_shortcut",
      "Endowment.ordinary","Endowment.required","Endowment.preserved","Endowment.no_revival",
      "Traits.after_cost","Traits.equalize_exact","Traits.equalize_stable","Traits.bounded_keep","Traits.first_ward",
      "Traits.unlock_exact","Traits.unlock_spent","Traits.survey_exact","Traits.growth_exact",
      "Laboratory.no_mint","Laboratory.not_new_again","Laboratory.resources_checked",
      "Seizure.printed","Seizure.before_grant","Seizure.no_resuspend","Seizure.strict_win","Seizure.sourced","Seizure.payment","Seizure.waived",
      "Seizure.one_slot","Seizure.expires","Seizure.exclusive","Laboratory.seizure_checked",
      "Rage.targeted","Rage.once","Rage.life_cost","Rage.exact","Rage.expires","Rage.charged","Laboratory.rage_checked",
      "Injury.paid","Injury.conserved","Laboratory.injury_checked",
      "Endurance.no_mint","Endurance.exact_balance","Endurance.threshold","Endurance.paid","Endurance.expires",
      "Endurance.credited","Endurance.extra_credit","Endurance.extra_turn","Laboratory.endurance_checked",
      "Sentence.stable","Sentence.immediate","Sentence.creditor","Sentence.exact_card","Sentence.spared","Sentence.no_redirection","Laboratory.ability_steps","Laboratory.sentence_checked","Laboratory.mark_bound","Laboratory.rightful_owner","Laboratory.single_execution",
      "Traits.weather_exact","Traits.fog_bound","Traits.thunder","Weather.unique_targets","Weather.expires","Weather.not_free","Weather.fixed","Weather.no_refill","Laboratory.sky_checked",
      "Patterns.four_suits","Patterns.private_share","Patterns.spread_limit","Patterns.concentrated","Camp.no_equipment","Camp.conserved","Camp.owner_only","Camp.claim","Camp.no_double_claim","Laboratory.camp_checked","Laboratory.heavy_cost",
      "Strategy.both_roles","Strategy.full_price","Strategy.no_mint","Strategy.parity","Strategy.threshold",
      "Strategy.linked_subset","Strategy.only_selected","Strategy.whole_zone","Laboratory.strategy_checked",
      "Fury.names","Fury.ordinary","Fury.alternating","Fury.idle","Laboratory.cannot_unlink","Laboratory.rotation_checked",
      "Patterns.conversion","Patterns.same_suit","Patterns.heart","Patterns.one_per_suit","Patterns.no_duplicate","Laboratory.costs_checked",
      "Masks.paid","Masks.no_free_draw","Masks.only_owner","Masks.ordinary","Laboratory.borrowed_checked",
      "Oath.sealed_identity","Oath.answer_bound","Oath.first_challenge","Oath.refusal","Oath.from_hand","Oath.once",
      "Laboratory.oath_checked","Laboratory.penalty_authorized",
      "Defiance.evidence","Defiance.payment","Defiance.no_revival","Laboratory.living_witness",
      "TargetSum.signed_sum","TargetSum.exact_sum","TargetSum.viable","TargetSum.no_reuse","TargetSum.marker_correct",
      "TrialDeck.bottom","TrialDeck.ends","TrialDeck.recover","TrialDeck.together","Laboratory.exact_draw","Laboratory.threshold_paid",
      "Areas.vacancy","Areas.no_delays","Areas.cargo","Areas.no_reopen","Areas.recovered","Areas.first_benefit","Laboratory.area_steps",
      "Tokens.paid","Tokens.redeem_once","Tokens.transfer","Tokens.restock",
      "Laboratory.no_restoration","Laboratory.loss_on_death","Laboratory.limited_once","Laboratory.completed","Laboratory.keeps_unmoved","Laboratory.winner_sound"])
      assert.ok(result.includes("'OpenSha."+t+"'"),"Missing public guarantee: "+t);
    assert.match(result,/Checked 21 card face edits across [1-9][0-9]* moves/);
    assert.match(result,/Checked [1-9][0-9]* skill binding cases/);
    assert.match(result,/Checked [1-9][0-9]* hook selections\. Rejected [1-9][0-9]* modified subscription records/);
    assert.match(result,/Both checkers rejected [1-9][0-9]* modified traces/);
    assert.match(result,/Lean accepted [1-9][0-9]* contest records, [1-9][0-9]* submitted moves/);
    assert.match(result,/Lean rejected [1-9][0-9]* modified contest records/);
    assert.match(result,/Lean accepted [1-9][0-9]* selection records, [1-9][0-9]* submitted moves/);
    assert.match(result,/Lean accepted [1-9][0-9]* laboratory records, [1-9][0-9]* submitted moves/);
    assert.match(result,/Lean rejected [1-9][0-9]* modified laboratory records/);
    const {verifyReplays}=await import("./verify-replays.mjs");
    await verifyReplays(out);
    run(node,["tools/verify-atomic-commands.mjs"],"atomic-commands");
    run(node,["tools/verify-effect-port.mjs"],"effect-port");
    run(node,["tools/verify-rule-editions.mjs","--proof"],"rule-editions");
    run(node,["tools/verify-phase-skip.mjs","--proof"],"phase-skip");
    const credits=run(node,["tools/verify-claim-credits.mjs"],"claim-credits");
    const ledger=JSON.parse(credits.match(/^CLAIM_CREDITS (.+)$/m)[1]);
    assert.ok(ledger.games>=2&&ledger.steps>=381&&ledger.cold>=13&&ledger.rejected>=10);
    const menus=run(node,["tools/verify-pool.mjs","--successors","--proof","--siblings"],"menu-successors");
    const branches=JSON.parse(menus.match(/^MIXED_IDENTITY (.+)$/m)[1]);
    assert.ok(branches.games>=25&&branches.games===branches.leanGames&&branches.coldRestores>=65);
    assert.ok(branches.submitted>=32632&&branches.submitted===branches.legalCommands&&
      branches.siblingPrefixes>=254&&branches.negativeChecks>=50);
    assert.equal(branches.moves+branches.leanSiblings,branches.submitted);
    assert.equal(branches.leanCommands,branches.submitted);
    assert.ok(branches.leanSiblings>=25660&&branches.siblingRejections>=22);
    const mixed=run(node,["tools/verify-pool.mjs","--proof"],"mixed-proof");
    const stats=JSON.parse(mixed.match(/^MIXED_IDENTITY (.+)$/m)[1]);
    assert.ok(stats.games>=52 && stats.games===stats.leanGames && stats.coldRestores>=108 && stats.negativeChecks>=48);
    assert.equal(stats.archivedRescues,3);
    assert.equal(stats.leanCommands,stats.legalCommands);
    const matrix=run(node,["tools/verify-pool.mjs","--matrix-proof"],"mixed-matrix-proof");
    const pairs=JSON.parse(matrix.match(/^MIXED_IDENTITY (.+)$/m)[1]);
    assert.ok(pairs.games>=395 && pairs.games===pairs.leanGames && pairs.negativeChecks>=11);
    assert.equal(pairs.heroPairs,79*78/2);
    assert.equal(pairs.leanCommands,pairs.legalCommands);
    run(node,["tools/verify-unified-dsl.mjs"],"unified-contracts");
    const differential=(file,tag)=>{
      const log=run(node,["tools/verify-"+file+".mjs"],file);
      const row=log.split(/\r?\n/).filter(line=>line.startsWith(tag+" "));
      assert.equal(row.length,1,"Missing or duplicate "+tag+" report");
      return JSON.parse(row[0].slice(tag.length+1));
    };
    const pool=differential("identity-pool","IDENTITY_POOL");
    assert(pool.products>=79&&pool.promoted===pool.products&&pool.legacy===pool.products-4);
    const {poolKeys}=await import("../content/identity-pool.ts");
    assert.equal(pool.released,poolKeys.length);
    assert(pool.reviewedDrafts>=5*(pool.released+1));
    assert(pool.drafts===2*pool.legacy+pool.products+3+pool.reviewedDrafts&&pool.commands===5*pool.drafts);
    assert(pool.restricted>=2+pool.reviewedDrafts&&pool.refusals>=36&&pool.tampered>=40);
    assert.equal(pool.authentic,1+pool.reviewedDrafts/(pool.released+1));
    assert.equal(pool.checks,pool.drafts+pool.refusals+pool.tampered+pool.authentic);
    const games=run(node,["tools/verify-pool.mjs","--released","--proof"],"released-games");
    const reviewed=JSON.parse(games.match(/^MIXED_IDENTITY (.+)$/m)[1]);
    assert.equal(reviewed.versions,pool.released);
    assert.equal(reviewed.heroPairs,pool.released*(pool.released-1)/2);
    assert.equal(reviewed.leanGames,reviewed.games);
    assert(reviewed.timingChecks>=6);
    assert(reviewed.negativeChecks>=10);
    assert.equal(reviewed.coldRestores,2*reviewed.games);
    assert.equal(reviewed.leanCommands,reviewed.legalCommands);
    const physical=differential("effect-settlement","EFFECT_SETTLEMENT");
    assert(physical.cases>=790&&physical.prefixes>0);
    const amounts=differential("quantities","QUANTITY_CHECKS");
    assert(amounts.counterexamples===0&&amounts.quantity>10000&&amounts.prompts>0&&amounts.commands>0);
    const missions=differential("mission-runtime","MISSION_RUNTIME");
    assert(missions.mismatches===0&&missions.games>=100&&missions.restores>0&&missions.rejected>0);
    const effects=differential("effect-runtime","EFFECT_RUNTIME");
    assert(effects.mismatches===0&&effects.versions===79&&effects.games===effects.restores&&effects.runtime.edits>=120000);
    assert(effects.coverage.kinds===149&&effects.coverage.shapes===312&&effects.coverage.probeShapes===312);
    assert(effects.coverage.live+effects.coverage.terminal===effects.runtime.counts.pop);
    assert.equal(effects.continuity.commands,effects.moves);
    assert.equal(effects.continuity.restores,effects.restores);
    assert(effects.continuity.noEdits>0&&effects.continuity.restoredJobs>=effects.restores);
    const live=effects.execution;
    assert.equal(live.versions,79);
    assert.equal(live.slots,133);
    assert.equal(live.programs,139);
    assert.equal(live.families,29);
    assert.equal(live.specialist,107);
    assert.equal(live.permissions,32);
    assert(live.games>=27&&live.games===live.restores&&live.moves>=5000&&live.observations>=600);
    assert.match(effects.sample.sha256,/^[a-f0-9]{64}$/);
    run(node,["tools/verify-unified-tla.mjs",effects.sample.sha256],"unified-scheduler");
    run(node,["--test","tools/identity-intake/admission.test.mjs"],"identity-admission");
    const admissionMode=suites.includes("code")?"--admit":"--trial";
    const trial=run(node,["tools/identity-intake/index.mjs",admissionMode],"identity-intake");
    const intake=JSON.parse(trial.match(/^IDENTITY_INTAKE (.+)$/m)[1]);
    assert.equal(intake.scope,"isolated-identity-build");
    assert.equal(intake.baseline,79);
    assert.ok(intake.additions.includes("msgs-1058-classic")&&intake.reviewed.length>=3);
    assert.ok(intake.additions.includes("msgs-1178-classic")&&intake.reviewed.length>=8);
    assert.equal(intake.screen.installed,intake.baseline);
    assert.equal(intake.screen.batch,intake.reviewed.length);
    assert.equal(intake.screen.eligible,intake.additions.length);
    assert.ok(intake.screen.reviewed>=intake.screen.batch+intake.screen.compilerRejected);
    assert.ok(intake.screen.compilerRejected>=intake.screen.unsupportedReceipts);
    assert.equal(intake.screen.installedPrograms,139);
    assert.equal(intake.screen.installedSkills,133);
    assert.ok(intake.screen.materials>=2648&&intake.screen.groups>=1042);
    assert.ok(intake.reviewed.length>=42&&["msgs-467-classic","msgs-2150-classic"].every(k=>intake.additions.includes(k)));
    for(const key of ["msgs-2153-classic/sk-4658","msgs-2150-classic/sk-2151"])
      assert.ok(intake.duels.some(x=>x.key===key&&x.actor!==x.target&&new Set(x.cards).size===2));
    for(const key of ["msgs-467-classic/sk-3503","msgs-2150-classic/sk-2152"])
      assert.ok(intake.responses.some(x=>x.key===key&&x.zone==="event"&&x.amount>0));
    for(const zone of ["hand","equipment","event"])assert.ok(intake.responses.some(r=>r.zone===zone));
    assert.ok(intake.lean.games>0&&intake.lean.steps===intake.steps&&intake.lean.rejected>=4);
    assert.equal(intake.lean.commands,intake.commands);
    assert.ok(intake.cold>=3*intake.lean.games&&intake.commands>=intake.steps&&intake.forged>=19);
    for(const k of ["spent","playDenied","separateTargets","foreignTitles"])assert.ok(intake.limits[k]>0,k);
    const {admission,product,drafts,bundle,witnesses}=intake;
    assert.equal(admission.requested,intake.reviewed.length);
    assert.equal(admission.installed,intake.baseline+intake.additions.length);
    assert.equal(admission.initial,intake.screen.installedSkills+intake.screen.eligibleSkills);
    assert.ok(admission.rules>=146&&admission.negativeControls>=123);
    assert.equal(admission.witnesses,witnesses.length);
    assert.equal(admission.games,intake.lean.games);
    assert.equal(admission.steps,intake.steps);
    assert.equal(admission.rejected,intake.lean.rejected);
    assert.equal(drafts.promoted,admission.installed);
    assert.equal(product.labels,admission.initial);
    assert.deepEqual(product.selected,intake.additions);
    assert.ok(product.archive.scenarios>=87&&product.archive.moves>=473);
    assert.equal(witnesses.length,intake.screen.eligibleSkills);
    assert.equal(new Set(witnesses.map(w=>w.key)).size,witnesses.length);
    for(const w of witnesses)assert(intake.additions.includes(w.versionKey)&&w.trace>0&&w.command.stamp===w.revision);
    assert.ok(witnesses.some(w=>w.key==="msgs-467-classic/sk-3503"&&w.attack?.claimed&&
      w.actor===w.target&&w.actor!==w.attack.source&&w.cards.length===1&&!w.cards.includes(w.attack.card)));
    assert.ok(witnesses.some(w=>w.key==="msgs-1178-classic/sk-3506"&&w.attack?.claimed===false&&
      w.actor!==w.target&&w.target===w.attack.source&&w.cards.length===1));
    assert.ok(witnesses.some(w=>w.point==="recruit"&&w.need==="evade"&&w.helper===w.command.actor&&
      w.helper!==w.actor&&w.cards.length>0));
    assert.equal(bundle.kind,admissionMode==="--admit"?"playable-source":"evidence");
    assert.match(bundle.sha256,/^[a-f0-9]{64}$/);
  }
  if(suite==="art"){
    run(node,["--test",...artTests],"art-tests");
    run(node,["tools/art/review.mjs",...(pr?[".nsh/ci/changes.json"]:[])],"art");
    run(node,["tools/art/opening.mjs","--check"],"opening");
  }
  console.log("PASS "+suite+" "+((Date.now()-start)/1000).toFixed(1)+"s");
}
