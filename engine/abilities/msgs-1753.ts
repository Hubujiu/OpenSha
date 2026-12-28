// Only identity, classic sections of 1753@41723. Grant 1770 after 1769.
export const key1753="msgs-1753-classic";
export const shanSkills=[
  {skillId:"sk-1767",name:"享乐",revision:38720},
  {skillId:"sk-1768",name:"放权",revision:20737},
  {skillId:"sk-1769",name:"若愚",revision:26610},
  {skillId:"sk-1770",name:"激将",revision:38985}
] as const;
export const shan={name:"刘禅",versionKey:key1753,revision:41723,faction:"蜀",gender:"男",hp:3,
  skills:shanSkills.slice(0,3).map(s=>key1753+"/"+s.skillId)} as const;
export function isShan(h:unknown){
  const v=h as Partial<typeof shan>&{portable?:unknown};
  return v?.versionKey===key1753 && v.revision===41723 && v.name==="刘禅" && v.gender==="男" &&
    v.faction==="蜀" && v.hp===3 && !v.portable && v.skills?.length===3 &&
    shanSkills.slice(0,3).every((s,i)=>v.skills![i]===key1753+"/"+s.skillId);
}
const indices={pay:0,void:0,skip:1,grant:1,awaken:2,use:3,respond:3} as const;
export function shanCue(branchId:keyof typeof indices){
  const i=indices[branchId],skill=shanSkills[i];
  return {name:skill.name,origin:{versionKey:key1753,skillId:skill.skillId,
    sourceId:i===3?"sk-1769":"printed",branchId}};
}
export function shanAwakens(version:string,lord:boolean,spent:boolean,phase:string,
    hp:number,others:readonly number[]){
  return version===key1753 && lord && !spent && phase==="prepare" && hp>0 &&
    others.length>0 && others.every(n=>hp<=n);
}
export function shanPayment(kind:"pay"|"grant",owner:number,target:number,
    living:readonly number[],hand:readonly number[],card:number,basic:boolean,skipped:boolean){
  return owner!==target && living.includes(owner) && living.includes(target) &&
    hand.includes(card) && (kind==="pay"?basic:skipped);
}
