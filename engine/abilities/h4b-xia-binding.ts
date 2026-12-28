export const xiaHero={versionKey:"msgs-14396-classic",name:"谋夏侯渊",hp:4,faction:"魏",gender:"男",revision:40986} as const;
export const shensu={versionKey:xiaHero.versionKey,id:"sk-14402",key:"msgs-14396-classic/sk-14402",title:"神速"} as const;
export const zhengzi={versionKey:xiaHero.versionKey,id:"sk-14401",key:"msgs-14396-classic/sk-14401",title:"整辎"} as const;
export const xiaOptions=(mask:number)=>[1,2,3].filter(i=>mask&(1<<(i-1)));
export const xiaOverlap=(mask:number)=>[3,6,7].includes(mask);
export const xiaSkip=(mask:number)=>[...new Set(xiaOptions(mask).flatMap(i=>i===1?[1,2]:i===2?[2,3]:[3,4]))];
export const xiaFaces=["杀","火杀","雷杀"] as const;
export type XiaState={mask:number;next:number;previous:number|null};
export type XiaHit={source:number|null;target:number;amount:number;turn:number;index:number};
