// Deterministic trial decisions. Each participant contributes only their own
// first card to a simultaneous reveal. No opponent hand informs target selection.
import assert from "node:assert/strict";
import * as a from "./abilities/h110a.ts";
import * as b from "./abilities/h110b.ts";
import * as c from "./abilities/h110c.ts";
import {legalActions} from "./rules.ts";
import {commit} from "./use.ts";
import {emit} from "./zones.ts";
import {dispatch} from "./triggers.ts";

export function openHost(g){
  const p=g.players.find(p=>p.general?.versionKey);
  if(!p)return;
  const args=[g,p.seat,p.general.versionKey,g.scenario.id+"/"+g.seed];
  assert.ok(a.bindA(...args)||b.bindB(...args)||c.bindC(...args));
}
export function startTurn(g,actor){
  if(!g.h110a || !a.dangxian(g,actor,g.sequence))return;
  // Extra play always elects to end immediately in this pilot. It is
  // nested inside turn start, separate from the kernel's six regular ticks.
  assert.deepEqual(g.stack.pop(),{kind:"phase",phase:"play"});
  assert.deepEqual(g.stack.at(-1),{kind:"phase",phase:"prepare"});
  g.turn.phase="play";
  emit(g,{type:"phase",actor,phase:"play"});
  g.prompt={kind:"play",actor};
  assert.ok(legalActions(g).some(m=>m.type==="end" && m.actor===actor && m.at===g.revision));
  g.prompt=null;
  dispatch(g,{point:"出牌阶段结束时",actor});
  assert.ok(a.closeDangxian(g));
  g.turn.phase="prepare";
}
export function beforeEffect(g){
  const e=g.stack.at(-1),i=g.turn.seat;
  if(!e)return false;
  if(g.h110a){
    if(e.kind==="phaseBody" && e.phase==="draw" && a.fuhun(g,i,g.sequence,true))return true;
    if(e.kind==="afterDamage" && a.enyuan(g,e.source,g.sequence,"lose"))return true;
  }
  const h=b.bindingB(g);
  return h && b.ambushB(g,h,g.sequence,true) && e!==g.stack.at(-1);
}
export function onStep(g,e){
  if(!g.h110a)return;
  a.fuli(g,g.h110a.owner,g.sequence,true);
  if(e.kind==="heal")a.enyuanHeal(g,g.sequence,e.source);
}
const peers=(g,i)=>g.players.filter(t=>t.seat!==i && t.life==="alive");
export function onPhase(g){
  const h=b.bindingB(g);
  if(!h || h.versionKey!=="msgs-1493-classic")return;
  const i=h.owner,t=peers(g,i).find(t=>t.hand.length);
  if(t && b.debateB(g,h,i,g.sequence,{target:t.seat,own:g.players[i].hand[0],other:t.hand[0]}))
    b.reclaimB(g,h,i,g.sequence,true);
}
function option(g,i){
  return legalActions({...g,prompt:{kind:"play",actor:i}}).find(x=>x.type==="play" &&
    !x.as && !x.materials && x.target!=null && x.extra==null &&
    g.scenario.cards[x.card].effect.kind==="attack" && g.players[i].hand.length>1);
}
export function pickHost(g,q,index){
  if(q.title!=="H110 龙吟" || index!==0)return false;
  const actor=q.actor,h=b.bindingB(g),{card,target}=option(g,actor);
  assert.deepEqual(q.options[0].steps,[{kind:"launch",use:{actor,card,target}}]);
  commit(g,{actor,card,target},true,actor,false);
  assert.ok(b.chantB(g,h,actor,g.sequence,g.players[actor].hand[0]));
  return true;
}
export function onPlay(g){
  if(g.prompt?.kind!=="play")return;
  const i=g.prompt.actor,p=g.players[i],others=peers(g,i),t=others.find(t=>t.hand.length);
  if(g.h110a && others.length>=2){
    const heart=p.hand.find(id=>g.scenario.cards[id].suit==="♥");
    if(heart!=null)a.xuanhuo(g,i,g.sequence,heart,others[0].seat,null,others[1].seat);
  }
  const h=b.bindingB(g);
  if(h?.versionKey==="msgs-3307-classic" && i===h.owner){
    const x=option(g,i);
    if(x)g.prompt={kind:"pick",title:"H110 龙吟",actor:i,options:[
      {label:"使用杀并弃另一张牌",steps:[{kind:"launch",use:{actor:i,card:x.card,target:x.target}}]},
      {label:"放弃",steps:[{kind:"resume"}]}]};
  }
  if(g.h110c && t){
    const n=g.stack.length;
    if(c.wurong(g,i,t.seat,p.hand[0],t.hand[0]) && g.stack.length>n){
      g.prompt=null;
      g.stack.splice(n,0,{kind:"resume"});
    }
  }
}
