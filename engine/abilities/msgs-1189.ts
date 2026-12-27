import type { Action, Effect, Game, Use } from "../model.ts";
import { isBlack } from "../cards.ts";
import { isLord } from "../contest/events.ts";
import { attackGap, attackRange, canDuel, distance, extraSlash, responses, sameAction, slashBudget } from "../rules.ts";
import { permissions } from "../ruleset/permissions.ts";
import { def } from "../zones.ts";
import { forbidden, forcedStrike, printed } from "./filters.ts";
import { muted } from "./loadout.ts";

// BWIKI 1189@41418, 1237@38938, 1239@19742, 1240@2000, 1243@43079.
// Bind only to this identity print. The lord is the public identity lord.
export const versionKey="msgs-1189-classic";
export const spGuan={
  wusheng:versionKey+"/sk-1237",danqi:versionKey+"/sk-1239",
  mashu:versionKey+"/sk-1240",nuzhan:versionKey+"/sk-1243",
};
const skill={kind:"skill",versionKey} as const;
export const cues={
  convert:{...skill,sourceId:"printed",skillId:"sk-1237",branchId:"convert"},
  awaken:{...skill,sourceId:"printed",skillId:"sk-1239",branchId:"awaken"},
  ride:{...skill,sourceId:"derived",skillId:"sk-1240",branchId:"ride"},
  free:{...skill,sourceId:"derived",skillId:"sk-1243",branchId:"free"},
  boost:{...skill,sourceId:"derived",skillId:"sk-1243",branchId:"boost"},
} as const;
type State={owner:number;awakened:boolean;spentAt?:number};
export function startSp(owner:number):State{return {owner,awakened:false}}
function ready(g:Game,owner:number,name:string){
  const p=g.players[owner];
  return g.result===null && p?.life==="alive" && !muted(p) && !p.concealed &&
    p.withheld!==name && (name!=="武圣" || !p.pressure);
}

export function canDanqi(g:Game,owner:number,awakened:boolean):boolean{
  const p=g.players[owner],lord=g.players.find(t=>isLord(g,t));
  return !awakened && ready(g,owner,"单骑") && g.turn.seat===owner &&
    g.turn.phase==="prepare" && !g.turn.skipped.includes("prepare") && p.hand.length>p.hp &&
    !!lord?.general && !lord.concealed && lord.general.name!=="刘备";
}

// Apply the max-HP debit before publishing acquired skills. The host
// commits the state and effect together. No cue on distance queries.
export function danqi(g:Game,s:State,key:string,at:number){
  if(key!==spGuan.danqi || at!==g.revision || !canDanqi(g,s.owner,s.awakened))return;
  s.awakened=true;
  const cost:Effect={kind:"loseMaxHp",target:s.owner,amount:1};
  return {cost,address:cues.awaken,grants:[spGuan.mashu,spGuan.nuzhan]};
}
export function horse(owner:number,target:number,base:number,awakened:boolean):number{
  return owner===target?0:Math.max(1,base-Number(awakened));
}

// Call for a use only, not a slash played out to a Duel. Check original
// card families, not the virtual face. A printed slash gives no benefit.
export function nuzhan(g:Game,owner:number,u:Use,awakened:boolean):{free:boolean;bonus:number}{
  const none={free:false,bonus:0};
  if(!awakened || u.actor!==owner || !ready(g,owner,"怒斩") || !u.as)return none;
  const face=def(g,u).effect,ids=u.materials??[u.card];
  if(face.kind!=="attack" || face.aim!=="other" || !ids.length)return none;
  const families=ids.map(id=>g.scenario.cards[id]?.family);
  return {free:families.every(f=>f==="锦囊" || f==="延时"),bonus:Number(families.every(f=>f==="装备"))};
}

// Private material filter. Preserve storage and post-payment weapon reach.
export function wushengCards(g:Game,owner:number):number[]{
  const p=g.players[owner];
  if(!ready(g,owner,"武圣"))return [];
  return [...p.hand,...p.storage,...Object.values(p.equipment)].filter(card=>
    !(g.turn.lockedHand===owner && p.hand.includes(card)) &&
    !(g.scenario.training && forcedStrike(g,p,card)) && !isBlack(printed(g,p,card)));
}
export function options(g:Game,s:State,viewer:number,key:string):Action[]{
  const actor=s.owner,p=g.players[actor],q=g.prompt;
  if(key!==spGuan.wusheng || viewer!==actor || !q || q.actor!==actor ||
    s.spentAt===g.revision || q.kind==="pick" || q.kind==="discard" || q.kind==="draft")return [];
  const inputs=wushengCards(g,actor).map(card=>({card,as:"杀"}));
  if(q.kind!=="play")return responses(g,q,inputs);
  if(g.turn.seat!==actor || g.turn.phase!=="play" || g.turn.flags.includes("天义败"))return [];
  const permit=permissions(g,actor),out:Action[]=[];
  for(const m of inputs){
    const face=def(g,m),cost=m.card,budget=slashBudget(g,p,cost);
    if(permit && !permit("use",face,m))continue;
    const over=!budget.unlimited && g.turn.attacks>=budget.limit &&
      !nuzhan(g,actor,{...m,actor,target:null},s.awakened).free;
    for(const t of g.players){
      const target=t.seat;
      if(target===actor || !canDuel(t) || forbidden(g,p,t,face,[cost]) ||
        over && !extraSlash(g,p,face,target,cost))continue;
      const gap=horse(actor,target,distance(g,actor,target,cost),s.awakened && ready(g,actor,"马术"));
      if(attackGap(g,p,target,gap,cost)>attackRange(g,p,cost))continue;
      out.push({actor,at:g.revision,type:"play",...m,target});
    }
  }
  return out;
}

// Host validates and commits the canonical payment transaction. Supply
// counted=false for free tricks and add bonus exactly once on use.
export function convert(g:Game,s:State,key:string,choice:Action|null){
  if(!choice)return;
  const action=options(g,s,s.owner,key).find(a=>sameAction(a,choice));
  if(!action || action.type!=="play" && action.type!=="respond")return;
  s.spentAt=g.revision;
  const use=action.type==="play" || g.prompt?.kind==="borrow";
  const effect=use?nuzhan(g,s.owner,{actor:s.owner,card:action.card,as:action.as,
    target:action.type==="play"?action.target:null},s.awakened):{free:false,bonus:0};
  return {action,...effect,address:cues.convert,derived:effect.free?cues.free:effect.bonus?cues.boost:undefined};
}
