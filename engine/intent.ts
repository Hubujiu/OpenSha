import {userReplies} from "./reply-use.ts";
import {searchByKey} from "./skill-dsl/stock-book.ts";
import {enough} from "./skill-dsl/stocks.ts";
import type {StockProgram} from "./skill-dsl/stocks.ts";
import {trialAction,familyOf,unusedFamily,woundedSeat} from "./skill-dsl/judgment-book.ts";
import type {Payment} from "./skill-dsl/suits.ts";
import {blockedSuit,paymentByKey,paymentFor,stopped,unusedTarget} from "./skill-dsl/suit-book.ts";
import {discountKey,discountFor,distanceScope} from "./skill-dsl/collection-book.ts";
import {paidForm,tagged,trackFor,discounted as paymentDiscount} from "./skill-dsl/progress-book.ts";
import {alternateRows} from "./atomic/reserve-check.ts";
import {reserveFor} from "./skill-dsl/reserve-book.ts";
import {restricted} from "./skill-dsl/reaction-book.ts";
import {allowedGrant,fieldBonus,fieldQuota,grantFor} from "./skill-dsl/field-book.ts";
import {offerFor,rangeFlag,temporaryRange} from "./skill-dsl/offer-book.ts";
import type {Offer} from "./skill-dsl/offers.ts";
import {rankFor,rankRelation,setAction,seatFits,setReady,selectedOrder} from "./skill-dsl/set-book.ts";
import type {SetAction} from "./skill-dsl/sets.ts";
import {transferAt} from "./skill-dsl/transfer-book.ts";
import {discounted,gateAllows,interceptAt} from "./skill-dsl/intercept-book.ts";
import {actionProgram} from "./atomic/actions.ts";
import {duelCandidates,pairedDuel} from "./skill-dsl/actions.ts";
import {fanConversion,recruitment,materialFacts,prohibits,querySkills,unboundedRange} from "./atomic/queries.ts";
import type {ChallengeProgram} from "./skill-dsl/challenges.ts";
import {quota as challengeQuota} from "./skill-dsl/challenge-book.ts";
import {challengePrograms,historyPrograms} from "./skill-dsl/installed.ts";
import {meetsThreshold} from "./atomic/history.ts";
import {normalizeStrike,weaponlessKey} from "./skill-dsl/strike-book.ts";
import type {GiftAction} from "./skill-dsl/gifts.ts";
import {giftFlag,giftKey,hasSum} from "./skill-dsl/gift-book.ts";
import {equipFor,vacancies} from "./skill-dsl/staged-book.ts";
import {matrixAction,faceFor,faceAt} from "./skill-dsl/decision-book.ts";
import { aliasOf,permission,hasPolicy,decide,inRange,rangeModified,cardAllowance } from "./ruleset/permissions.ts";
import { afterPayment, statQuery, activeName, canInvoke, distanceQuery } from "./ruleset/core.ts";
import type { View } from "./ruleset/language.ts";
import { catalog, compulsory, pilotRoster, progressions, roster } from "./generated.ts";
import type { Command, Frame } from "./kernel.ts";
import { rule } from "./vm.ts";

type Person = Frame["people"][number];
const skills = new Map<string,readonly string[]>([...roster,...pilotRoster].map(h=>[h.name,h.skills]));
const factions = new Map<string,string>([...roster,...pilotRoster].map(h=>[h.name,h.faction]));
const genders = new Map<string,string>([...roster,...pilotRoster].map(h=>[h.name,h.gender]));
const slots = new Map<string,string>(catalog.map(row=>[row[0],row[4]]));
const tags = new Map<string,number>(catalog.map(row=>[row[0],row[6]]));
const families=["基本","锦囊","延时","装备"] as const;
const familyByName=new Map<string,typeof families[number]>(catalog.map(row=>[row[0],families[row[1]]]));
// Reconstruct from the validated public frame. Never trust the skill names
// inside the extension journal as evidence of a grant.
const locked=new Set<string>(compulsory);
export function loadout(general:string,receipts:Pick<Person,"awakened"|"returned">,suppressed:boolean){
  let names=skills.get(general)??[];
  for(const r of progressions)if(r.version===general&&names.includes(r.source)&&
      (r.receipt==="threshold"?receipts.awakened:receipts.returned)){
    names=[...names.filter(k=>k!==r.revoke),r.grant];
  }
  return suppressed?names.filter(k=>locked.has(k)):names;
}
export function visible(s:Frame,p:Person,i:number) {
  return loadout(p.general,p,!!s.pilot.silenced?.includes(i));
}
const has = (s: Frame, p: Person, skill: string) =>
  visible(s,p,s.people.indexOf(p)).includes(skill);
