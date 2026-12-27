// Isolated, native Game hooks. No public registration or changes to legacy saves.
import type {Action,Game,Use} from "../model.ts";
import {isBlack} from "../cards.ts";
import {legalActions,declarations,sameAction} from "../rules.ts";
import {damage,lose} from "../damage.ts";
import {trialVitals} from "../health.ts";
import {def,detach,emit,randomIndex,remove} from "../zones.ts";
import {receive,trash} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {resolveEffect} from "../effects.ts";
import {muted} from "./loadout.ts";
import {printed} from "./filters.ts";
import {cost,payment} from "./payment.ts";
import {exactSeat} from "./h109.ts";

const wu="msgs-13406-classic",lai="msgs-13385-classic",huo="msgs-13582-classic";
type Reveal={turn:number;seq:number;seats:number[];shown:Record<number,number>;open:boolean};
type State={
  owner:number;versionKey:string;matchId:string;
  strike?:{phase:string;count:number};group?:Reveal;used?:string;marked:number[];
  restricted?:string;spent?:number[];paid?:boolean;threats:number;last?:number;
};
type Board=Game & {h109a?:State};
type Play=Extract<Action,{type:"play"}>;
function valid(g:Board,owner:number,key:string){
  return [wu,lai,huo].includes(key) && Number.isSafeInteger(owner) && g.players[owner]?.seat===owner &&
    !g.draft && !g.result && !g.scenario.contest && !!(g.scenario.identity || g.scenario.training) && exactSeat(g,owner,key);
}
export function bindA(g:Board,owner:number,versionKey:string,matchId:string){
  if(g.h109a || !valid(g,owner,versionKey) || typeof matchId!=="string" || !matchId.trim() ||
    g.players[owner].life!=="alive" || g.players[owner].concealed)return false;
  g.h109a={owner,versionKey,matchId,marked:[],threats:0};
  return true;
}
function active(g:Board,key:string,skill:string){
  const s=g.h109a;
  if(!s || s.versionKey!==key || !valid(g,s.owner,key))return;
  const p=g.players[s.owner];
  if(p.life==="alive" && !p.concealed && !muted(p) && p.withheld!==skill)return s;
}
function announce(g:Board,s:State,name:string,skillId:string){
  const origin={versionKey:s.versionKey,skillId,sourceId:"printed",branchId:"base"};
  const e={type:"skill" as const,actor:s.owner,name,origin};
  emit(g,e);
}
export function saveA(g:Board){
  const s=g.h109a;
  if(s && valid(g,s.owner,s.versionKey))return JSON.stringify(["H109A/1",g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.rng,s,g.prompt,g.stack,g.players.map(p=>[p.life,p.hp,p.maxHp,p.hand,p.equipment]),g.discardPile]);
}
export function restoreA(g:Board,raw:string){
  if(typeof raw==="string" && saveA(g)===raw)return g;
}
function playing(g:Game,actor:number){
  return g.turn.seat===actor && g.turn.phase==="play" && g.prompt?.kind==="play" && g.prompt.actor===actor;
}
function phase(g:Game){
  const e=g.events.findLast(x=>x.type==="phase" && x.phase==="play" && x.turn===g.turn.number && x.actor===g.turn.seat);
  return g.turn.number+"/"+(e?.seq??0);
}
function timing(g:Game,actor:number,seq:number,when:"prepare"|"end"){
  const e=g.events.at(-1);
  return !g.prompt && g.turn.seat===actor && g.turn.phase===when && seq===g.sequence &&
    e?.type==="phase" && e.phase===when && e.actor===actor && e.turn===g.turn.number && e.seq===seq;
}
function slash(g:Game,use:Pick<Use,"card"|"as">){
  const e=def(g,use).effect;
  return e.kind==="attack" && e.aim==="other";
}
// Only a training projection may extend the ordinary legality/budget check.
// Ranked and identity callers must keep kernel authorization before commit.
function reach(g:Game){
  const cards=g.scenario.cards.map(c=>c.effect.kind==="attack" && c.effect.aim==="other"?
    {...c,effect:{...c.effect,ranged:false}}:c);
  return {...g,scenario:{...g.scenario,cards,attackLimit:g.scenario.attackLimit+1}};
}
export function jintaoPlays(g:Board,actor:number){
  const s=active(g,wu,"进讨");
  if(!s || s.owner!==actor || !playing(g,actor))return [];
  return legalActions(g.scenario.training?reach(g):g).filter((a):a is Play=>a.type==="play" && slash(g,a));
}
// Immediately after the paid play event, before dispatch. Preserve object
// sharing between target and time steps for the engine's targetCheck.
export function jintaoUse(g:Board,actor:number,card:number){
  const s=active(g,wu,"进讨"),e=g.events.at(-1);
  if(!s || s.owner!==actor || g.turn.phase!=="play" || g.turn.seat!==actor ||
    e?.type!=="play" || e.actor!==actor || e.card!==card || e.seq!==g.sequence || e.turn!==g.turn.number ||
    !g.resolving.includes(card) || !slash(g,e))return false;
  const id=phase(g),count=s.strike?.phase===id?s.strike.count+1:1;
  const replacements=new Map<Use,Use>();
  const stack=g.stack.map(step=>{
    if((step.kind!=="time" && step.kind!=="target") || step.use.card!==card ||
      step.use.actor!==actor || step.use.as!==e.as)return step;
    const u=step.use;
    if(!replacements.has(u))replacements.set(u,count===1?{...u,unanswerable:true}:
      count===2?{...u,bonus:(u.bonus??0)+1}:u);
    return {...step,use:replacements.get(u)!};
  });
  if(!replacements.size)return false;
  g.stack=stack;
  g.h109a={...s,strike:{phase:id,count}};
  announce(g,s,"进讨","sk-13408");
  return true;
}
export function jintao(g:Board,input:Action){
  if(!g.scenario.training)return false;
  const a=jintaoPlays(g,input.actor).find(x=>sameAction(x,input));
  if(!a)return false;
  const {actor,card,target,as,materials,extra}=a,scenario=g.scenario;
  g.prompt=null;
  g.scenario=reach(g).scenario;
  try{commit(g,{actor,card,target,as,materials,extra})}finally{g.scenario=scenario}
  jintaoUse(g,actor,card);
  return true;
}

