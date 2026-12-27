export const sima="msgs-2211-classic",ma="msgs-2457-classic",xia="msgs-13676-classic";
const skill=(versionKey:string,id:string,title:string)=>({versionKey,id,title,key:versionKey+"/"+id});
export const jinglue=skill(sima,"sk-2245","景略"),baiyi=skill(sima,"sk-2246","败移"),shanli=skill(sima,"sk-2247","擅立");
export const jingxie=skill(ma,"sk-2458","精械"),qiaosi=skill(ma,"sk-2459","巧思");
export const ganglie=skill(xia,"sk-13702","刚烈"),qingjian=skill(xia,"sk-13704","清俭");
export const batch3=[
 {versionKey:sima,name:"司马师",hp:4,revision:41555,skills:[jinglue,baiyi,shanli]},
 {versionKey:ma,name:"马钧",hp:3,revision:38463,skills:[jingxie,qiaosi]},
 {versionKey:xia,name:"谋夏侯惇",hp:4,revision:39231,skills:[ganglie,qingjian]},
] as const;
export type Skill=typeof jinglue;
export type Window={versionKey:string;skills:readonly string[];mode:string;seat:number;actor:number;phase:string;life:"alive"|"dying"|"dead";visible:boolean;revision:number};
export type Person={seat:number;life:"alive"|"dying"|"dead";hp:number;maxHp:number;hand:readonly number[];equipment:readonly number[]};
const unique=<T>(xs:readonly T[])=>new Set(xs).size===xs.length;
const nat=(x:number)=>Number.isSafeInteger(x)&&x>=0;
export function owns(w:Window,s:Skill,dying=false){return w.versionKey===s.versionKey&&w.skills.includes(s.key)&&w.visible&&w.mode==="identity"&&(w.life==="alive"||dying&&w.life==="dying");}
export const ownPlay=(w:Window,s:Skill)=>owns(w,s)&&w.seat===w.actor&&w.phase==="play";
export type Mark={card:number;holder:number};
export type Strategy={mark:Mark|null;visited:readonly number[];swapped:boolean;awakened:boolean};
export const strategyStart=():Strategy=>({mark:null,visited:[],swapped:false,awakened:false});
export function markTargets(w:Window,s:Strategy,people:readonly Person[],used:boolean){
 return ownPlay(w,jinglue)&&!used&&!s.mark?people.filter(t=>t.life==="alive"&&t.hand.length).map(t=>t.seat):[];
}
export function markCard(w:Window,s:Strategy,people:readonly Person[],used:boolean,target:number,card:number,revision:number):Strategy|null{
 return revision===w.revision&&markTargets(w,s,people,used).includes(target)&&people.some(t=>t.seat===target&&t.hand.includes(card))?
 {...s,mark:{card,holder:target},visited:[...new Set([...s.visited,target])]}:null;
}
export function markedUse(w:Window,s:Strategy,actor:number,costs:readonly number[]){
 if(!owns(w,jinglue)||!s.mark||!costs.includes(s.mark.card))return {state:s,nullify:false};
 return {state:{...s,mark:null},nullify:s.mark.holder===actor};
}
export function markedRecovery(w:Window,s:Strategy,card:number,kind:"use"|"otherDiscard"|"turnEnd",turn:number,regionOwner:number|null){
 if(!owns(w,jinglue)||s.mark?.card!==card)return false;
 return kind==="otherDiscard"||kind==="turnEnd"&&s.mark.holder===turn&&s.mark.holder===regionOwner;
}
export function swapCandidates(w:Window,s:Strategy,p:Person,people:readonly Person[]){
 if(!ownPlay(w,baiyi)||s.swapped||p.hp>=p.maxHp||p.seat!==w.seat)return [];
 const others=people.filter(t=>t.seat!==w.seat&&t.life==="alive").map(t=>t.seat);
 return others.flatMap((a,i)=>others.slice(i+1).map(b=>[a,b] as const));
}
export function swapSeats(w:Window,s:Strategy,p:Person,people:readonly Person[],order:readonly number[],first:number,second:number,revision:number){
 if(revision!==w.revision||!unique(order)||order.length!==people.length||!people.every(t=>order.includes(t.seat))||
   !swapCandidates(w,s,p,people).some(([a,b])=>a===first&&b===second||a===second&&b===first))return null;
 return {state:{...s,swapped:true},order:order.map(seat=>seat===first?second:seat===second?first:seat)};
}
export function awakeningReady(w:Window,s:Strategy){
 return owns(w,shanli)&&w.actor===w.seat&&w.phase==="prepare"&&!s.awakened&&s.swapped&&new Set(s.visited).size>=2;
}
export function chooseLord(w:Window,s:Strategy,people:readonly Person[],target:number,candidates:readonly string[],choice:string,revision:number){
 return revision===w.revision&&awakeningReady(w,s)&&people.some(p=>p.seat===target&&p.life==="alive")&&
 candidates.length===3&&unique(candidates)&&candidates.every(k=>k.length>0)&&candidates.includes(choice)?
 {state:{...s,awakened:true},target,skill:choice,loseMaxHp:1}:null;
}
export const upgrades={
  "诸葛连弩":"元戎精械弩","八卦阵":"先天八卦阵","仁王盾":"仁王金刚盾","白银狮子":"照月狮子盔","藤甲":"桐油百韧甲",
} as const;
type Base=keyof typeof upgrades;
type Upgraded=typeof upgrades[Base];
export type CardFace={id:number;name:string;suit:"♠"|"♥"|"♣"|"♦";rank:number;family:string;slot?:string};
export type Upgrade={card:number;name:Upgraded};
export function upgradeCandidates(w:Window,p:Person,cards:readonly CardFace[],done:readonly Upgrade[]){
 if(!ownPlay(w,jingxie)||p.seat!==w.seat)return [];
 const ids=[...p.hand,...p.equipment];
 return cards.filter(c=>ids.includes(c.id)&&c.family==="装备"&&Object.prototype.hasOwnProperty.call(upgrades,c.name)&&!done.some(u=>u.card===c.id)).map(c=>c.id);
}
export function upgradeCard(w:Window,p:Person,cards:readonly CardFace[],done:readonly Upgrade[],id:number,revision:number){
 if(revision!==w.revision||!upgradeCandidates(w,p,cards,done).includes(id))return null;
 const c=cards.find(c=>c.id===id)!;return [...done,{card:id,name:upgrades[c.name as Base]}];
}
export function upgradedFace(c:CardFace,done:readonly Upgrade[]):CardFace{
 const u=done.find(u=>u.card===c.id);return u?{...c,name:u.name}:c;
}
export function enhancedReach(name:string){return name==="元戎精械弩"?{range:3,unlimited:true}:null;}
export function upgradedDodge(name:string,suit:CardFace["suit"]){return name==="先天八卦阵"&&suit!=="♠";}
export function upgradedSlashImmune(name:string,suit:CardFace["suit"]){return name==="仁王金刚盾"&&(suit==="♠"||suit==="♣"||suit==="♥");}
export function upgradedDamage(name:string,amount:number,nature:string){
 return name==="照月狮子盔"?Math.min(amount,1):name==="桐油百韧甲"&&nature==="fire"?amount+1:amount;
}
export const upgradedNormalImmune=(name:string,card:string,nature:string)=>name==="桐油百韧甲"&&
 (card==="南蛮入侵"||card==="万箭齐发"||card==="杀"&&nature==="normal");