const held = (p: Person, i: number) => p.hand.includes(i) || p.storage.includes(i);
const weapon = (p: Person, paid: number[] = []) => p.equipment.find(i=>catalog[i][4] === "weapon" && !paid.includes(i));
const equipped = (p: Person, paid: number[] = []) => catalog[weapon(p,paid) ?? -1]?.[0] ?? "";
const effective = (c: Command) => c.name || catalog[c.costs[0]]?.[0] || "";
export const cardTag = (c: Command) => tags.get(effective(c)) ?? 0;

// Verify an actual submitted card without relying on the menu of legal moves.
export function frameSuit(s:Frame,user:number,id:number){
  const [raw,group,ink]=catalog[id];
  return s.book.some(r=>r.point==="@suit")?
    decide(s.book,rulesView(s),"@suit",user,null,{name:raw,family:families[group]},ink,0,3):ink;
}
export function material(s: Frame, p: Person, c: Command): boolean {
  // A skill-tagged payment must never acquire ordinary spear authority.
  if(c.choice!==0){
    const a=tagged(c.choice);
    return !!a&&c.actor===s.actor&&p.general===a.versionKey&&has(s,p,a.key)&&(c.kind===2||c.kind===6)&&familyByName.get(c.name)==="基本"&&
      paidForm(a,paymentDiscount(a,trackFor(s.pilot.paymentTracks,c.actor,a)),[...p.hand,...p.equipment],c.costs,id=>catalog[id][1]===0);
  }
  if (c.costs.length === 2) return equipped(p) === "丈八蛇矛" && c.name === "杀" && c.costs.every(i=>held(p,i));
  if (c.costs.length !== 1) return false;
  const i = c.costs[0];
  const [raw,group,ink] = catalog[i];
  const key=weaponlessKey(p.general);
  const normalized=normalizeStrike(!!key&&has(s,p,key),!!equipped(p),raw);
  const filter=faceFor(p.general);
  const name=normalized!==raw?normalized:
    filter&&has(s,p,filter.key)?faceAt(filter,p.hp,raw):held(p,i) && s.book.some(r=>r.point==="@cardName")?
    aliasOf(s.book,rulesView(s),s.actor,{name:raw,family:families[group]}):raw;
  if(c.kind===3)return !c.name && held(p,i) && name==="铁索连环";
  const suit=s.book.some(r=>r.point==="@suit")?
    decide(s.book,rulesView(s),"@suit",s.actor,null,{name:raw,family:families[group]},ink,0,3):ink;
  if (c.name === "") return held(p,i) && name===raw;
  if (c.name === name) return held(p,i) && name!==raw;
  const zone=p.hand.includes(i)?"hand":p.storage.includes(i)?"storage":p.equipment.includes(i)?"equipment":null;
  if(zone===null)return false;
  const suits=["♠","♥","♣","♦"] as const;
  const forms=querySkills(visible(s,p,s.actor),"viewAs",materialFacts(zone,name,tags.get(name)===1,
    suits[suit],suits[ink],s.owner===s.actor,s.demand===4));
  return forms.some(r=>r.value===c.name) || c.name==="火杀" &&
    fanConversion(equipped(p),name,forms.some(r=>r.value==="杀"),{
      reviewed:s.reviewed,using:c.kind===2||c.kind===6&&s.borrowUse,spent:weapon(p)===i,
    });
}

