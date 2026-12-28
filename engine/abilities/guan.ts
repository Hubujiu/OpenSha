import {guan,zhengrong,hongju,qingce,tallyHonor,honorTargets,honorCard,awaken,exchangeHonor,clearHonor} from "./guan-binding.ts";
import type {Window,Seat} from "./kuai-binding.ts";
import {owns} from "./kuai-binding.ts";
import type {Game,Player,Option} from "../model.ts";
import {has,publicName} from "../rules.ts";
import {emit,pick,randomIndex,remove} from "../zones.ts";
import {drawN,label,omit,owned} from "./jobs.ts";
import {deposit,swapDeposits,releaseCard} from "./deposits.ts";
import {spendOnce} from "./filters.ts";
import {discard,table} from "../movement.ts";

type Skill=typeof zhengrong;
type Stage =
  {stage:"honor";target:number}|
  {stage:"honorCount";targets:number[]}|
  {stage:"awake"}|
  {stage:"exchange";given:number[];taken:number[];done?:boolean}|
  {stage:"clear";card:number;target?:number;discard?:number};
export type GuanStep={kind:"guan";actor:number}&Stage;
const job=(actor:number,s:Stage):GuanStep=>({kind:"guan",actor,...s});
const row=(p:Player):Seat=>({seat:p.seat,alive:p.life==="alive",hand:p.hand,equipment:Object.values(p.equipment),delays:p.delays.map(d=>d.card)});
const rows=(g:Game)=>g.players.map(row);
function win(g:Game,p:Player,s:Skill):Window {
  return {versionKey:p.general?.versionKey??"",skills:has(p,s.key)?[s.key]:[],mode:g.scenario.identity?"identity":"other",
    owner:p.seat,actor:g.turn.seat,phase:g.turn.phase,revision:g.revision,alive:p.life==="alive"&&g.result===null,revealed:!p.concealed&&!g.draft};
}
function pub(g:Game,p:Player,s:Skill,branchId:string){
  if(!owns(win(g,p,s),s))throw Error("Invalid Guan owner");
  emit(g,{type:"skill",actor:p.seat,name:s.title,origin:{versionKey:s.versionKey,skillId:s.id,sourceId:s===qingce?"sk-3122":"printed",branchId}});
}
const clearOptions=(g:Game,p:Player)=>g.players.flatMap(t=>[...Object.values(t.equipment),...t.delays.map(d=>d.card)].flatMap(discard=>
  (p.fields??[]).filter(card=>clearHonor(win(g,p,qingce),p.fields??[],p.spent?.includes(hongju.key)??false,card,row(t),discard,g.revision))
    .map(card=>({card,discard,target:t.seat}))));
export function canQingce(g:Game,p:Player){
  return p.general?.versionKey===guan && clearOptions(g,p).length>0;
}
export function qingceMenu(g:Game,actor:number,name:string){
  if(name!==qingce.key)return false;
  const p=g.players[actor],opts:Option[]=[];
  for(const {card,target,discard} of clearOptions(g,p))
    opts.push({card,target,label:label(g,card)+" → "+publicName(g.players[target])+" · "+label(g,discard),steps:[job(actor,{stage:"clear",card,target,discard})]});
  if(!opts.length)throw Error("Expired Qingce action");
  pick(g,actor,"清侧",[...opts,omit]);return true;
}
export function guanPhase(g:Game,p:Player,phase:string){
  if(phase==="prepare"&&awaken(win(g,p,hongju),p.fields??[],g.players.filter(t=>t.life==="dead").length,p.spent?.includes(hongju.key)??false))
    g.stack.push(job(p.seat,{stage:"awake"}));
}
export function guanAfterUse(g:Game,p:Player,targets:readonly number[]){
  if(owns(win(g,p,zhengrong),zhengrong)&&targets.some(t=>t!==p.seat)&&g.turn.phase==="play"&&g.turn.seat===p.seat)
    g.stack.push(job(p.seat,{stage:"honorCount",targets:[...targets]}));
}
export function guanStep(g:Game,e:GuanStep){
  const actor=e.actor,p=g.players[actor];
  if(p.life!=="alive"||g.result!==null)return;
  switch(e.stage){
    case "honorCount":{
      const next=tallyHonor(win(g,p,zhengrong),p.h4honor??0,e.targets);
      p.h4honor=next.count;if(!next.grant)break;
      const list=honorTargets(win(g,p,zhengrong),rows(g));
      if(list.length)pick(g,actor,"征荣",list.map(target=>({target,label:publicName(g.players[target]),steps:[job(actor,{stage:"honor",target})]})));break;
    }
    case "honor":{
      const t=g.players[e.target],n=owned(t).length;if(!n)throw Error("Missing honor card");
      const card=honorCard(win(g,p,zhengrong),row(t),randomIndex(g,n));if(card===null)throw Error("Invalid honor");
      pub(g,p,zhengrong,"base");deposit(g,t,p,card);break;
    }
    case "awake":{
      const n=awaken(win(g,p,hongju),p.fields??[],g.players.filter(t=>t.life==="dead").length,p.spent?.includes(hongju.key)??false);
      if(n){pub(g,p,hongju,"base");g.stack.push(job(actor,{stage:"exchange",given:[],taken:[]}),drawN(actor,n));}break;
    }
    case "exchange":{
      if(e.done){
        if(!exchangeHonor(p.fields??[],p.hand,e.given,e.taken))throw Error("Invalid honor exchange");
        swapDeposits(g,p,e.given,e.taken);spendOnce(p,hongju.key);
        g.stack.push({kind:"loseMaxHp",target:actor,amount:1});break;
      }
      const opts:Option[]=[];
      if(e.given.length>e.taken.length){
        for(const card of p.fields??[])if(!e.taken.includes(card))opts.push({card,label:label(g,card),steps:[{...e,taken:[...e.taken,card]}]});
      }else{
        if(e.taken.length<(p.fields?.length??0))for(const card of p.hand)if(!e.given.includes(card))opts.push({card,label:label(g,card),steps:[{...e,given:[...e.given,card]}]});
        opts.push({label:"完成",steps:[{...e,done:true}]});
      }
      pick(g,actor,"鸿举 · 等量替换",opts);break;
    }
    case "clear":{
      if(e.target===undefined||e.discard===undefined||!clearOptions(g,p).some(x=>x.card===e.card&&x.target===e.target&&x.discard===e.discard))throw Error("Expired clear");
      pub(g,p,qingce,"base");releaseCard(g,p,e.card);remove(g.resolving,e.card);discard(g,e.card,table);
      g.stack.push({kind:"take",actor,target:e.target,card:e.discard,obtain:false});break;
    }
  }
}
