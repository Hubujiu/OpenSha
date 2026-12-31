import type {ReserveProgram} from "../engine/skill-dsl/reserves.ts";

export const skillReserves=[
  {id:1300001,key:"msgs-3998-classic/sk-3999",versionKey:"msgs-3998-classic",title:"设伏",
    trigger:"closing",select:["unusedName","basic","trick","delay"],put:["one","owned","private","self"],
    when:["otherTurn","committed","recordedName"],consume:["discard","cancelTargets","draw",1],
    priority:"杀",cues:["set","cancel"]},
  {id:1300002,key:"msgs-3998-classic/sk-4000",versionKey:"msgs-3998-classic",title:"贲育",
    trigger:"afterDamage",compare:["hand","livingSource"],less:["drawTo","sourceHand",5,"batch"],
    more:["discardAtLeast","hand","sourceHand",1,"damage","source",1],cues:["draw","retaliate"]},
  {id:1300003,key:"msgs-3776-classic/sk-3777",versionKey:"msgs-3776-classic",title:"安东",
    trigger:"beforeHit",choice:["source","other","optIn"],inspect:["privateHand","takeAll","♥","resume"],
    prevent:["cancelHit","exclude","♥","untilTurnEnd","andong/"],prompt:["令杜畿查看手牌并获得红桃","防止伤害，红桃不计入上限"],
    cues:["inspect","prevent"]},
  {id:1300004,key:"msgs-3776-classic/sk-3778",versionKey:"msgs-3776-classic",title:"应势",
    trigger:"playStart",put:["all","owned","public","other","♥"],when:["slashDamage","holder","livingSource"],
    claim:["takeOne","source"],close:["holderDeath","return","owner"],prompt:"获得一张酬",cues:["post","claim","recover"]},
  {id:1300005,key:"msgs-3101-classic/sk-3102",versionKey:"msgs-3101-classic",title:"荐降",
    trigger:"targeted",when:["otherUse","oncePerTarget"],select:["hand","min","all"],give:["draw",1],cues:["base"]},
  {id:1300006,key:"msgs-3101-classic/sk-3103",versionKey:"msgs-3101-classic",title:"审时",
    trigger:"alternate",select:["hand","max","other"],give:["oncePerPlay","giftOne","damage",1],
    onDeath:["fill","living",4],receive:["injuredByOther","optIn","privateHand","giftOne"],
    delayed:["turnEnd","stillOwned","fill","self",4],cues:["yang","reward","yin","retain"]},
] as const satisfies readonly ReserveProgram[];
