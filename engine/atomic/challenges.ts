import {announceSkill,applyFlag} from "./apply.ts";
import {atom} from "./commands.ts";
import {inIdentityPool} from "../../content/identity-pool.ts";
import {challengePrograms} from "../skill-dsl/installed.ts";
import {challengeById,quota,instruction,prevention} from "../skill-dsl/challenge-book.ts";
export {matchesOutcome} from "../skill-dsl/challenge-book.ts";
import type {Result} from "../skill-dsl/challenge-book.ts";
import type {ComparePending,CompareOutcome} from "../abilities/private-compare.ts";
import type {ChallengeProgram,ChallengeOp,Filter,Role} from "../skill-dsl/challenges.ts";
import type {DamageEffect,Game,Effect,Option,Player} from "../model.ts";
import {label,omit,owned,targetOption} from "../abilities/jobs.ts";
import {has} from "../abilities/loadout.ts";
import {cost,payment} from "../abilities/payment.ts";
import {beginCompare,compareMenu,compareTargets,seal} from "../abilities/private-compare.ts";
import {printed} from "../abilities/filters.ts";
import {decide} from "../ruleset/permissions.ts";
import {listens,snapshot} from "../ruleset/core.ts";
import {publicName,threatens} from "../rules.ts";
import {emit,pick,randomIndex} from "../zones.ts";

type Paid={target:number;price:number;card?:number};
type Context={actor:number;target:number;result:Result};
export type ChallengeStep={kind:"challenge";id:number;actor:number;turn:number}&(
  | ({stage:"target"}&Paid)
  | {stage:"owner"|"peer";target:number;card:number;first?:number}
  | {stage:"choose";target:number;result:Result;chosen?:number});
export type Ward={owner:number;source:number;opened:number};
export type Prevention={owner:number;source:number;turn:number;amount:number};
// Only one shared two-seat transaction can be suspended. The program id
// binds both private replies and the outcome.
export type ComparisonJournal={
  pending?:ComparePending&{id:number};
  outcome?:CompareOutcome&{id:number};
  wards?:(Ward&{id:number})[];
  prevented?:Prevention[];
  expired?:(Ward&{closed:number})[];
  discard?:{owner:number;card:number;rngBefore:number;rngAfter:number};
};
const journal=(g:Game)=>g.comparison??={};
const byKey=new Map(challengePrograms.map(a=>[a.key,a]));

export function targetAllows(filters:readonly Filter[],active:boolean,other:boolean,spent:boolean,
  comparison:boolean,higher:boolean,inRange:boolean){
  return active&&other&&!spent&&filters.every(k=>k==="comparable"?comparison:k==="higherHp"?higher:inRange);
}
export function rankResult(left:number,right:number):Exclude<Result,"paid">{
  if(!Number.isInteger(left)||!Number.isInteger(right)||left<1||left>13||right<1||right>13)
    throw Error("Invalid comparison rank");
  return left===right?"tie":left>right?"win":"loss";
}
export function challengeRole(k:Role,e:Context,chosen?:number){
  switch(k){
    case "owner":return e.actor;
    case "target":return e.target;
    case "chosen":if(chosen!==undefined)return chosen;break;
    case "winner":case "loser":
      if(e.result==="win"||e.result==="loss")return (e.result==="win")===(k==="winner")?e.actor:e.target;
  }
  throw Error("Unbound role");
}
const authorized=(g:Game,p:Player,a:ChallengeProgram)=>!!p&&g.result===null&&!g.draft&&g.turn.seat===p.seat&&
  g.turn.phase===a.timing&&!g.turn.skipped.includes(a.timing)&&p.life==="alive"&&!p.concealed&&
  p.general?.versionKey===a.versionKey&&has(p,a.key)&&p.withheld!==a.title&&inIdentityPool(g.scenario,a.versionKey);
