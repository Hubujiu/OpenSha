import {announceSkill,applyDraw,applyFlag} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Player,Use,Reply,Response} from "../model.ts";
import type {HistoryProgram} from "../skill-dsl/history.ts";
import {historyPrograms} from "../skill-dsl/installed.ts";
import {inIdentityPool} from "../../content/identity-pool.ts";
import {catalogHero} from "../../content/hero-catalog.ts";
import {def} from "../zones.ts";
import {has} from "../abilities/loadout.ts";
import {distance} from "../rules.ts";
import type {CardId} from "../cards.ts";

const bySkill=new Map(historyPrograms.map(a=>[a.key,a]));
const byOwner=new Map<string,HistoryProgram[]>();
for(const a of historyPrograms){
  const rows=byOwner.get(a.versionKey);
  if(rows)rows.push(a);else byOwner.set(a.versionKey,[a]);
}
const empty:readonly HistoryProgram[]=Object.freeze([]);
const owned=(g:Game,actor:number)=>byOwner.get(g.players[actor]?.general?.versionKey??"")??empty;

function eligible(g:Game,p:Player,a:HistoryProgram){
  if(!g.scenario.identity||g.draft||g.result!==null||p.seat!==g.turn.seat||
    a.scope==="play"&&g.turn.phase!=="play"||p.life==="dead"||p.concealed||
    p.general?.versionKey!==a.versionKey||!p.general.skills.includes(a.key))return false;
  const profile=catalogHero(a.versionKey).general;
  if(p.general.name!==profile.name)return false;
  if(a.listen==="use")return has(p,a.key)&&inIdentityPool(g.scenario,a.versionKey)&&
    "revision" in p.general&&p.general.revision===profile.revision;
  return p.life==="alive";
}

function publish(g:Game,actor:number,a:HistoryProgram){
  announceSkill(g,atom.announce(actor,a.title,{
    versionKey:a.versionKey,skillId:a.skillId,sourceId:"printed",branchId:a.branch,
  }));
}
export function committedEdit(a:HistoryProgram,count:number){
  const advance=a.listen==="commit"&&count>=0&&count<a.limit;
  let deny=false,bonus=0;
  if(advance)for(const op of a.body){
    if(op[0]!=="onCount"||op[1]!==count+1)continue;
    if(op[2][0]==="denyResponse")deny=true;
    else bonus+=op[2][1];
  }
  return {advance,deny,bonus};
}

/** Edit the shared use before making a copy per target. Keep notification
 * after its public play record so a nested window sees the same history. */
export function editCommitted(g:Game,u:Use,slash:boolean){
  if(!slash)return empty;
  const rows=owned(g,u.actor);
  if(!rows.length)return empty;
  const changed:HistoryProgram[]=[];
  for(const a of rows){
    if(a.listen!=="commit"||!eligible(g,g.players[u.actor],a))continue;
    const edit=committedEdit(a,g.turn.flags.filter(x=>x===a.key).length);
    if(!edit.advance)continue;
    applyFlag(g,atom.flag(a.key));
    if(edit.deny)u.unanswerable=true;
    if(edit.bonus)u.bonus=(u.bonus??0)+edit.bonus;
    if(edit.deny||edit.bonus)changed.push(a);
  }
  return changed;
}
export function publishCommitted(g:Game,actor:number,rows:readonly HistoryProgram[]){
  for(const a of rows)publish(g,actor,a);
}

export function observePublished(g:Game){
  const e=g.events.at(-1);
  if(!e||(e.type!=="play"&&e.type!=="respond")||e.turn!==g.turn.number||e.seq!==g.sequence)return;
  for(const a of owned(g,e.actor)){
    if(a.listen!=="published"||!eligible(g,g.players[e.actor],a)||g.turn.flags.includes(a.key))continue;
    if(e.type==="respond"&&!a.responses.some(kind=>kind===def(g,e).effect.kind))continue;
    const flag=a.key+"/"+e.seq;
    if(!g.turn.flags.includes(flag))applyFlag(g,atom.flag(flag));
  }
}
export function meetsThreshold(a:HistoryProgram,flags:readonly string[],hp:number,cap:number){
  if(!a.close||flags.includes(a.key))return false;
  const threshold=a.close[1]==="hp"?hp:a.close[1]==="maxHp"?cap:a.close[1];
  return flags.filter(flag=>flag.startsWith(a.key+"/")).length>=threshold;
}
export function historyReady(g:Game,actor:number,key:string){
  const p=g.players[actor],a=bySkill.get(key);
  return !!a?.close&&!!p&&eligible(g,p,a)&&has(p,a.key)&&meetsThreshold(a,g.turn.flags,p.hp,p.maxHp);
}
export function closingActions(g:Game,p:Player){
  return owned(g,p.seat).filter(a=>a.close&&historyReady(g,p.seat,a.key)).map(a=>a.key);
}
export function closeHistory(g:Game,actor:number,key:string,revision:number,accept:boolean){
  const a=bySkill.get(key);
  if(!a?.close||g.prompt||g.revision!==revision||!historyReady(g,actor,key))return false;
  applyFlag(g,atom.flag(key));
  if(!accept)return false;
  publish(g,actor,a);
  applyDraw(g,atom.draw(actor,a.close[2][1]));
  return true;
}

export function observeUse(g:Game,actor:number,q?:Response,reply?:Reply){
  const e=g.events.at(-1);
  if(!e||!("actor" in e)||e.actor!==actor||e.seq!==g.sequence||e.turn!==g.turn.number)return;
  if(reply){
    if(e.type!=="respond"||q?.actor!==actor||reply.actor!==actor||e.card!==reply.card||e.as!==reply.as||
       q.kind!=="counter"||def(g,reply).effect.kind!=="counter")return;
  }else if(e.type!=="play")return;
  for(const a of owned(g,actor)){
    if(a.listen!=="use"||!eligible(g,g.players[actor],a))continue;
    applyFlag(g,atom.flag(a.key+"/use"));
    publish(g,actor,a);
  }
}

export function turnFlag(flag:string){
  return historyPrograms.some(a=>a.scope==="turn"&&(flag===a.key||flag===a.key+"/use"));
}
export function distanceCredit(a:HistoryProgram,flags:readonly string[]){
  return a.distance*flags.filter(f=>f===a.key+"/use").length;
}
export function distanceReduction(g:Game,actor:number){
  let delta=0;
  for(const a of owned(g,actor))if(a.distance&&eligible(g,g.players[actor],a))
    delta+=distanceCredit(a,g.turn.flags);
  return delta;
}
type Cost=CardId|readonly CardId[];
export function allNear(distances:readonly number[]){
  return distances.every(n=>n===1);
}
export function nearEffects(g:Game,actor:number,cost?:Cost){
  const effects=owned(g,actor).filter(a=>(a.extra||a.bypass)&&eligible(g,g.players[actor],a));
  if(!effects.length)return empty;
  const others=g.players.filter(p=>p.seat!==actor&&p.life!=="dead");
  if(!allNear(others.map(p=>distance(g,actor,p.seat,cost))))return empty;
  return effects;
}
export function nearbyTargets(g:Game,actor:number,cost?:Cost){
  return nearEffects(g,actor,cost).reduce((sum,a)=>sum+a.extra,0);
}
export function ignoresArmor(g:Game,actor:number,target:number){
  return actor!==target&&g.players[target]?.life!=="dead"&&nearEffects(g,actor).some(a=>a.bypass);
}