export function rulesView(s:Frame): View {
  const people = s.people.map((p,i)=>({alive:p.life!==2,hp:p.hp,cap:p.cap,hand:p.hand.length,
    general:p.general,skills:visible(s,p,i),silenced:false,equipment:p.equipment.map(id=>catalog[id][0]),linked:p.status.linked,faceDown:p.status.faceDown,partner:""}));
  return {people,anchor:s.owner,turn:s.turn,extra:s.extra,marks:s.ruleMarks,stopped:s.result!==0,
    stock:s.draw.length+s.discard.length,processing:s.resolving,extras:s.extras};
}

export function rankMultiple(s:Frame,p:Person,costs:number[]){
  const a=rankFor(p.general);
  return !!a&&has(s,p,a.key)&&costs.length===1&&rankRelation(a,s.atlasRank,catalog[costs[0]][3]).unlimited;
}
export function setPools(s:Frame,a:SetAction){
  const p=s.people[s.actor],seats=a.seats;
  const v=rulesView(s);
  const gates=a.price?.[3]==="payable"?["@canPay","@discardable","@canDiscard"] as const:["@canDiscard"] as const;
  const pool=a.price?[...p.hand,...p.equipment].filter(id=>{
    const card={name:catalog[id][0],family:families[catalog[id][1]]};
    return gates.every(q=>decide(s.book,v,q,s.actor,q==="@canDiscard"?s.actor:null,card,1,0,1));
  }):[];
  const list=seats?s.people.flatMap((t,i)=>seatFits(seats[1],t.life===0,t.equipment.length,t.status.linked,t.hp,t.cap)?[i]:[]):[];
  return {pool,seats:seats?.[4]==="turn"?selectedOrder(s.people.length,s.owner,list):list};
}
export function setAllowed(s:Frame,a:SetAction){
  const p=s.people[s.actor];
  if(!p||p.general!==a.versionKey||s.actor!==s.owner||s.phase!==3||p.life!==0||!has(s,p,a.key)||
    a.once&&s.flags.includes(a.key))return false;
  const {pool,seats}=setPools(s,a);
  return setReady(a,p.cap-p.hp,pool.length,seats.length);
}
function quotaBonus(s:Frame){
  const p=s.people[s.owner];
  return fieldBonus(p.general,s.flags)??(transferAt("useEnd",p.general)?s.pilot.extra:0);
}
function quotaBase(s:Frame){
  return fieldQuota(s.flags,s.phase===3,1)+quotaBonus(s);
}
function quota(s:Frame,costs:number[]){
  const p=s.people[s.owner],base=quotaBase(s);
  const v=afterPayment(rulesView(s),s.owner,p.equipment.filter(i=>!costs.includes(i)).map(i=>catalog[i][0]));
  return cardAllowance(s.book,v,s.owner,{name:"杀",family:"基本"},base,
    rankMultiple(s,p,costs)||equipped(p,costs)==="诸葛连弩");
}
function ordinary(s:Frame,c:Command) {
  const {limit}=quota(s,c.costs);
  return limit===null || s.usage.attacks<limit;
}
function extraPermission(s:Frame,c:Command) {
  if(!s.book.some(r=>r.point==="@cardUsableTarget"))return false;
  const targets=c.kind===6 && s.slashReply===1?[s.aidedTarget]:c.targets;
  if(!targets.length)return false;
  const p=s.people[s.owner];
  const v=afterPayment(rulesView(s),s.owner,p.equipment.filter(i=>!c.costs.includes(i)).map(i=>catalog[i][0]));
  return targets.every(t=>decide(s.book,v,"@cardUsableTarget",s.owner,t,{name:effective(c),family:"基本"},0,0,1));
}
export function extended(s:Frame,c:Command){
  const {limit,granted}=quota(s,c.costs);
  return granted || quotaBonus(s)>0 || limit!==null && limit>quotaBase(s) ||
    !ordinary(s,c) && extraPermission(s,c);
}
function replaceable(s:Frame,p:Person,c:Command) {
  const slot=slots.get(effective(c));
  return !slot || p.equipment.every(i=>catalog[i][4]!==slot ||
    !!decide(s.book,rulesView(s),"@canReplace",s.actor,null,{name:catalog[i][0],family:"装备"},1,0,1));
}
function rangeCredit(s:Frame,a:number){
  if(s.owner!==a)return 0;
  let credit=0;
  for(const row of historyPrograms)if(row.distance&&s.people[a]?.general===row.versionKey)
    credit+=row.distance*s.flags.filter(f=>f===row.key+"/use").length;
  return credit;
}
function extraNearTargets(s:Frame,p:Person,c:Command){
  if(s.actor!==s.owner)return 0;
  const extra=historyPrograms.reduce((n,row)=>n+(p.general===row.versionKey?row.extra:0),0);
  if(!extra)return 0;
  const seats=s.people.map((_,i)=>i).filter(i=>s.people[i].life!==2);
  const horse=p.equipment.some(i=>catalog[i][4]==="offensive" && !c.costs.includes(i));
  return seats.every(t=>{
    if(t===s.actor)return true;
    const q=s.people[t],gap=Math.abs(seats.indexOf(s.actor)-seats.indexOf(t));
    const d=rule("distance",gap,seats.length-gap,+q.slots.includes("defensive"),+horse);
    return Math.max(1,d-rangeCredit(s,s.actor))===1;
  })?extra:0;
}
export function comparisonRank(s:Frame,actor:number,id:number){
  const [name,family,,rank]=catalog[id];
  return s.book.some(r=>r.point==="@rank")?decide(s.book,rulesView(s),"@rank",actor,null,
    {name,family:families[family]},rank,1,13):rank;
}

