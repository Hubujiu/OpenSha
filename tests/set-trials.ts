import {pilotIdentity} from "../standard/hero-pilot.ts";
import type {Game} from "../engine/model.ts";
import {commitSet,accountRank} from "../engine/atomic/sets.ts";
import type {RankState} from "../engine/atomic/sets.ts";
import {rankRelation,rankFor,setAction} from "../engine/skill-dsl/set-book.ts";
import {catalogHero} from "../content/hero-catalog.ts";
export const wangJun={versionKey:"msgs-4743-classic",skillIds:["sk-4744","sk-4745"]} as const;
export const fleetSkills=wangJun.skillIds.map((id,index)=>({
  id,key:wangJun.versionKey+"/"+id,title:index===0?"筑舰":"断索",min:index===0?2:1,
}));
export const peiXiu={versionKey:"msgs-4367-classic",skillIds:["sk-4369","sk-4368"]} as const;
export const [atlasKey,grantKey]=peiXiu.skillIds.map(id=>peiXiu.versionKey+"/"+id);
export const sima="msgs-3602-classic";
export const qu={id:"sk-3610",key:sima+"/sk-3610",title:"去疾"};

// The old standalone tests use neutral training profiles. Bind their
// disjoint decks to the actual installed owner before invoking the runtime.
function bind(g:Game,version:string){
  g.scenario={...g.scenario,identity:pilotIdentity(5,version).identity};
  g.players[g.turn.seat].general=catalogHero(version).general;
}
export function fleetPhase(g:Game,versionKey:string){
  bind(g,versionKey);return {versionKey,actor:g.turn.seat};
}
export function fleet(g:Game,s:ReturnType<typeof fleetPhase>,seq:number,skill:string,targets:number[]){
  const a=setAction(s.versionKey+"/"+skill);
  return !!a&&g.prompt?.kind==="play"&&commitSet(g,{kind:"setStep",id:a.id,actor:s.actor,seq,targets,cards:[]});
}
export function bindRank(g:Game){bind(g,peiXiu.versionKey);}
export function scale(s:RankState,n:number){return rankRelation(rankFor(s.versionKey),s.previous,n);}
export const atlasUse=accountRank;
export function grant(g:Game,s:RankState,seq:number,cards:number[]){
  const a=setAction(s.versionKey+"/"+peiXiu.skillIds[1]);
  return !!a&&g.prompt?.kind==="play"&&commitSet(g,{kind:"setStep",id:a.id,actor:s.actor,seq,targets:[],cards});
}
