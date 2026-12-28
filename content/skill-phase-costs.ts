import type {PhaseProgram} from "../engine/skill-dsl/phase-costs.ts";

export const skillPhaseCosts=[
  {id:2000001,versionKey:"msgs-14396-classic",key:"msgs-14396-classic/sk-14402",title:"神速",
    phaseCost:"exchange",at:"prepare",choose:["optional","subset","ordered","选择跳过的阶段"],
    prices:[
      {skip:["judge","draw"],reply:"allow",label:"判定+摸牌",cue:"judge-draw"},
      {skip:["draw","play"],reply:"block",label:"摸牌+出牌",cue:"draw-play"},
      {skip:["play","discard"],reply:"block",label:"出牌+弃牌",cue:"play-discard"}
    ],
    overlap:"turnOver",target:["other","legal","anyDistance","excludePrevious"],
    use:["virtual",["杀","火杀","雷杀"],"preserveAttackQuota","选择杀及目标"],cue:"base"},
  {id:2000002,versionKey:"msgs-14396-classic",key:"msgs-14396-classic/sk-14401",title:"整辎",
    phaseCost:"settle",at:"end",when:["damageDealt","ownTurn","atLeast","hp",1],
    choose:["optional","恢复体力并复原"],then:["recover",1,"restore"],cue:"base"},
] as const satisfies readonly PhaseProgram[];
