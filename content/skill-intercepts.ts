import type {Intercept} from "../engine/skill-dsl/intercepts.ts";

// The damage cursor orders stages. Only an accepted replacement consumes
// the pending hit. Paying a bill always resumes after its own stage.
export const skillIntercepts=[
  {id:600001,versionKey:"msgs-3170-classic",key:"msgs-3170-classic/sk-3173",title:"千驹",
   scope:"identity",timing:"distance",locked:false,
   body:[["distanceCredit","lostHp"],["announce","wound","base"]]},
  {id:600002,versionKey:"msgs-1556-classic",key:"msgs-1556-classic/sk-4778",title:"马术",
   scope:"pool",timing:"distance",locked:true,
   body:[["distanceCredit",1],["announce","opening","ride"]]},
  {id:600003,versionKey:"msgs-3170-classic",key:"msgs-3170-classic/sk-3174",title:"倾袭",
   scope:"identity",timing:"enhance",when:["slash","direct","weapon"],
   prompt:["令目标选择","发动","放弃",2],
   body:["payOr","hand","weaponRange","弃置手牌","确认弃牌","伤害加一",
     [["announce","discard"],["payCards","target"],["discardSlot","owner","weapon"]],
     [["announce","boost"],["adjustHit",1]]]},
  {id:600004,versionKey:"msgs-1541-classic",key:"msgs-1541-classic/sk-1540",title:"潜袭",
   scope:"revision",timing:"replace",when:["slash","direct","useFrame","adjacent","supply"],
   prompt:["","发动潜袭","放弃",2],
   body:["judge","base","notHeart",["loseMaxHp","target",1]]},
  {id:600005,versionKey:"msgs-1556-classic",key:"msgs-1556-classic/sk-4780",title:"潜袭",
   scope:"pool",timing:"prepare",prompt:["摸一弃一","发动","放弃",0],
   body:[["draw",1],["announce","ambush"],["payCards","owned","弃置一张牌"],
     ["selectTargets","other",1,"选择距离一角色"],["banMaterials","colour","turn",["play","respond"]]]},
] as const satisfies readonly Intercept[];
