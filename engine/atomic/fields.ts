import {announceSkill,applyDraw,applyFlag,debitOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Option,Phase,Player} from "../model.ts";
import type {Collection,FieldProgram,Threshold} from "../skill-dsl/fields.ts";
import {allowedGrant,canSwap,collection,fieldById,grantFor,readyThreshold,thresholdFor,uniqueCards} from "../skill-dsl/field-book.ts";
import {has} from "../abilities/loadout.ts";
import {label,omit,owned,targetOption} from "../abilities/jobs.ts";
import {releaseCard,swapDeposits} from "../abilities/deposits.ts";
import {spendOnce} from "../abilities/filters.ts";
import {publicName} from "../rules.ts";
import {attached,deck,discard,move,table} from "../movement.ts";
import {def,detach,emit,pick,randomIndex,remove,takeTop} from "../zones.ts";
import {observePublished} from "./history.ts";

type Stage=
  {stage:"store";dodger:number;seq:number;accept:boolean}|
  {stage:"reduce";card:number|null}|
  {stage:"select";cards:number[];done?:boolean;pass?:boolean}|
  {stage:"point"|"accept"|"deposit";seq:number;point:number;card?:number}|
  {stage:"use";targets:number[]}|
  {stage:"sample";target:number}|
  {stage:"prepare"}|
  {stage:"reward";choice:"draw"|"heal"}|
  {stage:"exchange";given:number[];taken:number[];done?:boolean}|
  {stage:"grant";card:number;target:number;discard?:number};
