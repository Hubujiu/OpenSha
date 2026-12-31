import type {ClaimProgram} from "../engine/skill-dsl/claims.ts";

export const skillClaims=[
  {id:2100001,versionKey:"msgs-4647-classic",key:"msgs-4647-classic/sk-4644",title:"奸雄",
    claimKind:"reclaim",at:"afterDamage",meter:["治世",2],initial:["firstTurn","choose","initial"],
    take:["ticket","resolving","all","收回牌并摸牌"],
    draw:["optional","oneToMeter","allowZeroIfEmpty","reclaim"],
    debit:["optional",1,"remove"]},
  {id:2100002,versionKey:"msgs-4647-classic",key:"msgs-4647-classic/sk-4645",title:"清正",
    claimKind:"contrast",at:"playStart",meter:["治世",2],
    pay:["hand","allOfSuits",3,"minusMeter","选择完整花色","base"],
    inspect:["other","hasHand","选择其他角色","private","discardSuit","查看手牌并弃置完整花色"],
    when:["fewerDiscarded","damage",1,"damage"],credit:["optional",1,"mark"]},
  {id:2100003,versionKey:"msgs-4647-classic",key:"msgs-4647-classic/sk-4646",title:"护驾",
    claimKind:"redirect",at:"beforeDamage",require:["lord","oncePerRound"],
    select:["optional","livingOther","faction","魏","转移伤害"],resume:["preserveSource","postRedirect","base"]},
] as const satisfies readonly ClaimProgram[];
