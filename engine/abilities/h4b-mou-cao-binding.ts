export const mouCao={versionKey:"msgs-4647-classic",name:"谋曹操",hp:4,faction:"魏",gender:"男",revision:37645} as const;
const printed=(id:string,title:string)=>({versionKey:mouCao.versionKey,id,key:mouCao.versionKey+"/"+id,title});
export const mouJian=printed("sk-4644","奸雄"),mouQing=printed("sk-4645","清正"),mouHu=printed("sk-4646","护驾");
export const mouCaoSkills=[mouJian,mouQing,mouHu];
export const suits=["♠","♥","♣","♦"] as const;
export const suitMask=(n:number)=>suits.filter((_,i)=>n&(1<<i));
export type MouDamage={target:number;source:number|null;amount:number;turn:number;index:number};
export type MouTicket={id:number;amount:number;source:number|null;index:number;cards:readonly number[]};
export type MouConsume={id:number;reason:"accept"|"decline"|"empty"|"dead"|"suppressed"};
