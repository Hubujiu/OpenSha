import { isBlack } from "../cards.ts";
import type { Game,Use } from "../model.ts";
import { deck,processCard,receive,table,trash } from "../movement.ts";
import { canTake } from "../ruleset/permissions.ts";
import { dispatch } from "../triggers.ts";
import { detach,emit,randomIndex,remove,settle,takeTop } from "../zones.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";

// 4408@35841; 4409@20216 (three, <=8, not historical two/<=6), 4410@20217.
export const ruanhui={name:"阮慧",version:"经典",versionKey:"msgs-4408-classic",
  skills:{"sk-4409":"明察","sk-4410":"敬重"}} as const;
const base={kind:"skill",sourceId:"printed",versionKey:ruanhui.versionKey} as const;
export const cues={
  reveal:{...base,skillId:"sk-4409",branchId:"reveal"},
  mark:{...base,skillId:"sk-4410",branchId:"mark"},
} as const;
export type RuanState={
  versionKey:string;actor:number;drawId:number;
  preview?:{turn:number;shown:number[]};
  black:{phase:number;turn:number;cards:number[];closed:boolean};
  waiting:number[];
  active?:{turn:number;target:number;phase:number;uses:number[]};
};
export function bindRuan(key:string,actor:number):RuanState{
  if(key!==ruanhui.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 阮慧");
  return {versionKey:key,actor,drawId:-1,black:{turn:-1,phase:-1,cards:[],closed:false},waiting:[]};
}
function enabled(g:Game,s:RuanState,name:string){
  const p=g.players[s.actor];
  return s.versionKey===ruanhui.versionKey&&p?.life==="alive"&&g.result===null&&
    !p.concealed&&!p.pressure&&!muted(p)&&p.withheld!==name;
}
function own(g:Game,s:RuanState,phase:"draw"|"discard"){
  return g.turn.seat===s.actor&&g.turn.phase===phase&&!g.turn.skipped.includes(phase);
}
function publish(g:Game,s:RuanState,address:typeof cues[keyof typeof cues]){
  emit(g,{type:"skill",actor:s.actor,name:ruanhui.skills[address.skillId]});
  return {seq:g.sequence,visibility:"public",committed:true,address} as const;
}
// At draw-phase entry, before normal draws. Reserve the entire reveal
// to avoid reshuffling its cards into this same group.
export function openMingcha(g:Game,s:RuanState,at:number,phaseId=g.turn.number){
  if(at!==g.revision||!enabled(g,s,"明察")||!own(g,s,"draw")||s.preview||
    !Number.isSafeInteger(phaseId)||phaseId<=s.drawId)return;
  s.drawId=phaseId;
  const event=publish(g,s,cues.reveal),shown:number[]=[];
  for(let i=0;i<3;i++){
    const id=takeTop(g);
    if(id===null)break;
    processCard(g,id,deck);
    shown.push(id);
    emit(g,{type:"reveal",actor:s.actor,card:id});
  }
  s.preview={turn:g.turn.number,shown};
  return {event,shown:shown.slice()};
}
function pool(g:Game,actor:number,target:number){
  const t=g.players[target];
  if(actor===target||t?.life!=="alive")return [];
  return [...(canTake(g,actor,target,true,null)?t.hand:[]),
    ...Object.values(t.equipment).filter(id=>canTake(g,actor,target,true,id))];
}
export function mingchaChoices(g:Game,s:RuanState,viewer:number){
  const w=s.preview;
  if(!w||w.turn!==g.turn.number||!own(g,s,"draw")||viewer!==s.actor||!enabled(g,s,"明察"))return;
  const eligible=w.shown.filter(id=>g.scenario.cards[id].rank<=8);
  return {eligible,targets:eligible.length?g.players.filter(p=>pool(g,s.actor,p.seat).length).map(p=>p.seat):[]};
}
// Host suppresses the normal draw only on a committed replacement.
export function finishMingcha(g:Game,s:RuanState,at:number,actor:number,accept:boolean,target:number|null){
  const w=s.preview,q=mingchaChoices(g,s,actor);
  if(!w||!q||g.revision!==at||typeof accept!=="boolean"||w.shown.some(id=>!g.resolving.includes(id))||
    accept&&!q.eligible.length||(accept&&q.targets.length?target===null||!q.targets.includes(target):target!==null))return;
  delete s.preview;
  for(const id of w.shown){
    if(!accept||!q.eligible.includes(id))settle(g,id);
    else{
      remove(g.resolving,id);
      receive(g,g.players[actor],id,table,false);
    }
  }
  if(accept)dispatch(g,{point:"获得牌后",actor,amount:q.eligible.length});
  if(accept&&target!==null){
    const t=g.players[target],cards=pool(g,actor,target);
    const id=cards[randomIndex(g,cards.length)],hidden=t.hand.includes(id);
    receive(g,g.players[actor],id,detach(g,t,id));
    emit(g,{type:"take",actor,target,obtain:true,card:hidden?null:id});
  }
  return {skipDraw:accept};
}
// Only a confirmed own discard during the discard phase calls this hook.
export function recordJingzhong(g:Game,s:RuanState,actor:number,card:number,phaseId=g.turn.number){
  if(actor!==s.actor||s.versionKey!==ruanhui.versionKey||!own(g,s,"discard")||
    !Number.isSafeInteger(phaseId)||phaseId<0||s.black.turn===g.turn.number&&phaseId<s.black.phase||
    !g.discardPile.includes(card)||!isBlack(printed(g,g.players[actor],card)))return false;
  if(s.black.phase!==phaseId||s.black.turn!==g.turn.number)
    s.black={phase:phaseId,turn:g.turn.number,cards:[],closed:false};
  if(s.black.closed||s.black.cards.includes(card))return false;
  s.black.cards.push(card);
  return true;
}
export function openJingzhong(g:Game,s:RuanState,at:number,target:number|null,phaseId=g.turn.number){
  const b=s.black;
  if(at!==g.revision||!enabled(g,s,"敬重")||!own(g,s,"discard")||b.turn!==g.turn.number||
    b.phase!==phaseId||b.closed||b.cards.length<2||
    target!==null&&(target===s.actor||g.players[target]?.life!=="alive"))return;
  b.closed=true;
  if(target===null)return;
  if(!s.waiting.includes(target))s.waiting.push(target);
  return publish(g,s,cues.mark);
}
// On every turn start, even if play is skipped. Extra turns also qualify.
export function ruanTurn(g:Game,s:RuanState){
  if(s.versionKey!==ruanhui.versionKey||s.active?.turn===g.turn.number)return;
  delete s.active;
  const i=s.waiting.indexOf(g.turn.seat);
  if(i<0)return;
  s.waiting.splice(i,1);
  s.active={turn:g.turn.number,target:g.turn.seat,phase:-1,uses:[]};
}
// After the marked user's physical materials have reached the waste.
// One use is one gain; do not take a partial group or a card still in play.
export function gainJingzhong(g:Game,s:RuanState,useId:number,u:Use,phaseId=g.turn.number){
  const w=s.active;
  if(!w||!enabled(g,s,"敬重")||w.turn!==g.turn.number||u.actor!==w.target||w.target!==g.turn.seat||
    g.turn.phase!=="play"||g.turn.skipped.includes("play")||u.judging||!Number.isSafeInteger(useId)||useId<0||
    !Number.isSafeInteger(phaseId)||phaseId<0||phaseId<w.phase)return false;
  if(phaseId!==w.phase){w.phase=phaseId;w.uses=[];}
  const cards=u.materials??[u.card];
  if(w.uses.includes(useId)||w.uses.length>=3||!cards.length||cards.length!==new Set(cards).size||
    cards.some(id=>!g.discardPile.includes(id)))return false;
  w.uses.push(useId);
  for(const id of cards){
    remove(g.discardPile,id);
    receive(g,g.players[s.actor],id,trash,false);
  }
  dispatch(g,{point:"获得牌后",actor:s.actor,amount:cards.length});
  return true;
}
