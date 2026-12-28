import type {DecisionProgram} from "../engine/skill-dsl/decisions.ts";

export const skillDecisions=[
  {id:1700001,versionKey:"msgs-13237-classic",key:"msgs-13237-classic/sk-13244",title:"怃戎",
    decision:"matrix",at:"play",limit:"phase",target:["other","living","选择角色"],
    select:["sealed","密选"],orders:["镇压","安抚"],answers:["反抗","归顺"],
    cells:[
      [["damage","other","owner",1,"draw",1,"strike"],
       ["obtain","handEquipmentDelay","giveBackUpTo",2,"获得一张牌","exchange"]],
      [["damage","owner","anonymous",1,"draw",1,"wound"],
       ["give","other",2,"orSkipNextDraw","tribute","skip"]]
    ]},
  {id:1700002,versionKey:"msgs-13237-classic",key:"msgs-13237-classic/sk-13241",title:"矢志",
    decision:"face",at:"beforePayment",when:["hpEquals",1],replace:["闪","杀"],
    announce:["singlePrinted","杀","火杀"],cue:"base"},
] as const satisfies readonly DecisionProgram[];
