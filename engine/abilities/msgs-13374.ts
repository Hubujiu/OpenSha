import type { Action,Game,Prompt,Use } from "../model.ts";
import { declarations } from "../rules.ts";
import { canGift } from "../ruleset/permissions.ts";
import { commit } from "../use.ts";
import { def,draw } from "../zones.ts";
import { resolveEffect } from "../effects.ts";
import { muted } from "./loadout.ts";

// Identity 13374@38315, 13383@30016, 13384@34490.
export const jiangJi={versionKey:"msgs-13374-classic",version:"经典",name:"蒋济",
  skills:{"sk-13383":"急筹","sk-13384":"机论"}} as const;
const base={versionKey:jiangJi.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  record:{...base,skillId:"sk-13383",branchId:"record"},
  give:{...base,skillId:"sk-13383",branchId:"give"},
  draw:{...base,skillId:"sk-13384",branchId:"draw"},
  imitate:{...base,skillId:"sk-13384",branchId:"imitate"},
} as const;
export function startJiang(owner:number){
  return {owner,versionKey:jiangJi.versionKey as string,names:[] as string[],imitated:[] as string[],
    used:-1,phase:-1,gift:-1,turn:-1,lastHit:-1};
}
type Jiang=ReturnType<typeof startJiang>;
function enabled(g:Game,s:Jiang,name:string){
  const p=g.players[s.owner];
  return s.versionKey===jiangJi.versionKey && !g.draft && g.result===null && g.turn.number>0 &&
    p?.life==="alive" && !p.concealed && !muted(p) && !p.pressure && p.withheld!==name;
}
export function jiangPhase(g:Game,s:Jiang){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"急筹") || e?.type!=="phase" || e.phase!=="play" || e.actor!==s.owner ||
      e.seq!==g.sequence || e.seq<=s.phase || e.turn!==g.turn.number || g.turn.seat!==s.owner ||
      g.turn.phase!=="play" || g.turn.skipped.includes("play"))return;
  s.phase=e.seq;s.turn=e.turn;
  return e.seq;
}
function play(g:Game,s:Jiang){
  return s.turn===g.turn.number && g.turn.phase==="play" && g.turn.seat===s.owner &&
    !g.turn.skipped.includes("play") && enabled(g,s,"急筹");
}

