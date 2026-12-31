import type {ProgressProgram} from "../engine/skill-dsl/progress.ts";

export const skillProgress=[
  {id:1400001,key:"msgs-3004-classic/sk-3641",versionKey:"msgs-3004-classic",title:"良助",
    watch:"healed",when:["actual","turnSeat","play"],menu:[["healed",2,"令回复者摸两张牌",3],["self",1,"自己摸一张牌",2]],
    remember:["healed","drew","unique"]},
  {id:1400002,key:"msgs-3004-classic/sk-3642",versionKey:"msgs-3004-classic",title:"返乡",
    watch:"prepare",require:["anyWounded","living","msgs-3004-classic/sk-3641"],grow:["raiseCap",1,"heal",1],
    revoke:"msgs-3004-classic/sk-3641",grant:{key:"msgs-3004-classic/sk-3007",title:"枭姬",
      watch:"equipmentExit",select:["draw",2,"摸两张牌",3],origin:"derived"}},
  {id:1400003,key:"msgs-2468-classic/sk-2469",versionKey:"msgs-2468-classic",title:"翊赞",
    watch:"conversion",form:["basic","play","reply"],cost:["owned",2,"contains","basic","reverse"],
    wire:{choice:2469,play:8,reply:9},receipt:["first","maskRest"],count:"committed"},
  {id:1400004,key:"msgs-2468-classic/sk-2470",versionKey:"msgs-2468-classic",title:"龙渊",
    watch:"prepare",require:["atLeast",3,"msgs-2468-classic/sk-2469"],override:["materialCount",1]},
] as const satisfies readonly ProgressProgram[];
