/** Explicit composition contracts. A contract admits only its complete pool;
 * evidence for one pool is not permission to mix arbitrary native heroes. */
export type HeroComposition = Readonly<{
  key:string;
  scenarioId:string;
  seats:number;
  versions:readonly string[];
  rulePack?:string;
  stateReview:readonly Readonly<{versionKey:string;scope:string;modules:readonly string[]}>[];
}>;

export const heroCompositions:readonly HeroComposition[] = [{
  key:"guohuai-caoren-five-v1",
  scenarioId:"identity-pool-1-5-guohuai-caoren-v1",
  seats:5,
  versions:[
    "msgs-458-classic","msgs-1166-classic","msgs-2017-classic","msgs-1931-classic","msgs-679-classic",
    "msgs-2047-classic","msgs-2027-classic","msgs-141-classic","msgs-228-classic","msgs-351-classic",
    "msgs-359-classic","msgs-355-classic","msgs-363-classic","msgs-367-classic","msgs-2122-classic",
    "msgs-1016-classic","msgs-1932-classic","msgs-1536-classic","msgs-1416-classic","msgs-1379-classic",
    "msgs-561-classic","msgs-1602-classic","msgs-2136-classic","msgs-2078-classic","msgs-2086-classic",
    "msgs-2846-classic","msgs-1990-classic",
  ],
  stateReview:[
    {versionKey:"msgs-2846-classic",scope:"Current-turn owner, with complete skill-key-prefixed usage flags",
      modules:["engine/abilities/msgs-2846.ts","engine/abilities/h4a.ts"]},
    {versionKey:"msgs-1990-classic",scope:"Actor-indexed continuations, hand and faceDown status; no singleton owner state",
      modules:["engine/abilities/pilot-windows.ts","engine/status.ts","engine/kernel.ts"]},
  ],
}];

for(const row of heroCompositions){
  Object.freeze(row.versions);
  for(const state of row.stateReview){Object.freeze(state.modules);Object.freeze(state)}
  Object.freeze(row.stateReview);
  Object.freeze(row);
}
Object.freeze(heroCompositions);
if(new Set(heroCompositions.map(row=>row.key)).size!==heroCompositions.length ||
    new Set(heroCompositions.map(row=>row.scenarioId)).size!==heroCompositions.length)
  throw new Error("Duplicate hero composition contract");

export function heroComposition(key:string):HeroComposition {
  const contract=heroCompositions.find(row=>row.key===key);
  if(!contract)throw new Error("Unknown hero composition contract: "+key);
  return contract;
}
