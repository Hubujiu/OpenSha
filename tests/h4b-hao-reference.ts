// Normal public body footer 31304 and skill 20846 match the frozen sources; official mobile rule corroborates. Producer source recheck, not independent approval.
export const haoHero={versionKey:"msgs-2611-classic",name:"郝昭",hp:4,faction:"魏",gender:"男",revision:31304,sourceVerified:true} as const;
export const haoSkill={versionKey:haoHero.versionKey,id:"sk-2649",key:"msgs-2611-classic/sk-2649",title:"镇骨"} as const;
export type HaoOrder={target:number;turn:number;ownDone:boolean};
export type HaoReceipt={target:number;orderTurn:number;turn:number;closing:number;start:number;stop:number;delta:number;expired:boolean};
export function haoDelta(owner:number,target:number){
  return target>owner?owner-target:Math.max(0,Math.min(5,owner)-target);
}