export function rangeProfile(s:Frame,a:number,t:number,paid:number[]){
  const p=s.people[a],q=s.people[t];
  const seats = s.people.map((_,i)=>i).filter(i=>s.people[i].life !== 2);
  const gap = Math.abs(seats.indexOf(a)-seats.indexOf(t));
  const mount = p.equipment.some(i=>catalog[i][4] === "offensive" && !paid.includes(i));
  const base = rule("distance", gap, seats.length-gap, +q.slots.includes("defensive"), +mount);
  const modifiers=s.book.some(r=>r.point==="@distance" || r.point==="@reach" || r.point==="@attackDistance") || rangeModified(s.book);
  const v=modifiers ? afterPayment(rulesView(s),a,p.equipment.filter(i=>!paid.includes(i)).map(i=>catalog[i][0])) : null;
  const gapValue=temporaryRange(p.general) && s.flags.includes(rangeFlag(a,t,s.turn))?1:v?distanceQuery(s.book,v,a,t,base):base;
  const wounded=discounted(gapValue,p.general,!s.pilot.silenced?.includes(a),p.hp,p.cap);
  const actual=a===s.owner && s.phase===3?Math.max(1,wounded-s.pilot.range):wounded;
  const count=rangeCredit(s,a),d=count?Math.max(1,actual-count):actual;
  const weaponRange = catalog[weapon(p,paid) ?? -1]?.[5] ?? 1;
  const range=v?statQuery(s.book,v,"@reach",a,weaponRange):weaponRange;
  return {v,d,range};
}

export function threatensAfter(s:Frame,a:number,t:number,paid:number[]){
  const {v,d,range}=rangeProfile(s,a,t,paid);
  const gap=v?decide(s.book,v,"@attackDistance",a,t,{name:""},d,1,65535):d;
  return v?!!decide(s.book,v,"@inRange",a,t,{name:""},+(gap<=range),0,1):gap<=range;
}

