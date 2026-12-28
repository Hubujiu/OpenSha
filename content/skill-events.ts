import type {EventProgram} from "../engine/skill-dsl/events.ts";

// The order of listeners at one timing is their push order on the effect
// stack. A resumed program is identified by its id and a path in this tree.
export const skillEvents=[
  {id:300001,versionKey:"msgs-2027-classic",key:"洛神",point:"prepare",when:[],body:[
    ["choose","owner","",["button","判定",1],"放弃",[
      ["announce"],["judge",["♠","♣"],[["claim","judgement"],["again"]],[]],
    ],[]],
  ]},
  {id:300002,versionKey:"msgs-359-classic",key:"观星",point:"prepare",when:[],body:[
    ["choose","owner","",["button","观看牌堆顶",1],"放弃",[
      ["announce"],["arrangeTop",5,"living","survey"],
    ],[]],
  ]},
  {id:300003,versionKey:"msgs-1931-classic",key:"突袭",point:"replaceDraw",when:[],body:[
    ["choose","owner","",["seats","otherHands",1,2,-1,1],"正常摸牌",[
      ["announce"],["take","seats","randomHand","obtain"],
    ],[["draw","owner","normal",0]]],
  ]},
  {id:300004,versionKey:"msgs-679-classic",key:"裸衣",point:"replaceDraw",when:[],body:[
    ["choose","owner","",["button","发动{skill}",-1],"正常摸牌",[
      ["announce"],["turnBonus",["slash","duel"],1],["draw","owner","normal",-1],
    ],[["draw","owner","normal",0]]],
  ]},
  {id:300005,versionKey:"msgs-2017-classic",key:"刚烈",point:"injured",when:["livingSource"],body:[
    ["choose","owner","",["button","判定",1],"放弃",[
      ["announce"],["judge",["♠","♣","♦"],[
        ["choose","source","弃两张手牌",["price","hand",2,1],"受到伤害",
          [["pay","source","batch"]],[["damage","owner","source",1,"normal"]]],
      ],[]],
    ],[]],
  ]},
  {id:300006,versionKey:"msgs-1166-classic",key:"反馈",point:"injured",when:["livingSource"],body:[
    ["choose","owner","",["zone","source","obtain",false],"放弃",[
      ["take","source","selected","obtain"],
    ],[]],
  ]},
  {id:300007,versionKey:"msgs-2047-classic",key:"遗计",point:"injured",when:[],body:[
    ["choose","owner","",["button","分配两张牌",1],"放弃",[
      ["announce"],["distribute",2,"all",2],["nextPoint"],
    ],[]],
  ]},
  {id:300008,versionKey:"msgs-458-classic",key:"奸雄",point:"injured",when:["processingCosts"],body:[
    ["choose","owner","",["button","获得{costs}",1],"放弃",[
      ["announce"],["claim","costs"],
    ],[]],
  ]},
  {id:300009,versionKey:"msgs-2047-classic",key:"天妒",point:"judged",when:[],body:[
    ["choose","owner","{pip}",["button","获得判定牌",2],"放弃",[
      ["claim","judgement"],
    ],[]],
  ]},
  {id:300010,versionKey:"msgs-363-classic",key:"铁骑",point:"beforeEvasion",when:[],body:[
    ["choose","owner","",["button","判定",2],"放弃",[
      ["judge",["♥","♦"],[["resolveStrike","hit"]],[["resolveStrike","normal"]]],
    ],[["resolveStrike","normal"]]],
  ]},
  {id:300011,versionKey:"msgs-1379-classic",key:"流离",point:"targeted",when:[],preference:1,body:[
    ["choose","owner","弃牌改换目标",["cardSeat","owned","afterPaymentReach",1],"放弃",[
      ["announce"],["pay","owner","single"],["resumeUse","selected"],
    ],[["resumeUse","original"]]],
  ]},
] as const satisfies readonly EventProgram[];
