// SPDX-License-Identifier: GPL-3.0-only
import type { Program } from "../ruleset/language.ts";
import type { Definition } from "../ruleset/pack.ts";
import { actOn, askOwner, definePack, sequence } from "../ruleset/pack.ts";
export const activationDomain=Object.freeze({
 schema:"opensha.noname.optional-once-activation/1",limit:1,lifetime:"global-turn-after-source-phase-stat-reset",
 decision:"explicit-local-owner",logTarget:"trigger-player",synchronousHooks:"none-admitted",
 sourceLogOrder:"history-before-usage-before-begin-before-body-before-end"
} as const);
export function lowerActivation(domain:unknown,rule:Omit<Definition,"body"|"replace">,effect:Program):Definition{
 if(!domain||typeof domain!=="object"||Object.getPrototypeOf(domain)!==Object.prototype||
   Object.keys(domain).length!==Object.keys(activationDomain).length||
   Object.entries(activationDomain).some(([k,v])=>(domain as Record<string,unknown>)[k]!==v))throw Error("Unproved activation domain");
 if(typeof rule.bindTo!=="object"||!("skill" in rule.bindTo)||
   rule.requireAll?.some(g=>typeof g==="object"&&("marked" in g&&g.marked.n===rule.id||"unmarked" in g&&g.unmarked.n===rule.id)))throw Error("Unsupported activation binding");
 const skill=rule.bindTo.skill.name;
 const stage=(stage:"log"|"enter"|"finish")=>actOn({activationStage:{stage,skill,who:"actor"}});
 // Keep the precise shape for independent TS/Lean pack validation. Avoid
 // sequence's simplification of "skip" when building the body slot.
 const accepted:Program={seq:{first:stage("log"),rest:{seq:{first:actOn({mark:{n:rule.id}}),rest:{seq:{first:stage("enter"),rest:{seq:{first:effect,rest:stage("finish")}}}}}}}};
 const d:Definition={...rule,requireAll:[...(rule.requireAll??[]),{unmarked:{n:rule.id}}],body:askOwner(accepted)};
 definePack([d]);
 return d;
}
