import {announceSkill,applyDraw,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import {catalogHero} from "../../content/hero-catalog.ts";
import {inIdentityPool} from "../../content/identity-pool.ts";
import type {Intercept,InterceptAt,HitGuard} from "../skill-dsl/intercepts.ts";
import {credit,gateAllows,interceptAt,interceptById} from "../skill-dsl/intercept-book.ts";
import type {Action,DamageEffect,Effect,Game,Judge,Option,Player} from "../model.ts";
import {isBlack} from "../cards.ts";
import {has,muted} from "../abilities/loadout.ts";
import {label,owned,targetOption} from "../abilities/jobs.ts";
import {printed} from "../abilities/filters.ts";
import {canTake} from "../ruleset/permissions.ts";
import {distance} from "../rules.ts";
import {discard} from "../movement.ts";
import {detach,emit,pick} from "../zones.ts";

type Source=InterceptAt<"enhance"|"replace">;
type Prepare=InterceptAt<"prepare">;
export type ImpactStep={kind:"hitReply";id:number;hit:DamageEffect;seq:number}&(
  | {stage:"start"} | {stage:"collect";cards:number[]} | {stage:"bill";cards:number[]|null});
export type GateStep={kind:"gateReply";id:number;actor:number;turn:number}&(
  | {stage:"offer";accept:boolean} | {stage:"pay";card:number} | {stage:"target";target:number});
export type Gate={program:number;actor:number;turn:number;due?:boolean;paid?:number;black?:boolean;
  ban?:{turn:number;target:number;black:boolean}};

function owns(g:Game,p:Player,a:Intercept){
  if(!g.scenario.identity||g.draft||p?.general?.versionKey!==a.versionKey||
    !p.general.skills.includes(a.key))return false;
  if(a.scope!=="identity"&&!inIdentityPool(g.scenario,a.versionKey))return false;
  if(a.scope==="revision"){
    const profile=catalogHero(a.versionKey).general;
    if(p.general.name!==profile.name||!("revision" in p.general)||p.general.revision!==profile.revision)return false;
  }
  return true;
}
function active(g:Game,p:Player,a:Intercept){
  if(p?.life!=="alive"||g.result!==null||!owns(g,p,a))return false;
  if(a.timing==="distance"&&a.locked)return !p.concealed&&!muted(p)&&p.withheld!==a.title&&p.withheld!==a.key;
  return has(p,a.key)&&p.withheld!==a.title;
}
function announce(g:Game,actor:number,a:Intercept,branchId:string){
  announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),
    sourceId:"printed",branchId}));
}
export function distanceCredit(g:Game,actor:number){
  const p=g.players[actor],a=interceptAt("distance",p.general?.versionKey);
  return a&&active(g,p,a)?credit(a.body[0][1],p.hp,p.maxHp):0;
}
export function distanceCue(g:Game,actor:number,event:"opening"|"wound"){
  const p=g.players[actor],a=interceptAt("distance",p.general?.versionKey);
  if(!a||a.body[1][1]!==event||!(event==="opening"?owns(g,p,a):distanceCredit(g,actor)>0))return false;
  announce(g,actor,a,a.body[1][2]);return true;
}

