import {exactSeat} from "./h108.ts";
// SP Sun also binds at first turn after the five-seat identity draft.
import type {Game,Effect} from "../model.ts";
import {trialVitals} from "../health.ts";
import {heal,damage} from "../damage.ts";
import {pick} from "../zones.ts";
import {detach,draw,emit,randomIndex} from "../zones.ts";
import {gear,receive} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {cost,payment} from "./payment.ts";

const sp="msgs-3004-classic",fu="msgs-3931-classic",zhou="msgs-3899-classic";
export const profilesA=[
  {versionKey:sp,name:"SP孙尚香",gender:"女",hp:3,revision:41422,skills:["良助","返乡"]},
  {versionKey:fu,name:"傅肜",gender:"男",hp:4,revision:41681,skills:["血卫","烈斥"]},
  {versionKey:zhou,name:"周群",gender:"男",hp:3,revision:41762,skills:["天算"]},
] as const;
export const lots=["上上签","上签","中签","下签","下下签"] as const;
type Lot=typeof lots[number];
export type State={
  offer?:"aid"|"loss"; losses?:number;
  owner:number;versionKey:string;matchId:string;cursor:number;
  patients:number[];awake:boolean;lossRevision:number;lossIndex:number;
  guard?:{target:number;turn:number;seq:number};
  round?:number;lot?:{face:Lot;turn:number;seq:number;target?:number;done:boolean};
};
type Board=Game & {h108a?:State};
export function sunTable(g:Game){
  return !!g.scenario.identity || (g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===sp);
}
function profile(g:Board,owner:number,key:string){
  if(key===sp && g.scenario.ranked)return sunTable(g) && !g.draft && g.result===null &&
    g.players[owner]?.seat===owner && g.players[owner].general===g.scenario.ranked && exactSeat(g,owner,key);
  if(!Number.isSafeInteger(owner) || g.players[owner]?.seat!==owner || g.scenario.contest ||
    (!g.scenario.training && !g.scenario.identity) || g.draft || g.result)return false;
  const row=profilesA.find(r=>r.versionKey===key);
  if(!row || !exactSeat(g,owner,key))return false;
  const initial=g.scenario.identity?g.scenario.identity.generals.find(h=>h.versionKey===key):g.scenario.seats[owner]?.general;
  for(const h of [initial,g.players[owner].general]){
    if(h?.versionKey!==key || h.name!==row.name || h.faction!=="蜀" || h.hp!==row.hp || h.gender!==row.gender ||
      h.portable?.length || JSON.stringify(h.skills)!==JSON.stringify(g.players[owner].general!.skills))return false;
  }
  return true;
}
export function bindA(g:Board,owner:number,versionKey:string,matchId:string){
  if(g.h108a || typeof matchId!=="string" || !matchId.trim() || !profile(g,owner,versionKey) ||
    g.players[owner].concealed || g.players[owner].life!=="alive")return false;
  g.h108a={owner,versionKey,matchId,cursor:-1,patients:[],awake:false,lossRevision:-1,lossIndex:-1};
  return true;
}
function active(g:Board,key:string,skill:string,dying=false){
  const s=g.h108a;
  if(!s || s.versionKey!==key || !profile(g,s.owner,key))return;
  const p=g.players[s.owner];
  if(p.life!==(dying?"dying":"alive") || p.concealed || muted(p) || p.withheld===skill)return;
  return s;
}
function announce(g:Board,s:State,name:string,skillId:string){
  const origin=s.versionKey==="msgs-3004-classic" && skillId==="sk-3007"
    ? {versionKey:s.versionKey,skillId,sourceId:"derived",branchId:"base"} as const
    : {versionKey:s.versionKey,skillId,sourceId:"printed",branchId:"base"} as const;
  const e={type:"skill" as const,actor:s.owner,name,origin};
  emit(g,e);
}
// Paired with an independently trusted private Game snapshot; never accept
// client-supplied private marks or use the envelope to authenticate a save.
export function saveA(g:Board){
  const s=g.h108a;
  if(s && profile(g,s.owner,s.versionKey))return JSON.stringify(["H108A/1",g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn.number,g.turn.seat,g.turn.phase,g.turn.round,g.rng,s,g.prompt,g.transfers,g.stack,
    g.players.map(p=>[p.life,p.hp,p.maxHp,p.hand,p.equipment,p.delays])]);
}
export function restoreA(g:Board,raw:string){
  if(typeof raw==="string" && saveA(g)===raw)return g;
}
function prepare(g:Board,s:State,seq:number){
  const e=g.events.at(-1);
  return !g.prompt && g.turn.seat===s.owner && g.turn.phase==="prepare" && g.sequence===seq &&
    e?.type==="phase" && e.seq===seq && e.actor===s.owner && e.phase==="prepare" && e.turn===g.turn.number;
}

