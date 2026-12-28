import {guanHero} from "../engine/abilities/guan-binding.ts";
import {yueHero,xiaoguoSkill} from "../engine/abilities/h3-yue-binding.ts";
import {jieDaiHero,jieDaiRide,jieDaiAmbush} from "../engine/abilities/h2-jie-dai-binding.ts";
import {qianHero,shixiaSkill,zhenfuSkill} from "../engine/abilities/h2-qian-binding.ts";
import {yangHero,jiebingSkill,hannanSkill} from "../engine/abilities/h2-yang-binding.ts";
import {chenHero,dingpinSkill,faenSkill} from "../engine/abilities/h4b-chen-binding.ts";
import {sunLiuHero,guizaoSkill,jiyuSkill as sunLiuJiyuSkill} from "../engine/abilities/h4c-sun-liu-binding.ts";
import {hanHero,shenduanSkill,yonglueSkill} from "../engine/abilities/h4b-han-binding.ts";
import {caoXiuHero,qianjuSkill,qingxiSkill} from "../engine/abilities/h4b-cao-xiu-binding.ts";
import {louHero,sandSkill,jiyuSkill} from "../engine/abilities/lou-binding.ts";
import {guoH4a,jingceSkill} from "../engine/abilities/h4a-guo-binding.ts";
import {caoH4a,sidiSkill} from "../engine/abilities/h4a-cao-binding.ts";
import {manH4a,junxingSkill,yuceSkill} from "../engine/abilities/h4a-man-binding.ts";
import {cohort,maDai} from "../engine/abilities/h110-cohort-binding.ts";
import {cohortMaPack} from "../engine/cards.ts";
import {xiaHero} from "../engine/abilities/xia-closing-pilot.ts";
import {trialGeneral,versions} from "../engine/abilities/h108.ts";
import {wuBan,jinKey} from "../engine/abilities/h109-binding.ts";
import {wuPack} from "../engine/cards.ts";
import {riders,ma,huang} from "../engine/abilities/h207-binding.ts";
import {commandHero,commandSkills,loyalty,raid} from "../engine/abilities/pilot-contract.ts";
import {pang,pangSkills} from "../engine/abilities/msgs-2200.ts";
import {guo,guoSkills} from "../engine/abilities/guo-binding.ts";
import {third} from "../engine/abilities/h3-third.ts";
import {rongSkills,zhangNi} from "../engine/abilities/rong-binding.ts";
import type {General,Scenario} from "../engine/cards.ts";
import {pilotRoster} from "../engine/generated.ts";
import {heroRegistry} from "../engine/hero-registry.ts";
import {atlasSkills,peiXiu} from "../engine/abilities/atlas-binding.ts";
import {fleetSkills,wangJun} from "../engine/abilities/fleet-binding.ts";
import {cai3807,caiSkills} from "../engine/abilities/cai-binding.ts";
import {cao,caoSkills} from "../engine/abilities/cao-binding.ts";
import {sima,simaSkills} from "../engine/abilities/msgs-3602.ts";
import {maPack,h3Identity,pangPack,standardPilot} from "../engine/cards.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {identity} from "./identity.ts";

const h109=[
  {versionKey:"msgs-2828-classic",name:"毛玠",revision:38309,skills:["msgs-2828-classic/sk-2829"]},
  {versionKey:"msgs-2762-classic",name:"糜竺",revision:26947,skills:["msgs-2762-classic/sk-2772","msgs-2762-classic/sk-2773"]},
  {versionKey:"msgs-3986-classic",name:"马忠",revision:8133,skills:["msgs-3986-classic/sk-3987"]},
];
const h108=versions.filter(h=>["msgs-2468-classic","msgs-2797-classic","msgs-3004-classic"].includes(h.versionKey));

