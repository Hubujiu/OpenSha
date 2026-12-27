export const huHero={versionKey:"msgs-13511-classic",name:"胡班",hp:4,faction:"魏",gender:"男",revision:30878} as const;
export const huSkill={versionKey:huHero.versionKey,id:"sk-13552",key:"msgs-13511-classic/sk-13552",title:"义烈"} as const;
export const huHostId="identity-huban-preflight-5";
export const huRow={name:huHero.versionKey,hp:4,faction:"魏",gender:"男",skills:[huSkill.key]} as const;