export function liangzhu(g:Board,actor:number,seq:number,choice:"self"|"patient"|"pass"){
  const s=active(g,sp,"良助"),e=g.events.at(-1);
  if(!s || s.awake || actor!==s.owner || g.prompt || seq<=s.cursor || g.sequence!==seq ||
    e?.type!=="heal" || e.seq!==seq || e.turn!==g.turn.number || e.actor!==g.turn.seat ||
    g.turn.phase!=="play" || e.amount<=0 || !["self","patient","pass"].includes(choice))return false;
  const d=g.changes[e.actor].at(-1);
  if(d?.kind!==2 || d.amount!==e.amount || g.players[e.actor].life==="dead")return false;
  const next={...s,cursor:seq};
  g.h108a=next;
  if(choice==="pass")return true;
  return award(g,next,e.actor,choice);
}
function award(g:Board,next:State,patient:number,choice:"self"|"patient"){
  const s=next;
  announce(g,s,"良助","sk-3641");
  const recipient=g.players[choice==="self"?s.owner:patient],before=recipient.hand.length;
  draw(g,recipient,choice==="self"?1:2);
  if(choice==="patient" && recipient.hand.length>before && !s.patients.includes(patient))
    g.h108a={...next,patients:[...s.patients,patient]};
  return true;
}
export function fanxiang(g:Board,seq:number){
  const s=active(g,sp,"返乡");
  if(!s || s.awake || !prepare(g,s,seq) ||
    !s.patients.some(a=>g.players[a]?.life==="alive" && g.players[a].hp<g.players[a].maxHp))return false;
  const p=g.players[s.owner],delta={kind:5,amount:1};
  const cap=trialVitals({hp:p.hp,cap:p.maxHp,life:0},delta,true).cap;
  announce(g,s,"返乡","sk-3642");
  p.maxHp=cap;
  p.spent=[...p.spent??[],sp+"/sk-3642"];
  emit(g,{type:"gainMaxHp",actor:s.owner,amount:1});
  g.changes[p.seat].push(delta);
  heal(g,p,1);
  g.h108a={...s,awake:true,lossRevision:g.revision,lossIndex:g.transfers.length-1};
  return true;
}
// index is the host's ordered movement-ledger index within this revision.
export function xiaoji(g:Board,actor:number,index:number,accept:boolean){
  const s=active(g,sp,"枭姬"),t=g.transfers[index];
  if(!s?.awake || g.prompt || actor!==s.owner || !Number.isSafeInteger(index) || typeof accept!=="boolean" ||
    t?.src!==gear(actor) || t.dst===t.src || g.revision<s.lossRevision ||
    (g.revision===s.lossRevision && index<=s.lossIndex))return false;
  g.h108a={...s,lossRevision:g.revision,lossIndex:index};
  if(accept){
    rewardLoss(g,s);
  }
  return true;
}

function rewardLoss(g:Game,s:State){
  announce(g,s,"枭姬","sk-3007");
  draw(g,g.players[s.owner],2);
}

