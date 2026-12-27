import { heal,lose } from "../damage.ts";
import type { Game } from "../model.ts";
import { draw } from "../zones.ts";
import { muted } from "./loadout.ts";

// BWIKI 13511@30878, 13552@41807. Mandatory, once at the actual game start.
export const huban={name:"胡班",version:"经典",versionKey:"msgs-13511-classic",skills:{"sk-13552":"义烈"}} as const;
const base={kind:"skill",versionKey:huban.versionKey,sourceId:"printed",skillId:"sk-13552"} as const;
export const cues={
  guard:{...base,branchId:"guard"},prevent:{...base,branchId:"prevent"},
  recover:{...base,branchId:"recover"},pay:{...base,branchId:"pay"},
} as const;
export type HuState={versionKey:string;actor:number;ward?:number;marks:number;before:number;after:number;end:number};
export function bindHu(versionKey:string,actor:number):HuState{
  if(versionKey!==huban.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 胡班");
  return {versionKey,actor,marks:0,before:-1,after:-1,end:-1};
}
function enabled(g:Game,s:HuState){
  const p=g.players[s.actor];
  return s.versionKey===huban.versionKey&&p?.life==="alive"&&!p.concealed&&!muted(p)&&
    p.withheld!=="义烈"&&g.result===null;
}
export function guard(g:Game,s:HuState,at:number,target:number|null){
  if(!enabled(g,s)||g.revision!==at||g.turn.number!==0||s.ward!==undefined||
    target===null||target===s.actor||g.players[target]?.life!=="alive")return;
  s.ward=target;
  return cues.guard;
}
// Host supplies the final damage after mitigation, before HP changes.
// Returning a cue consumes that entire hit, including multiple points.
export function prevent(g:Game,s:HuState,seq:number,target:number,amount:number){
  if(!enabled(g,s)||target!==s.ward||g.players[target]?.life!=="alive"||
    !Number.isSafeInteger(seq)||seq<=s.before||!Number.isSafeInteger(amount)||amount<1)return;
  s.before=seq;
  if(s.marks!==0)return;
  s.marks=amount;
  return cues.prevent;
}
export function recover(g:Game,s:HuState,seq:number,source:number|null,target:number,amount:number){
  if(!enabled(g,s)||source!==s.ward||source===target||!g.players[target]||!Number.isSafeInteger(amount)||
    amount<1||!Number.isSafeInteger(seq)||seq<=s.after)return;
  s.after=seq;
  const p=g.players[s.actor];
  if(p.hp>=p.maxHp)return;
  heal(g,p,1);
  return cues.recover;
}
export function pay(g:Game,s:HuState,phaseId=g.turn.number){
  if(!enabled(g,s)||g.turn.seat!==s.actor||g.turn.phase!=="end"||g.turn.skipped.includes("end")||
    !Number.isSafeInteger(phaseId)||phaseId<=s.end||!s.marks)return;
  s.end=phaseId;
  const p=g.players[s.actor];
  draw(g,p,1);
  lose(g,{kind:"loseHp",target:s.actor,amount:s.marks});
  s.marks=0;
  return cues.pay;
}
