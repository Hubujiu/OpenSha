import type {GiftProgram} from "../engine/skill-dsl/gifts.ts";

// A payment selector is independent of the effect earned by the recipient.
// Only the source event, lifetime and named zones can introduce materials.
export const skillGifts=[
  {id:1100001,versionKey:"msgs-2762-classic",key:"msgs-2762-classic/sk-2772",title:"资援",cue:"base",
    trigger:"activate",limit:["phase"],payment:["rankSum","owned",13],target:"other",delivery:"each",
    reward:["heal","recipient",1]},
  {id:1100002,versionKey:"msgs-2762-classic",key:"msgs-2762-classic/sk-2773",title:"巨贾",cue:"base",
    trigger:"deal",body:[["draw","maxHp"],["handLimit","maxHp"]]},
  {id:1100003,versionKey:"msgs-3986-classic",key:"msgs-3986-classic/sk-3987",title:"抚蛮",cue:"base",
    trigger:"activate",limit:["recipient","抚蛮/"],payment:["single","hand","attack"],target:"other",delivery:"each",
    reward:["trackUse","printed","throughRecipientEnd",["draw","owner",1]]},
  {id:1100004,versionKey:"msgs-2797-classic",key:"msgs-2797-classic/sk-2833",title:"急盟",cue:"base",
    trigger:"phase",phase:"play",minimum:0,select:"otherOwned",before:["obtain","hiddenHandOrEquipment"],
    transfer:["giveExact","owner","target","hpOrAvailable","owned"]},
  {id:1100005,versionKey:"msgs-2797-classic",key:"msgs-2797-classic/sk-2834",title:"率言",cue:"base",
    trigger:"phase",phase:"discard",minimum:2,select:"otherOwned",before:["reveal","hand"],
    transfer:["giveExact","target","owner",1,"owned"]},
  {id:1100006,versionKey:"msgs-17464-classic",key:"msgs-17464-classic/sk-17496",title:"裨阙",cue:"view",
    trigger:"activate",limit:["phase"],payment:["absentNames","hand","attackFamily"],target:"inspectOther",delivery:"batch",
    reward:["refill","distinctNames","optional"]},
  {id:1100007,versionKey:"msgs-17464-classic",key:"msgs-17464-classic/sk-17498",title:"忠纯",cue:"return",
    trigger:"close",watch:["discard","turnSeat","thisTurn"],payment:["select","stillDiscarded",1],
    reward:["return","turnSeat",["mayUse","samePhysical","ignoreAttackCount"]]},
] as const satisfies readonly GiftProgram[];
