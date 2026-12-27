// Target revision 31304 is only a source candidate until independently verified.
export const haoHero={versionKey:"msgs-2611-classic",name:"郝昭",hp:4,faction:"魏",gender:"男",revision:31304,sourceVerified:false} as const;
export const haoSkill={versionKey:haoHero.versionKey,id:"sk-2649",key:"msgs-2611-classic/sk-2649",title:"镇骨"} as const;
export type HaoOrder={target:number;turn:number;ownDone:boolean};
export type HaoReceipt={target:number;orderTurn:number;turn:number;closing:number;start:number;stop:number;delta:number;expired:boolean};
export function haoDelta(owner:number,target:number){
  return target>owner?owner-target:Math.max(0,Math.min(5,owner)-target);
}
