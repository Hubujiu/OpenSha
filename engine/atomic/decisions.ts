import {announceSkill,applyFlag} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Effect,Game,Option,Player} from "../model.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,owned} from "../abilities/jobs.ts";
import {pay} from "../abilities/payment.ts";
import {receive} from "../movement.ts";
import {publicName} from "../rules.ts";
import {detach,pick,randomIndex} from "../zones.ts";
import {phaseActive} from "./staged.ts";
import type {PhaseWindow} from "./staged.ts";
import {matrixFor,matrixAction,faceFor,faceAt,announced,decideCell,sources,branch,paymentCount,consumeDraw,deferDraw} from "../skill-dsl/decision-book.ts";
import type {DecisionProgram} from "../skill-dsl/decisions.ts";

export type DecisionChoice={kind:"decisionChoice";id:number;actor:number;target:number;row?:number;column?:number;code?:number};
export type DecisionResult={actor:number;target:number;seq:number;issued?:number[]};
function announce(g:Game,actor:number,a:DecisionProgram,branchId:string){
  announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,sourceId:"printed",branchId,
    skillId:a.key.slice(a.versionKey.length+1)}));
}
export function convertFace(p:Player,name:string){
  const a=faceFor(p.general?.versionKey);
  return a&&has(p,a.key)?faceAt(a,p.hp,name):name;
}
export function recordFace(g:Game,p:Player,id:number,as?:string,materials?:readonly number[]){
  const a=faceFor(p.general?.versionKey);
  if(a&&g.scenario.identity&&has(p,a.key)&&announced(a,p.hp,g.scenario.cards[id].name,as??"",!!materials))
    announce(g,p.seat,a,a.cue);
}
export function matrixReady(g:Game,p:Player){
  const a=matrixFor(p.general?.versionKey);
  if(a&&g.scenario.identity&&g.turn.phase==="play"&&g.turn.seat===p.seat&&p.life==="alive"&&
      !g.turn.flags.includes(a.key)&&has(p,a.key)&&g.players.some(t=>t!==p&&t.life==="alive"))return a;
}
export function matrixMenu(g:Game,actor:number,name:string){
  const a=matrixAction(name);
  if(!a)return false;
  const p=g.players[actor];
  if(matrixReady(g,p)!==a)throw Error("Inactive decision");
  const opts:Option[]=g.players.filter(t=>t!==p&&t.life==="alive").map(t=>({
    label:publicName(t),target:t.seat,steps:[{kind:"decisionChoice",id:a.id,actor,target:t.seat}]}));
  pick(g,actor,a.title+" · "+a.target[2],[...opts,omit]);
  return true;
}
export function sourceChoices(q:Player){
  return sources(q.hand.length,Object.values(q.equipment),q.delays.map(d=>d.card));
}
export function skipClaim(g:Game,seat:number){
  if(!g.drawClaims?.includes(seat))return false;
  g.drawClaims=g.drawClaims.slice();
  consumeDraw(g.drawClaims,seat);
  (g.consumedDraws??=[]).push(seat);
  return true;
}

// Codes index visible sources. Zero buys one random card from the entire
// hidden hand. Neither ballot nor any intermediate hand is public.
export function settleCell(g:Game,w:PhaseWindow&{spent?:boolean},claims:number[],revision:number,
  target:number,row:number|null,column:number|null,code?:number){
  const a=matrixFor(w.versionKey),p=g.players[w.actor],q=g.players[target];
  if(!a||!phaseActive(g,w,a.versionKey)||w.spent||revision!==g.revision||
    p===q||q?.life!=="alive"||row===null||column===null)return;
  const cell=decideCell(a,row,column);
  if(!cell||cell[0]!=="obtain"&&code!==undefined)return;
  const after:Effect[]=[],cue=branch(cell,owned(q).length);
  if(cell[0]==="damage"){
    after.push(atom.damage(cell[2]==="owner"?p.seat:null,cell[1]==="other"?target:p.seat,
      cell[3],"normal",false),atom.draw(p.seat,cell[5]));
  }else if(cell[0]==="obtain"){
    const options=sourceChoices(q);
    if(options.length){
      if(code===undefined||!options.includes(code))return;
      const id=code===0?q.hand[randomIndex(g,q.hand.length)]:code-1;
      receive(g,p,id,detach(g,q,id));
    }else if(code!==undefined)return;
    const count=paymentCount(cell,owned(p).length);
    if(count)after.push({...pay(p.seat,a.title,count),to:target,decisionId:a.id});
  }else{
    const count=paymentCount(cell,owned(q).length);
    if(count)after.push({...pay(target,a.title,count),to:p.seat,decisionId:a.id});
    else deferDraw(claims,target);
  }
  w.spent=true;
  return {branch:cue,after};
}

export function resolveDecision(g:Game,e:DecisionChoice){
  const {actor,target,row,column,code}=e;
  const p=g.players[actor],q=g.players[target],a=matrixReady(g,p);
  if(!a||e.id!==a.id||q===p||q?.life!=="alive")throw Error("Detached decision target");
  const title=a.title+" · "+a.select[1];
  if(row===undefined){
    const opts:Option[]=a.orders.map((label,row)=>({label,steps:[{...e,row}]}));
    return pick(g,actor,title,[...opts,omit]);
  }
  if(!a.orders[row])throw Error("Invalid sealed order");
  if(column===undefined)return pick(g,target,title,a.answers.map((label,column)=>({label,steps:[{...e,column}]})));
  const cell=decideCell(a,row,column);
  if(cell?.[0]==="obtain"&&code===undefined){
    const opts:Option[]=sourceChoices(q).map(code=>({
      ...(code?{label:label(g,code-1),card:code-1}:{label:"手牌"}),steps:[{...e,code}]}));
    if(opts.length)return pick(g,actor,a.title+" · "+cell[4],opts);
  }
  const claims=g.drawClaims?.slice()??[];
  const result=settleCell(g,{actor,versionKey:a.versionKey,turn:g.turn.number,openingRevision:g.revision},
    claims,g.revision,target,row,column,code);
  if(!result)throw Error("Invalid sealed result");
  g.drawClaims=claims;
  applyFlag(g,atom.flag(a.key));
  announce(g,actor,a,result.branch);
  // Record the ordered pre-interception requests. An actual hit can be
  // prevented or redirected, and a rescue may suspend the following draw.
  const [first,second]=result.after;
  const issued=first?.kind==="damage"&&second?.kind==="draw"?
    [first.target,first.source==null?0:first.source+1,first.damage,second.actor,second.count]:undefined;
  g.decisionResult={actor,target,seq:g.sequence,issued};
  g.stack.push(...result.after.slice().reverse());
}