export function hitGuard(guards:readonly HitGuard[],facts:Record<HitGuard,boolean>){
  return guards.every(guard=>facts[guard]);
}
function armed(g:Game,hit:DamageEffect){
  const id=hit.source===null?undefined:g.players[hit.source]?.equipment.weapon;
  if(id===undefined)return;
  const e=g.scenario.cards[id].effect;
  if(e.kind==="equipment"&&e.slot==="weapon")return {id,range:e.value};
}
function eligible(g:Game,h:DamageEffect,a:Source){
  const p=h.source===null?undefined:g.players[h.source];
  if(!p||!active(g,p,a)||h.target===h.source||g.players[h.target]?.life!=="alive"||h.damage<=0)return false;
  return hitGuard(a.when,{slash:!!h.slash,direct:!h.propagated,weapon:!!armed(g,h),
    get useFrame(){return h.card!==undefined&&g.stack.some(e=>e.kind==="time"&&e.point==="使用结算结束后"&&
      e.use.actor===p.seat&&e.use.card===h.card);},
    get adjacent(){return distance(g,p.seat,h.target)===1;},
    supply:g.drawPile.length+g.discardPile.length>0});
}
function title(a:Intercept,detail:string){return a.title+(detail?" · "+detail:"");}
function options(p:Exclude<Intercept,InterceptAt<"distance">>,accept:Effect,decline:Effect):Option[]{
  const [,yes,no,priority]=p.prompt;
  return [{label:yes,...priority?{priority}:{},steps:[accept]},{label:no,steps:[decline]}];
}
export function offerImpact(g:Game,h:DamageEffect,stage:"enhance"|"replace"){
  if(h.source===null||g.prompt)return false;
  const a=interceptAt(stage,g.players[h.source]?.general?.versionKey);
  if(!a||!eligible(g,h,a))return false;
  pick(g,h.source,title(a,a.prompt[0]),options(a,{kind:"hitReply",stage:"start",id:a.id,hit:h,seq:g.sequence},
    {kind:"applyDamage",hit:h,after:stage}));
  return true;
}
export function quoteHit(g:Game,h:DamageEffect){
  if(h.source===null)return;
  const a=interceptAt("enhance",g.players[h.source]?.general?.versionKey);
  if(!a||!eligible(g,h,a))return;
  const item=armed(g,h),n=a.body[2];
  const count=n==="weaponRange"?item?.range:n;
  if(!count)return;
  const hand=g.players[h.target].hand.filter(c=>canTake(g,h.target,h.target,false,c));
  return {actor:h.source,id:item?.id,count,hand,program:a};
}
export function acceptsBill(allowed:readonly number[],count:number,payment:readonly number[]){
  return payment.length===count&&new Set(payment).size===count&&payment.every(c=>allowed.includes(c));
}
function drop(g:Game,actor:number,id:number){
  discardOwned(g,actor,id);
}
export function settleBill(g:Game,h:DamageEffect,seq:number,payment:readonly number[]|null){
  const b=quoteHit(g,h);
  if(!b||g.sequence!==seq||payment&&!acceptsBill(b.hand,b.count,payment))return false;
  const ops=b.program.body[payment?6:7];
  const hit={...h};
  // Park the continuation below all events emitted by either price.
  g.stack.push({kind:"applyDamage",after:"enhance",hit});
  for(const op of ops)switch(op[0]){
    case "announce":announce(g,b.actor,b.program,op[1]);break;
    case "adjustHit":hit.damage+=op[1];break;
    case "payCards":for(const c of payment!)drop(g,h.target,c);break;
    case "discardSlot":drop(g,b.actor,b.id!);break;
  }
  return true;
}
export function runImpact(g:Game,e:ImpactStep){
  const a=interceptById(e.id),h=e.hit;
  if((a.timing!=="enhance"&&a.timing!=="replace")||h.source===null||!eligible(g,h,a)||g.sequence!==e.seq)
    throw Error("Expired damage instruction");
  if(a.timing==="replace"){
    if(e.stage!=="start")throw Error("Wrong judgement stage");
    announce(g,h.source,a,a.body[1]);
    g.stack.push({kind:"judgeStart",judge:{reason:"intercept",actor:h.source,intercept:{id:a.id,hit:h}}});
    return;
  }
  if(e.stage==="bill"){
    if(!settleBill(g,h,e.seq,e.cards))throw Error("Invalid damage price");
    return;
  }
  const b=quoteHit(g,h),cards=e.stage==="start"?[]:e.cards;
  if(!b||cards.length>b.count||!acceptsBill(b.hand,cards.length,cards))throw Error("Stale selection");
  const opts:Option[]=[];
  if(cards.length===b.count)
    opts.push({label:a.body[4],priority:2,steps:[{...e,stage:"bill",cards}]});
  else if(b.hand.length>=b.count)
    for(const card of b.hand)if(!cards.includes(card))
      opts.push({label:label(g,card),card,steps:[{...e,stage:"collect",cards:[...cards,card]}]});
  opts.push({label:a.body[5],steps:[{...e,stage:"bill",cards:null}]});
  pick(g,h.target,title(a,a.body[3]+" "+cards.length+"/"+b.count),opts);
}
export function replaceVerdict(test:InterceptAt<"replace">["body"][2],suit:string|null){
  return suit!==null&&(test==="notHeart"?suit!=="♥":test==="black"?suit==="♠"||suit==="♣":suit==="♥"||suit==="♦");
}
export function finishImpact(g:Game,j:Judge,revealed:number|null):Effect|undefined{
  if(j.reason!=="intercept")return;
  if(!j.intercept)throw Error("Missing judgement program");
  const {id,hit}=j.intercept,a=interceptById(id);
  if(a.timing!=="replace"||hit.source!==j.actor||g.players[j.actor]?.general?.versionKey!==a.versionKey||
    a.when.includes("slash")&&!hit.slash||a.when.includes("direct")&&hit.propagated||
    a.when.includes("useFrame")&&hit.card===undefined)throw Error("Invalid judgement provenance");
  if(replaceVerdict(a.body[2],revealed===null?null:printed(g,g.players[j.actor],revealed).suit))
    return {kind:a.body[3][0],target:hit.target,amount:a.body[3][2]};
  return {kind:"applyDamage",hit,after:"replace"};
}

