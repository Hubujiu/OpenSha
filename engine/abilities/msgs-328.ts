import type { Game } from "../model.ts";
import type { Card } from "../cards.ts";
import { isBlack } from "../cards.ts";
import { gear,hand,table,trash } from "../movement.ts";
import { draw } from "../zones.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";

// Identity 328@34642. Derived powers follow equipment dynamically.
export const wangYuanji={name:"王元姬",version:"经典",versionKey:"msgs-328-classic",
  skills:{"sk-332":"谦冲","sk-335":"尚俭","sk-327":"帷幕","sk-334":"明哲"}} as const;
const base={versionKey:wangYuanji.versionKey,kind:"skill"} as const;
export const cues={
  choose:{...base,skillId:"sk-332",sourceId:"printed",branchId:"choose"},
  end:{...base,skillId:"sk-335",sourceId:"printed",branchId:"end"},
  block:{...base,skillId:"sk-327",sourceId:"derived",branchId:"block"},
  draw:{...base,skillId:"sk-334",sourceId:"derived",branchId:"draw"},
} as const;
type Family="基本"|"装备"|"锦囊";
export type YuanjiState={
  owner:number;versionKey:string;
  play?:{turn:number;seq:number;family:Family};
  loss?:{turn:number;count:number};end?:number;
  cursor?:{revision:number;end:number};
  pending?:{turn:number;left:number;serial:number};
};
function bound(g:Game,s:YuanjiState){
  return s.versionKey===wangYuanji.versionKey && !!g.players[s.owner] && !g.draft &&
    g.result===null && g.turn.number>0;
}
function enabled(g:Game,s:YuanjiState,name:string){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !p.concealed && !muted(p) &&
    p.withheld!==name && (name!=="明哲" || !p.pressure);
}
function color(g:Game,s:YuanjiState,ids:number[]){
  if(!ids.length || !enabled(g,s,"谦冲"))return;
  const black=ids.filter(id=>isBlack(printed(g,g.players[s.owner],id))).length;
  return black===ids.length?"帷幕":black===0?"明哲":undefined;
}
export function qianchongGrant(g:Game,s:YuanjiState){
  if(!bound(g,s))return;
  const name=color(g,s,Object.values(g.players[s.owner].equipment));
  if(name && enabled(g,s,name))return name;
}
// 332@32226. A committed phase choice survives later equipment changes.
// A rejected or missing choice does not advance the compulsory prompt.
export function qianchong(g:Game,s:YuanjiState,actor:number,revision:number,family:Family|null){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"谦冲") || actor!==s.owner || revision!==g.revision ||
      e?.type!=="phase" || e.phase!=="play" || e.actor!==actor || e.turn!==g.turn.number ||
      e.seq!==g.sequence || e.seq<=(s.play?.seq??-1) || g.turn.seat!==actor ||
      g.turn.phase!=="play" || g.turn.skipped.includes("play") ||
      color(g,s,Object.values(g.players[actor].equipment)) ||
      !family || !["基本","锦囊","装备"].includes(family))return;
  s.play={turn:e.turn,seq:e.seq,family};
  return cues.choose;
}
// Apply to use quota and distance only. Never bypass prohibitions or costs.
export function qianchongFree(g:Game,s:YuanjiState,actor:number,phase:number,c:Card){
  return enabled(g,s,"谦冲") && actor===s.owner && g.turn.seat===actor && g.turn.phase==="play" &&
    s.play?.turn===g.turn.number && s.play.seq===phase && s.play.family===(c.family==="延时"?"锦囊":c.family);
}
// 327@29202. Target enumeration is silent. Publish block only on a public
// forced target exclusion, never for a hand preview or invalid command.
export function weimu(g:Game,s:YuanjiState,actor:number,target:number,c:Card,materials:readonly number[]){
  if(target!==s.owner || qianchongGrant(g,s)!=="帷幕" || !g.players[actor] ||
      (c.family!=="锦囊" && c.family!=="延时") || !materials.length)return;
  if(materials.every(id=>g.scenario.cards[id] && isBlack(printed(g,g.players[actor],id))))return cues.block;
}

type Cause="useEquipment"|"use"|"respond"|"discard"|"other";
// Feed each authoritative movement batch immediately, with its cause.
// Use the pre-loss equipment set for a simultaneous discard. A replacement
// loss belongs in useEquipment only when caused by using an equipment card.
export function yuanjiLoss(g:Game,s:YuanjiState,revision:number,start:number,cause:Cause){
  if(!bound(g,s) || revision!==g.revision || !Number.isSafeInteger(start) || start<0 ||
      start>=g.transfers.length || (s.cursor?.revision===revision && start<s.cursor.end))return;
  const batch=g.transfers.slice(start),p=g.players[s.owner],h=hand(s.owner),eq=gear(s.owner);
  s.cursor={revision,end:g.transfers.length};
  const lost=batch.filter(t=>(t.src===h || t.src===eq) && t.src!==t.dst);
  if(!lost.length || cause==="useEquipment")return;
  if(s.loss?.turn!==g.turn.number)s.loss={turn:g.turn.number,count:0};
  s.loss.count+=lost.length;
  if(g.turn.seat===s.owner || cause==="other" || !enabled(g,s,"明哲"))return;
  const before=new Set(Object.values(p.equipment));
  for(const t of batch.reverse()){
    if(t.dst===eq)before.delete(t.id);
    if(t.src===eq)before.add(t.id);
  }
  if(color(g,s,[...before])!=="明哲")return;
  const n=lost.filter(t=>t.dst===(cause==="discard"?trash:table) && !isBlack(printed(g,p,t.id))).length;
  if(!n)return;
  if(s.pending?.turn!==g.turn.number)s.pending={turn:g.turn.number,left:0,serial:0};
  s.pending.left+=n;
  return s.pending.serial;
}
// 334@29241. One sealed optional answer per red card.
export function mingzhe(g:Game,s:YuanjiState,actor:number,revision:number,serial:number,accept:boolean){
  const q=s.pending;
  if(!bound(g,s) || actor!==s.owner || revision!==g.revision || !q || q.turn!==g.turn.number ||
      q.serial!==serial || !q.left || g.turn.seat===actor)return;
  q.serial++;
  q.left--;
  if(!accept || !enabled(g,s,"明哲"))return;
  draw(g,g.players[actor],1);
  return cues.draw;
}
// 335@19281. Count this turn, including others' turns. No public cue for zero.
export function shangjian(g:Game,s:YuanjiState){
  const e=g.events[g.events.length-1],p=g.players[s.owner];
  if(!enabled(g,s,"尚俭") || e?.type!=="phase" || e.phase!=="end" || e.actor!==g.turn.seat ||
      e.turn!==g.turn.number || e.seq!==g.sequence || e.seq<=(s.end??-1) || g.turn.phase!=="end" ||
      g.turn.skipped.includes("end"))return;
  s.end=e.seq;
  if(s.loss?.turn!==e.turn || !s.loss.count || s.loss.count>p.hp)return;
  draw(g,p,s.loss.count);
  return cues.end;
}
