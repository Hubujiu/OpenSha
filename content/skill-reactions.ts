import type {ReactionProgram} from "../engine/skill-dsl/reactions.ts";

// The same seat and zone selectors serve a post-use threshold and a
// judgement. A reference to a linked seat is local to its owner's version.
export const skillReactions=[
  {id:1200001,versionKey:"msgs-2828-classic",key:"msgs-2828-classic/sk-2829",title:"秉清",
    on:"freshSuit",record:["single","effective","use","ownPlay"],release:"afterUse",
    cases:[
      [2,"draw","摸两张牌",["draw","living",2]],
      [3,"discard","弃置一张牌",["discard","zones","blindOther"]],
      [4,"damage","造成伤害",["damage","other",1]],
    ]},
  {id:1200002,versionKey:"msgs-3956-classic",key:"msgs-3956-classic/sk-3963",title:"先辅",
    on:"opening",select:["link","other","required"],watch:["mirror","actual","damage","heal","oncePerEvent"],
    cues:["choose","damage","heal"]},
  {id:1200003,versionKey:"msgs-3956-classic",key:"msgs-3956-classic/sk-3964",title:"筹策",
    on:"injuredPoint",after:"rescue",check:["judge","effective","judge"],
    black:["black","弃置一张牌",["discard","zones","blindOther"]],
    red:["red","选择摸牌者",["draw","living",1,["linked",2,"double"]]]},
  {id:1200004,versionKey:"msgs-4084-classic",key:"msgs-4084-classic/sk-4085",title:"啖酪",
    on:"targeted",match:["trick","originalTargets",2],prompt:"摸一张牌并令此锦囊对你无效",
    body:[["cancel","self"],["announce","base"],["draw","owner",1]]},
  {id:1200005,versionKey:"msgs-4084-classic",key:"msgs-4084-classic/sk-4086",title:"鸡肋",
    on:"injured",after:"rescue",select:["family","basic","trick","equipment"],
    restrict:["source","hand","use","reply","discard","turnEnd"]},
] as const satisfies readonly ReactionProgram[];