export function laishou(g:Board){
  const s=active(g,lai,"来寿"),e=g.stack.at(-1);
  if(!s || g.prompt || e?.kind!=="applyDamage" || e.hit.target!==s.owner ||
    !Number.isSafeInteger(e.hit.damage) || e.hit.damage<=0)return false;
  const p=g.players[s.owner];
  if(p.maxHp>=9)return false;
  // Dry-run the real modifiers without changing the authoritative game.
  const probe:Game=JSON.parse(JSON.stringify(g));
  damage(probe,e.hit);
  const d=probe.events.find(x=>x.seq>g.sequence && x.type==="damage" && x.actor===s.owner);
  if(d?.type!=="damage" || d.amount<p.hp)return false;
  g.stack.pop();
  announce(g,s,"来寿","sk-13391");
  for(let i=0;i<d.amount;i++){
    const delta={kind:5,amount:1};
    p.maxHp=trialVitals({life:0,hp:p.hp,cap:p.maxHp},delta,true).cap;
    g.changes[s.owner].push(delta);
  }
  return true;
}
// The current kernel only admits dying-to-dead transitions. A trusted
// direct-death command is required. Do not fabricate damage, loss or rescue.
export function laishouDeath(g:Board,seq:number){
  const s=active(g,lai,"来寿");
  if(s && timing(g,s.owner,seq,"prepare") && g.players[s.owner].maxHp>=9)
    return {kind:"direct-death-required" as const,actor:s.owner,source:null,skillId:"sk-13391"};
}
export function luanqun(g:Board,actor:number,seq:number){
  const s=active(g,lai,"乱群");
  if(!s || actor!==s.owner || seq!==g.sequence || !playing(g,actor) || !g.players[actor].hand.length ||
    s.group || s.used===phase(g))return false;
  const seats=g.players.filter(p=>p.life==="alive" && p.hand.length).map(p=>p.seat);
  announce(g,s,"乱群","sk-13392");
  g.h109a={...s,used:phase(g),group:{turn:g.turn.number,seq:g.sequence,seats,shown:{},open:false}};
  return true;
}
function group(g:Board){
  const s=active(g,lai,"乱群"),r=s?.group;
  if(!s || !r || g.turn.number!==r.turn || g.sequence!==r.seq || !playing(g,s.owner) ||
    !r.seats.every(a=>g.players[a]?.life==="alive" && (r.shown[a]==null || g.players[a].hand.includes(r.shown[a]))))return;
  return {...s,group:r};
}
function black(g:Game,r:Reveal,actor:number){
  return isBlack(printed(g,g.players[actor],r.shown[actor]));
}
export function showA(g:Board,actor:number,card:number){
  const s=group(g);
  if(!s || s.group.open || !s.group.seats.includes(actor) || s.group.shown[actor]!=null ||
    !g.players[actor].hand.includes(card))return false;
  const r={...s.group,shown:{...s.group.shown,[actor]:card}};
  if(!r.seats.every(a=>r.shown[a]!=null)){
    g.h109a={...s,group:r};
    return true;
  }
  for(const a of r.seats)emit(g,{type:"reveal",actor:a,card:r.shown[a]});
  const marked=r.seats.filter(a=>black(g,r,a)!==black(g,r,s.owner));
  g.h109a={...s,marked:[...new Set([...s.marked,...marked])],group:{...r,open:true,seq:g.sequence}};
  return true;
}
export function gainA(g:Board,actor:number,ids:readonly number[]){
  const s=group(g);
  if(!s || s.owner!==actor || !s.group.open || !Array.isArray(ids) || ids.length>4 ||
    new Set(ids).size!==ids.length)return false;
  const r=s.group,from=ids.map(id=>r.seats.find(a=>r.shown[a]===id));
  for(const a of from)if(a==null || a===actor || black(g,r,a)!==black(g,r,actor) ||
    !canTake(g,actor,a,true,null))return false;
  g.h109a={...s,group:undefined};
  for(const [i,id] of ids.entries())receive(g,g.players[actor],id,detach(g,g.players[from[i]!],id));
  return true;
}
export function allowsA(g:Board,u:Use){
  const s=active(g,lai,"乱群");
  if(!s?.marked.includes(u.actor) || !slash(g,u) || g.turn.seat!==u.actor || g.turn.phase!=="play" ||
    s.restricted===phase(g))return true;
  return u.target===s.owner && !u.extra?.length;
}
// Call after a committed marked Slash, never during enumeration.
export function markedUse(g:Board,u:Use){
  const s=active(g,lai,"乱群"),e=g.events.at(-1);
  if(!s?.marked.includes(u.actor) || !slash(g,u) || e?.type!=="play" || e.actor!==u.actor ||
    e.card!==u.card || e.as!==u.as || !g.resolving.includes(u.card))return false;
  if(g.turn.seat===u.actor && g.turn.phase==="play")g.h109a={...s,restricted:phase(g)};
  return true;
}
export function noReplyA(g:Board,source:number,target:number){
  const s=active(g,lai,"乱群");
  return !!s && s.owner===target && s.marked.includes(source);
}
// Host hook after the marked turn (even if its end phase was skipped).
export function endA(g:Board,seat:number){
  const s=g.h109a;
  if(s?.versionKey!==lai || !valid(g,s.owner,lai) || seat!==g.turn.seat || !s.marked.includes(seat))return false;
  g.h109a={...s,marked:s.marked.filter(a=>a!==seat)};
  return true;
}

