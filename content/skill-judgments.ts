import type {JudgmentProgram} from "../engine/skill-dsl/judgments.ts";

export const skillJudgments=[
  {id:2300001,versionKey:"msgs-3338-classic",key:"msgs-3338-classic/sk-3339",title:"定品",
    judgmentRule:"paid",at:"play",observe:["turn","usedOrDiscarded","delayAsTrick"],
    price:["oneHand","unusedFamily","弃置一张手牌"],
    choose:["wounded","includingSelf","令一名伤者判定"],
    judge:["target","afterReplacements","effective","judge"],
    reward:["black","drawTarget","lostHP","excludeTurn","black"],
    fallback:["turnOverOwner","red"]},
  {id:2300002,versionKey:"msgs-3338-classic",key:"msgs-3338-classic/sk-3340",title:"法恩",
    judgmentRule:"orientation",at:"afterStatus",
    listen:[["flip","either","flip"],["link","on","link"]],
    grant:["optional","eventSeat","draw",1,"令该角色摸牌"]},
] as const satisfies readonly JudgmentProgram[];
