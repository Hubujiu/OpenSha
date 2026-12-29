import {announceSkill,applyDraw,applyHeal} from "./apply.ts";
import {atom} from "./commands.ts";
import type {ConversionKey} from "../skill-dsl/progress-book.ts";
import type {Game,Option,Player} from "../model.ts";
import type {ProgressProgram,Growth} from "../skill-dsl/progress.ts";
import {recoveryFor,conversionFor,discountFor,discounted,trackFor,growthFor,formsOf,newBeneficiary,eligibleRecipient,
  equipmentExit,earned,grantedOrigin,actualRecovery} from "../skill-dsl/progress-book.ts";
import {admittedProfile,productionCatalog} from "../skill-dsl/catalog.ts";
import {has} from "../abilities/loadout.ts";
import {owned} from "../abilities/jobs.ts";
import {trialVitals} from "../health.ts";
import {gear} from "../movement.ts";
import {pick,emit} from "../zones.ts";

export type RewardState={
  owner:number;cursor:number;patients:number[];losses:number;
  offer?:"aid"|"loss";recipient?:number;
};
export type ProgressStep={kind:"progress";id:number;actor:number;choice:"self"|"healed"|"draw"|"pass"};
function ready(g:Game,p:Player,a:ProgressProgram,dying=false){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&(p.life==="alive"||dying&&p.life==="dying")&&
    p.general?.versionKey===a.versionKey&&p.withheld!==a.title&&has(p,a.key);
}
function bound(g:Game,p:Player,a:ProgressProgram){
  const x=admittedProfile(productionCatalog,a.versionKey),y=p.general;
  const h=g.scenario.identity!.generals.find(h=>h.versionKey===a.versionKey);
  const exact=(v:typeof y)=>!!v&&v.versionKey===x.versionKey&&"revision" in v&&"revision" in x&&v.revision===x.revision&&v.name===x.name&&
    v.faction===x.faction&&v.hp===x.hp&&v.gender===x.gender&&!v.portable?.length&&
    v.skills.length===x.skills.length&&v.skills.every((k,i)=>k===x.skills[i]);
  if(!exact(h)||!exact(y)||p.life!=="alive"||p.concealed)throw Error("Invalid progression owner");
}
function publish(g:Game,p:Player,a:ProgressProgram,grant?:Growth["grant"]){
  const skill=grant??a,versionKey=a.versionKey;
  announceSkill(g,atom.announce(p.seat,skill.title,grant?grantedOrigin(versionKey,grant):{versionKey,
    skillId:skill.key.slice(versionKey.length+1),sourceId:"printed",branchId:"base"}));
}
export function startProgress(g:Game){
  for(const p of g.players){
    const v=p.general?.versionKey,r=recoveryFor(v),c=conversionFor(v);
    if(r){
      if(g.rewards)throw Error("Duplicate recovery history");
      bound(g,p,r);
      g.rewards={owner:p.seat,cursor:-1,patients:[],losses:0};
    }
    if(c){
      if(trackFor(g.paymentTracks,p.seat,c))throw Error("Duplicate material history");
      bound(g,p,c);
      (g.paymentTracks??=[]).push({owner:p.seat,program:c.id,uses:0,discount:0});
    }
  }
}

// The declaration only supplies candidate physical sets. Both ordinary
// uses and replies still pass their respective targeting and permission gates.
export function conversionForms(g:Game,p:Player){
  const a=conversionFor(p.general?.versionKey),s=a&&trackFor(g.paymentTracks,p.seat,a);
  if(!a||!s||!ready(g,p,a,true)||g.turn.lockedHand===p.seat)return [];
  const basics=[...new Set(g.scenario.cards.filter(c=>c.family==="基本").map(c=>c.name))];
  return formsOf(a,discounted(a,s),owned(p),id=>g.scenario.cards[id].family==="基本")
    .flatMap(materials=>basics.map(as=>({as,card:materials[0],materials,via:a.key as ConversionKey})));
}
export function countPayment(g:Game,actor:number,key:string){
  const p=g.players[actor],a=conversionFor(p.general?.versionKey),s=a&&trackFor(g.paymentTracks,actor,a);
  if(!a||a.key!==key||!s||!ready(g,p,a,true))throw Error("Invalid tagged payment");
  g.paymentTracks=g.paymentTracks!.map(row=>row===s?{...row,uses:row.uses+1}:row);
  publish(g,p,a);
}

