// #60 b27aeb58 · 3101@35827 only.
export const kuai="msgs-3101-classic";
const skill=(versionKey:string,id:string,title:string)=>({versionKey,id,title,key:versionKey+"/"+id});
export const jianxiang=skill(kuai,"sk-3102","荐降"),shenshi=skill(kuai,"sk-3103","审时");
export const batch2=[
  {versionKey:kuai,name:"蒯越蒯良",hp:3,revision:35827,skills:[jianxiang,shenshi]},
] as const;
type Skill=typeof jianxiang;
export type Window={versionKey:string;skills:readonly string[];mode:string;owner:number;actor:number;phase:string;alive:boolean;revealed:boolean;revision:number};
export type Seat={seat:number;alive:boolean;hand:readonly number[];equipment:readonly number[];delays?:readonly number[]};
export const owns=(w:Window,s:Skill)=>w.versionKey===s.versionKey&&w.skills.includes(s.key)&&w.alive&&w.revealed&&w.mode==="identity";
export const ownPlay=(w:Window,s:Skill)=>owns(w,s)&&w.owner===w.actor&&w.phase==="play";
const legal=(n:number)=>Number.isSafeInteger(n)&&n>=0;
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
