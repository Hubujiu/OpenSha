import type {General,Scenario} from "../engine/cards.ts";
import {roster,basePack} from "../engine/generated.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {pack} from "./pack.ts";
import {h1Trials as four} from "../engine/abilities/h1-04.ts";
import {h1Trials as five} from "../engine/abilities/h1-05.ts";

export const guardians=[...four,...five];
const seats=[
  ["msgs-16322-classic","马面",6],
  ["msgs-16315-classic","牛头",7],
  ["msgs-16328-classic","白无常",9],
  ["msgs-16342-classic","夜叉",12],
  ["msgs-16351-classic","罗刹",12],
] as const;
const tables=new Map<string,Scenario>();
export function trainingTable(versionKey:string):Scenario {
  const cached=tables.get(versionKey);
  if(cached)return cached;
  const spec=seats.find(x=>x[0]===versionKey),row=guardians.find(x=>x.versionKey===versionKey);
  if(!spec || !row)throw Error("Unavailable training version");
  const [,name,hp]=spec;
  const general:General={versionKey,name,hp,gender:versionKey==="msgs-16351-classic"?"女":"男",faction:"群",
    skills:row.skills.map(([id])=>versionKey+"/"+id)};
  const opponents=["赵云","黄盖"].map(n=>{
    const general=roster.find(h=>h.name===n)!;
    return {team:1,general,maxHp:general.hp};
  });
  const table=sealScenario({id:"pve-training-v1/"+row.stage+"/"+versionKey+"/"+row.revision,
    training:{captain:null},seats:[{general,team:0,maxHp:hp},...opponents],
    cards:pack,initialHand:4,drawCount:2,attackLimit:1,baseRange:1,rulePack:JSON.stringify(basePack)});
  tables.set(versionKey,table);
  return table;
}
export function maTraining(){return trainingTable("msgs-16322-classic")}
export function trainingById(id:string){
  if(typeof id!=="string" || !id.startsWith("pve-training-v1/"))return;
  const spec=seats.find(x=>x[0]===id.split("/")[2]);
  if(spec && trainingTable(spec[0]).id===id)return trainingTable(spec[0]);
}
