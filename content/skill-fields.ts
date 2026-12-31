import type {FieldProgram} from "../engine/skill-dsl/fields.ts";

// A collection rule and a threshold rule share the same attached-card zone.
// A granted action belongs to the threshold that granted it.
export const skillFields=[
  {id:1000001,versionKey:"msgs-1642-classic",key:"msgs-1642-classic/sk-1664",title:"司敌",
    form:"collect",listen:["evade","ownerOrTurn","dodge/1642/"],deposit:["deck","private","扣置牌堆顶一张牌"],
    cue:"store",handBonus:false,release:["otherPlay","one","移去一张牌","reduce",["subtractAttack","sidi/1642",1]]},
  {id:1000002,versionKey:"msgs-3990-classic",key:"msgs-3990-classic/sk-3991",title:"推锋",
    form:"collect",listen:["afterDamage","upToPoints"],deposit:["owned","public","置牌"],
    cue:"store",handBonus:false,release:["prepare","all","release",["drawPer",2],["extraAttackPer","feng/3990",1]]},
  {id:1000003,versionKey:"msgs-263-classic",key:"msgs-263-classic/sk-264",title:"权计",
    form:"collect",listen:["damagePoint","draw",1],deposit:["hand","private","摸一张并置权"],
    cue:"store",handBonus:true,release:null},
  {id:1000004,versionKey:"msgs-263-classic",key:"msgs-263-classic/sk-265",title:"自立",
    form:"threshold",timing:"after",require:["prepare",3,0],reward:["choose",["draw",2,"摸两张","draw"],["heal",1,"回复一点体力","heal"]],
    cost:["loseMaxHp",1],grant:{key:"msgs-263-classic/sk-273",title:"排异",limit:"phase",prompt:"移去一张权",
      pay:["attached","direct"],seats:"alive",effect:["draw",2,"supply",["ifMoreHand","damage",1,"strike"]]}},
  {id:1000005,versionKey:"msgs-3120-classic",key:"msgs-3120-classic/sk-3121",title:"征荣",
    form:"collect",listen:["playUse","targetsOther",2],deposit:["randomOther","public","选择角色"],
    cue:"base",handBonus:false,release:null},
  {id:1000006,versionKey:"msgs-3120-classic",key:"msgs-3120-classic/sk-3122",title:"鸿举",
    form:"threshold",timing:"before",require:["prepare",3,1],reward:["drawPer",1,"base",["swapEqual","等量替换"]],
    cost:["loseMaxHp",1],grant:{key:"msgs-3120-classic/sk-3123",title:"清侧",limit:"free",prompt:"",
      pay:["attached","table"],seats:"board",effect:["discardBoard","base"]}},
] as const satisfies readonly FieldProgram[];
