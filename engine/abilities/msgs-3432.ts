import type { Game, GameEvent } from "../model.ts";
import { rule } from "../vm.ts";
import { drawN, healOne, job } from "./jobs.ts";
import { muted } from "./loadout.ts";

// Identity 3432@6526, 3433@6527, 3434@21804, 3435@6532, 3436@6531.
export const versionKey="msgs-3432-classic";
export const dan={
  gongao:versionKey+"/sk-3433",juyi:versionKey+"/sk-3434",
  benghuai:versionKey+"/sk-3435",weizhong:versionKey+"/sk-3436",
};
const skill={kind:"skill",versionKey} as const;
export const cues={
  grow:{...skill,sourceId:"printed",skillId:"sk-3433",branchId:"grow"},
  awaken:{...skill,sourceId:"printed",skillId:"sk-3434",branchId:"awaken"},
  decline:{...skill,sourceId:"derived",skillId:"sk-3435",branchId:"decline"},
  draw:{...skill,sourceId:"derived",skillId:"sk-3436",branchId:"draw"},
} as const;
type State={owner:number;deathSeq:number;changeSeq:number;lastEnd?:number;awakening?:number;awakened:boolean};
export function startDan(owner:number):State{
  return {owner,deathSeq:-1,changeSeq:-1,awakened:false};
}
function active(g:Game,owner:number,name:string){
  const p=g.players[owner];
  return g.result===null && p?.life==="alive" && !p.concealed && !muted(p) && p.withheld!==name;
}
export function canGongao(g:Game,owner:number,dead:number):boolean{
  return active(g,owner,"功獒") && owner!==dead && g.players[dead]?.life==="dead";
}

// Isolated reference transition. The host must authorize a real +1 max HP
// delta first, resolve its change hooks and only then run the heal effect.
// Base grow() is reserved for 若愚 and must not be used to fake this grant.
export function gongaoVitals(hp:number,cap:number):{hp:number;cap:number}{
  if(!Number.isSafeInteger(hp) || !Number.isSafeInteger(cap+1) || hp<1 || hp>cap)
    throw Error("Expected living vitals");
  return {cap:cap+1,hp:rule("recover",hp,cap+1,1)};
}
export function gongao(g:Game,s:State,key:string,e:GameEvent){
  if(key!==dan.gongao || e.type!=="death" || e.seq<=s.deathSeq ||
    !canGongao(g,s.owner,e.actor))return;
  s.deathSeq=e.seq;
  const p=g.players[s.owner];
  return {address:cues.grow,cap:gongaoVitals(p.hp,p.maxHp).cap,then:healOne(s.owner)};
}

export function canJuyi(g:Game,owner:number,awakened:boolean):boolean{
  const p=g.players[owner];
  return !awakened && active(g,owner,"举义") && g.turn.seat===owner &&
    g.turn.phase==="prepare" && !g.turn.skipped.includes("prepare") &&
    p.hp<p.maxHp && p.maxHp>g.players.filter(t=>t.life!=="dead").length;
}

// Acquire both derived skills only after drawing up to the maximum.
// The public draw count reveals no hand IDs.
export function juyi(g:Game,s:State,key:string,at:number){
  if(key!==dan.juyi || at!==g.revision || s.awakening!=null || !canJuyi(g,s.owner,s.awakened))return;
  const p=g.players[s.owner],n=Math.max(0,p.maxHp-p.hand.length);
  s.awakening=at;
  return {address:cues.awaken,steps:n?[drawN(s.owner,n)]:[]};
}
export function afterJuyi(g:Game,s:State,at:number){
  if(s.awakening!==at || s.awakened)return;
  delete s.awakening;
  if(g.players[s.owner].life==="dead")return;
  s.awakened=true;
  return [dan.benghuai,dan.weizhong];
}

export function canBenghuai(g:Game,owner:number,awakened:boolean):boolean{
  return awakened && active(g,owner,"崩坏") && g.turn.seat===owner && g.turn.phase==="end" &&
    !g.turn.skipped.includes("end") && g.players.some(t=>t.life==="alive" && t.hp<g.players[owner].hp);
}
// Reuse the native mandatory two-way pick. Neither branch is a cancellation.
export function benghuai(g:Game,s:State,key:string,phaseId:number){
  if(key!==dan.benghuai || s.lastEnd===phaseId || !canBenghuai(g,s.owner,s.awakened))return;
  s.lastEnd=phaseId;
  return {address:cues.decline,step:job(s.owner,"崩坏")};
}

// Feed actual committed changes, including those caused by other skills,
// once per event regardless of magnitude. A regular HP loss is not growth.
export function weizhong(g:Game,s:State,key:string,e:GameEvent){
  if(key!==dan.weizhong || !s.awakened || !active(g,s.owner,"威重") ||
    e.type!=="gainMaxHp" && e.type!=="loseMaxHp" || e.actor!==s.owner ||
    e.amount<=0 || e.seq<=s.changeSeq)return;
  s.changeSeq=e.seq;
  return {address:cues.draw,step:drawN(s.owner,1)};
}
