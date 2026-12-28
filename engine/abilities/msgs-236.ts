// Printed identity rules only. The same wiki page also contains a separate
// Guozhan section. Do not infer that section's skill from this version.
export const key236="msgs-236-classic";
export const jieBei={versionKey:key236,name:"界刘备",revision:36817,hp:4,
  faction:"蜀",gender:"男",skills:[key236+"/sk-3460",key236+"/sk-3461"]} as const;
export const printed236=[
  {skillId:"sk-3460",revision:38732,name:"仁德"},
  {skillId:"sk-3461",revision:38986,name:"激将"}
] as const;
export function isBei(h:unknown){
  const v=h as Partial<typeof jieBei> & {portable?:unknown};
  return v?.versionKey===key236 && v.name===jieBei.name && v.revision===jieBei.revision &&
    v.hp===4 && v.faction==="蜀" && v.gender==="男" && !v.portable &&
    v.skills?.length===2 && v.skills[0]===jieBei.skills[0] && v.skills[1]===jieBei.skills[1];
}
export const recipient=(seat:number)=>"rule#236-to-"+seat;
export const one="rule#236-first",crossed="rule#236-second";
export const offered="rule#236-offered";
export const basics=["杀","火杀","雷杀","桃","酒"] as const;
type Input={versionKey:string;skillKey:string;actor:number;owner:number;target:number;
  at:number;revision:number;phase:string;active:boolean;living:readonly number[];
  flags:readonly string[];available:readonly number[];cards:readonly number[]};
export function gift236(x:Input){
  if(x.versionKey!==key236 || x.skillKey!==key236+"/sk-3460" || !x.active ||
    x.actor!==x.owner || x.phase!=="play" || x.at!==x.revision ||
    !x.living.includes(x.actor) || !x.living.includes(x.target) || x.target===x.actor ||
    x.flags.includes(recipient(x.target)) || !x.cards.length ||
    new Set(x.cards).size!==x.cards.length || x.cards.some(id=>!x.available.includes(id)))return;
  const prior=x.flags.includes(crossed)?2:x.flags.includes(one)?1:0;
  const unlock=prior<2 && prior+x.cards.length>=2;
  const flags=[recipient(x.target)];
  if(!prior)flags.push(one);
  if(unlock)flags.push(crossed);
  return {unlock,flags};
}
export function event236(branchId:"give"|"slash"|"peach"|"wine"|"use"|"respond"){
  const skillId=branchId==="use" || branchId==="respond"?"sk-3461":"sk-3460";
  return {versionKey:key236,skillId,sourceId:"printed",branchId};
}