// A catalog entry alone does not make a version playable. No legacy aliases.
import {h4Heroes as first} from "../engine/abilities/h4-c26.ts";
import {batch2} from "../engine/abilities/kuai-binding.ts";
import {mouCao,mouCaoSkills} from "../engine/abilities/h4b-mou-cao-binding.ts";
import {zhenHero,luoSkill,qingguoSkill} from "../engine/abilities/h4b-zhen-binding.ts";
import {chunHero,chunSkill} from "../engine/abilities/h4b-chun-binding.ts";
import {haoHero,haoSkill} from "../engine/abilities/h4b-hao-binding.ts";
import {xiaHero as mouXiaHero,shensu,zhengzi} from "../engine/abilities/h4b-xia-binding.ts";
const h4Heroes=[...first,...batch2];
import {renHero,renSkill} from "../engine/abilities/h4b-ren.ts";
const appended=[{...mouCao,skills:mouCaoSkills},{...renHero,skills:[renSkill]},{...zhenHero,skills:[luoSkill,qingguoSkill]},{...chunHero,skills:[chunSkill]},{...haoHero,skills:[haoSkill]},{...mouXiaHero,skills:[shensu,zhengzi]},{...guoH4a,skills:[jingceSkill]},{...caoH4a,skills:[sidiSkill]},{...manH4a,skills:[junxingSkill,yuceSkill]},{...caoXiuHero,skills:[qianjuSkill,qingxiSkill]},{...louHero,skills:[sandSkill,jiyuSkill]},{...hanHero,skills:[shenduanSkill,yonglueSkill]},{...sunLiuHero,skills:[guizaoSkill,sunLiuJiyuSkill]},{...chenHero,skills:[dingpinSkill,faenSkill]},{...yangHero,skills:[jiebingSkill,hannanSkill]},{...qianHero,skills:[shixiaSkill,zhenfuSkill]},{...jieDaiHero,skills:[jieDaiRide,jieDaiAmbush]},{...yueHero,skills:[xiaoguoSkill]},guanHero] as const;
const h4Pilots=[...h4Heroes,...appended];
export const pilotRegistry=heroRegistry([
  ...h109.map(({versionKey,name})=>({versionKey,name,version:"经典"})),
  ...h4Heroes.map(h=>({versionKey:h.versionKey,name:h.name,version:"经典"})),
  ...h108.map(({versionKey,name})=>({versionKey,name,version:"经典"})),
  ...third.map(({versionKey,name})=>({versionKey,name,version:"经典"})),
  {versionKey:wuBan,name:"吴班",version:"经典"},
  ...riders.map(({versionKey,name,version})=>({versionKey,name,version})),
  {versionKey:cao,name:"SP曹仁",version:"经典"},
  {versionKey:cai3807.versionKey,name:cai3807.name,version:"经典"},
  {versionKey:sima,name:"司马朗",version:"经典"},
  {versionKey:pang,name:"SP庞德",version:"经典"},
  {versionKey:guo,name:"谋郭攸之",version:"经典"},
  {versionKey:"msgs-4743-classic",name:"王濬",version:"经典"},
  {versionKey:"msgs-4367-classic",name:"裴秀",version:"经典"},
  {versionKey:"msgs-3670-classic",name:"羊祜",version:"经典"},
  {versionKey:"msgs-12409-classic",name:"界吴懿",version:"经典"},
  {versionKey:"msgs-2973-classic",name:"界周仓",version:"经典"},
  {versionKey:"msgs-13237-classic",name:"界张嶷",version:"经典"},
  ...cohort.map(({versionKey,name,version})=>({versionKey,name,version})),
  {versionKey:xiaHero.versionKey,name:xiaHero.name,version:"经典"},
  ...appended.map(h=>({versionKey:h.versionKey,name:h.name,version:"经典"})),
]);

