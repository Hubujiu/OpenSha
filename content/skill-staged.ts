import type {StagedProgram} from "../engine/skill-dsl/staged.ts";

export const skillStaged=[
  {id:1500001,versionKey:"msgs-3670-classic",key:"msgs-3670-classic/sk-3674",title:"明伐",
    flow:"deferred",at:"closing",choose:["owned","reveal","展示一张牌",1],
    bookmark:["sameCard","keepEquipUse","nextOwnPlay","expireAtClosing"],
    duel:["other","hand","选择拼点角色","选择拼点牌","rankPriority"],
    rank:["add",2,"cap",13],win:["take","获得牌","searchPrintedLess",1],
    otherwise:["selfOnly","untilTurnChange"],cues:["show","duel","boost","won","blocked"]},
  {id:1500002,versionKey:"msgs-3670-classic",key:"msgs-3670-classic/sk-3676",title:"戎备",
    flow:"equip",at:"play",limit:"once",choose:["living","vacant","选择装备角色"],
    slots:["weapon","armor","offensive","defensive","treasure"],
    run:["matchDeck","use","afterSettlement","recheckVacancy"],cue:"base"},
  {id:1500003,versionKey:"msgs-12409-classic",key:"msgs-12409-classic/sk-12410",title:"奔袭",
    flow:"extend",at:"playStart",pay:["owned","distinct","弃牌","确认弃置"],
    distance:["subtractPaid","phase"],first:["基本","锦囊"],
    add:["playable","other",1,"distinctPrimary","keepVictim","atMostPaid","追加目标","完成"],
    after:["sameUse","actualDamage","drawOnce",5],cue:"base"},
] as const satisfies readonly StagedProgram[];
