import type {HistoryPlan} from "../engine/skill-dsl/history.ts";

// The counter belongs to the bearer. A committed use, a published play and a
// response are distinct observations; none are derived from target count.
export const skillHistory=[
  {id:400001,versionKey:"msgs-13406-classic",key:"msgs-13406-classic/sk-13408",title:"进讨",
    scope:"play",listen:"commit",shape:"slash",responses:[],branch:"base",
    body:[["onCount",1,["denyResponse"]],["onCount",2,["addUseDamage",1]]]},
  {id:400002,versionKey:"msgs-2846-classic",key:"msgs-2846-classic/sk-2847",title:"精策",
    scope:"play",listen:"published",shape:"any",responses:["counter","evade"],branch:"draw",
    body:[["atClose","hp",["draw",2]]]},
  {id:400003,versionKey:"msgs-3345-classic",key:"msgs-3345-classic/sk-3346",title:"奔袭",
    scope:"turn",listen:"use",shape:"any",responses:["counter"],branch:"base",
    body:[["reduceDistance",1],["allNear",["ignoreArmor"]],["allNear",["moreTargets",1]]]},
] as const satisfies readonly HistoryPlan[];