// Reserve the host receipt before crossing a prompt/revision boundary.
export function aidWindow(g:Game){
  const s=g.h108a;
  if(sunTable(g) && s?.versionKey===sp && !s.offer && liangzhu(g,s.owner,g.sequence,"pass"))
    g.h108a={...g.h108a!,offer:"aid"};
}
export function sunWindow(g:Game){
  const s=g.h108a;
  if(!sunTable(g) || s?.versionKey!==sp || g.prompt)return;
  if(!s.offer && s.awake){
    let losses=s.losses??0;
    const from=s.lossRevision===g.revision?s.lossIndex+1:0;
    for(let i=from;i<g.transfers.length;i++){
      if(xiaoji(g,s.owner,i,false))losses++;
    }
    if(losses)g.h108a={...g.h108a!,offer:"loss",losses:losses-1};
  }
  const offer=g.h108a?.offer;
  if(!offer)return;
  const option=(choice:"self"|"patient"|"draw"|"pass",label:string,priority:number)=>
    ({label,priority,steps:[{kind:"sun" as const,choice}]});
  pick(g,s.owner,offer==="aid"?"良助":"枭姬",[
    ...(offer==="aid"?[option("patient","令回复者摸两张牌",3),option("self","自己摸一张牌",2)]:
      [option("draw","摸两张牌",3)]),option("pass","放弃",0)]);
}
export function sunAnswer(g:Game,choice:"self"|"patient"|"draw"|"pass"){
  const s=g.h108a;
  if(!s?.offer)throw Error("Missing Sun receipt");
  const {offer,...next}=s;
  g.h108a=next;
  if(choice==="pass")return;
  if(offer==="loss" && choice==="draw")rewardLoss(g,next);
  else if(offer==="aid" && choice!=="draw")award(g,next,g.turn.seat,choice);
  else throw Error("Wrong Sun answer");
}

function current(g:Board,owner:number,a:{turn:number;seq:number}){
  if(g.turn.number===a.turn)return true;
  if(g.turn.number<a.turn || g.turn.seat===owner || (g.events[0]?.seq??Infinity)>a.seq+1)return false;
  return !g.events.some(e=>e.seq>a.seq && e.type==="turn" && e.actor===owner);
}
export function xuewei(g:Board,actor:number,seq:number,target:number|null){
  const s=active(g,fu,"血卫");
  if(!s || actor!==s.owner || !prepare(g,s,seq) || seq<=s.cursor || target===actor ||
    (target!==null && (!Number.isSafeInteger(target) || g.players[target]?.life!=="alive")))return false;
  g.h108a={...s,cursor:seq,guard:target===null?undefined:{target,turn:g.turn.number,seq}};
  if(target!==null)announce(g,s,"血卫","sk-3935");
  return true;
}
type Hit=Extract<Effect,{kind:"damage"}>;
function hit(g:Board){
  const step=g.stack.at(-1),e=step?.kind==="applyDamage"?step.hit:undefined;
  if(!g.prompt && e?.kind==="damage" && g.players[e.target]?.life==="alive" &&
    Number.isSafeInteger(e.damage) && e.damage>0 && (e.source===null || g.players[e.source]))return e;
}
// Replace once, schedule retaliation below the replacement and any rescue.
export function weiDamage(g:Board){
  const s=active(g,fu,"血卫"),e=hit(g);
  if(!s?.guard || !e || s.guard.target!==e.target || !current(g,s.owner,s.guard))return false;
  g.stack.pop();
  g.h108a={...s,guard:undefined};
  const common={kind:"damage" as const,damage:e.damage,nature:e.nature,spread:true};
  if(e.source!==null && g.players[e.source].life==="alive")
    g.stack.push({...common,target:e.source,source:s.owner});
  g.stack.push({...common,target:s.owner,source:e.source});
  return true;
}
export function liechi(g:Board,actor:number,seq:number,card:number){
  const s=active(g,fu,"烈斥",true),e=g.events.at(-1),d=g.trace.at(-1);
  const r=g.stack.findLast(x=>x.kind==="rescue" && x.target===s?.owner);
  if(!s || g.prompt || seq!==g.sequence || e?.type!=="dying" || e.actor!==s.owner || e.seq!==seq ||
    r?.kind!=="rescue" || r.target!==s.owner || r.source!==actor || d?.point!=="濒死" ||
    d.actor!==s.owner || d.target!==actor || g.players[actor]?.life!=="alive" ||
    !owned(g.players[actor]).includes(card) || !canTake(g,actor,actor,false,card))return false;
  announce(g,s,"烈斥","sk-3939");
  payment(g,cost(actor,"烈斥",[card]));
  return true;
}

