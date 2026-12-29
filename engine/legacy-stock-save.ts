import { legacyStockMigration } from "../content/legacy-stock-pack.ts";
import { stockUpgradeLayout } from "../standard/unified-identity.ts";
import type { Scenario } from "./cards.ts";
import type { Pack } from "./ruleset/language.ts";
import { programId, readPack, saveIdentity, scenarioId } from "./ruleset/pack.ts";

// Pin both ends of this migration. Future base-pack edits need a separate
// compatibility decision instead of inheriting this exception implicitly.
const previous=readPack(JSON.stringify(legacyStockMigration.source));
const previousProgram=programId(previous);
const additions=readPack(JSON.stringify({version:1,rules:legacyStockMigration.addedRules,labels:[]}));
const addedIds=new Set(additions.rules.map(rule=>rule.id));
const addedProgram=programId(additions);

function destination(pack:Pack) {
  if(pack.rules.length!==previous.rules.length+additions.rules.length)return false;
  return programId({version:1,rules:pack.rules.filter(rule=>addedIds.has(rule.id)),labels:[]})===addedProgram &&
    programId({version:1,rules:pack.rules.filter(rule=>!addedIds.has(rule.id)),labels:[]})===previousProgram;
}

/** Authenticate the old stock signature only. The caller still replays every
 * unchanged command through the current runtime and its ordinary validators. */
export function legacyStockIdentity(scenario:Scenario,pack:Pack,version:number):string | undefined {
  if((version!==2 && version!==3) || !destination(pack))return;
  if(!scenario.identity||scenario.contest||scenario.training||scenario.rulePack!==undefined)return;
  const expected=stockUpgradeLayout(scenario.id);
  if(!expected || scenarioId(scenario,previous)!==scenarioId(expected,previous))return;
  return version===3?saveIdentity(expected,previous):scenarioId(expected,previous);
}
