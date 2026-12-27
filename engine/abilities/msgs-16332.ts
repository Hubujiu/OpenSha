import type {Game} from "../model.ts";
import {discard} from "../movement.ts";
import {seatOrder} from "../rules.ts";
import {detach,emit,randomIndex} from "../zones.ts";
import {linkUp} from "./chain.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp,type TrialBinding} from "./h1-07.ts";
import {muted} from "./loadout.ts";

export const heiWuChang={
  versionKey:"msgs-16332-classic",skillIds:["sk-16334","sk-16336","sk-16341"],
  mode:"驱鬼逐邪",stage:3,hp:9,maxHp:9,revision:36407,
} as const;

type TrialGame=Game & {h1HeiDiscard?:number;h1HeiEnd?:number;h1HeiPrepare?:number};
function active(g:Game,b:TrialBinding){
  const stamp=trialStamp(g,b),p=g.players[b.owner];
  if(stamp && b.versionKey===heiWuChang.versionKey && !g.result && !g.prompt &&
    p.life==="alive" && !p.concealed && !muted(p) && g.turn.seat===b.owner)return stamp;
}
function phase(g:TrialGame,b:TrialBinding,name:"end"|"prepare"){
  const e=g.events[g.events.length-1];
  if(g.turn.phase!==name || g.turn.skipped.includes(name) || !e || !("actor" in e) || e.actor!==b.owner ||
    e.turn!==g.turn.number || e.seq!==g.sequence)return;
  if(e.type==="phase" && e.phase===name)return "entry";
  if(name==="prepare" && e.type==="discard" && g.h1HeiDiscard===e.seq)return "afterDiscard";
}

// Mandatory before optional preparation. The marker preserves the same
// preparation window through the skill and discard events, even after a save.
export function trickery(g:TrialGame,b:TrialBinding,seq:number){
  if(!active(g,b) || seq!==g.sequence || phase(g,b,"prepare")!=="entry")return false;
  const p=g.players[b.owner];
  if(!p.delays.length || p.withheld==="诡计" || !recordSkill(g,b,"sk-16334","base"))return false;
  const {card}=p.delays[randomIndex(g,p.delays.length)];
  discard(g,card,detach(g,p,card,true,"discard"));
  emit(g,{type:"discard",actor:b.owner,card});
  g.h1HeiDiscard=g.sequence;
  return true;
}

export function heiWindow(g:TrialGame,b:TrialBinding){
  const stamp=active(g,b),p=g.players[b.owner];
  if(!stamp || p.pressure)return;
  const seats=seatOrder(g,b.owner).filter(i=>g.players[i].life==="alive");
  const prepare=phase(g,b,"prepare");
  const common={stamp,depth:g.stack.length,closed:false};
  if(prepare && g.h1HeiPrepare!==g.turn.number && p.withheld!=="吸星"){
    if(prepare==="entry" && p.delays.length && p.withheld!=="诡计")return;
    const targets=seats.filter(i=>i!==b.owner && g.players[i].linked);
    if(targets.length)return {...common,skillId:"sk-16341" as const,targets};
  }
  if(phase(g,b,"end") && g.h1HeiEnd!==g.turn.number && p.withheld!=="索命"){
    const targets=seats.filter(i=>!g.players[i].linked);
    if(targets.length)return {...common,skillId:"sk-16336" as const,targets};
  }
}
type Window=NonNullable<ReturnType<typeof heiWindow>>;
function validate(g:Game,b:TrialBinding,state:unknown){
  const w=heiWindow(g,b);
  if(w && JSON.stringify(w)===JSON.stringify(state))return w;
}
export function saveHei(g:Game,b:TrialBinding,w:Window){
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreHei(g:Game,b:TrialBinding,raw:string){
  return loadTrial(g,b,raw,state=>validate(g,b,state));
}

export function answerHei(g:TrialGame,b:TrialBinding,w:Window,actor:number,targets:readonly number[]|null){
  const current=validate(g,b,w);
  if(!current || actor!==b.owner)return false;
  const drain=current.skillId==="sk-16341";
  if(targets!==null){
    if(!Array.isArray(targets) || !targets.length || (drain && targets.length!==1) ||
      new Set(targets).size!==targets.length || !Array.from(targets).every(i=>current.targets.includes(i)) ||
      !recordSkill(g,b,current.skillId,"base"))return false;
  }
  w.closed=true;
  if(drain)g.h1HeiPrepare=g.turn.number;
  else g.h1HeiEnd=g.turn.number;
  if(targets===null)return "declined";
  if(drain){
    // LIFO keeps rescue, propagated hits and reactions ahead of recovery.
    g.stack.push({kind:"heal",actor,amount:1},
      {kind:"damage",source:actor,target:targets[0],nature:"thunder",damage:1,spread:true});
  }else{
    for(const i of current.targets)if(targets.includes(i))linkUp(g,g.players[i]);
  }
  return "resolved";
}
