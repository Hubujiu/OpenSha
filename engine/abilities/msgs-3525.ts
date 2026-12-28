import type { Suit } from "../cards.ts";
import type { Game,Use } from "../model.ts";
import { deck,processCard } from "../movement.ts";
import { def,emit,settle,takeTop } from "../zones.ts";
import { printed } from "./filters.ts";
import { muted } from "./loadout.ts";

// BWIKI 3525@38004, 3527@38711. This is not the training 烈弓
// hand-size/HP comparison or its long-range rank check.
export const mouHuangzhong={
  name:"谋黄忠",version:"经典",versionKey:"msgs-3525-classic",skills:{"sk-3527":"烈弓"},
} as const;
export const cues={
  reveal:{kind:"skill",sourceId:"printed",versionKey:mouHuangzhong.versionKey,
    skillId:"sk-3527",branchId:"reveal"},
} as const;

// Restore these plain data with the same host revision and use sequence.
// No hand, future draw, or uncommitted decision is stored in the marks.
export type HuangState={
  actor:number;versionKey:string;lastId:number;suits:Suit[];
  active:{id:number;target:number;suits:Suit[]}[];
};
export function bindHuang(key:string,actor:number):HuangState{
  if(key!==mouHuangzhong.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 谋黄忠");
  return {versionKey:key,actor,lastId:-1,suits:[],active:[]};
}
function enabled(g:Game,s:HuangState){
  const p=g.players[s.actor];
  return s.versionKey===mouHuangzhong.versionKey&&p?.life==="alive"&&g.result===null&&
    !p.concealed&&!p.pressure&&!muted(p)&&p.withheld!=="烈弓";
}
function slash(g:Game,u:Use){
  const e=def(g,u)?.effect;
  return e?.kind==="attack"&&e.aim==="other";
}
// Both use and response pass through here before paying the materials.
export function huangSlash(g:Game,s:HuangState,u:Use):Use{
  if(!enabled(g,s)||u.actor!==s.actor||g.players[s.actor].equipment.weapon!=null||!slash(g,u))return u;
  return {...u,as:"杀",element:"normal"};
}

// A virtual card inherits the effective suit of one material only.
function suitOf(g:Game,actor:number,u:Pick<Use,"card"|"materials">){
  const ids=u.materials??[u.card];
  if(ids.length!==1||!g.scenario.cards[ids[0]]||!g.players[actor])return;
  return printed(g,g.players[actor],ids[0]).suit;
}
// Call on use (never mere response), or after another user's target
// confirmation. Record the current Slash before offering its optional part.
export function recordLiegong(g:Game,s:HuangState,u:Use,when:"use"|"target"){
  if(!enabled(g,s)||!g.players[u.actor]||u.judging)return false;
  if(when==="use"?u.actor!==s.actor:when!=="target"||u.target!==s.actor||u.actor===s.actor)return false;
  const suit=suitOf(g,u.actor,u);
  if(!suit||s.suits.includes(suit))return false;
  s.suits.push(suit);
  return true;
}

// Host supplies one monotonic ID per use, with the final target list.
// Cancellation consumes this opportunity without forgetting recorded suits.
export function openLiegong(g:Game,s:HuangState,at:number,useId:number,u:Use,accept:boolean){
  const target=u.target;
  if(!enabled(g,s)||at!==g.revision||!Number.isSafeInteger(useId)||useId<=s.lastId||
    u.actor!==s.actor||target===null||target===s.actor||g.players[target]?.life!=="alive"||
    (u.chosen?u.chosen.length!==1||u.chosen[0]!==target:!!u.extra?.length)||
    !slash(g,u)||typeof accept!=="boolean")return;
  s.lastId=useId;
  if(!accept)return;
  const suits=s.suits.slice(),shown:number[]=[];
  s.active.push({id:useId,target,suits});
  emit(g,{type:"skill",actor:s.actor,name:"烈弓",origin:{versionKey:s.versionKey,skillId:"sk-3527",sourceId:"printed",branchId:"reveal"}});
  const event={seq:g.sequence,visibility:"public",committed:true,address:cues.reveal} as const;
  // Reserve the whole group before discarding: even after a reshuffle
  // one physical card cannot supply two points in the same reveal.
  const count=Math.max(0,suits.length-1);
  for(let i=0;i<count;i++){
    const id=takeTop(g);
    if(id===null)break;
    processCard(g,id,deck);
    shown.push(id);
    emit(g,{type:"reveal",actor:s.actor,card:id});
  }
  const bonus=shown.filter(id=>suits.includes(g.scenario.cards[id].suit)).length;
  for(const id of shown)settle(g,id);
  return {event,use:{...u,bonus:(u.bonus??0)+bonus},shown,bonus};
}
export function liegongBlocked(g:Game,s:HuangState,useId:number,actor:number,response:Pick<Use,"card"|"materials">){
  if(s.versionKey!==mouHuangzhong.versionKey)return false;
  const w=s.active.find(a=>a.id===useId&&a.target===actor);
  const suit=suitOf(g,actor,response);
  return !!w&&!!suit&&w.suits.includes(suit);
}
// Call after resolution even on a miss or canceled target. Never clear on
// the next turn by default: unused suit records persist across turns.
export function finishLiegong(g:Game,s:HuangState,useId:number){
  const i=s.active.findIndex(a=>a.id===useId);
  if(s.versionKey!==mouHuangzhong.versionKey||!g.players[s.actor]||i<0)return false;
  s.active.splice(i,1);
  s.suits=[];
  return true;
}
