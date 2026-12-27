export const wang="msgs-17025-classic",kuai="msgs-3101-classic",guan="msgs-3120-classic";
const skill=(versionKey:string,id:string,title:string)=>({versionKey,id,title,key:versionKey+"/"+id});
export const qizhi=skill(wang,"sk-17041","奇制"),jinqu=skill(wang,"sk-17040","进趋");
export const jianxiang=skill(kuai,"sk-3102","荐降"),shenshi=skill(kuai,"sk-3103","审时");
export const zhengrong=skill(guan,"sk-3121","征荣"),hongju=skill(guan,"sk-3122","鸿举"),qingce=skill(guan,"sk-3123","清侧");
export const batch2=[
  {versionKey:wang,name:"界王基",hp:3,revision:40396,skills:[qizhi,jinqu]},
  {versionKey:kuai,name:"蒯越蒯良",hp:3,revision:35827,skills:[jianxiang,shenshi]},
  {versionKey:guan,name:"毌丘俭",hp:4,revision:26745,skills:[zhengrong,hongju]},
] as const;
type Skill=typeof qizhi;
export type Window={versionKey:string;skills:readonly string[];mode:string;owner:number;actor:number;phase:string;alive:boolean;revealed:boolean;revision:number};
export type Seat={seat:number;alive:boolean;hand:readonly number[];equipment:readonly number[];delays?:readonly number[]};
export const owns=(w:Window,s:Skill)=>w.versionKey===s.versionKey&&w.skills.includes(s.key)&&w.alive&&w.revealed&&w.mode==="identity";
export const ownPlay=(w:Window,s:Skill)=>owns(w,s)&&w.owner===w.actor&&w.phase==="play";
const legal=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unique=(ids:readonly number[])=>ids.length===new Set(ids).size;
export type Charge={point:number;peak:number;uses:number;funded:readonly number[]};
export const chargeStart=(point=1):Charge=>{if(!legal(point)||point>2)throw Error("Invalid charge");return {point,peak:point,uses:0,funded:[]};};
function validCharge(c:Charge){return legal(c.point)&&c.point<=2&&legal(c.peak)&&c.peak>=c.point&&c.peak<=2&&legal(c.uses)&&unique(c.funded)}
export function qizhiTargets(w:Window,c:Charge,people:readonly Seat[]){
  return ownPlay(w,qizhi)&&validCharge(c)&&c.point>0?people.filter(p=>p.alive&&!c.funded.includes(p.seat)).map(p=>p.seat):[];
}
export function fund(w:Window,c:Charge,people:readonly Seat[],target:number,revision:number):Charge|null{
  return revision===w.revision&&qizhiTargets(w,c,people).includes(target)?{...c,point:c.point-1,funded:[...c.funded,target]}:null;
}
export type Family="basic"|"ordinary-trick"|"delayed-trick"|"equipment"|"other";
const qualifying=(f:Family)=>f==="basic"||f==="ordinary-trick";
export function qizhiInspection(w:Window,c:Charge,f:Family,people:readonly Seat[],targets:readonly number[]){
  return ownPlay(w,qizhi)&&validCharge(c)&&qualifying(f)&&targets.length?c.funded.filter(s=>people.some(p=>p.seat===s&&p.alive&&p.hand.length)):[];
}
export function jinquUse(w:Window,c:Charge,f:Family){
  if(!owns(w,jinqu)||w.actor!==w.owner||!validCharge(c)||!qualifying(f))return {state:c,grant:false};
  const state={...c,uses:c.uses+1};return {state,grant:state.uses%2===0};
}
export function receiveCharge(c:Charge,max:number):Charge|null{
  if(!validCharge(c)||max!==2||c.point>=max)return null;
  return {...c,point:c.point+1,peak:Math.max(c.peak,c.point+1)};
}
export function endJinqu(w:Window,c:Charge){
  return owns(w,jinqu)&&w.actor===w.owner&&w.phase==="end"&&validCharge(c)?c.peak:0;
}
function extreme(people:readonly Seat[],largest:boolean){
  const active=people.filter(p=>p.alive),n=(largest?Math.max:Math.min)(...active.map(p=>p.hand.length));
  return active.filter(p=>p.hand.length===n).map(p=>p.seat);
}
export function recommendTargets(w:Window,source:number,target:number,people:readonly Seat[]){
  return owns(w,jianxiang)&&source!==w.owner&&target===w.owner?extreme(people,false):[];
}
export function counselTargets(w:Window,yin:boolean,spent:boolean,people:readonly Seat[]){
  return ownPlay(w,shenshi)&&!yin&&!spent?extreme(people,true).filter(s=>s!==w.owner):[];
}
export function yinSource(w:Window,yin:boolean,source:number,actual:number,people:readonly Seat[]){
  return owns(w,shenshi)&&yin&&source!==w.owner&&legal(actual)&&actual>0&&people.some(p=>p.alive&&p.seat===source);
}
export type GiftReceipt={id:number;receiver:number;turn:number;transfer:number};
export type Transfer={card:number;fromSeat:number|null;toSeat:number|null};
export function keptGift(w:Window,receipt:GiftReceipt,turn:number,receiver:Seat,transfers:readonly Transfer[],currentHand:number){
  return owns(w,shenshi)&&receipt.turn===turn&&receipt.receiver===receiver.seat&&receiver.alive&&
    [...receiver.hand,...receiver.equipment].includes(receipt.id)&&legal(receipt.transfer)&&receipt.transfer<=transfers.length&&
    !transfers.slice(receipt.transfer).some(t=>t.card===receipt.id&&t.fromSeat===receiver.seat&&t.toSeat!==receiver.seat)
    ?Math.max(0,4-currentHand):0;
}
export function tallyHonor(w:Window,count:number,targets:readonly number[]){
  if(!ownPlay(w,zhengrong)||!legal(count)||!targets.some(t=>t!==w.owner))return {count,grant:false};
  const next=count+1;return {count:next,grant:next%2===0};
}
export function honorTargets(w:Window,people:readonly Seat[]){
  return owns(w,zhengrong)?people.filter(p=>p.alive&&p.seat!==w.owner&&p.hand.length+p.equipment.length>0).map(p=>p.seat):[];
}
export function honorCard(w:Window,target:Seat,index:number){
  const ids=[...target.hand,...target.equipment];
  return owns(w,zhengrong)&&target.alive&&target.seat!==w.owner&&legal(index)&&index<ids.length&&unique(ids)?ids[index]:null;
}
export function awaken(w:Window,fields:readonly number[],dead:number,spent:boolean){
  return owns(w,hongju)&&w.phase==="prepare"&&w.actor===w.owner&&!spent&&legal(dead)&&dead>0&&fields.length>=3&&unique(fields)?fields.length:0;
}
export function exchangeHonor(fields:readonly number[],hand:readonly number[],given:readonly number[],taken:readonly number[]){
  if(given.length!==taken.length||!unique([...given,...taken])||given.some(x=>!hand.includes(x))||taken.some(x=>!fields.includes(x)))return null;
  return {hand:[...hand.filter(x=>!given.includes(x)),...taken],fields:[...fields.filter(x=>!taken.includes(x)),...given]};
}
export function clearHonor(w:Window,fields:readonly number[],spent:boolean,card:number,target:Seat,discard:number,revision:number){
  return ownPlay(w,qingce)&&spent&&revision===w.revision&&fields.includes(card)&&target.alive&&
    [...target.equipment,...target.delays??[]].includes(discard)&&card!==discard;
}