const pending=(g:Game,a:ChallengeProgram)=>g.comparison?.pending?.id===a.id?g.comparison.pending:undefined;
function offers(g:Game,p:Player,a:ChallengeProgram):Paid[]{
  if(!authorized(g,p,a)||g.comparison?.pending)return [];
  const options:Paid[]=[],peers=a.compare?compareTargets(g,p.seat):[];
  a.prices.forEach((price,i)=>{
    const cards=price[0]!=="discardSlot"?[undefined]:owned(p).filter(id=>{
      const item=g.scenario.cards[id].effect;
      return item.kind==="equipment"&&item.slot===price[1];
    });
    for(const card of cards)for(const t of g.players){
      if(targetAllows(a.filters,t.life==="alive",p!==t,g.turn.flags.includes(quota(a,t.seat)),peers.includes(t.seat),
          t.hp>p.hp,!a.filters.includes("afterCostRange")||threatens(g,p,t.seat,card)))
        options.push({price:i,target:t.seat,...card===undefined?{}:{card}});
    }
  });
  return options;
}
export function challengeActions(g:Game,p:Player){
  return challengePrograms.filter(a=>a.versionKey===p.general?.versionKey&&offers(g,p,a).length).map(a=>a.key);
}
function announce(g:Game,a:ChallengeProgram,actor:number,branchId:string){
  announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,skillId:a.skillId,sourceId:"printed",branchId}));
}
export function challengeMenu(g:Game,actor:number,name:string){
  const a=byKey.get(name);
  if(!a)return false;
  const options=offers(g,g.players[actor],a).map((s):Option=>{
    const steps:ChallengeStep[]=[{kind:"challenge",actor,id:a.id,turn:g.turn.number,stage:"target",...s}];
    const p=a.prices[s.price],t=g.players[s.target],title=publicName(t);
    if(p[0]==="free")return a.priority===null?{target:s.target,label:title,steps}:targetOption(t,steps,a.priority);
    return {target:s.target,...(s.card===undefined?{}:{card:s.card}),
      label:(p[0]==="hp"?"失去体力":label(g,s.card!))+" → "+title,priority:p[3],steps};
  });
  if(!options.length)throw Error("Expired challenge");
  pick(g,actor,a.title+(a.prompt?" · "+a.prompt:""),[...options,omit]);
  return true;
}
function hits(body:readonly Extract<ChallengeOp,readonly ["damage",...unknown[]]>[],e:Context,chosen?:number){
  return body.map(([,from,to,n])=>atom.damage(challengeRole(from,e,chosen),challengeRole(to,e,chosen),n,"normal",false));
}
function resolve(g:Game,a:ChallengeProgram,e:Context){
  const {actor,target,result}=e,steps:Effect[]=[];
  for(const op of instruction(a,result)){
    switch(op[0]){
      case "damage":steps.push(...hits([op],e));break;
      case "chooseInRange":steps.push({kind:"challenge",id:a.id,turn:g.turn.number,stage:"choose",actor,target,result});break;
      case "preventFrom":
        journal(g).wards=[...(g.comparison?.wards??[]).filter(w=>w.owner!==actor||w.source!==target),
          {id:a.id,owner:actor,source:target,opened:g.turn.number}];break;
      case "discardRandom":{
        const book=g.rules.rules,v=listens(book,"@discardable")?snapshot(g):null;
        const candidates=owned(g.players[actor]).filter(id=>!v||decide(book,v,"@discardable",actor,null,g.scenario.cards[id],1,0,1));
        if(candidates.length){
          const before=g.rng,card=candidates[randomIndex(g,candidates.length)];
          journal(g).discard={owner:actor,card,rngBefore:before,rngAfter:g.rng};
          steps.push(atom.discard(actor,card));
        }
        break;
      }
    }
  }
  g.stack.push(...steps.reverse());
}
function cardsFor(g:Game,a:ChallengeProgram,actor:number,target:number,first?:number){
  const c=a.compare!,who=first===undefined?actor:target,q=pending(g,a);
  const cards=compareMenu(g,q??{owner:actor,target,turn:g.turn.number,first},who);
  if(!cards.length||c.settle==="processing"&&!q)throw Error("Expired hand");
  pick(g,who,a.title+" · "+c.title,cards.map((card):Option=>{
    const steps:ChallengeStep[]=[{kind:"challenge",id:a.id,turn:g.turn.number,actor,target,card,
      ...(first===undefined?{stage:"owner" as const}:{stage:"peer" as const,first})}];
    return c.rankPriority?{card,label:label(g,card),priority:printed(g,g.players[who],card).rank,steps}:
      {label:label(g,card),card,steps};
  }));
}
export function runChallenge(g:Game,e:ChallengeStep){
  const a=challengeById(e.id),{actor,target}=e,p=g.players[actor],t=g.players[target];
  if(!a||!p||!t||e.turn!==g.turn.number)throw Error("Invalid challenge cursor");
  if(g.result!==null||p.life!=="alive")return;
  if(e.stage==="choose"){
    const op=instruction(a,e.result).at(-1);
    if(op?.[0]!=="chooseInRange"||!g.turn.flags.includes(quota(a,target)))throw Error("Missing range evidence");
    const from=g.players[challengeRole(op[1],e)];
    if(from.life!=="alive")return;
    const seats=g.players.filter(s=>s.life==="alive"&&s!==from&&threatens(g,from,s.seat)).map(s=>s.seat);
    if(e.chosen===undefined){
      if(seats.length)pick(g,actor,a.title+" · "+op[2],seats.map(chosen=>({
        target:chosen,label:publicName(g.players[chosen]),steps:[{...e,chosen}]})));
    }else{
      if(!seats.includes(e.chosen))throw Error("Expired range target");
      g.stack.push(...hits(op[3],e,e.chosen).reverse());
    }
    return;
  }
  if(!authorized(g,p,a))throw Error("Expired challenge authority");
  const c=a.compare,mark=quota(a,target);
  if(e.stage==="target"){
    if(!offers(g,p,a).some(s=>s.price===e.price&&s.card===e.card&&s.target===target))throw Error("Expired payment or target");
    if(!c){
      const price=a.prices[e.price];
      if(price[0]==="free")throw Error("Missing price");
      announce(g,a,actor,price[2]);applyFlag(g,atom.flag(mark));
      resolve(g,a,{actor,target,result:"paid"});
      g.stack.push(price[0]==="hp"?atom.loseHp(actor,price[1]):atom.discard(actor,e.card!));
      return;
    }
    if(c.settle==="processing"){
      const q=beginCompare(g,g.revision,actor,target);
      if(!q)throw Error("Expired comparison");
      journal(g).pending={...q,id:a.id};
      applyFlag(g,atom.flag(mark));announce(g,a,actor,a.announce as string);
    }
    cardsFor(g,a,actor,target);return;
  }
  if(!c||(e.stage==="owner")!==(e.first===undefined))throw Error("Invalid comparison stage");
  const who=e.stage==="owner"?actor:target;
  if(c.settle==="processing"){
    const q=pending(g,a);
    if(!q||q.owner!==actor||q.target!==target||q.first!==e.first||!g.turn.flags.includes(mark))throw Error("Unbound comparison");
    const sealed=seal(g,q,g.revision,who,e.card);
    if(!sealed)throw Error("Expired comparison hand");
    if(sealed.kind==="sealed"){
      journal(g).pending={...sealed.pending,id:a.id};
      cardsFor(g,a,actor,target,e.card);return;
    }
    delete journal(g).pending;
    journal(g).outcome={...sealed.outcome,id:a.id};
    resolve(g,a,{actor,target,result:rankResult(...sealed.outcome.ranks)});
  }else{
    if(!offers(g,p,a).some(s=>s.target===target)||!g.players[who].hand.includes(e.card))throw Error("Expired comparison hand");
    if(e.first===undefined){cardsFor(g,a,actor,target,e.card);return;}
    if(!p.hand.includes(e.first)||e.first===e.card)throw Error("Expired sealed hand");
    const result=rankResult(printed(g,p,e.first).rank,printed(g,t,e.card).rank);
    applyFlag(g,atom.flag(mark));
    announce(g,a,actor,typeof a.announce==="string"?a.announce:a.announce[result==="win"?0:1]);
    emit(g,{type:"reveal",actor,card:e.first});emit(g,{type:"reveal",actor:target,card:e.card});
    resolve(g,a,{actor,target,result});
    payment(g,cost(actor,a.key,[e.first]));payment(g,cost(target,a.key,[e.card]));
  }
}
export function preventFrom(g:Game,e:DamageEffect,amount:number){
  const p=g.players[e.target];
  if(amount<=0||e.source===null||p.life!=="alive")return false;
  const w=g.comparison?.wards?.find(w=>w.owner===e.target&&w.source===e.source);
  const a=w&&challengeById(w.id),op=a&&prevention(a);
  if(!a||!op||a.versionKey!==p.general?.versionKey||!inIdentityPool(g.scenario,a.versionKey))return false;
  journal(g).prevented=[...g.comparison?.prevented??[],{owner:e.target,source:e.source,turn:g.turn.number,amount}];
  announce(g,a,e.target,op[3]);return true;
}
export const wardExpires=(w:Ward,owner:number,turn:number)=>w.source===owner&&w.opened<turn;
export function closeWards(g:Game){
  const j=g.comparison;
  if(!j?.wards?.length)return;
  const expired=j.wards.filter(w=>wardExpires(w,g.turn.seat,g.turn.number));
  if(expired.length){
    j.wards=j.wards.filter(w=>!expired.includes(w));
    j.expired=[...j.expired??[],...expired.map(({owner,source,opened})=>({owner,source,opened,closed:g.turn.number}))];
  }
}