const active=new Map<string,readonly string[]>([
  ...h109.map(h=>[h.versionKey,h.skills] as const),
  ...h4Heroes.map(h=>[h.versionKey,h.skills.map(s=>s.key)] as const),
  ...h108.map(h=>[h.versionKey,trialGeneral(h.versionKey).skills] as const),
  [wuBan,[jinKey]],
  [raid.versionKey,[raid.key]],
  [guo,guoSkills.map(s=>s.key)],
  [loyalty.versionKey,[loyalty.key]],
  [commandHero,commandSkills.map(s=>s.key)],
  ...third.map(h=>[h.versionKey,h.skills.map(s=>s.key)] as const),
  ...riders.map(h=>[h.versionKey,h.skills.map(s=>s.key)] as const),
  [sima,simaSkills.map(s=>s.key)],
  [cao,caoSkills.map(s=>s.key)],
  [cai3807.versionKey,caiSkills.map(s=>s.key)],
  [pang,pangSkills.map(s=>s.key)],
  [zhangNi,rongSkills.map(s=>s.key)],
  [peiXiu.versionKey,atlasSkills.map(s=>s.key)],
  [wangJun.versionKey,fleetSkills.map(s=>s.key)],
  ...cohort.map(h=>[h.versionKey,h.skills] as const),
  [xiaHero.versionKey,xiaHero.skills],
  ...appended.map(h=>[h.versionKey,h.skills.map(s=>s.key)] as const),
]);

export const pilotKeys=[...active.keys()];

// The kernel and the DSL use the same qualified subscriptions. An enabled
// module must agree with the corresponding generated Lean row in full.
export function pilotGeneral(versionKey:string):General {
  const row=pilotRegistry.get(versionKey),keys=active.get(versionKey);
  const spec=pilotRoster.find(h=>h.name===versionKey);
  if(!row || !spec || row.legacyName || !keys || spec.skills.length!==keys.length ||
     spec.skills.some((key,i)=>key!==keys[i]))throw new Error("Unbound identity pilot");
  const profile=cohort.find(h=>h.versionKey===versionKey)??h4Pilots.find(h=>h.versionKey===versionKey)??h109.find(h=>h.versionKey===versionKey)??h108.find(h=>h.versionKey===versionKey)??(xiaHero.versionKey===versionKey?xiaHero:undefined);
  return {...spec,versionKey,name:row.name,...(profile?{revision:profile.revision}:{})};
}

export function pilotIdentity(count=5,versionKey:string=wangJun.versionKey,rulePack?:string):Scenario {
  const base=identity(count),config=base.identity!;
  if(cohort.some(h=>h.versionKey===versionKey)){
    if(count!==5 || rulePack!==undefined)throw Error("Only standard five-seat H110 cohort");
    if(versionKey===maDai)rulePack=cohortMaPack();
  }
  if(standardPilot(versionKey) && rulePack!==undefined)throw Error("Command pilot requires standard rules");
  if(versionKey===wuBan){
    if(count!==5 || rulePack!==undefined)throw Error("Only standard five-seat pilot supported");
    rulePack=wuPack();
  }
  if(versionKey===ma || versionKey===huang){
    if(count!==5 || rulePack!==undefined)throw Error("Only standard five-seat pilot supported");
    if(versionKey===ma)rulePack=maPack();
  }
  if(versionKey===guo && (count!==5 || rulePack!==undefined))throw Error("Only standard five-seat pilot supported");
  if((versionKey===xiaHero.versionKey || h3Identity(versionKey) || h4Pilots.some(h=>h.versionKey===versionKey) || h109.some(h=>h.versionKey===versionKey) || h108.some(h=>h.versionKey===versionKey)) && (count!==5 || rulePack!==undefined))throw Error("Only standard five-seat pilot supported");
  if(versionKey===pang){
    if(count!==5 || rulePack!==undefined)throw Error("Only standard five-seat pilot supported");
    rulePack=pangPack();
  }
  const general=pilotGeneral(versionKey);
  return sealScenario({...base,id:"identity-pilot-1-"+count+"-"+versionKey,
    identity:{...config,generals:[...config.generals,general]},...(rulePack===undefined?{}:{rulePack})});
}
