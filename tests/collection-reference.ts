// Independent expectations for the two shipped classic identity versions.
export const chunHero={versionKey:"msgs-2475-classic",name:"曹纯",hp:4,faction:"魏",gender:"男",revision:38255} as const;
export const chunSkill={versionKey:chunHero.versionKey,id:"sk-2476",key:"msgs-2475-classic/sk-2476",title:"缮甲"} as const;
export const chunRange=chunSkill.key+"/range";
export const zhenHero={versionKey:"msgs-12405-classic",name:"谋甄姬",hp:3,faction:"魏",gender:"女",revision:35521} as const;
export const luoSkill={versionKey:zhenHero.versionKey,id:"sk-12406",key:"msgs-12405-classic/sk-12406",title:"洛神"} as const;
export const qingguoSkill={versionKey:zhenHero.versionKey,id:"sk-12407",key:"msgs-12405-classic/sk-12407",title:"倾国"} as const;
