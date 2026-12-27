import type {Game} from "../model.ts";
import {huHero,huSkill,huHostId} from "./huban-binding.ts";
import {has} from "./loadout.ts";
import {emit,pick,draw} from "../zones.ts";
import {heal,lose} from "../damage.ts";
export type HuState={actor:number;ward:number|null;marks:number};
export type HuStep={kind:"huGuard";actor:number;target:number};
function active(g:Game){
 if(g.scenario.id!==huHostId||!g.scenario.identity||g.draft||g.result!==null)return;
 const p=g.players.find(x=>x.general?.versionKey===huHero.versionKey);
 if(p?.life==="alive"&&!p.concealed&&has(p,huSkill.key))return p;
}
function cue(g:Game,seat:number,branchId:string){
 emit(g,{type:"skill",actor:seat,name:huSkill.title,origin:{versionKey:huHero.versionKey,sourceId:"printed",skillId:huSkill.id,branchId}});
}
export function huOpening(g:Game){
 const p=active(g);
 if(!p||g.turn.number!==1||g.turn.phase!=="prepare"||g.huban)return;
 const targets=g.players.filter(x=>x!==p&&x.life==="alive");
 g.huban={actor:p.seat,ward:null,marks:0};
 pick(g,p.seat,"义烈 · 选择一名其他角色",targets.map(t=>({label:"座位 "+(t.seat+1),target:t.seat,steps:[{kind:"huGuard",actor:p.seat,target:t.seat}]})));
}
export function huGuard(g:Game,e:HuStep){
 const p=active(g),s=g.huban;
 if(!p||!s||s.actor!==e.actor||p.seat!==e.actor||g.turn.number!==1||g.turn.phase!=="prepare"||s.ward!==null||e.target===e.actor||g.players[e.target]?.life!=="alive")throw Error("Invalid Hu Ban opening choice");
 g.huban={...s,ward:e.target};cue(g,e.actor,"guard");
}
export function huPrevent(g:Game,target:number,amount:number){
 const p=active(g),s=g.huban;
 if(!p||!s||s.actor!==p.seat||target!==s.ward||s.marks!==0||amount<=0)return false;
 g.huban={...s,marks:amount};cue(g,p.seat,"prevent");return true;
}
export function huRecover(g:Game,source:number|null,target:number,amount:number){
 const p=active(g),s=g.huban;
 if(!p||!s||s.actor!==p.seat||source!==s.ward||source===null||source===target||amount<=0||p.hp>=p.maxHp)return;
 heal(g,p,1);cue(g,p.seat,"recover");
}
export function huPay(g:Game){
 const p=active(g),s=g.huban;
 if(!p||!s||s.actor!==p.seat||g.turn.seat!==p.seat||g.turn.phase!=="end"||g.turn.skipped.includes("end")||!s.marks)return;
 g.huban={...s,marks:0};draw(g,p,1);lose(g,{kind:"loseHp",target:p.seat,amount:s.marks});cue(g,p.seat,"pay");
}
