import type {SetSource} from "../engine/skill-dsl/sets.ts";

export const skillSets=[
  {id:800001,versionKey:"msgs-4743-classic",key:"msgs-4743-classic/sk-4744",title:"筑舰",
    form:"activate",once:true,price:null,seats:["selectTargets","equipped",2,"all","index","已选"],
    cue:"base",body:[["each","draw",1]]},
  {id:800002,versionKey:"msgs-4743-classic",key:"msgs-4743-classic/sk-4745",title:"断索",
    form:"activate",once:true,price:null,seats:["selectTargets","linked",1,"all","index","已选"],
    cue:"base",body:[["resetEach",["release","faceUp"]],["each","damage",1,"fire",true]]},
  {id:800003,versionKey:"msgs-4367-classic",key:"msgs-4367-classic/sk-4369",title:"行图",
    form:"rankUse",track:"physicalSingle",reply:"counter",
    body:[["multiple","ignoreCount"],["divisor","draw",1]],cues:["multiple","divisor","both"]},
  {id:800004,versionKey:"msgs-4367-classic",key:"msgs-4367-classic/sk-4368",title:"爵制",
    form:"activate",once:false,price:["selectCards",2,"all","payable","已选"],seats:null,
    cue:"base",body:[["searchRank",13]]},
  {id:800005,versionKey:"msgs-3602-classic",key:"msgs-3602-classic/sk-3609",title:"郡兵",
    form:"close",actor:"turn",threshold:2,prompt:"摸一张牌",cues:["self","exchange"],
    body:[["draw",1],["giveAll","hand","owner"],["returnEqual","owned"]]},
  {id:800006,versionKey:"msgs-3602-classic",key:"msgs-3602-classic/sk-3610",title:"去疾",
    form:"activate",once:true,price:["selectCards",{lostHp:"owner"},"exact","discard","弃牌"],
    seats:["selectTargets","wounded",1,{count:"paidCards"},"turn","选择伤者"],cue:["priceColor","black","red"],
    body:[["each","heal",1],["priceColor","black","loseHp",1]]},
] as const satisfies readonly SetSource[];