export type FieldStep={kind:"field";id:number;actor:number}&Stage;
const step=(a:FieldProgram,actor:number,s:Stage):FieldStep=>({kind:"field",id:a.id,actor,...s});
const option=(a:FieldProgram,actor:number,s:Stage,label:string,priority=1,card?:number):Option=>({
  label,priority,...(card==null?{}:{card}),steps:[step(a,actor,s)]
});
const prompt=(name:string,detail:string)=>name+(detail?" · "+detail:"");
function ready(g:Game,p:Player,a:FieldProgram){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p.life==="alive"&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function cue(g:Game,actor:number,a:FieldProgram,branchId:string,derived=false){
  const versionKey=a.versionKey;
  const skill=derived&&a.form==="threshold"?a.grant:a;
  const skillId=skill.key.slice(versionKey.length+1);
  const sourceId=derived?a.key.slice(versionKey.length+1) as `sk-${number}`:"printed";
  announceSkill(g,atom.announce(actor,skill.title,{versionKey,skillId,sourceId,branchId}));
}
function put(g:Game,p:Player,card:number,from:number,reveal=false){
  move(g,card,from,table);
  move(g,card,table,attached(p.seat));
  p.fields=[...p.fields??[],card];
  if(reveal)emit(g,{type:"reveal",actor:p.seat,card});
}

export function evadingSeat(g:Game){
  const e=g.events.at(-1);
  if(e&&(e.type==="play"||e.type==="respond")&&def(g,e).effect.kind==="evade")return e.actor;
}
export function evasionOwner(g:Game,dodger:number){
  if(!g.players[dodger]||!g.drawPile.length&&!g.discardPile.length)return;
  return g.players.find(p=>{
    const a=collection(p.general?.versionKey);
    return a?.listen[0]==="evade"&&(p.seat===dodger||g.turn.seat===p.seat)&&
      !g.turn.flags.includes(a.listen[2]+g.sequence)&&ready(g,p,a);
  })?.seat;
}
export function collectAfterEvade(g:Game,actor:number,seq:number,dodger:number,accept:boolean){
  if(g.prompt||seq!==g.sequence||evasionOwner(g,dodger)!==actor)return false;
  const p=g.players[actor],a=collection(p.general?.versionKey);
  if(a?.listen[0]!=="evade")return false;
  applyFlag(g,atom.flag(a.listen[2]+seq));
  if(!accept)return false;
  const card=takeTop(g);
  if(card===null)return false;
  put(g,p,card,deck);
  cue(g,actor,a,a.cue);
  return true;
}
export function virtualEvade(g:Game,dodger:number){
  if(g.prompt)return;
  const actor=evasionOwner(g,dodger),seq=g.sequence;
  if(actor===undefined)return;
  const a=collection(g.players[actor].general?.versionKey)!;
  pick(g,actor,prompt(a.title,a.deposit[2]),[
    option(a,actor,{stage:"store",dodger,seq,accept:true},"发动"),
    option(a,actor,{stage:"store",dodger,seq,accept:false},"放弃",0)]);
}
export function observeCard(g:Game){
  observePublished(g);
  const actor=evadingSeat(g);
  if(actor!==undefined)virtualEvade(g,actor);
}
function reduction(g:Game){
  const top=g.stack.at(-1);
  if(g.prompt||top?.kind!=="phaseBody"||top.phase!=="play"||g.turn.phase!=="play"||
     g.players[g.turn.seat].life!=="alive")return;
  for(const p of g.players){
    if(!p.fields?.length||p.seat===g.turn.seat)continue;
    const a=collection(p.general?.versionKey);
    if(a?.release?.[0]==="otherPlay"&&!top.fieldDone?.includes(a.id)&&ready(g,p,a))return {p,a,top,r:a.release};
  }
}
export function fieldWindow(g:Game){
  const x=reduction(g);if(!x)return;
  const {p,a,r}=x,actor=p.seat;
  pick(g,actor,prompt(a.title,r[2]),[
    ...p.fields!.map(card=>option(a,actor,{stage:"reduce",card},label(g,card),1,card)),
    option(a,actor,{stage:"reduce",card:null},"放弃",0)]);
}
export function releaseAllowance(g:Game,actor:number,revision:number,card:number|null){
  const x=reduction(g);
  if(!x||x.p.seat!==actor||g.revision!==revision||card!==null&&!x.p.fields!.includes(card))return false;
  const {p,a,top,r}=x;
  g.stack[g.stack.length-1]={...top,fieldDone:[...top.fieldDone??[],a.id]};
  if(card===null)return false;
  debitOwned(g,p.seat,card);
  applyFlag(g,atom.flag(r[4][1]));
  cue(g,actor,a,r[3]);
  return true;
}
export function releaseAll(g:Game){
  const e=g.stack.at(-1),p=g.players[g.turn.seat],a=collection(p.general?.versionKey);
  if(g.prompt||e?.kind!=="phaseBody"||e.phase!=="prepare"||g.turn.phase!=="prepare"||
    !p.fields?.length||a?.release?.[0]!=="prepare"||!ready(g,p,a))return;
  const cards=p.fields,r=a.release;
  p.fields=[];
  for(const id of cards)discard(g,id,attached(p.seat));
  cue(g,p.seat,a,r[2]);
  applyDraw(g,atom.draw(p.seat,r[3][1]*cards.length));
  for(const _ of cards)applyFlag(g,atom.flag(r[4][1]));
}

// Counts, reservations and confirmation are all rechecked against the
// unresolved damage frame. A tentative selection never moves any card.
export function damageField(g:Game){
  const e=g.stack.at(-1);
  if(g.prompt||e?.kind!=="afterDamage"||e.reaction||e.fieldDone||e.amount<=0)return;
  const p=g.players[e.actor],a=collection(p.general?.versionKey);
  if(a?.listen[0]==="afterDamage"&&ready(g,p,a)&&owned(p).length)
    runField(g,step(a,p.seat,{stage:"select",cards:[]}));
}
function select(g:Game,p:Player,a:Collection,e:Extract<FieldStep,{stage:"select"}>){
  const frame=g.stack.at(-1),actor=p.seat,{cards,done,pass}=e;
  if(frame?.kind!=="afterDamage"||frame.reaction||frame.fieldDone||frame.actor!==actor||
     a.listen[0]!=="afterDamage")throw Error("Expired collection");
  const pool=owned(p),max=Math.min(frame.amount,pool.length);
  if(!max||cards.length>max||!uniqueCards(cards)||cards.some(id=>!pool.includes(id))||
     pass&&cards.length||done&&!pass&&!cards.length)throw Error("Invalid collection price");
  if(done||cards.length===max){
    g.stack[g.stack.length-1]={...frame,fieldDone:true};
    if(pass)return;
    for(const id of cards)put(g,p,id,detach(g,p,id));
    cue(g,actor,a,a.cue);
    return;
  }
  const opts=pool.filter(id=>!cards.includes(id)).map(id=>
    option(a,actor,{stage:"select",cards:[...cards,id]},label(g,id),1,id));
  if(cards.length)opts.push(option(a,actor,{stage:"select",cards,done:true},"确认",2));
  opts.push(option(a,actor,{stage:"select",cards:[],done:true,pass:true},"放弃",0));
  pick(g,actor,prompt(a.title,a.deposit[2]),opts);
}
export function queuePoints(g:Game,p:Player,amount:number){
  const a=collection(p.general?.versionKey);
  if(a?.listen[0]!=="damagePoint")return;
  const hit=g.events.findLast(e=>e.type==="damage"&&e.actor===p.seat);
  if(hit?.type!=="damage"||amount!==hit.amount||hit.turn!==g.turn.number)throw Error("Missing damage");
  for(let point=amount-1;point>=0;point--)g.stack.push(step(a,p.seat,{stage:"point",point,seq:hit.seq}));
}
function point(g:Game,p:Player,a:Collection,e:Extract<FieldStep,{stage:"point"|"accept"|"deposit"}>){
  const {actor,seq,point,stage,card}=e;
  if(a.listen[0]!=="damagePoint")throw Error("Invalid point listener");
  if(stage==="deposit"){
    const q=g.pendingField;
    if(!q||q.actor!==actor||seq!==q.seq||q.id!==a.id||seq!==g.sequence||card===undefined||
       !p.hand.includes(card))throw Error("Expired field selection");
    delete g.pendingField;
    put(g,p,card,detach(g,p,card));
    return;
  }
  const hit=g.events.find(t=>t.seq===seq),key=a.key+"/"+seq+"/"+point;
  if(g.pendingField||hit?.type!=="damage"||hit.turn!==g.turn.number||hit.actor!==actor||
     !Number.isInteger(point)||point<0||point>=hit.amount||g.turn.flags.includes(key))return;
  if(stage==="point"){
    pick(g,actor,a.title,[{label:a.deposit[2],priority:2,steps:[{...e,stage:"accept"}]},omit]);
    return;
  }
  applyFlag(g,atom.flag(key));
  cue(g,actor,a,a.cue);
  applyDraw(g,atom.draw(p.seat,a.listen[2]));
  if(!p.hand.length)return;
  g.pendingField={actor,seq:g.sequence,id:a.id};
  pick(g,actor,prompt(a.title,"选择手牌"),p.hand.map(card=>({card,label:label(g,card),steps:[
    {...e,stage:"deposit",seq:g.sequence,card}]})));
}
export function fieldAfterUse(g:Game,p:Player,targets:readonly number[]){
  const a=collection(p.general?.versionKey);
  if(a?.listen[0]==="playUse"&&g.turn.phase==="play"&&g.turn.seat===p.seat&&
     targets.some(t=>t!==p.seat)&&ready(g,p,a))g.stack.push(step(a,p.seat,{stage:"use",targets:[...targets]}));
}
const targetPool=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive"&&owned(t).length>0);
function tally(g:Game,p:Player,a:Collection,targets:readonly number[]){
  if(a.listen[0]!=="playUse"||g.turn.phase!=="play"||g.turn.seat!==p.seat||!targets.some(t=>t!==p.seat))return;
  const count=p.h4honor??0;
  if(count<0||!Number.isSafeInteger(count))throw Error("Invalid use count");
  p.h4honor=count+1;
  if(p.h4honor%a.listen[2])return;
  const pool=targetPool(g,p);
  if(pool.length)pick(g,p.seat,a.title,pool.map(t=>({target:t.seat,label:publicName(t),
    steps:[step(a,p.seat,{stage:"sample",target:t.seat})]})));
}
function sample(g:Game,p:Player,a:Collection,target:number){
  const t=g.players[target];
  if(a.listen[0]!=="playUse"||!targetPool(g,p).includes(t))throw Error("Invalid collection target");
  const cards=owned(t);
  if(!uniqueCards(cards))throw Error("Ambiguous sample");
  const id=cards[randomIndex(g,cards.length)];
  cue(g,p.seat,a,a.cue);
  put(g,p,id,detach(g,t,id),a.deposit[1]==="public");
}

function threshold(g:Game,p:Player,a:Threshold){
  const fields=p.fields??[];
  return ready(g,p,a)&&g.turn.seat===p.seat&&g.turn.phase===a.require[0]&&!p.spent?.includes(a.key)&&
    uniqueCards(fields)&&readyThreshold(a,fields.length,g.players.filter(t=>t.life==="dead").length);
}
export function scheduleThreshold(g:Game,p:Player,phase:Phase,when:"before"|"after"){
  const a=thresholdFor(p.general?.versionKey);
  if(a&&phase===a.require[0]&&a.timing===when&&threshold(g,p,a))
    g.stack.push(step(a,p.seat,{stage:"prepare"}));
}
function prepare(g:Game,p:Player,a:Threshold){
  if(!threshold(g,p,a))return;
  const actor=p.seat,r=a.reward;
  if(r[0]==="choose"){
    const opts:Option[]=[{label:r[1][2],steps:[step(a,actor,{stage:"reward",choice:r[1][0]})]}];
    if(p.hp<p.maxHp)opts.push({label:r[2][2],steps:[step(a,actor,{stage:"reward",choice:r[2][0]})]});
    pick(g,actor,a.title,opts);
  }else{
    cue(g,actor,a,r[2]);
    g.stack.push(step(a,actor,{stage:"exchange",given:[],taken:[]}),atom.draw(actor,p.fields!.length*r[1]));
  }
}
function complete(g:Game,p:Player,a:Threshold){
  spendOnce(p,a.key);
  g.stack.push(atom.loseMaxHp(p.seat,a.cost[1]));
}
function reward(g:Game,p:Player,a:Threshold,choice:"draw"|"heal"){
  const r=a.reward;
  if(r[0]!=="choose"||!threshold(g,p,a)||choice==="heal"&&p.hp>=p.maxHp)throw Error("Expired reward");
  const op=choice==="heal"?r[2]:r[1];
  complete(g,p,a);
  cue(g,p.seat,a,op[3]);
  if(op[0]==="heal")g.stack.push(atom.heal(p.seat,op[1]));
  else applyDraw(g,atom.draw(p.seat,op[1]));
}
function exchange(g:Game,p:Player,a:Threshold,e:Extract<FieldStep,{stage:"exchange"}>){
  if(a.reward[0]!=="drawPer"||!threshold(g,p,a))throw Error("Expired exchange");
  if(e.done){
    if(!canSwap(p.fields!,p.hand,e.given,e.taken))throw Error("Invalid exchange");
    swapDeposits(g,p,e.given,e.taken);
    complete(g,p,a);
    return;
  }
  const opts:Option[]=[];
  if(e.given.length>e.taken.length){
    for(const card of p.fields!)if(!e.taken.includes(card))opts.push({card,label:label(g,card),steps:[{...e,taken:[...e.taken,card]}]});
  }else{
    if(e.taken.length<p.fields!.length)for(const card of p.hand)if(!e.given.includes(card))opts.push({card,label:label(g,card),steps:[{...e,given:[...e.given,card]}]});
    opts.push({label:"完成",steps:[{...e,done:true}]});
  }
  pick(g,p.seat,prompt(a.title,a.reward[3][1]),opts);
}

const board=(p:Player)=>[...Object.values(p.equipment),...p.delays.map(d=>d.card)];
export function activeField(g:Game,p:Player){
  const a=thresholdFor(p.general?.versionKey);
  if(!a||g.turn.seat!==p.seat||g.turn.phase!=="play"||!ready(g,p,a)||!has(p,a.grant.key)||
    !allowedGrant(a,p.fields?.length??0,p.spent?.includes(a.key)??false,g.turn.flags,
      g.players.some(t=>t.life==="alive"&&board(t).length>0)))return;
  return a.grant.key;
}
export function activateField(g:Game,actor:number,key:string){
  const a=grantFor(key),p=g.players[actor];
  if(!a)return false;
  if(activeField(g,p)!==key)throw Error("Expired granted action");
  const opts:Option[]=[],targets=g.players.filter(t=>t.life==="alive");
  if(a.grant.seats==="alive"){
    for(const card of p.fields!)for(const t of targets)
      opts.push({...targetOption(t,[step(a,actor,{stage:"grant",card,target:t.seat})],t===p?1:2),
        card,label:label(g,card)+" → "+(t.general?.name??t.seat+1)});
  }else{
    for(const t of targets)for(const discard of board(t))for(const card of p.fields!)
      opts.push({card,target:t.seat,label:label(g,card)+" → "+publicName(t)+" · "+label(g,discard),
        steps:[step(a,actor,{stage:"grant",card,target:t.seat,discard})]});
  }
  if(!opts.length)throw Error("Empty grant");
  pick(g,actor,prompt(a.grant.title,a.grant.prompt),[...opts,omit]);
  return true;
}
function useGrant(g:Game,p:Player,a:Threshold,e:Extract<FieldStep,{stage:"grant"}>){
  const {actor,card,target}=e,t=g.players[target],b=a.grant,op=b.effect;
  if(activeField(g,p)!==b.key||!p.fields!.includes(card)||t?.life!=="alive"||
    (op[0]==="discardBoard"?(e.discard===undefined||e.discard===card||!board(t).includes(e.discard)):e.discard!==undefined))
    throw Error("Expired payment");
  if(b.limit==="phase")applyFlag(g,atom.flag(b.key));
  if(op[0]==="discardBoard")cue(g,actor,a,op[1],true);
  if(b.pay[1]==="direct")debitOwned(g,p.seat,card);
  else{releaseCard(g,p,card);remove(g.resolving,card);discard(g,card,table);}
  if(op[0]==="draw"){
    applyDraw(g,atom.draw(t.seat,op[1]));
    const strike=t.hand.length>p.hand.length;
    cue(g,actor,a,strike?op[3][3]:op[2],true);
    if(strike)g.stack.push(atom.damage(actor,target,op[3][2],"normal",false));
  }else g.stack.push({kind:"take",actor,target,card:e.discard!,obtain:false});
}

export function runField(g:Game,e:FieldStep){
  const {actor}=e,p=g.players[actor],a=fieldById(e.id);
  // Damage points are scheduled when hit. Keep every pending ballot for
  // replay, including temporary suppression. Only an enabled skill can
  // commit a draw and create a subsequent card reservation.
  if(e.stage==="point"&&a.form==="collect"){
    if(g.result===null&&!g.draft&&p.life==="alive"&&!p.concealed&&!p.silenced&&
       p.general?.versionKey===a.versionKey&&p.general.skills.includes(a.key))point(g,p,a,e);
    return;
  }
  if(!ready(g,p,a))return;
  if(a.form==="collect"){
    switch(e.stage){
      case "store":collectAfterEvade(g,actor,e.seq,e.dodger,e.accept);return;
      case "reduce":releaseAllowance(g,actor,g.revision,e.card);return;
      case "select":select(g,p,a,e);return;
      case "accept":case "deposit":point(g,p,a,e);return;
      case "use":tally(g,p,a,e.targets);return;
      case "sample":sample(g,p,a,e.target);return;
    }
  }else{
    switch(e.stage){
      case "prepare":prepare(g,p,a);return;
      case "reward":reward(g,p,a,e.choice);return;
      case "exchange":exchange(g,p,a,e);return;
      case "grant":useGrant(g,p,a,e);return;
    }
  }
  throw Error("Invalid attached-card continuation");
}