// The prohibition on answering a recorded trick concerns the *incoming*
// card, not just the card one would pay. A counter chain answers its tail.
function incoming(g:Game,q:Prompt):string|undefined{
  switch(q.kind){
    case "counter":return def(g,q.chain?.at(-1)??q.use).name;
    case "duel":return q.invasion?"南蛮入侵":"决斗";
    case "borrow":return "借刀杀人";
    case "evade":return def(g,q.attack).name;
    case "assist":return q.request.kind==="lordAttack"?undefined:incoming(g,q.request);
  }
}
export function jichouAllowed(g:Game,s:Jiang,q:Prompt,a:Action){
  if(!enabled(g,s,"急筹") || q.actor!==s.owner || a.actor!==s.owner ||
      (a.type!=="play" && a.type!=="respond"))return true;
  if(a.type==="respond" && s.names.includes(incoming(g,q)??""))return false;
  return !!a.as || !!a.materials || !s.names.includes(g.scenario.cards[a.card].name);
}
export const jilunCount=(s:Jiang)=>Math.max(1,Math.min(s.names.length,3));
function targetCount(g:Game,u:Use){
  const e=def(g,u).effect;
  if(e.kind==="invasion" || (e.kind==="attack" && e.aim==="allOthers"))
    return g.players.filter(p=>p.life==="alive" && p.seat!==u.actor).length;
  if(e.kind==="harvest")return g.players.filter(p=>p.life==="alive").length;
  if(e.kind==="massHeal")return g.players.filter(p=>p.life==="alive" && p.hp<p.maxHp).length;
  return e.kind==="borrow"?1:1+(u.extra?.length??0);
}
// Catalogue witnesses are public faces. Never detach, expose or recast a
// physical hand card to pay for either virtual use.
export function jiangChoices(g:Game,s:Jiang,mode:"急筹"|"机论"){
  if(!enabled(g,s,"急筹") || (mode==="急筹"?(!play(g,s) || s.used===g.turn.number):!enabled(g,s,"机论")))return [];
  const actor=s.owner;
  const choices=declarations(g,{kind:"play",actor},0);
  const out:Use[]=[];
  for(const a of choices){
    if(a.type!=="play" || !a.as)continue;
    const card=g.scenario.cards.findIndex(c=>c.name===a.as),c=g.scenario.cards[card];
    const u:Use={actor,card,as:a.as,target:a.target,extra:a.extra,materials:[]};
    if(mode==="急筹"){
      if(c.family!=="锦囊" || s.names.includes(c.name))continue;
    }else{
      if(s.imitated.includes(c.name) || !(c.family==="基本" ||
          (c.family==="锦囊" && s.names.includes(c.name) && targetCount(g,u)<=jilunCount(s))))continue;
    }
    out.push(u);
  }
  return out;
}
function match(g:Game,s:Jiang,mode:"急筹"|"机论",u:Use){
  return jiangChoices(g,s,mode).find(a=>a.actor===u.actor && a.as===u.as &&
    a.target===u.target && JSON.stringify(a.extra??[])===JSON.stringify(u.extra??[]));
}
export function jichou(g:Game,s:Jiang,actor:number,revision:number,choice:Use|null){
  if(actor!==s.owner || revision!==g.revision || !choice)return;
  const u=match(g,s,"急筹",choice);
  if(!u)return;
  s.names.push(u.as!);s.used=g.turn.number;
  commit(g,u,false);
  return cues.record;
}
// Off-turn 无懈可击 requires a zero-material response witness in the host.
// The response engine resolves the returned reply, including the chain.
export function jichouCounter(g:Game,s:Jiang,actor:number,revision:number,accept:boolean){
  const q=g.prompt;
  if(!accept || !enabled(g,s,"急筹") || actor!==s.owner || revision!==g.revision ||
      q?.kind!=="counter" || q.actor!==actor || s.used===g.turn.number || s.names.includes("无懈可击"))return;
  const card=g.scenario.cards.findIndex(c=>c.name==="无懈可击");
  if(card<0 || !declarations(g,q,card).some(a=>a.type==="respond" && a.as==="无懈可击"))return;
  const reply={actor,at:revision,type:"respond",as:"无懈可击",card,materials:[]} as const;
  const action={...reply,materials:[]};
  if(!jichouAllowed(g,s,q,action))return;
  s.names.push("无懈可击");s.used=g.turn.number;
  return {address:cues.record,reply:action};
}

export function jiangGive(g:Game,s:Jiang,actor:number,revision:number,target:number|null,ids:readonly number[]){
  if(!play(g,s) || actor!==s.owner || revision!==g.revision || s.gift===s.phase ||
      target===null || target===actor || g.players[target]?.life!=="alive" ||
      !ids.length || new Set(ids).size!==ids.length || ids.some(id=>!g.players[actor].hand.includes(id) ||
        g.scenario.cards[id].family!=="锦囊" || !s.names.includes(g.scenario.cards[id].name) ||
        !canGift(g,actor,id)))return;
  s.gift=s.phase;
  resolveEffect(g,{kind:"gift",actor,target,cards:[...ids]});
  return cues.give;
}

// Called only on the native afterDamage frame with its host serial.
// An invalid choice can be retried, a decline closes just this frame.
export function jilun(g:Game,s:Jiang,serial:number,actor:number,revision:number,
    hit:{actor:number;amount:number},choice:"draw"|Use|null){
  if(hit.actor!==s.owner || hit.amount<=0 || actor!==s.owner || revision!==g.revision ||
      !Number.isSafeInteger(serial) || serial<=s.lastHit || !enabled(g,s,"急筹") || !enabled(g,s,"机论"))return;
  if(!choice){s.lastHit=serial;return;}
  if(choice==="draw"){
    s.lastHit=serial;
    draw(g,g.players[actor],jilunCount(s));
    return cues.draw;
  }
  const u=match(g,s,"机论",choice);
  if(!u)return;
  s.lastHit=serial;
  s.imitated.push(u.as!);
  commit(g,u,false,actor,g.turn.seat===actor && g.turn.phase==="play");
  return cues.imitate;
}
