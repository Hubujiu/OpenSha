import type {Game} from "../model.ts";
import {resolveEffect} from "../effects.ts";
import {zoneOptions} from "../use.ts";
import {def,draw} from "../zones.ts";
import {has,muted} from "./loadout.ts";
import {changeStance} from "./vows.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp,type TrialBinding} from "./h1-07.ts";

export const jieYanYan={
  versionKey:"msgs-16945-classic",skillIds:["sk-16950"],mode:"双势力试验",stage:0,
  hp:4,maxHp:4,revision:40985,
} as const;

type Side="yang"|"yin";
type Trial=Game & {h1Yan?:{initial:"群"|"蜀";side:Side;seen:number}};

// A distinct native trial slot. Do not equip the ordinary 拒战 listener.
function profile(g:Trial,b:TrialBinding){
  if(b.versionKey!==jieYanYan.versionKey || !trialStamp(g,b) || g.result || g.draft)return;
  const p=g.players[b.owner],seat=g.scenario.seats[b.owner],f=seat?.general?.faction;
  if((f!=="蜀" && f!=="群") || seat.maxHp!==4 || p.life!=="alive" || p.concealed ||
    p.withheld==="拒战" || muted(p) || g.players.some(q=>has(q,"拒战")))return;
  for(const h of [seat.general,p.general]){
    if(h?.name!=="界严颜" || h.gender!=="男" || h.hp!==4 || h.faction!==f ||
      h.skills.length || h.portable?.length)return;
  }
  return f;
}

export function startYan(g:Trial,b:TrialBinding){
  const initial=profile(g,b);
  if(!initial || g.h1Yan || g.players[b.owner].yin!==undefined || g.resolving.length ||
    g.events.some(e=>e.type==="play"))return false;
  g.h1Yan={initial,side:initial==="蜀"?"yin":"yang",seen:0};
  g.players[b.owner].yin=initial==="蜀";
  return true;
}

// Accept only a paid single-target Slash in its original lifecycle. Multiple
// targets require a ruling on which occurrences count and are not simulated.
export function yanWindow(g:Trial,b:TrialBinding){
  const stamp=trialStamp(g,b),s=g.h1Yan,e=g.stack.at(-1);
  if(!stamp || !s || s.initial!==profile(g,b) || g.prompt ||
    !["yin","yang"].includes(s.side) || !Number.isSafeInteger(s.seen) || s.seen<0 ||
    g.players[b.owner].yin!==(s.side==="yin") || e?.kind!=="time")return;
  const yang=s.side==="yang";
  if(e.point!==(yang?"成为目标后":"指定目标后"))return;
  const {actor,target,card,as,materials,extra,chosen,stance}=e.use;
  if(stance || target==null || actor===target || extra?.length || (chosen?.length??0)>1 ||
    g.players[actor]?.life!=="alive" || g.players[target]?.life!=="alive" ||
    !g.scenario.cards[card] || !g.stack.some(x=>x.kind==="target" && x.use.actor===actor &&
      x.use.target===target && x.use.card===card && x.use.as===as))return;
  const physical=materials??[card];
  if(!physical.length || !physical.every(id=>g.resolving.includes(id) &&
    g.stack.some(x=>x.kind==="settle" && x.card===id)))return;
  const effect=def(g,e.use).effect;
  if(effect.kind!=="attack" || effect.aim!=="other")return;
  const personal=b.owner===(yang?target:actor),ordinal=s.seen+1;
  const eligible=personal || ordinal===3;
  const options=!eligible?[]:yang?["各摸一张"]:zoneOptions(g,b.owner,target,true,false).map(o=>o.label);
  return {stamp,depth:g.stack.length,actor,target,card,as,branch:s.side,ordinal,options,
    momentumPending:personal && ordinal===3};
}
type Window=NonNullable<ReturnType<typeof yanWindow>>;
function validate(g:Trial,b:TrialBinding,data:unknown){
  const w=yanWindow(g,b);
  if(w && JSON.stringify(w)===JSON.stringify(data))return w;
}
export function saveYan(g:Trial,b:TrialBinding,w:Window){
  return saveTrial(g,b,validate(g,b,w));
}
export function restoreYan(g:Trial,b:TrialBinding,raw:string){
  return loadTrial(g,b,raw,data=>validate(g,b,data));
}

// The caller dispatches all other timing frames. Never pop this one twice.
// The intersection is reserved pending a version-specific momentum ruling.
export function answerYan(g:Trial,b:TrialBinding,input:Window,actor:number,choice:number|"pass"){
  const w=validate(g,b,input),s=g.h1Yan,e=g.stack.at(-1);
  if(!w || !s || actor!==b.owner || e?.kind!=="time")return;
  if(choice!=="pass"){
    if(!Number.isSafeInteger(choice) || !w.options[choice])return;
    if(w.momentumPending)return "momentum-pending";
  }
  const take=choice!=="pass" && w.branch==="yin"?zoneOptions(g,actor,w.target,true,false)[choice]?.steps[0]:undefined;
  if(choice!=="pass" && w.branch==="yin" && take?.kind!=="take")return;
  g.stack.pop();
  resolveEffect(g,e);
  if(choice==="pass"){
    g.h1Yan={...s,seen:w.ordinal};
    return "pass";
  }
  recordSkill(g,b,"sk-16950",w.branch);
  const defensive=w.branch==="yang";
  if(defensive){
    draw(g,g.players[actor],1);
    draw(g,g.players[w.actor],1);
  }else if(take?.kind==="take"){
    resolveEffect(g,take);
    // A flip on 指定目标后 must not open a second window for the same Slash.
    const next=g.stack.at(-1);
    if(next?.kind==="time" && next.point==="成为目标后" && next.use.actor===w.actor &&
      next.use.target===w.target && next.use.card===w.card)g.stack[g.stack.length-1]={...next,use:{...next.use,stance:true}};
  }
  changeStance(g,{kind:"stance",actor,target:defensive?w.actor:w.target,defensive});
  g.h1Yan={...s,side:defensive?"yin":"yang",seen:0};
  return w.branch;
}
