// H4 · source-pinned mobile classic versions. A choice never owns or mutates
// Game. The host supplies verified current windows, actual cost/range and
// actual hand counts; the dispatcher must revalidate after each command.
export const guoVersion="msgs-2048-classic",dianVersion="msgs-1065-classic",xunVersion="msgs-2153-classic";
const printed=(versionKey:string,id:string,title:string)=>({versionKey,id,title,key:versionKey+"/"+id});
export const tiandu=printed(guoVersion,"sk-3570","天妒");
export const yiji=printed(guoVersion,"sk-3572","遗计");
export const qiangxi=printed(dianVersion,"sk-4656","强袭");
export const quhu=printed(xunVersion,"sk-4658","驱虎");
export const jieming=printed(xunVersion,"sk-4660","节命");
export const h4Skills=[tiandu,yiji,qiangxi,quhu,jieming] as const;
export const h4Heroes=[
  {versionKey:guoVersion,name:"界郭嘉",hp:3,faction:"魏",gender:"男",revision:34830,skills:[tiandu,yiji],ranked:true},
  {versionKey:dianVersion,name:"界典韦",hp:4,faction:"魏",gender:"男",revision:35226,skills:[qiangxi],ranked:true},
  {versionKey:xunVersion,name:"界荀彧",hp:3,faction:"魏",gender:"男",revision:34070,skills:[quhu,jieming],ranked:true},
] as const;

export type H4Skill=typeof h4Skills[number];
export type Window={
  versionKey:string;skills:readonly string[];mode:string;revealed:boolean;alive:boolean;
  owner:number;actor:number;revision:number;phase:string;
};
export function owns(w:Window,skill:H4Skill) {
  return w.versionKey===skill.versionKey && w.skills.includes(skill.key) && w.revealed && w.alive &&
    (w.mode==="identity" || w.mode==="ranked" && (w.versionKey===guoVersion || w.versionKey===dianVersion || w.versionKey===xunVersion));
}
export function canAct(w:Window,skill:H4Skill) {
  return owns(w,skill) && w.actor===w.owner && w.phase==="play";
}
export function tianduChoice(w:Window,judgeOwner:number,card:number|null,resolving:readonly number[]) {
  return owns(w,tiandu) && judgeOwner===w.owner && card!==null && resolving.includes(card) ? card : null;
}
export function damageWindows(w:Window,skill:typeof yiji|typeof jieming,receiver:number,amount:number) {
  return owns(w,skill) && receiver===w.owner && Number.isSafeInteger(amount) && amount>0 && amount<=255 ? amount : 0;
}
type Recipient={seat:number;alive:boolean};
type Gift={card:number;target:number;actor:number;revision:number};
export function yijiGifts(w:Window,hand:readonly number[],recipients:readonly Recipient[],given:number):Gift[] {
  if(!owns(w,yiji) || !Number.isSafeInteger(given) || given<0 || given>=2)return [];
  return [...new Set(hand)].flatMap(card=>recipients.filter(t=>t.alive && t.seat!==w.owner).map(t=>
    ({card,target:t.seat,actor:w.owner,revision:w.revision})));
}
export function validateGift(w:Window,hand:readonly number[],recipients:readonly Recipient[],given:number,a:Gift) {
  return yijiGifts(w,hand,recipients,given).some(b=>a.card===b.card && a.target===b.target &&
    a.actor===b.actor && a.revision===b.revision);
}

type AssaultCost={card:number|null;inRangeAfterCost:readonly number[]};
type Assault={actor:number;target:number;card:number|null;revision:number};
export function assaultChoices(w:Window,targets:readonly Recipient[],costs:readonly AssaultCost[],used:readonly number[]):Assault[] {
  if(!canAct(w,qiangxi))return [];
  return costs.flatMap(c=>targets.filter(t=>t.alive && t.seat!==w.owner && !used.includes(t.seat) &&
    c.inRangeAfterCost.includes(t.seat)).map(t=>({actor:w.owner,target:t.seat,card:c.card,revision:w.revision})));
}
export function validateAssault(w:Window,targets:readonly Recipient[],costs:readonly AssaultCost[],used:readonly number[],a:Assault) {
  return assaultChoices(w,targets,costs,used).some(b=>a.actor===b.actor && a.target===b.target &&
    a.card===b.card && a.revision===b.revision);
}

type DuelTarget=Recipient & {hp:number;handCount:number;canCompare:boolean};
export function tigerTargets(w:Window,hp:number,handCount:number,used:boolean,targets:readonly DuelTarget[]) {
  return canAct(w,quhu) && !used && handCount>0 ?
    targets.filter(t=>t.alive && t.seat!==w.owner && t.hp>hp && t.handCount>0 && t.canCompare).map(t=>t.seat) : [];
}
export function comparison(left:number,right:number) {
  if(!Number.isSafeInteger(left) || !Number.isSafeInteger(right) || left<1 || right<1 || left>13 || right>13)
    throw Error("Invalid comparison rank");
  return left>right ? "win" : "not-win";
}
export function tigerVictims(compared:number,targets:readonly (Recipient & {inRange:boolean})[]) {
  return targets.filter(t=>t.alive && t.inRange && t.seat!==compared).map(t=>t.seat);
}
export function jiemingTargets(w:Window,targets:readonly Recipient[]) {
  return owns(w,jieming) ? targets.filter(t=>t.alive).map(t=>t.seat) : [];
}
// Must sample AFTER the chosen recipient's draw and any resulting new
// windows settle; use maxHp, not current hp and not pre-draw hand count.
export function jiemingBonus(w:Window,handCount:number,maxHp:number) {
  return owns(w,jieming) && Number.isSafeInteger(handCount) && handCount>=0 &&
    Number.isSafeInteger(maxHp) && maxHp>0 && handCount<maxHp ? 1 : 0;
}