export const upgradedChainImmune=(name:string,linking:boolean)=>name==="桐油百韧甲"&&linking;
export const upgradedLost=(name:string,from:"hand"|"equipment"|"other")=>name==="照月狮子盔"&&from==="equipment"?{heal:1,draw:2}:null;
export function recastArmor(w:Window,p:Person,cards:readonly CardFace[]){
 return owns(w,jingxie,true)&&w.life==="dying"&&p.hp<1&&p.seat===w.seat?
 cards.filter(c=>[...p.hand,...p.equipment].includes(c.id)&&c.family==="装备"&&c.slot==="armor").map(c=>c.id):[];
}
export type Puppet="王"|"商"|"工"|"农"|"士"|"将";
const puppets:readonly Puppet[]=["王","商","工","农","士","将"];
type Category="trick"|"equipment"|"attackOrWine"|"dodgeOrPeach";
export type PuppetReceipt={active:readonly Puppet[];complete:boolean;revision:number};
export function puppetPlan(w:Window,used:boolean,receipt:PuppetReceipt):Category[]|null{
 if(!ownPlay(w,qiaosi)||used||!receipt.complete||receipt.revision!==w.revision||
 receipt.active.length>3||!unique(receipt.active)||!receipt.active.every(p=>puppets.includes(p)))return null;
 const a=receipt.active,plan:Category[]=[];
 if(a.includes("王"))plan.push("trick","trick");
 if(a.includes("士"))plan.push(a.includes("王")?"dodgeOrPeach":"trick");
 if(a.includes("将"))plan.push("equipment","equipment");
 if(a.includes("商"))plan.push(a.includes("将")?"attackOrWine":"equipment");
 if(a.includes("工"))plan.push("attackOrWine");
 if(a.includes("农"))plan.push("dodgeOrPeach");
 return plan;
}
export function puppetCategory(c:CardFace,category:Category){
 switch(category){case "trick":return c.family==="锦囊"||c.family==="延时";case "equipment":return c.family==="装备";
 case "attackOrWine":return ["杀","火杀","雷杀","酒"].includes(c.name);case "dodgeOrPeach":return ["闪","桃"].includes(c.name);}
}
export function puppetAwards(plan:readonly Category[],available:readonly CardFace[],pick:(n:number)=>number):number[]{
 const chosen:number[]=[];
 for(const category of plan){
  const options=available.filter(c=>!chosen.includes(c.id)&&puppetCategory(c,category));if(!options.length)continue;
  const i=pick(options.length);if(!nat(i)||i>=options.length)throw Error("Invalid puppet award index");
  chosen.push(options[i].id);
 }return chosen;
}
export function puppetPayment(w:Window,p:Person,awards:readonly number[],cards:readonly number[],target:Person|null,revision:number){
 return ownPlay(w,qiaosi)&&revision===w.revision&&p.seat===w.seat&&cards.length===awards.length&&unique(cards)&&
   cards.every(c=>p.hand.includes(c)||p.equipment.includes(c))&&(!target||target.life==="alive"&&target.seat!==p.seat);
}
export function retaliation(w:Window,source:Person|null,actual:number,owner:Person){
 if(!owns(w,ganglie)||!nat(actual)||actual===0||owner.seat!==w.seat)return [];
 return [...(owner.hand.length+owner.equipment.length+(source?.life==="alive"?source.hand.length+source.equipment.length:0)?["discard" as const]:[]),
 ...(source?.life==="alive"?["damage" as const]:[])];
}
export function followRetaliation(first:"discard"|"damage",black:boolean,source:Person|null,owner:Person){
 return first==="discard"?(black&&source?.life==="alive"?"damage":null):
 source?.life==="alive"&&source.hand.length===owner.hand.length?"discard":null;
}
export type DiscardBatch={actor:number;cards:readonly number[];reason:"discard"|"use"|"recast"|"death";round:number};
export type Frugal={round:number;actors:readonly number[]};
export function qingjianOffer(w:Window,batch:DiscardBatch,state:Frugal,discard:readonly number[],target:Person){
 return owns(w,qingjian)&&batch.reason==="discard"&&batch.cards.length===1&&batch.actor===target.seat&&target.life==="alive"&&
 (state.round!==batch.round||!state.actors.includes(target.seat))&&discard.includes(batch.cards[0]);
}
export function qingjianCommit(w:Window,batch:DiscardBatch,state:Frugal,discard:readonly number[],target:Person,revision:number){
 return revision===w.revision&&qingjianOffer(w,batch,state,discard,target)?
 {round:batch.round,actors:[...(state.round===batch.round?state.actors:[]),target.seat]}:null;
}
