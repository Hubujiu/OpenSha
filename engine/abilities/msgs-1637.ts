import { updateVitals } from "../health.ts";
import { fall } from "../identity.ts";
import type { Game } from "../model.ts";
import { discard,processCard } from "../movement.ts";
import { canTake } from "../ruleset/permissions.ts";
import { rule } from "../vm.ts";
import { detach,draw,emit,settle } from "../zones.ts";
import { printed } from "./filters.ts";
import { has,muted } from "./loadout.ts";
import { wonClash } from "./seizure.ts";

// 1637@37640, 1635@29206, 1636@29204. Not 星王朗.
export const wanglang={name:"王朗",versionKey:"msgs-1637-classic",version:"经典",
  skills:{"sk-1635":"鼓舌","sk-1636":"激词"}} as const;
const base={kind:"skill",sourceId:"printed",versionKey:wanglang.versionKey} as const;
export const cues={
  compare:{...base,skillId:"sk-1635",branchId:"compare"},
  boost:{...base,skillId:"sk-1636",branchId:"boost"},
  extra:{...base,skillId:"sk-1636",branchId:"extra"},
} as const;

type Contestant={seat:number;card?:number;rank?:number};
type Duel={players:Contestant[];index:number;boost:boolean;penalties:number[]};
// Private JSON continuation. Do not project individual choices or move a
// comparison card until the last participant has sealed their choice.
export type WangState={
  versionKey:string;actor:number;turn:number;phaseId:number;marks:number;used:number;limit:number;
  pending?:Duel;
};
export function bindWang(key:string,actor:number):WangState{
  if(key!==wanglang.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 王朗");
  return {versionKey:key,actor,turn:-1,phaseId:-1,marks:0,used:0,limit:1};
}
function publish(g:Game,s:WangState,address:typeof cues[keyof typeof cues]){
  emit(g,{type:"skill",actor:s.actor,name:wanglang.skills[address.skillId]});
  return {seq:g.sequence,visibility:"public",committed:true,address} as const;
}
function play(g:Game,s:WangState){
  return s.versionKey===wanglang.versionKey&&g.result===null&&g.turn.seat===s.actor&&
    g.turn.phase==="play"&&!g.turn.skipped.includes("play")&&g.players[s.actor]?.life==="alive";
}
// Caller authenticates the active seat and supplies targets in settlement
// order. No target selection means cancellation before any usage debit.
export function openGushe(g:Game,s:WangState,at:number,targets:readonly number[],phaseId=g.turn.number){
  const p=g.players[s.actor];
  if(!play(g,s)||g.revision!==at||s.pending||p.concealed||muted(p)||p.pressure||p.withheld==="鼓舌"||
    !p.hand.length||s.marks>=7||!Number.isSafeInteger(phaseId)||phaseId<0||
    s.turn===g.turn.number&&phaseId<s.phaseId||!targets.length||targets.length>3||
    new Set(targets).size!==targets.length||targets.some(i=>{
      const t=g.players[i];
      return t===p||t?.life!=="alive"||!t.hand.length||has(t,"谦节");
    }))return;
  if(s.turn!==g.turn.number||s.phaseId!==phaseId){
    s.turn=g.turn.number;s.phaseId=phaseId;s.used=0;s.limit=1;
  }
  if(s.used>=s.limit)return;
  s.used++;
  s.pending={players:[s.actor,...targets].map(seat=>({seat})),index:1,boost:false,penalties:[]};
  return publish(g,s,cues.compare);
}

type Choice={kind:"compare"|"boost"|"penalty";cards:number[]};
export function gusheChoice(g:Game,s:WangState,viewer:number):Choice|undefined{
  const w=s.pending;
  if(!w||!play(g,s)||s.turn!==g.turn.number)return;
  const p=g.players[viewer];
  if(w.players.some(x=>x.seat===viewer&&x.card===undefined))return {kind:"compare",cards:p.hand.slice()};
  if(w.boost&&viewer===s.actor)return {kind:"boost",cards:[]};
  if(w.penalties[0]===viewer)return {kind:"penalty",cards:[...p.hand,...Object.values(p.equipment)]
    .filter(id=>canTake(g,viewer,viewer,false,id))};
}
function advance(g:Game,s:WangState,w:Duel){
  const first=w.players[0];
  while(!w.penalties.length&&w.index<w.players.length){
    const other=w.players[w.index++];
    const left=!!rule("rankWin",first.rank!,other.rank!);
    const right=!!rule("rankWin",other.rank!,first.rank!);
    if(left)wonClash(g,s.actor,other.seat,[first.card!,other.card!]);
    if(right)wonClash(g,other.seat,s.actor,[other.card!,first.card!]);
    if(!left){
      s.marks++;
      if(s.marks===7){
        delete s.pending;
        const p=g.players[s.actor];
        // Local adapter only. The existing death primitive accepts hp<=0.
        // No damage, loss event, rescue or killer. A dedicated direct-death
        // transition is needed before identity-kernel certification.
        updateVitals(g,p,"loseHp",p.hp);
        fall(g,p,null);
        return;
      }
      w.penalties.push(s.actor);
    }
    if(!right)w.penalties.push(other.seat);
  }
  if(!w.penalties.length)delete s.pending;
}
type Result={event?:ReturnType<typeof publish>};
export function chooseGushe(g:Game,s:WangState,at:number,actor:number,choice:number|boolean|null):Result|undefined{
  const w=s.pending,q=gusheChoice(g,s,actor),p=g.players[actor];
  if(!q||!w||at!==g.revision)return;
  if(q.kind==="penalty"){
    if(choice===null)draw(g,g.players[s.actor],1);
    else{
      if(typeof choice!=="number"||!q.cards.includes(choice))return;
      discard(g,choice,detach(g,p,choice,true,"discard"));
      emit(g,{type:"discard",actor,card:choice});
    }
    w.penalties.shift();
    advance(g,s,w);
    return {};
  }
  if(q.kind==="boost"){
    if(typeof choice!=="boolean")return;
    w.boost=false;
    if(choice)w.players[0].rank=w.players[0].rank!+s.marks;
    const event=choice?publish(g,s,cues.boost):undefined;
    advance(g,s,w);
    return {event};
  }
  if(typeof choice!=="number"||!q.cards.includes(choice))return;
  w.players.find(x=>x.seat===actor)!.card=choice;
  if(w.players.some(x=>x.card===undefined))return {};
  // Simultaneous public reveal. Freeze effective ranks before moving cards.
  for(const x of w.players){
    x.rank=printed(g,g.players[x.seat],x.card!).rank;
    emit(g,{type:"reveal",actor:x.seat,card:x.card!});
  }
  for(const x of w.players)processCard(g,x.card!,detach(g,g.players[x.seat],x.card!));
  for(const x of w.players)settle(g,x.card!);
  const owner=g.players[s.actor],rank=w.players[0].rank!;
  const jici=!muted(owner)&&owner.withheld!=="激词"&&!owner.concealed;
  if(jici&&rank<s.marks){w.boost=true;return {};}
  let event;
  if(jici&&rank===s.marks){
    s.limit++;
    event=publish(g,s,cues.extra);
  }
  advance(g,s,w);
  return {event};
}
