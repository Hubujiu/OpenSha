import type {StrikeProgram} from "../engine/skill-dsl/strikes.ts";

// Skill revisions 43453 and 38711. Printed labels and cues stay in content.
export const skillStrikes=[
  {id:1600001,versionKey:"msgs-3521-classic",key:"msgs-3521-classic/sk-3523",title:"铁骑",
    strike:"eachTarget",at:"designated",apply:["noDodge","muteNonlocked","turnEnd"],
    contest:["sealed","谋弈","防备","blocked"],plans:[
      {label:"直取敌营",cue:"raid",reward:["obtain","handOrEquipment","获得牌"]},
      {label:"扰阵疲敌",cue:"draw",reward:["draw",2]}]},
  {id:1600002,versionKey:"msgs-3525-classic",key:"msgs-3525-classic/sk-3527",title:"烈弓",
    strike:"onlyTarget",at:"designated",filter:["weaponless","elemental","normal"],
    record:["use","otherTarget","singleMaterial","uniqueSuit"],
    reveal:["top","minus",1,"matchBonus",1],deny:["matchingSuit","thisTarget","thisUse"],
    expire:"afterAcceptedUse",cue:"reveal"},
] as const satisfies readonly StrikeProgram[];