export function allows(s: Frame, c: Command, tag: number, a: number, t: number) {
  const p = s.people[a], q = s.people[t];
  if (!p || !q) return false;
  const {v,d,range}=rangeProfile(s,a,t,a===s.actor?c.costs:[]);
  // Fire Attack and the prospective Slash of Borrowed Sword both select
  // their target before the acting player pays for the trick.
  const hand = s.reviewed && (tag === 10 || a !== s.actor && tag === 1) ? q.hand.length :
    q.hand.filter(i=>s.actor !== t || !c.costs.includes(i)).length;
  const dup = tag === 11 && q.delayKinds.includes(2) || tag === 12 && q.delayKinds.includes(0) ||
    tag === 13 && q.delayKinds.includes(1);
  const limited=tag===6 || tag===13,name=a===s.actor?effective(c):"杀";
  const discount=discountFor(p.general);
  const relief=!!discount&&a===s.owner&&s.phase===3&&visible(s,p,a).includes(discount.key)&&
    distanceScope(discount,s.flags,familyByName.get(name)??"");
  const genius=unboundedRange(visible(s,p,a),name,limited);
  const blocked=prohibits(visible(s,q,t),name,tag===1?"attack":tag===7?"challenge":"other",hand);
  const measured=tag===1 && v && s.book.some(r=>r.point==="@attackDistance")?
    decide(s.book,v,"@attackDistance",a,t,{name:""},d,1,65535):d;
  const normal=limited?relief||genius||d<=1:measured<=range;
  const allowed=v ? inRange(s.book,v,a,t,{name,family:familyByName.get(name)},tag===1,normal) : normal;
  return !!rule("target",tag,+(a === t),hand,q.hand.length+q.equipment.length+q.delays.length,+q.slots.includes("weapon"),
    +blocked,+blocked,+allowed,limited?2:d,allowed?Math.max(range,d):0,+dup);
}

export function discardableCards(s:Frame,actor:number,target:number,cards:readonly number[]){
  const v=rulesView(s);
  return cards.filter(id=>!!decide(s.book,v,"@canDiscard",actor,target,
    {name:catalog[id][0],family:families[catalog[id][1]]},1,0,1));
}
export function discardableHand(s:Frame,actor:number,target:number){
  return discardableCards(s,actor,target,s.people[target].hand);
}
export function offerTargets(s:Frame,a:Offer,owner:number){
  const p=s.people[owner],seats=s.people.map((_,i)=>i).filter(i=>s.people[i].life!==2);
  return s.people.flatMap((q,t)=>{
    if(q.life!==0)return [];
    if(a.target==="woundedSet")return q.hp<q.cap?[t]:[];
    if(t===owner)return [];
    if(a.target==="otherHand")return q.hand.length?[t]:[];
    if(a.target==="other")return [t];
    if(a.target!=="rangeOwned"||!discardableCards(s,t,t,[...q.hand,...q.equipment]).length)return [];
    const gap=Math.abs(seats.indexOf(t)-seats.indexOf(owner));
    const base=rule("distance",gap,seats.length-gap,+q.slots.includes("defensive"),+p.slots.includes("offensive"));
    return distanceQuery(s.book,rulesView(s),owner,t,base)<=(catalog[weapon(p)??-1]?.[5]??1)?[t]:[];
  });
}
export function offerAllowed(s:Frame,a:Offer){
  const p=s.people[s.owner];
  return a.when==="action"&&p.general===a.versionKey&&p.life===0&&has(s,p,a.key)&&s.actor===s.owner&&s.phase===3&&
    (a.limit!=="phase"||!s.flags.includes(a.key))&&
    (a.spend==="hp"||discardableHand(s,s.owner,s.owner).some(i=>a.spend!=="attack"||catalog[i][6]===1))&&offerTargets(s,a,s.owner).length>0;
}

