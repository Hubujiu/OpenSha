import type { Game, Use } from "../model.ts";
import { commit } from "../use.ts";
import { discard } from "../movement.ts";
import { clearZones, detach, draw, emit } from "../zones.ts";
import { heal } from "../damage.ts";
import { rule } from "../vm.ts";
import { permissions } from "../ruleset/permissions.ts";
import { forbidden, printed, spendOnce, spent } from "./filters.ts";
import { muted } from "./loadout.ts";

// 1786@33809, 4652@20689, 4654@22256. Do not alias the old 庞统.
export const pangTong = {
  versionKey:"msgs-1786-classic",name:"界庞统",version:"经典",
  skills:{"sk-4652":"连环","sk-4654":"涅槃"},
} as const;
type Skill=keyof typeof pangTong.skills;
const chain="铁索连环";
function cue(skillId:Skill,branchId:string){
  return {versionKey:pangTong.versionKey,sourceId:"printed",kind:"skill",skillId,branchId} as const;
}

// One trusted window per play decision, declared card or dying event. The
// host persists it privately with the game. Never infer a binding by name.
export type PhoenixWindow={
  versionKey:string; owner:number; revision:number; closed?:boolean;
};
function ready(g:Game,w:PhoenixWindow,id:Skill){
  const p=g.players[w.owner];
  return w.versionKey===pangTong.versionKey && !w.closed && g.revision===w.revision &&
    g.result===null && !g.draft && !!p && p.life!=="dead" && !p.concealed && !muted(p) &&
    !p.pressure && p.withheld!==pangTong.skills[id];
}
function playing(g:Game,owner:number){
  return g.players[owner].life==="alive" && g.turn.phase==="play" && g.turn.seat===owner &&
    g.prompt?.kind==="play" && g.prompt.actor===owner;
}
function allowed(g:Game,u:Use,seat:number){
  const face=g.scenario.cards.find(c=>c.name===chain),q=g.players[seat];
  return !!face && q?.life==="alive" && !forbidden(g,g.players[u.actor],q,face,u.materials??[u.card]);
}

// The second clause also applies to an already authorized printed, converted
// or out-of-turn use. Call once before commit, never for a recast.
export function addLink(g:Game,w:PhoenixWindow,u:Use,seat:number|null){
  if(!ready(g,w,"sk-4652") || u.actor!==w.owner || (u.as??g.scenario.cards[u.card]?.name)!==chain ||
      u.target===null || (u.extra?.length??0)>1)return;
  if(seat===null){w.closed=true;return;}
  if(!allowed(g,u,seat) || u.target===seat || u.extra?.includes(seat))return;
  w.closed=true;
  u.extra=[...u.extra??[],seat];
  return cue("sk-4652","extra");
}

type Choice={type:"recast"}|{type:"use";targets:number[]};
// Private proposal before play. Non-club printed chains with one or two
// targets stay on the ordinary path. All targets share one physical cost.
export function lianhuan(g:Game,w:PhoenixWindow,card:number,choice:Choice|null){
  const actor=w.owner,p=g.players[actor];
  if(!ready(g,w,"sk-4652") || !playing(g,actor))return;
  if(choice===null){w.closed=true;return;}
  if(g.turn.lockedHand===actor || !p.hand.includes(card))return;
  const face=g.scenario.cards.find(c=>c.name===chain);
  const natural=g.scenario.cards[card].name===chain;
  if(!face || !natural && printed(g,p,card).suit!=="♣")return;
  const permit=permissions(g,actor);
  if(permit && !permit(choice.type,face,{card}))return;
  if(choice.type==="recast"){
    if(natural)return; // already legal without the skill
    w.closed=true;
    g.prompt=null;
    g.stack.push({kind:"resume"},{kind:"draw",actor,count:1});
    discard(g,card,detach(g,p,card));
    emit(g,{type:"recast",actor,card});
    return cue("sk-4652","recast");
  }
  const list=choice.targets;
  if(!list.length || list.length>3 || natural && list.length<3 || new Set(list).size!==list.length)return;
  const use:Use={actor,card,target:list[0],extra:list.slice(1,2),...(natural?{}:{as:chain})};
  if(list.some(s=>!allowed(g,use,s)))return;
  const address=list.length===3 ? addLink(g,w,use,list[2]) : cue("sk-4652","use");
  if(!address)return;
  w.closed=true;
  g.prompt=null;
  commit(g,use);
  return address;
}

// Hook dying before rescue prompts, or the owner's normal play decision.
// Spend once across both timings. Unlike oldniepan, reset statuses last.
export function niepan(g:Game,w:PhoenixWindow,accept:boolean){
  const actor=w.owner,p=g.players[actor];
  if(!ready(g,w,"sk-4654") || spent(p,"涅槃"))return;
  const dying=p.life==="dying" && p.hp<=0;
  if(!dying && !playing(g,actor))return;
  w.closed=true;
  if(!accept)return;
  spendOnce(p,"涅槃");
  clearZones(g,p);
  draw(g,p,3);
  heal(g,p,rule("refill",3,p.maxHp,p.hp));
  if(p.linked){
    p.linked=false;
    emit(g,{type:"link",actor,active:false});
  }
  if(p.faceDown){
    p.faceDown=false;
    emit(g,{type:"flip",actor,active:false});
  }
  return cue("sk-4654",dying?"dying":"play");
}