// Capture one positive recovery of the play-phase owner, at its actual
// health delta, before a nested trigger can change the most recent event.
export function recordRecovery(g:Game){
  const s=g.rewards,e=g.events.at(-1);
  if(!s||s.offer||g.prompt||e?.type!=="heal"||e.seq<=s.cursor||e.seq!==g.sequence||
    e.turn!==g.turn.number||!actualRecovery(g.turn.phase,g.turn.seat,e.actor,e.turn,e.amount)||
    g.players[e.actor].life==="dead")return;
  const p=g.players[s.owner],a=recoveryFor(p.general?.versionKey),d=g.changes[e.actor].at(-1);
  if(a&&ready(g,p,a)&&d?.kind===2&&d.amount===e.amount)
    g.rewards={...s,offer:"aid",recipient:e.actor,cursor:e.seq};
}
export function prepareProgress(g:Game,p:Player){
  const e=g.events.at(-1),v=p.general?.versionKey;
  if(g.prompt||g.turn.seat!==p.seat||e?.type!=="phase"||e.actor!==p.seat||e.phase!=="prepare"||
    e.turn!==g.turn.number||e.seq!==g.sequence||g.turn.phase!==e.phase)return;
  const plan=conversionFor(v),discount=plan&&discountFor(plan),counter=plan&&trackFor(g.paymentTracks,p.seat,plan);
  if(discount&&counter&&!counter.discount&&ready(g,p,discount)&&earned(counter.uses,discount.require[1],true)){
    publish(g,p,discount);
    g.paymentTracks=g.paymentTracks!.map(row=>row===counter?{...row,discount:discount.id}:row);
  }
  const a=growthFor(v),s=g.rewards;
  if(!a||s?.owner!==p.seat||p.spent?.includes(a.key)||!ready(g,p,a))return;
  const patient=s.patients.find(i=>{
    const t=g.players[i];
    return eligibleRecipient(t.life==="alive"?0:1,t.hp,t.maxHp);
  });
  if(patient===undefined)return;
  g.awakeningProof={patient,prefix:g.changes[patient].length};
  const delta={kind:5,amount:a.grow[1]};
  const cap=trialVitals({hp:p.hp,cap:p.maxHp,life:0},delta,true).cap;
  publish(g,p,a);
  p.maxHp=cap;
  p.spent=[...p.spent??[],a.key];
  emit(g,{type:"gainMaxHp",actor:p.seat,amount:a.grow[1]});
  g.changes[p.seat].push(delta);
  applyHeal(g,atom.heal(p.seat,a.grow[3]));
  g.rewardStart=g.transfers.length;
}
function ownsGrant(g:Game,p:Player,a:Growth){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p.life==="alive"&&p.general?.versionKey===a.versionKey&&
    !!p.spent?.includes(a.key)&&p.withheld!==a.grant.title&&has(p,a.grant.key);
}
// Register the physical movement before a nested prompt can suspend the
// transaction. Scanning only the last revision would lose earlier credits.
export function countExits(g:Game,src:number,dst:number){
  const s=g.rewards;
  if(!s||!equipmentExit(src,dst,gear(s.owner)))return;
  const p=g.players[s.owner],a=growthFor(p.general?.versionKey);
  if(!a||!ownsGrant(g,p,a))return;
  g.rewards={...s,losses:s.losses+1};
  (g.rewardExits??=[]).push(g.transfers.length);
}
export function rewardWindow(g:Game){
  let s=g.rewards;
  if(!s||g.prompt)return;
  if(!s.offer&&s.losses){
    const p=g.players[s.owner],a=growthFor(p.general?.versionKey);
    if(a&&ownsGrant(g,p,a))s=g.rewards={...s,offer:"loss"};
  }
  if(!s.offer)return;
  const actor=s.owner,v=g.players[actor].general?.versionKey,a=s.offer==="aid"?recoveryFor(v):growthFor(v);
  if(!a)throw Error("Missing reward program");
  const option=(choice:ProgressStep["choice"],label:string,priority:number):Option=>
    ({label,priority,steps:[{kind:"progress",id:a.id,actor,choice}]});
  const rows=a.watch==="healed"?a.menu:[a.grant.select],title=a.watch==="healed"?a.title:a.grant.title;
  pick(g,actor,title,[...rows.map(([who,,label,p])=>option(who,label,p)),option("pass","放弃",0)]);
}
export function runProgress(g:Game,e:ProgressStep){
  const s=g.rewards,p=g.players[e.actor],v=p.general?.versionKey;
  if(s?.owner!==e.actor||!s.offer)throw Error("Missing reward receipt");
  const {offer,recipient,...next}=s;
  g.rewards=next;
  if(offer==="aid"){
    const a=recoveryFor(v);
    if(!a||a.id!==e.id||recipient===undefined||recipient!==g.turn.seat||!ready(g,p,a))throw Error("Expired recovery");
    if(e.choice==="pass")return;
    const row=a.menu.find(([who])=>e.choice===who);
    if(!row)throw Error("Invalid draw recipient");
    const t=row[0]==="healed"?g.players[recipient]:p,before=t.hand.length;
    publish(g,p,a);
    g.rewardNotice=g.sequence;
    applyDraw(g,atom.draw(t.seat,row[1]));
    g.rewards={...next,patients:newBeneficiary(s.patients,recipient,row[0]==="healed",t.hand.length>before)};
  }else{
    const a=growthFor(v);
    if(!a||e.id!==a.id||!s.losses||!ownsGrant(g,p,a))throw Error("Expired equipment reward");
    g.rewards={...next,losses:s.losses-1};
    if(e.choice==="pass")return;
    if(e.choice!==a.grant.select[0])throw Error("Invalid equipment reward");
    publish(g,p,a,a.grant);g.rewardNotice=g.sequence;applyDraw(g,atom.draw(p.seat,a.grant.select[1]));
  }
}