// The host supplies an explicit experimental pool. No verified weights are
// implied. The private extra slip is never persisted to a public event.
export function tiansuan(g:Board,actor:number,seq:number,pool:readonly Lot[],extra:Lot|null){
  const s=active(g,zhou,"天算");
  if(!s || s.owner!==actor || seq!==g.sequence || g.turn.phase!=="play" || g.turn.seat!==actor ||
    g.prompt?.kind!=="play" || g.prompt.actor!==actor || s.round===g.turn.round ||
    (s.lot && current(g,s.owner,s.lot)) || !Array.isArray(pool) || !lots.every(f=>pool.includes(f)) ||
    !Array.from(pool).every(f=>lots.includes(f)) || (extra!==null && !lots.includes(extra)))return;
  const bag=extra===null?pool:[...pool,extra];
  const face=bag[randomIndex(g,bag.length)];
  announce(g,s,"天算","sk-3902");
  g.h108a={...s,round:g.turn.round,lot:{face,turn:g.turn.number,seq:g.sequence,done:false}};
  return face;
}
function pending(g:Board,actor:number){
  const s=active(g,zhou,"天算");
  if(s?.owner===actor && s.lot && !s.lot.done && s.lot.turn===g.turn.number &&
    g.turn.phase==="play" && g.turn.seat===actor && g.prompt?.kind==="play" && g.prompt.actor===actor &&
    g.sequence===s.lot.seq)return {...s,lot:s.lot};
}
// Private only. null is a blind hand take; only 上上签 grants hand inspection.
export function lotChoices(g:Board,actor:number){
  const s=pending(g,actor),target=s?.lot.target;
  if(!s || target==null || g.players[target]?.life!=="alive")return;
  const p=g.players[target],top=s.lot.face==="上上签";
  const hand=top?p.hand.slice():undefined;
  const options:(number|null)[]=[];
  if(actor!==target && p.hand.length && canTake(g,actor,target,true,null))
    options.push(...(top?p.hand:[null]));
  for(const id of [...Object.values(p.equipment),...(top?p.delays.map(d=>d.card):[])])
    if(canTake(g,actor,target,true,id))options.push(id);
  return {hand,options};
}
export function assignLot(g:Board,actor:number,seq:number,target:number){
  const s=pending(g,actor);
  if(!s || s.lot.target!=null || g.sequence!==seq || !Number.isSafeInteger(target) ||
    g.players[target]?.life!=="alive")return false;
  const done=s.lot.face!=="上上签" && s.lot.face!=="上签";
  const next={...s,lot:{...s.lot,target,done}};
  g.h108a=next;
  if(!done && !lotChoices(g,actor)?.options.length)next.lot.done=true;
  return true;
}
export function takeLot(g:Board,actor:number,seq:number,index:number){
  const s=pending(g,actor),menu=lotChoices(g,actor),target=s?.lot.target;
  if(!s || target==null || seq!==g.sequence || !menu || !Number.isSafeInteger(index) ||
    index<0 || index>=menu.options.length)return false;
  const p=g.players[target],choice=menu.options[index];
  const id=choice??p.hand[randomIndex(g,p.hand.length)],hidden=p.hand.includes(id);
  g.h108a={...s,lot:{...s.lot,done:true}};
  receive(g,g.players[actor],id,detach(g,p,id));
  emit(g,{type:"take",actor,target,card:hidden?null:id,obtain:true});
  return true;
}
export function lotOf(g:Board,target:number){
  const s=g.h108a;
  if(s?.versionKey===zhou && profile(g,s.owner,zhou) && s.lot?.done &&
    s.lot.target===target && current(g,s.owner,s.lot))return s.lot.face;
}
// Use the final declared card name (including conversions) before payment.
export function lotAllows(g:Board,actor:number,face:string){
  return lotOf(g,actor)!=="下下签" || (face!=="桃" && face!=="酒");
}
export function lotDamage(g:Board){
  const e=hit(g);
  if(!e)return false;
  const f=lotOf(g,e.target);
  if(!f)return false;
  g.stack.pop();
  if(f==="上上签")return true;
  const adjusted:Hit={...e,damage:f==="上签" || f==="中签"?1:e.damage+1,
    nature:f==="中签"?"fire":e.nature};
  const seq=g.sequence;
  damage(g,adjusted);
  if(f==="上签" && g.players[e.target].life!=="dead" &&
    g.events.some(v=>v.seq>seq && v.type==="damage" && v.actor===e.target && v.amount===1))
    draw(g,g.players[e.target],1);
  return true;
}
