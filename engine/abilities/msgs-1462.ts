// Only the classic identity sections of 1462@41796.
export const key1462="msgs-1462-classic";
export const mengSkills=[
  {name:"祸首",skillId:"sk-1464",revision:20604},
  {name:"再起",skillId:"sk-1463",revision:20605}
] as const;
export const meng={name:"孟获",versionKey:key1462,revision:41796,faction:"蜀",gender:"男",hp:4,
  skills:mengSkills.map(s=>key1462+"/"+s.skillId)} as const;
export function isMeng(h:unknown){
  const v=h as Partial<typeof meng>&{portable?:unknown};
  return v?.versionKey===key1462 && v.revision===41796 && v.name==="孟获" && v.gender==="男" &&
    v.faction==="蜀" && v.hp===4 && !v.portable && v.skills?.length===2 &&
    mengSkills.every((s,i)=>v.skills![i]===key1462+"/"+s.skillId);
}
export function mengCue(branchId:"source"|"immune"|"heal"|"gain"|"mixed"){
  const skill=mengSkills[branchId==="source" || branchId==="immune"?0:1];
  return {name:skill.name,origin:{versionKey:key1462,skillId:skill.skillId,sourceId:"printed",branchId}};
}
export function revealCount(version:string,hp:number,cap:number,phase:string){
  return version===key1462 && phase==="draw" && hp>0 && hp<cap ? cap-hp : 0;
}
export function splitReveal(ids:readonly number[],heart:(id:number)=>boolean){
  const heal=ids.filter(heart),gain=ids.filter(id=>!heart(id));
  const branch=!heal.length?"gain":!gain.length?"heal":"mixed";
  return {heal,gain,cue:mengCue(branch)};
}
