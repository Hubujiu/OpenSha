import {veils,dongId} from "../engine/veil-cards.ts";
import {fifth} from "../engine/abilities/h3-fifth.ts";
import {fourth} from "../engine/abilities/h3-fourth.ts";
import {third} from "../engine/abilities/h3-third.ts";
import {cai3807,caiSkills} from "../engine/abilities/cai-binding.ts";
import {cao,caoSkills} from "../engine/abilities/cao-binding.ts";
import {pang,pangSkills,riding} from "../engine/abilities/msgs-2200.ts";
import {sima,simaSkills} from "../engine/abilities/msgs-3602.ts";
import {commandHero,commandSkills,loyalty} from "../engine/abilities/pilot-contract.ts";
import {rongSkills,zhangNi} from "../engine/abilities/rong-binding.ts";
import type {General,Scenario} from "../engine/cards.ts";
import {pilotRoster} from "../engine/generated.ts";
import {heroRegistry} from "../engine/hero-registry.ts";
import {atlasSkills,peiXiu} from "../engine/abilities/atlas-binding.ts";
import {fleetSkills,wangJun} from "../engine/abilities/fleet-binding.ts";
import {definePack,sealScenario} from "../engine/ruleset/pack.ts";
import {identity} from "./identity.ts";

// A catalog entry alone does not make a version playable. No legacy aliases.
const h3=[
  ...fifth.map(h=>({...h,pack:undefined})),
  ...fourth.map(h=>({...h,pack:undefined})),
  ...third.map(h=>({...h,pack:undefined})),
  {versionKey:cao,name:"SP曹仁",skills:caoSkills,pack:undefined},
  {versionKey:cai3807.versionKey,name:cai3807.name,skills:caiSkills,pack:undefined},
  {versionKey:sima,name:"司马朗",skills:simaSkills,pack:undefined},
  {versionKey:pang,name:"SP庞德",skills:pangSkills,pack:definePack([{...riding,requireAll:[...riding.requireAll]}])},
];
export const pilotRegistry=heroRegistry([
  ...h3.map(({versionKey,name})=>({versionKey,name,version:"经典"})),
  {versionKey:"msgs-4743-classic",name:"王濬",version:"经典"},
  {versionKey:"msgs-4367-classic",name:"裴秀",version:"经典"},
  {versionKey:"msgs-3670-classic",name:"羊祜",version:"经典"},
  {versionKey:"msgs-12409-classic",name:"界吴懿",version:"经典"},
  {versionKey:"msgs-2973-classic",name:"界周仓",version:"经典"},
  {versionKey:"msgs-13237-classic",name:"界张嶷",version:"经典"},
]);

const active=new Map<string,readonly string[]>([
  ...h3.map(h=>[h.versionKey,h.skills.map(s=>s.key)] as const),
  [loyalty.versionKey,[loyalty.key]],
  [commandHero,commandSkills.map(s=>s.key)],
  [zhangNi,rongSkills.map(s=>s.key)],
  [peiXiu.versionKey,atlasSkills.map(s=>s.key)],
  [wangJun.versionKey,fleetSkills.map(s=>s.key)],
]);

export const pilotKeys=[...active.keys()];

// The kernel and the DSL use the same qualified subscriptions. An enabled
// module must agree with the corresponding generated Lean row in full.
function pilotGeneral(versionKey:string):General {
  const row=pilotRegistry.get(versionKey),keys=active.get(versionKey);
  const spec=pilotRoster.find(h=>h.name===versionKey);
  if(!row || !spec || row.legacyName || !keys || spec.skills.length!==keys.length ||
     spec.skills.some((key,i)=>key!==keys[i]))throw new Error("Unbound identity pilot");
  return {...spec,versionKey,name:row.name};
}

export function pilotIdentity(count=5,versionKey:string=wangJun.versionKey,rulePack?:string):Scenario {
  const base=identity(count),config=base.identity!;
  const entry=h3.find(h=>h.versionKey===versionKey);
  if(entry){
    if(count!==5 || rulePack!==undefined)throw Error("Only standard five-seat pilot supported");
    rulePack=entry.pack;
  }
  const general=pilotGeneral(versionKey);
  const id="identity-pilot-1-"+count+"-"+versionKey;
  return sealScenario({...base,id,cards:id===dongId?[...base.cards,...veils]:base.cards,
    identity:{...config,generals:[...config.generals,general]},...(rulePack===undefined?{}:{rulePack})});
}
