import type {EventProgram} from "../engine/skill-dsl/events.ts";

// Original command grammar for pre-edition saves, including declined
// prompts. These rows are not additional grants or selectable identities.
export const legacyEvents=[
  {id:300007,versionKey:"msgs-2047-classic",key:"遗计",point:"injured",when:[],body:[
    ["choose","owner","",["button","分配两张牌",1],"放弃",[
      ["announce"],["distribute",2,"all",2],["nextPoint"],
    ],[]],
  ]},
  {id:300016,versionKey:"msgs-3664-classic",key:"msgs-3664-classic/sk-3667",title:"借兵",point:"recorded",when:[],
    body:[["recordChoice","actualDamage","nonParticipants","obtainable","选择其他角色","放弃",[
      ["sampleOwned","recipient"],["moveCard","recipient","owner"],["revealCard","owner"],
      ["announce","take"],["useEquipment","owner"],
    ]]]},
] as const satisfies readonly EventProgram[];
