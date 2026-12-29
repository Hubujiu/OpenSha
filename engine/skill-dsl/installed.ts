import {skillChallenges} from "../../content/skill-challenges.ts";
import {compileChallenges} from "./challenges.ts";
import {skillQueries} from "../../content/skill-queries.ts";
import {skillActions} from "../../content/skill-actions.ts";
import {skillEvents} from "../../content/skill-events.ts";
import {skillHistory} from "../../content/skill-history.ts";
import {compileQueries} from "./queries.ts";
import {compileActions} from "./actions.ts";
import {compileEvents} from "./events.ts";
import {compileHistory} from "./history.ts";

// Admission and the interpreters must refer to the same immutable programs.
// No game state or callback crosses this boundary.
export const compiledQueries=compileQueries(skillQueries);
export const actionPrograms=compileActions(skillActions);
export const eventPrograms=compileEvents(skillEvents);
export const challengePrograms=compileChallenges(skillChallenges);
export const historyPrograms=compileHistory(skillHistory);

import {skillIntercepts} from "../../content/skill-intercepts.ts";
import {compileIntercepts} from "./intercepts.ts";
export const interceptPrograms=compileIntercepts(skillIntercepts);

import {skillTransfers} from "../../content/skill-transfers.ts";
import {compileTransfers} from "./transfers.ts";
export const transferPrograms=compileTransfers(skillTransfers);

import {skillSets} from "../../content/skill-sets.ts";
import {compileSets} from "./sets.ts";
export const setPrograms=compileSets(skillSets);

import {skillOffers} from "../../content/skill-offers.ts";
import {compileOffers} from "./offers.ts";
export const offerPrograms=compileOffers(skillOffers);

import {skillFields} from "../../content/skill-fields.ts";
import {compileFields} from "./fields.ts";
export const fieldPrograms=compileFields(skillFields);

import {skillGifts} from "../../content/skill-gifts.ts";
import {compileGifts} from "./gifts.ts";
export const giftPrograms=compileGifts(skillGifts);

import {skillReactions} from "../../content/skill-reactions.ts";
import {bindReactions} from "./reactions.ts";
export const reactionPrograms=bindReactions(skillReactions);

import {skillReserves} from "../../content/skill-reserves.ts";
import {compileReserves} from "./reserves.ts";
export const reservePrograms=compileReserves(skillReserves);

import {skillProgress} from "../../content/skill-progress.ts";
import {bindProgress} from "./progress.ts";
export const progressPrograms=bindProgress(skillProgress);

import {skillStaged} from "../../content/skill-staged.ts";
import {compileStaged} from "./staged.ts";
export const stagedPrograms=compileStaged(skillStaged);

import {skillStrikes} from "../../content/skill-strikes.ts";
import {compileStrikes} from "./strikes.ts";
export const strikePrograms=compileStrikes(skillStrikes);

import {skillDecisions} from "../../content/skill-decisions.ts";
import {compileDecisions} from "./decisions.ts";
export const decisionPrograms=compileDecisions(skillDecisions);

import {skillSequences} from "../../content/skill-sequences.ts";
import {compileSequences} from "./sequences.ts";
export const sequencePrograms=compileSequences(skillSequences);

import {skillCollections} from "../../content/skill-collections.ts";
import {compileCollections} from "./collections.ts";
export const collectionPrograms=compileCollections(skillCollections);

import {skillPhaseCosts} from "../../content/skill-phase-costs.ts";
import {compilePhaseCosts} from "./phase-costs.ts";
export const phasePrograms=compilePhaseCosts(skillPhaseCosts);

import {skillClaims} from "../../content/skill-claims.ts";
import {compileClaims,linkClaims} from "./claims.ts";
export const claimPrograms=linkClaims(compileClaims(skillClaims));

import {skillSuits} from "../../content/skill-suits.ts";
import {compileSuits} from "./suits.ts";
export const suitPrograms=compileSuits(skillSuits);

import {skillJudgments} from "../../content/skill-judgments.ts";
import {compileJudgments} from "./judgments.ts";
export const judgmentPrograms=compileJudgments(skillJudgments);

import {skillDelays} from "../../content/skill-delays.ts";
import {compileDelays} from "./delays.ts";
export const delayPrograms=compileDelays(skillDelays);

import {skillStocks} from "../../content/skill-stocks.ts";
import {compileStocks} from "./stocks.ts";
export const stockPrograms=compileStocks(skillStocks);

import {skillCounters} from "../../content/skill-counters.ts";
import {compileCounters} from "./counters.ts";
export const counterPrograms=compileCounters(skillCounters);

import {skillRefunds} from "../../content/skill-refunds.ts";
import {compileRefunds} from "./refunds.ts";
export const refundPrograms=compileRefunds(skillRefunds);
