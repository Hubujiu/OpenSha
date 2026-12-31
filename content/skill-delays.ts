import type {DelayProgram} from "../engine/skill-dsl/delays.ts";

export const skillDelays=[
  {id:2400001,versionKey:"msgs-2731-classic",key:"msgs-2731-classic/sk-2746",title:"慎断",
    delayRule:"reuse",at:"discarded",
    watch:["hand","basic","black","afterRequiredDiscards"],
    choose:["other","noDuplicate","ignoreDistance"],
    play:["sameCard","兵粮寸断","base"]},
  {id:2400002,versionKey:"msgs-2731-classic",key:"msgs-2731-classic/sk-2747",title:"勇略",
    delayRule:"clear",at:"beforeJudgment",
    choose:["other","inReach","oneDelay","弃置判定区一张牌"],
    play:["virtual","杀","slash"],after:["noDamage","drawOwner",1,"miss"]},
] as const satisfies readonly DelayProgram[];
