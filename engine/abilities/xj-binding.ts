export const hero={versionKey:"msgs-2584-classic",name:"许靖",gender:"男" as const,hp:3,revision:36611,faction:"蜀" as const,skills:["msgs-2584-classic/sk-2689","msgs-2584-classic/sk-2690"]};
export const boming={versionKey:hero.versionKey,id:"sk-2689",key:hero.skills[0],title:"博名"};
export const ejian={versionKey:hero.versionKey,id:"sk-2690",key:hero.skills[1],title:"恶荐"};
export const xjHero={...hero,skills:[boming,ejian]};