function ready(g:Game,p:Player,a:Prepare){
  return active(g,p,a)&&p.seat===g.turn.seat&&g.turn.phase===a.timing&&!g.turn.skipped.includes(a.timing);
}
function prices(g:Game,p:Player,a:Prepare){
  return (a.body[2][1]==="owned"?owned(p):p.hand).filter(c=>canTake(g,p.seat,p.seat,false,c));
}
function targets(g:Game,actor:number,a:Prepare){
  return g.players.filter(t=>t.seat!==actor&&t.life==="alive"&&distance(g,actor,t.seat)===a.body[3][2]);
}
export function offerGate(g:Game,p:Player){
  const a=interceptAt("prepare",p.general?.versionKey);
  if(!a||!ready(g,p,a)||g.materialGate?.turn===g.turn.number)return;
  const answer=(accept:boolean):GateStep=>({kind:"gateReply",id:a.id,actor:p.seat,turn:g.turn.number,stage:"offer",accept});
  pick(g,p.seat,title(a,a.prompt[0]),options(a,answer(true),answer(false)));
}
export function runGate(g:Game,e:GateStep){
  const {id,actor}=e,p=g.players[actor],a=interceptById(id),turn=g.turn.number;
  if(a.timing!=="prepare"||e.turn!==turn||!ready(g,p,a))throw Error("Expired phase choice");
  const gate=g.materialGate;
  if(e.stage==="offer"){
    if(gate?.turn===turn)throw Error("Repeated phase choice");
    const ticket:Gate={program:id,actor,turn};
    g.materialGate=ticket;
    if(!e.accept)return;
    applyDraw(g,atom.draw(p.seat,a.body[0][1]));
    announce(g,actor,a,a.body[1][1]);
    const cards=prices(g,p,a);
    if(!cards.length)return;
    ticket.due=true;
    pick(g,actor,title(a,a.body[2][2]),cards.map(card=>({label:label(g,card),card,
      steps:[{kind:"gateReply",id,actor,turn,stage:"pay",card}]})));
    return;
  }
  if(!gate||gate.actor!==actor||gate.turn!==turn||gate.program!==id||!gate.due)throw Error("Missing phase ticket");
  if(e.stage==="pay"){
    if(gate.paid!==undefined||!prices(g,p,a).includes(e.card))throw Error("Invalid phase price");
    const black=isBlack(printed(g,p,e.card));
    discard(g,e.card,detach(g,p,e.card,true,"discard"));
    emit(g,{type:"discard",actor,card:e.card});
    // The payment itself can remove a distance modifier. Only use the
    // board after detaching that physical item.
    const seats=targets(g,actor,a);
    if(!seats.length){delete gate.due;return;}
    gate.paid=e.card;gate.black=black;
    pick(g,actor,title(a,a.body[3][3]),seats.map(t=>targetOption(t,
      [{kind:"gateReply",id,actor,turn,stage:"target",target:t.seat}])));
    return;
  }
  if(gate.paid===undefined||gate.black===undefined||!targets(g,actor,a).some(t=>t.seat===e.target))
    throw Error("Invalid post-payment target");
  gate.ban={turn,target:e.target,black:gate.black};
  delete gate.due;delete gate.black;delete gate.paid;
}
export function materialsAllowed(g:Game,action:Action){
  const gate=g.materialGate,b=gate?.ban;
  if(!gate||!b||b.turn!==g.turn.number||b.target!==action.actor||
    action.type!=="play"&&action.type!=="respond")return true;
  const a=interceptById(gate.program);
  if(a.timing!=="prepare")throw Error("Invalid material scope");
  return gateAllows(a.body[4][3],action.type,b.black,(action.materials??[action.card]).map(id=>
    isBlack(printed(g,g.players[action.actor],id))));
}
