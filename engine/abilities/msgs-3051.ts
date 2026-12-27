import type { Scenario } from "../cards.ts";
import { submit, type Match } from "../match.ts";
import type { Action } from "../model.ts";
import { sealScenario } from "../ruleset/pack.ts";

// 3051@41441, 3052@40028. Reuse nzry_juzhan in vows.ts, including its
// in-flight slash continuation, zone restrictions and turn-local bans.
export const yanyan={
  versionKey:"msgs-3051-classic",name:"严颜",version:"经典",skills:{"sk-3052":"拒战"},
} as const;
const address={kind:"skill",versionKey:yanyan.versionKey,skillId:"sk-3052",sourceId:"printed"} as const;
export const juzhan={
  yang:{...address,branchId:"yang"},yin:{...address,branchId:"yin"},
} as const;

type Result={match:Match;event?:{
  matchId:string;seq:number;committed:true;visibility:"public";address:typeof juzhan[keyof typeof juzhan];
}};

// Explicit, face-up native bench binding only. Recreate before restore.
// Distinct save identity keeps historical training games unversioned.
export function bindYanyan(base:Scenario,key:string,seat:number){
  const p=base.seats[seat],h=p?.general;
  if(key!==yanyan.versionKey||!base.training||base.identity||base.contest||
    !Number.isSafeInteger(seat)||h?.name!==yanyan.name||h.faction!=="蜀"||
    h.hp!==4||p.maxHp!==4||h.gender!=="男"||h.skills.length!==1||
    h.skills[0]!==yanyan.skills[address.skillId]||h.portable?.length)
    throw Error("Invalid 严颜 training profile");
  const scenario=sealScenario({...base,id:base.id+"-"+key+"-"+seat});

  function advance(previous:Match,action:Action,matchId:string):Result{
    const g=previous.state,q=g.prompt;
    if(g.scenario!==scenario)throw Error("Different 严颜 trial");
    const match=submit(previous,action);
    if(q?.kind!=="pick"||q.actor!==seat||action.type!=="choose")return {match};
    const flip=q.options[action.index].steps.find(s=>s.kind==="stance");
    if(flip?.kind!=="stance"||flip.actor!==seat)return {match};
    const log=match.state.events.find(e=>e.seq>g.sequence&&e.type==="skill"&&
      e.actor===seat&&e.name===yanyan.skills[address.skillId]);
    if(!log)return {match};
    return {match,event:{matchId,seq:log.seq,committed:true,visibility:"public",
      address:flip.defensive?juzhan.yang:juzhan.yin}};
  }
  return {scenario,advance};
}
