// Only the classic identity sections of 1108@39023.
export const key1108="msgs-1108-classic";
export const rongSkills=[
  {name:"巨象",skillId:"sk-1113",revision:20612},
  {name:"烈刃",skillId:"sk-1112",revision:38993}
] as const;
export const rong={name:"祝融",versionKey:key1108,revision:39023,faction:"蜀",gender:"女",hp:4,
  skills:rongSkills.map(s=>key1108+"/"+s.skillId)} as const;
export function isRong(h:unknown){
  const v=h as Partial<typeof rong>&{portable?:unknown};
  return v?.versionKey===key1108 && v.revision===39023 && v.name==="祝融" && v.gender==="女" &&
    v.faction==="蜀" && v.hp===4 && !v.portable && v.skills?.length===2 &&
    rongSkills.every((s,i)=>v.skills![i]===key1108+"/"+s.skillId);
}
export function rongCue(branchId:"immune"|"claim"|"win"|"tie"|"lose"|"hand"|"gear"){
  const skill=rongSkills[branchId==="immune" || branchId==="claim"?0:1];
  return {name:skill.name,origin:{versionKey:key1108,skillId:skill.skillId,sourceId:"printed",branchId}};
}
export function canCompare(version:string,source:number,target:number,slash:boolean,spread:boolean){
  return version===key1108 && source!==target && slash && !spread;
}
export function rankBranch(left:number,right:number){
  return left>right?"win":left===right?"tie":"lose";
}