export function suitTargets(s:Frame,a:Payment){
  const p=s.people[s.owner];
  if(!p||p.general!==a.versionKey||p.life!==0||s.phase!==3||!has(s,p,a.key)||s.flags.includes(stopped(a)))return [];
  return s.people.flatMap((t,i)=>t.life===0&&unusedTarget(a,s.flags,s.owner,i)&&discardableHand(s,i,i).length?[i]:[]);
}
export function stockReady(s:Frame,p:Person,a:StockProgram){
  if(!p||a.versionKey!==p.general||p.life!==0||s.actor!==s.owner||s.phase!==3||
    !has(s,p,a.key)||s.flags.includes(a.key))return false;
  return a.stockRule==="exchange"?enough(a,s.pilot.stockWindow.spent.includes(a.id),
    p.hand.length+p.equipment.length,s.draw.map(id=>catalog[id][1])):discardableHand(s,s.actor,s.actor).length>0;
}
// This is the independent projection used by both activation and recovery
// of a private comparison. Never trust seat order supplied by the host.
export function challengeSeats(s:Frame,p:Person,challenge:ChallengeProgram){
  if(p.general!==challenge.versionKey||p.life!==0||s.actor!==s.owner||s.phase!==3||
    !has(s,p,challenge.key)||s.flags.includes(challenge.key))return [];
  return challenge.prices.flatMap(price=>{
    const costs=price[0]==="discardSlot"?[...p.hand,...p.equipment].filter(id=>catalog[id][4]===price[1]).map(i=>[i]):[[]];
    return costs.flatMap(paid=>s.people.flatMap((t,i)=>i!==s.owner&&t.life===0&&!s.flags.includes(challengeQuota(challenge,i))&&
      challenge.filters.every(k=>k==="comparable"?p.hand.length>0&&t.hand.length>0&&!has(s,t,"谦节"):
        k==="higherHp"?t.hp>p.hp:threatensAfter(s,s.owner,i,paid))?[i]:[]));
  });
}
export function giftMaterials(s:Frame,p:Person,a:GiftAction){
  const owned=a.payment[0]==="rankSum"?[...p.hand,...p.equipment]:p.hand;
  const v=s.book.some(r=>r.point==="@canGift")?rulesView(s):null;
  return owned.filter(i=>(a.payment[0]!=="single"||catalog[i][6]===1)&&
    (!v||!!decide(s.book,v,"@canGift",s.actor,null,{name:catalog[i][0],family:families[catalog[i][1]]},1,0,1)));
}
export function giftTargets(s:Frame,a:GiftAction){
  return s.people.flatMap((t,i)=>i!==s.actor&&t.life===0&&!s.flags.includes(giftFlag(a,i))?[i]:[]);
}
export function giftReady(s:Frame,p:Person,a:GiftAction){
  if(p.general!==a.versionKey||s.actor!==s.owner||s.phase!==3||p.life!==0||!has(s,p,a.key)||
     !giftTargets(s,a).length)return false;
  const pool=giftMaterials(s,p,a);
  if(a.payment[0]==="rankSum")return hasSum(pool.map(id=>catalog[id][3]),a.payment[2]);
  return a.payment[0]!=="single"||pool.length>0;
}
// A proactive request uses the ruler's ordinary attack quota and reach.
// The helper and their physical payment have not yet been chosen.
function canRecruitAttack(s:Frame){
  if(s.actor!==s.owner)return false;
  if(s.book.some(r=>r.point==="@canUse") &&
     !decide(s.book,rulesView(s),"@canUse",s.actor,null,{name:"杀",family:"基本"},1,0,1))return false;
  const attack:Command={stamp:s.revision,actor:s.actor,kind:2,choice:0,costs:[],targets:[],name:"杀"};
  const ready=ordinary(s,attack);
  return s.people.some((t,i)=>t.life===0 && i!==s.actor &&
    (ready || extraPermission(s,{...attack,targets:[i]})) && allows(s,attack,1,s.actor,i));
}
function activate(s: Frame, p: Person, name: string) {
  const need=s.prompt===3?"playSlash":s.demand===1?"evade":s.demand===2?"slash":null;
  const ask=need && s.callAllowed && recruitment(visible(s,p,s.actor),p.role===0,need);
  if(ask && ask.key===name)return (s.prompt!==3 || canRecruitAttack(s)) &&
    s.people.some(t=>t!==p && t.life!==2 && factions.get(t.general)===ask.value);
  if(s.prompt===5)return false;
  const payable=!name.startsWith("rule#")&&paymentByKey(name);
  if(payable)return s.actor===s.owner&&suitTargets(s,payable).length>0;
  if (s.flags.includes(name)) return false;
  const challenge=challengePrograms.find(a=>a.key===name);
  if(challenge)return challengeSeats(s,p,challenge).length>0;
  const trial=trialAction(name);
  if(trial)return p.general===trial.versionKey&&has(s,p,name)&&s.actor===s.owner&&s.phase===3&&
    p.hand.some(i=>unusedFamily(trial,s.flags,familyOf(catalog[i][1])))&&
    s.people.some((t,i)=>t.life===0&&woundedSeat(trial,s.flags,s.owner,i,t.hp,t.cap));
  const closing=historyPrograms.find(a=>a.close&&a.key===name);
  if(closing)return p.general===closing.versionKey&&has(s,p,name)&&s.actor===s.owner&&s.phase===3&&
    meetsThreshold(closing,s.flags,p.hp,p.cap);
  const stock=searchByKey(name);
  if(stock)return stockReady(s,p,stock);
  const discount=discountKey(name);
  if(discount)return p.general===discount.versionKey&&s.actor===s.owner&&s.phase===3&&has(s,p,name)&&!s.flags.includes(name);
  const gift=giftKey(name);
  if(gift)return giftReady(s,p,gift);
  const alternate=reserveFor("alternate",p.general);
  if(alternate?.key===name)return has(s,p,name)&&!!alternateRows(s,alternate).length;
  const equip=equipFor(p.general);
  if(equip?.key===name)return has(s,p,name)&&!s.pilot.spent&&s.actor===s.owner&&s.phase===3&&
    s.people.some(t=>t.life===0&&vacancies(equip,t.slots).length>0);
  const field=grantFor(name);
  if(field)return p.general===field.versionKey&&s.actor===s.owner&&s.phase===3&&
    allowedGrant(field,p.fields.length,p.awakened,s.flags,s.people.some(t=>t.life===0&&(t.equipment.length>0||t.delays.length>0)));
  const group=setAction(name);
  if(group)return setAllowed(s,group);
  const offer=offerFor(name);
  if(offer)return offerAllowed(s,offer);
  const matrix=matrixAction(name);
  if(matrix)return p.general===matrix.versionKey&&has(s,p,name)&&s.phase===3&&p.life===0&&!s.flags.includes(name)&&
    s.actor===s.owner&&s.people.some(t=>t!==p&&t.life===0);
  if (name.startsWith("rule#")) return s.book.some(r=>activeName(r.id) === name && canInvoke(r,s.actor,rulesView(s),s.flags));
  const program=actionProgram(name);
  if(!program || s.owner!==s.actor || s.phase!==3 || p.life!==0 || p.hand.length<program.minHand)return false;
  if(program.order==="equipment"?!p.equipment.some(i=>catalog[i][0]===name):!has(s,p,name))return false;
  const {cards,targets}=program;
  let pool=cards.from==="owned"?[...p.hand,...p.equipment]:p.hand;
  if(cards.pay==="give" && s.book.some(r=>r.point==="@canGift")){
    const view=rulesView(s);
    pool=pool.filter(id=>decide(s.book,view,"@canGift",s.actor,null,
      {name:catalog[id][0],family:families[catalog[id][1]]},1,0,1));
  }
  if(pool.length<cards.min)return false;
  const seats=s.people.filter(t=>t.life===0 && (!targets.other || p!==t) &&
    (!targets.injured || t.hp<t.cap) && (targets.gender==="any" || genders.get(t.general)===targets.gender) &&
    (!targets.freeTreasure || t===p || !t.treasure));
  const duel=pairedDuel(program);
  return seats.length>=targets.count && (!duel || duelCandidates(duel,seats,[],(_,t)=>
    !prohibits(visible(s,t,s.people.indexOf(t)),"决斗","challenge",t.hand.length)).length>0);
}

