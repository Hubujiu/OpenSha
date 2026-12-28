// Only the classic identity sections of 1097@41784.
export const key1097="msgs-1097-classic";
export const wolongSkills=[
  {name:"八阵",skillId:"sk-1098",revision:34529},
  {name:"火计",skillId:"sk-1101",revision:20678},
  {name:"看破",skillId:"sk-1102",revision:20679}
] as const;
export const wolong={name:"卧龙诸葛",versionKey:key1097,revision:41784,faction:"蜀",gender:"男",hp:3,
  skills:wolongSkills.map(s=>key1097+"/"+s.skillId)} as const;
export function isWolong(h:unknown){
  const v=h as Partial<typeof wolong>&{portable?:unknown};
  return v?.versionKey===key1097 && v.revision===41784 && v.name==="卧龙诸葛" && v.gender==="男" &&
    v.faction==="蜀" && v.hp===3 && !v.portable && v.skills?.length===3 &&
    wolongSkills.every((s,i)=>v.skills![i]===key1097+"/"+s.skillId);
}
export function wolongCue(branchId:"red"|"black"|"fire"|"counter"){
  const skill=wolongSkills[branchId==="fire"?1:branchId==="counter"?2:0];
  return {name:skill.name,origin:{versionKey:key1097,skillId:skill.skillId,sourceId:"printed",branchId}};
}
export function virtualArmor(version:string|undefined,armor:number|undefined,bypass:boolean){
  return version===key1097 && armor==null && !bypass;
}
export function convert1097(version:string,held:boolean,red:boolean,window:string){
  if(version!==key1097 || !held)return;
  if(window==="play" && red)return "火攻";
  if(window==="counter" && !red)return "无懈可击";
}
