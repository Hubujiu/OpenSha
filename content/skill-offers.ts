import type {OfferSource} from "../engine/skill-dsl/offers.ts";

// Ordered branches run on the state after any physical payment reactions.
export const skillOffers=[
  {id:900001,versionKey:"msgs-2200-classic",key:"msgs-2200-classic/sk-2202",title:"决死",
    when:"action",limit:"free",spend:"attack",target:"rangeOwned",response:"forceOwned",caption:"弃置杀",alternative:"",
    cases:[["replyAttack",["announce","slash"]],["higherHp",["announce","higher"]],
      ["canDuel",["announce","duel"],["virtual","决斗"]],["always",["announce","blocked"]]]},
  {id:900002,versionKey:"msgs-2224-classic",key:"msgs-2224-classic/sk-2227",title:"骁果",
    when:"otherEnd",limit:"window",spend:"basic",target:"active",response:"equipment",caption:"弃置一张装备牌",alternative:"承受一点伤害",
    cases:[["noReply",["announce","damage"],["damage",1]],["always",["announce","equip"],["draw","source",1]]]},
  {id:900003,versionKey:"msgs-3300-classic",key:"msgs-3300-classic/sk-3301",title:"峻刑",
    when:"action",limit:"phase",spend:"handSet",target:"other",response:"otherFamily",caption:"选牌或指定目标",alternative:"翻面并摸{n}张牌",
    cases:[["noReply",["turnOver"],["draw","target",{count:"paidCards"}],["announce","flip"]],["always",["announce","discard"]]]},
  {id:900004,versionKey:"msgs-3300-classic",key:"msgs-3300-classic/sk-3302",title:"御策",
    when:"afterDamage",limit:"window",spend:"show",target:"source",response:"otherFamily",caption:"展示手牌",alternative:"令满宠回复体力",
    cases:[["noReply",["heal",1],["announce","heal"]],["always",["announce","discard"]]]},
  {id:900005,versionKey:"msgs-3833-classic",key:"msgs-3833-classic/sk-3845",title:"伪溃",
    when:"action",limit:"phase",spend:"hp",target:"otherHand",response:"inspect",caption:"失去一点体力",alternative:"",
    cases:[["hasDodge",["distanceOne"],["announce","slash"],["virtual","杀"]],["always",["announce","discard"],["discardViewed"]]]},
  {id:900006,versionKey:"msgs-3833-classic",key:"msgs-3833-classic/sk-3848",title:"励战",
    when:"ownerEnd",limit:"window",spend:"none",target:"woundedSet",response:"none",caption:"选择伤者",alternative:"",
    cases:[["always",["announce","base"],["draw","each",1]]]},
] as const satisfies readonly OfferSource[];
export const riding={id:22201,title:"马术",bindTo:{skill:{name:"msgs-2200-classic/sk-2201"}},
  point:"@distance",requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:-1}}} as const;
