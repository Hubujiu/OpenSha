import { legacyStockMigration } from "../content/legacy-stock-pack.ts";
import { stockUpgradeLayout } from "../standard/unified-identity.ts";
import type { Scenario } from "./cards.ts";
import type { Pack } from "./ruleset/language.ts";
import { loadNamedPack, programId, readPack, saveIdentity, scenarioId } from "./ruleset/pack.ts";

// Pin both ends of this migration. Future base-pack edits need a separate
// compatibility decision instead of inheriting this exception implicitly.
const previous=readPack(JSON.stringify(legacyStockMigration.source));
const ownership=new Map<number,string>(legacyStockMigration.ownership);
function successor(pack:Pack) {
  const rules=pack.rules.map(rule=>{
    const name=ownership.get(rule.id);
    return name===undefined?rule:{...rule,bindTo:{skill:{name}}};
  });
  return programId({version:1,rules,labels:[]});
}
const destination=successor(loadNamedPack());

/** Authenticate the old stock signature only. The caller still replays every
 * unchanged command through the current runtime and its ordinary validators. */
export function legacyStockIdentity(scenario:Scenario,pack:Pack,version:number):string | undefined {
  if((version!==2 && version!==3) || programId(pack)!==destination)return;
  if(!scenario.identity||scenario.contest||scenario.training||scenario.rulePack!==undefined)return;
  const expected=stockUpgradeLayout(scenario.id);
  if(!expected || scenarioId(scenario,previous)!==scenarioId(expected,previous))return;
  return version===3?saveIdentity(expected,previous):scenarioId(expected,previous);
}

/** Older identities can contain a response to an obsolete general-bound
 * prompt. Keep the exact old book for the full replay and any continuation.
 * Both programs include the independently decoded custom rules unchanged. */
export function namedReplay(scenario:Scenario,pack:Pack,version:number,signature:unknown):Pack|undefined {
  if((version!==2 && version!==3)||typeof signature!=="string"||
    !scenario.identity||scenario.contest||scenario.training)return;
  const old=loadNamedPack(scenario.rulePack);
  if(signature!==(version===3?saveIdentity(scenario,old):scenarioId(scenario,old)))return;
  return programId(pack)===successor(old)?old:undefined;
}
