import { pack as deck } from "../standard/pack.ts";
import { poolFromId } from "../content/identity-pool.ts";
import { heroCatalog, heroLegacyId } from "../content/hero-catalog.ts";
import { heroCompositions } from "../content/hero-compositions.ts";
import { pilotRoster, roster } from "./generated.ts";
import type { General, Scenario } from "./cards.ts";
import type { Pack } from "./ruleset/language.ts";

const byRuntime = new Map(heroCatalog.map(row => [row.general.versionKey ?? row.general.name,row]));
const byVersion = new Map(heroCatalog.map(row => [row.versionKey,row]));
const specifications = new Map<string,General>([...roster,...pilotRoster].map(row => [row.name,row]));

function sameGeneral(actual:General, expected:General & {readonly revision?:number}) {
  return actual.name === expected.name && actual.versionKey === expected.versionKey &&
    actual.hp === expected.hp && actual.gender === expected.gender && actual.faction === expected.faction &&
    actual.portable === undefined && actual.skills.length === expected.skills.length &&
    actual.skills.every((key,index) => key === expected.skills[index]) &&
    (!("revision" in expected) || "revision" in actual && actual.revision === expected.revision);
}

for (const row of heroCatalog) {
  const general = row.general;
  const spec = specifications.get(general.versionKey ?? general.name);
  if (!spec || spec.hp !== general.hp || spec.gender !== general.gender || spec.faction !== general.faction ||
      spec.skills.length !== general.skills.length || spec.skills.some((key,index) => key !== general.skills[index])) {
    throw new Error("Hero catalog disagrees with generated specification: "+row.versionKey);
  }
}

export function checkIdentityRoster(s:Scenario, book:Pack) {
  const generals = s.identity?.generals ?? [];
  const pool=poolFromId(s.id);
  if(pool){
    if(!s.identity || s.contest || s.training || s.seats.length!==5 ||
        s.rulePack!==pool.rulePack || generals.length!==pool.generals.length ||
        s.cards!==deck && JSON.stringify(s.cards)!==JSON.stringify(deck) ||
        generals.some((general,index)=>!sameGeneral(general,pool.generals[index]) ||
          Object.keys(general).sort().join(" ")!==Object.keys(pool.generals[index]).sort().join(" ")) ||
        !s.identity.roles.every((role,i)=>role===["主公","忠臣","内奸","反贼","反贼"][i]) ||
        s.seats.some((seat,i)=>seat.team!==i || seat.general!==undefined || seat.maxHp!==4) ||
        s.drawCount!==2 || s.initialHand!==4 || s.baseRange!==1 || s.attackLimit!==1)
      throw new Error("Invalid unified identity pool");
    return;
  }
  const composition=heroCompositions.find(row=>row.scenarioId===s.id);
  if(composition){
    if(!s.identity || s.contest || s.training || s.seats.length!==composition.seats ||
        s.rulePack!==composition.rulePack || generals.length!==composition.versions.length ||
        generals.some((general,index)=>{
          const row=byVersion.get(composition.versions[index]);
          return !row || !sameGeneral(general,row.general) || !row.identity.counts.includes(s.seats.length) ||
            row.identity.rulePack!==undefined || book.rules.some(rule=>row.identity.forbiddenQueries.includes(rule.point));
        }))throw new Error("Identity pool disagrees with its composition contract");
    return;
  }
  const qualified = generals.filter(general => general.versionKey !== undefined);
  for (const general of generals) {
    if (general.versionKey === undefined && !pilotRoster.some(row => row.name === general.name)) continue;
    const row = byRuntime.get(general.versionKey ?? general.name);
    if (!row || !sameGeneral(general,row.general)) throw new Error("Unknown or mismatched identity hero");
    const policy = row.identity;
    if (!policy.counts.includes(s.seats.length) || s.id !== heroLegacyId(row,s.seats.length) ||
        qualified.length > policy.maxQualified) throw new Error("Unsupported identity composition");
    if ((!policy.customRules || policy.rulePack !== undefined) && s.rulePack !== policy.rulePack) {
      throw new Error("Identity hero requires its declared rule pack");
    }
    if (book.rules.some(rule => policy.forbiddenQueries.includes(rule.point))) {
      throw new Error("Unsupported identity modifier");
    }
  }
}