// A direct use cannot be relabelled as help for an arbitrary player.
function evasionProvider(s:Frame,p:Person){
  if(s.ruleEdition!==1||s.demand!==1||s.actor===s.aidedTarget)return true;
  const i=s.aidedTarget,recipient=s.people[i];
  if(!recipient||recipient.life!==0||p.life===2||s.callAllowed)return false;
  const ask=recruitment(visible(s,recipient,i),recipient.role===0,"evade");
  return !!ask&&ask.value===factions.get(p.general);
}

export function validIntent(s: Frame, c: Command) {
  if (![1,2,3,6].includes(c.kind)) return c.name === "";
  const p = s.people[s.actor];
  if (!p) return false;
  if(c.kind===6&&!evasionProvider(s,p))return false;
  if (c.kind === 1) return activate(s,p,c.name);
  if (!material(s,p,c)) return false;
  const ban=s.pilot.materialBan;
  if((c.kind===2||c.kind===6)&&ban.length===2&&ban[0]===s.actor){
    const gate=interceptAt("prepare",s.people[s.owner]?.general);
    if(!gate||!gateAllows(gate.body[4][3],c.kind===2?"play":"respond",ban[1]===0,c.costs.map(id=>frameSuit(s,s.actor,id)%2===0)))return false;
  }
  const payment=paymentFor(p.general);
  if(payment&&(c.kind===2||c.kind===6&&(userReplies(s)||s.ruleEdition!==1&&s.demand===1))&&
    c.costs.some(i=>s.flags.includes(blockedSuit(payment,s.actor,catalog[i][2]))))return false;
  if(c.kind!==3 && c.costs.some(i=>p.hand.includes(i)&&restricted(s.flags,s.turn,s.actor,catalog[i][1])))return false;
  if(s.actor===s.owner && transferAt("useEnd",p.general) && (c.kind===2 || c.kind===6 &&
    userReplies(s)) && c.costs.some(id=>s.pilot.banned.includes(id)))return false;
  if(c.kind===2 && s.pilot.blocked && (c.targets.some(i=>i!==c.actor) ||
    ["万箭齐发","南蛮入侵","桃园结义","五谷丰登"].includes(effective(c))))return false;
  if(hasPolicy(s.book)){
    const permit=permission(s.book,s.actor,()=>rulesView(s),id=>({name:catalog[id][0],family:families[catalog[id][1]]}));
    const name=c.kind===3?"铁索连环":effective(c), family=familyByName.get(name);
    if(!family || !permit(c.kind===2?"use":c.kind===3?"recast":s.demand===4?"save":"respond",
      {name,family},{card:c.costs[0],materials:c.costs}))return false;
  }
  const k = cardTag(c);
  if(c.kind===2 && s.book.some(r=>r.point==="@canReplace") && !replaceable(s,p,c))return false;
  if(c.kind===6 && s.slashReply===1 && s.book.some(r=>r.point==="@canUse") &&
      !decide(s.book,rulesView(s),"@canUse",s.owner,null,{name:effective(c),family:"基本"},1,0,1))return false;
  if((c.kind===2 && k===1 || c.kind===6 && s.slashReply===1) &&
      !ordinary(s,c) && !extraPermission(s,c))return false;
  if (c.kind === 3) return true;
  const strike=s.pilot.strike;
  if(c.kind===6&&s.demand===1&&strike?.evading&&c.costs.length===1&&
    strike.locks.some(w=>w.serial===strike.evading&&w.target===s.actor&&w.suits.includes(frameSuit(s,s.actor,c.costs[0]))))return false;
  if (c.kind === 6) return !!rule("reply",s.demand,k,s.actor,s.patient);
  const halberd = equipped(p) === "方天画戟" && p.hand.length === 1 &&
    c.costs.length === 1 && p.hand[0] === c.costs[0];
  const extra=k===1?extraNearTargets(s,p,c):0;
  const queryMore=k===1 && s.book.some(r=>r.point==="@selectTarget");
  const more=extra>0||queryMore;
  const targetBase=halberd?3:Math.min(3,1+extra);
  if(more){
    const v=afterPayment(rulesView(s),s.actor,p.equipment.filter(i=>!c.costs.includes(i)).map(i=>catalog[i][0]));
    if(c.targets.length>(queryMore?decide(s.book,v,"@selectTarget",s.actor,null,{name:effective(c),family:"基本"},targetBase,1,3):targetBase))return false;
  }
  if (!rule("shape",k,c.targets.length,p.hp,p.cap,+(s.usage.drank && !rankMultiple(s,p,c.costs)),s.usage.attacks,
    +(k===1 && extended(s,c)),+(halberd||more))) return false;
  if (k === 8) {
    const [a,t] = c.targets;
    return allows(s,c,k,s.actor,a) && allows(s,c,1,a,t);
  }
  return c.targets.every(t=>allows(s,c,k,s.actor,t));
}
