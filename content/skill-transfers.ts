import type {TransferPlan} from "../engine/skill-dsl/transfers.ts";

// Fixed roles precede seat-indexed alternatives. A capture only denotes
// the live physical materials of the current use or its actual responses.
export const skillTransfers=[
  {id:700001,versionKey:"msgs-3439-classic",key:"msgs-3439-classic/sk-3440",title:"慷忾",
    trigger:"targeted",on:"attack",limit:1,prompt:"",decline:"放弃",branches:[
      {when:"always",recipient:"target",label:"发动慷忾",priority:2,
        body:[["announce","assist"],["draw",1],["giveOther","owned","交牌"],["revealCard","gift"],
          ["useEquipment","gift","使用装备",2]]},
    ]},
  {id:700002,versionKey:"msgs-2938-classic",key:"msgs-2938-classic/sk-2971",title:"忠勇",
    trigger:"lastReply",on:"attack",reply:"闪",prompt:"交闪",decline:"放弃",branches:[
      {when:"answered",recipient:"exceptResponder",label:"将闪交给",priority:1,
        body:[["moveSet","reply","recipient"],["announce","base"],["followAttack","recipient","追杀",2]]},
    ]},
  {id:700003,versionKey:"msgs-2973-classic",key:"msgs-2973-classic/sk-4835",title:"忠勇",
    trigger:"useEnd",on:"attack",reply:"闪",prompt:"选择去向",decline:"放弃",branches:[
      {when:"unanswered",recipient:"owner",label:"获得杀",priority:1,
        body:[["moveSet","use","owner"],["banGains","turn"],["announce","keep"]]},
      {when:"answered",recipient:"owner",label:"获得闪",priority:1,
        body:[["moveSet","reply","owner"],["banGains","turn"],["announce","take"]]},
      {when:"answered",recipient:"outsideTargets",label:"获得闪，赠杀给",priority:0,
        body:[["moveSet","reply","owner"],["moveSet","use","recipient"],["banGains","turn"],["announce","gift"]]},
      {when:"answered",recipient:"outsideTargets",label:"赠闪给",priority:0,
        body:[["moveSet","reply","recipient"],["extraUse",1],["boostNext",1],["announce","pass"]]},
    ]},
] as const satisfies readonly TransferPlan[];