function basics(g:Game,a:number){
  return g.players[a].hand.filter(id=>g.scenario.cards[id].family==="基本");
}
export function sidaiTargets(g:Board,actor:number){
  const s=active(g,huo,"伺怠"),q=g.prompt;
  if(!s || actor!==s.owner || s.spent || !playing(g,actor) || !q)return [];
  const ids=basics(g,actor);
  if(!ids.length)return [];
  // This Slash waives quota, never range, prohibition or ownership.
  const virtual={...g,turn:{...g.turn,attacks:0}};
  return declarations(virtual,q,ids[0]).flatMap(a=>a.type==="play" && a.as==="杀" &&
    a.target!=null && !a.extra?.length?[a.target]:[]);
}
export function sidai(g:Board,actor:number,seq:number,target:number){
  const s=active(g,huo,"伺怠");
  if(!s || seq!==g.sequence || !sidaiTargets(g,actor).includes(target))return false;
  const materials=basics(g,actor);
  g.h109a={...s,spent:materials};
  g.prompt=null;
  announce(g,s,"伺怠","sk-13617");
  commit(g,{actor,target,card:materials[0],as:"杀",materials},true,actor,false);
  return true;
}
function inFlight(g:Board,source:number|null,card?:number,materials?:number[]){
  const s=g.h109a;
  if(!s || s.versionKey!==huo || !valid(g,s.owner,huo) || source!==s.owner ||
    !s.spent || card!==s.spent[0] || !materials || materials.length!==s.spent.length ||
    !materials.every((id,i)=>id===s.spent![i] && g.resolving.includes(id)))return;
  return s.spent;
}
// Pre-defense attack frame. Declining the additional cost bypasses response.
export function sidaiCost(g:Board,actor:number,id:number|null){
  const e=g.stack.at(-1);
  if(g.h109a?.paid || g.prompt || e?.kind!=="attack" || e.as!=="杀" || e.target!==actor || g.players[actor]?.life!=="alive" ||
    !inFlight(g,e.source,e.card,e.materials)?.some(i=>g.scenario.cards[i].name==="闪"))return false;
  if(id!==null && (!basics(g,actor).includes(id) || !canTake(g,actor,actor,false,id)))return false;
  g.stack.pop();
  if(id===null)g.stack.push({kind:"hit",attack:e});
  else{
    g.h109a={...g.h109a!,paid:true};
    g.stack.push(e);
    payment(g,cost(actor,"伺怠",[id]));
  }
  return true;
}
export function sidaiAfter(g:Board){
  const e=g.stack.at(-1);
  if(g.prompt || e?.kind!=="afterDamage" || e.reaction || e.amount<=0 || g.players[e.actor]?.life!=="alive" ||
    !inFlight(g,e.source,e.card,e.materials)?.some(i=>g.scenario.cards[i].name==="桃"))return false;
  g.stack.pop();
  resolveEffect(g,e);
  lose(g,{kind:"loseMaxHp",target:e.actor,amount:1});
  return true;
}
// Consume one real target frame, even if the later effect is nullified.
export function jieyuCount(g:Board){
  const s=active(g,huo,"竭御"),e=g.stack.at(-1);
  if(!s || g.prompt || e?.kind!=="time" || e.point!=="成为目标后" || e.use.target!==s.owner ||
    e.use.actor===s.owner || !(e.use.materials??[e.use.card]).some(id=>g.resolving.includes(id)) ||
    !g.stack.some(x=>x.kind==="target" && x.use.actor===e.use.actor &&
      x.use.card===e.use.card && x.use.target===s.owner))return false;
  const c=def(g,e.use);
  if(!slash(g,e.use) && !["决斗","火攻","南蛮入侵","万箭齐发"].includes(c.name))return false;
  g.stack.pop();
  resolveEffect(g,e);
  g.h109a={...s,threats:s.threats+1};
  return true;
}
export function jieyu(g:Board,actor:number,seq:number,accept:boolean){
  const s=active(g,huo,"竭御");
  if(!s || actor!==s.owner || typeof accept!=="boolean" || s.last===seq || !timing(g,actor,seq,"end"))return false;
  if(!accept){
    g.h109a={...s,last:seq};
    return true;
  }
  const names=new Map<string,number[]>();
  for(const id of g.discardPile){
    const c=g.scenario.cards[id],name=slash(g,{card:id})?"杀":c.name;
    if(c.family!=="基本" || !["杀","闪","桃","酒"].includes(name))continue;
    const ids=names.get(name)??[];
    ids.push(id);
    names.set(name,ids);
  }
  g.h109a={...s,threats:0,last:seq};
  announce(g,s,"竭御","sk-13618");
  const groups=[...names.values()];
  for(let n=Math.max(1,3-s.threats);n>0 && groups.length;n--){
    const [ids]=groups.splice(randomIndex(g,groups.length),1);
    const id=ids[randomIndex(g,ids.length)];
    remove(g.discardPile,id);
    receive(g,g.players[actor],id,trash);
  }
  return true;
}
