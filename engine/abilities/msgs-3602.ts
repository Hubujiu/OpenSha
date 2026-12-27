import type {Game,Player,Effect} from "../model.ts";
import {isBlack} from "../cards.ts";
import {seatOrder} from "../rules.ts";
import {draw,emit} from "../zones.ts";
import {canTake} from "../ruleset/permissions.ts";
import {has} from "./loadout.ts";
import {healOne,loseOne,owned} from "./jobs.ts";
import {cost,pay,payment} from "./payment.ts";

export const sima="msgs-3602-classic";
export const simaSkills=[{id:"sk-3609",title:"郡兵"},{id:"sk-3610",title:"去疾"}]
  .map(s=>({...s,key:sima+"/"+s.id}));
export const [jun,qu]=simaSkills;

function eligible(g:Game,p:Player,key:string){
  return !!g.scenario.identity && !g.draft && !g.result && p.life==="alive" &&
    !p.concealed && p.general && "versionKey" in p.general && p.general.versionKey===sima && has(p,key);
}
function publish(g:Game,p:Player,s:typeof jun,branchId:string){
  const origin={versionKey:sima,skillId:s.id,sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor:p.seat,name:s.title,...{origin}});
}

export function junOwner(g:Game){
  const t=g.players[g.turn.seat];
  if(g.turn.phase!=="end" || t.life!=="alive" || t.hand.length>=2 || g.turn.flags.includes(jun.key))return;
  return g.players.find(p=>eligible(g,p,jun.key));
}

// The ending seat decides. Install the exchange below any draw reactions.
// Only the owner may choose the return payment, with no public card list.
export function junbing(g:Game,actor:number,key:string,seq:number,accept:boolean){
  const p=junOwner(g),t=g.players[g.turn.seat];
  if(!p || actor!==t.seat || key!==jun.key || seq!==g.sequence || !accept)return false;
  g.turn.flags.push(jun.key);
  publish(g,p,jun,t===p?"self":"exchange");
  const depth=g.stack.length;
  draw(g,t,1);
  if(t!==p && t.hand.length){
    const cards=t.hand.slice();
    const gift:Effect={kind:"gift",actor,target:p.seat,cards};
    g.stack.splice(depth,0,{...pay(p.seat,"郡兵",cards.length),to:actor},gift);
  }
  return true;
}

export function medicines(g:Game,p:Player){
  if(g.turn.phase!=="play" || g.turn.seat!==p.seat || !eligible(g,p,qu.key) ||
     g.turn.flags.includes(qu.key) || p.hp>=p.maxHp)return [];
  const pool=owned(p).filter(id=>canTake(g,p.seat,p.seat,false,id));
  return pool.length>=p.maxHp-p.hp?pool:[];
}
export function patients(g:Game){
  return seatOrder(g,g.turn.seat).filter(i=>{
    const p=g.players[i];
    return p.life==="alive" && p.hp<p.maxHp;
  });
}
type Cure={key:string;actor:number;seq:number;cards:number[];targets:number[]};
export function quji(g:Game,a:Cure|null){
  if(!a || a.seq!==g.sequence || a.key!==qu.key)return false;
  const p=g.players[a.actor];
  if(!p)return false;
  const x=p.maxHp-p.hp,pool=medicines(g,p),order=patients(g);
  if(a.cards.length!==x || new Set(a.cards).size!==x || a.cards.some(id=>!pool.includes(id)) ||
     !a.targets.length || a.targets.length>x || new Set(a.targets).size!==a.targets.length ||
     a.targets.some(t=>!order.includes(t)))return false;
  const black=a.cards.some(id=>isBlack(g.scenario.cards[id]));
  g.turn.flags.push(qu.key);
  publish(g,p,qu,black?"black":"red");
  const after=order.filter(i=>a.targets.includes(i)).map(healOne);
  if(black)after.push(loseOne(a.actor));
  payment(g,{...cost(a.actor,qu.title,a.cards),after});
  return true;
}
