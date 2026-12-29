import {importActions} from "./compiled/identity-imports.ts";
import type {ActionSource} from "../engine/skill-dsl/actions.ts";

const none={from:"hand",min:0,max:0,pay:"none"} as const;
const noTargets={count:0,other:false,injured:false,gender:"any",pair:"any",freeTreasure:false} as const;
const one={...noTargets,count:1,other:true} as const;
const defaultAI={score:18,need:"always",preference:0} as const;

export const skillActions=[
  {id:200001,versionKey:"msgs-1536-classic",key:"苦肉",timing:"play",order:"early",once:false,
    minHand:0,cards:none,targets:noTargets,body:[["loseHp","owner",1],["draw","owner",2]],
    ai:{score:8,need:"surplusHp",preference:0}},
  {id:200002,versionKey:"msgs-2122-classic",key:"制衡",timing:"play",order:"normal",once:true,
    minHand:0,cards:{from:"owned",min:1,max:"all",pay:"discard"},targets:noTargets,
    body:[["draw","owner",{count:"paidCards"}]],ai:defaultAI},
  {id:200003,versionKey:"msgs-141-classic",key:"仁德",timing:"play",order:"normal",once:false,
    minHand:0,cards:{from:"hand",min:1,max:"all",pay:"give"},targets:one,
    body:[["progress",["仁德·一","仁德·二"],[["heal","owner",1]]]],ai:{...defaultAI,score:-1}},
  {id:200004,versionKey:"msgs-1416-classic",key:"反间",timing:"play",order:"normal",once:true,
    minHand:1,cards:none,targets:one,ai:{...defaultAI,need:"hostile",preference:1},
    body:[["chooseSuit","target","猜花色"],["sampleHand","owner"],["moveCard","owner","target"],
      ["revealCard","target"],["differentSuit","target",[["damage","owner","target",1,"normal"]]]]},
  {id:200005,versionKey:"msgs-2136-classic",key:"青囊",timing:"play",order:"normal",once:true,
    minHand:0,cards:{from:"hand",min:1,max:1,pay:"discard"},targets:{...one,other:false,injured:true},
    body:[["heal","target",1]],ai:{...defaultAI,need:"ally",preference:-1}},
  {id:200006,versionKey:"msgs-1602-classic",key:"结姻",timing:"play",order:"normal",once:true,
    minHand:0,cards:{from:"hand",min:2,max:2,pay:"discard"},targets:{...one,gender:"男",injured:true},
    body:[["heal","owner",1],["heal","target",1]],ai:{...defaultAI,need:"ally",preference:-1}},
  {id:200007,versionKey:"msgs-2086-classic",key:"离间",timing:"play",order:"normal",once:true,
    minHand:0,cards:{from:"owned",min:1,max:1,pay:"discard"},targets:{...one,count:2,gender:"男",pair:"duel"},
    body:[["duel","target","second"]],ai:defaultAI},
  {id:200008,versionKey:"equipment",key:"木牛流马",timing:"play",order:"equipment",once:true,
    minHand:0,cards:{from:"hand",min:1,max:1,pay:"store"},targets:{...one,other:false,freeTreasure:true},
    body:[],ai:{...defaultAI,need:"storage"}},
  ...importActions,
] as const satisfies readonly ActionSource[];
