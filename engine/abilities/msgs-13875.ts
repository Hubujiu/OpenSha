import type { Action,Game,Use } from "../model.ts";
import { declarations,sameAction } from "../rules.ts";
import { canGift } from "../ruleset/permissions.ts";
import { def,draw } from "../zones.ts";
import { resolveEffect } from "../effects.ts";
import { muted } from "./loadout.ts";

// Identity 13875@36868, 13880@29316, 13881@37404.
export const wangJing={versionKey:"msgs-13875-classic",version:"经典",name:"王经",
  skills:{"sk-13880":"阻进","sk-13881":"节谏"}} as const;
const base={versionKey:wangJing.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  slash:{...base,skillId:"sk-13880",branchId:"slash"},
  dodge:{...base,skillId:"sk-13880",branchId:"dodge"},
  counter:{...base,skillId:"sk-13880",branchId:"counter"},
  give:{...base,skillId:"sk-13881",branchId:"give"},
  redirect:{...base,skillId:"sk-13881",branchId:"redirect"},
  reward:{...base,skillId:"sk-13881",branchId:"reward"},
} as const;
export function startJing(owner:number){
  return {owner,versionKey:wangJing.versionKey as string,used:{} as Record<string,number>,
    marked:{} as Record<number,number>,prepare:-1,redirect:-1,seen:-1};
}
type Jing=ReturnType<typeof startJing>;
function enabled(g:Game,s:Jing,name:string){
  const p=g.players[s.owner];
  return s.versionKey===wangJing.versionKey && !g.draft && !g.result && g.turn.number>0 &&
    p?.life==="alive" && !p.concealed && !muted(p) && !p.pressure && p.withheld!==name;
}
// Each resulting name has an independent turn budget. Ties count as lowest.
export function zujinChoices(g:Game,s:Jing){
  const q=g.prompt,p=g.players[s.owner];
  if(!enabled(g,s,"阻进") || !q || q.actor!==s.owner || g.turn.lockedHand===s.owner)return [];
  const slash=p.hp>=p.maxHp || g.players.some(t=>t.life!=="dead" && t.hp<p.hp);
  const names=[...slash?["杀"]:[],...p.hp<p.maxHp?["闪","无懈可击"]:[]];
  return p.hand.filter(id=>g.scenario.cards[id].family==="基本").flatMap(id=>
    declarations(g,q,id).filter(a=>(a.type==="play" || a.type==="respond") &&
      a.as && a.as!==g.scenario.cards[id].name && names.includes(a.as) && s.used[a.as]!==g.turn.number));
}
// Validate on the original private prompt. Only call on a command the host
// commits in the same fork. Native play/respond pays the material once.
export function zujin(g:Game,s:Jing,a:Action){
  if((a.type!=="play" && a.type!=="respond") || !a.as ||
      !zujinChoices(g,s).some(b=>sameAction(a,b)))return;
  s.used[a.as]=g.turn.number;
  return a.as==="杀"?cues.slash:a.as==="闪"?cues.dodge:cues.counter;
}

export function jiejian(g:Game,s:Jing,actor:number,revision:number,target:number|null,cards:readonly number[]){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"节谏") || actor!==s.owner || revision!==g.revision || g.turn.seat!==actor ||
      e?.type!=="phase" || e.phase!=="prepare" || e.actor!==actor || e.seq!==g.sequence ||
      e.seq<=s.prepare || e.turn!==g.turn.number || g.turn.phase!=="prepare" || g.turn.skipped.includes("prepare"))return;
  if(target===null){if(!cards.length)s.prepare=e.seq;return;}
  if(target===actor || g.players[target]?.life!=="alive" || !cards.length ||
      new Set(cards).size!==cards.length || cards.some(c=>!g.players[actor].hand.includes(c) || !canGift(g,actor,c)))return;
  s.prepare=e.seq;
  resolveEffect(g,{kind:"gift",actor,target,cards:[...cards]});
  s.marked[target]=g.players[target].hp;
  return cues.give;
}

// Authoritative target window, after final target selection. Global effects
// can have a unique target only when the host supplies an exact target count.
export function redirect(g:Game,s:Jing,serial:number,u:Use,count:number,accept:boolean){
  if(!enabled(g,s,"节谏") || !Number.isSafeInteger(serial) || serial<=s.seen || u.target===null ||
      s.marked[u.target]===undefined || g.players[u.target]?.life!=="alive" ||
      u.actor===s.owner || u.target===s.owner || count!==1 || u.extra?.length ||
      (u.chosen && (u.chosen.length!==1 || u.chosen[0]!==u.target)) ||
      u.judging || def(g,u).effect.kind==="equipment" || s.redirect===g.turn.number)return;
  s.seen=serial;
  if(!accept)return;
  s.redirect=g.turn.number;
  draw(g,g.players[s.owner],1);
  return {address:cues.redirect,use:{...u,target:s.owner,chosen:[s.owner]}};
}
// At actual turn end, not end phase start. Remove even if the reward fails.
export function jingEnd(g:Game,s:Jing,seat:number){
  if(s.versionKey!==wangJing.versionKey || seat!==g.turn.seat || s.marked[seat]===undefined)return;
  const hp=s.marked[seat];
  delete s.marked[seat];
  const p=g.players[seat];
  if(!enabled(g,s,"节谏") || p?.life!=="alive" || p.hp<hp)return;
  draw(g,g.players[s.owner],2);
  return cues.reward;
}
