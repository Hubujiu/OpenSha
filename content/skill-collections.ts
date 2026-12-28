import type {CollectionProgram} from "../engine/skill-dsl/collections.ts";

// Ordered selection and movement rules for the shipped classic versions.
// The material snapshot retains the broader distance wording at 2476@43400.
export const skillCollections=[
  {id:1900001,versionKey:"msgs-12405-classic",key:"msgs-12405-classic/sk-12406",title:"洛神",
    collection:"visit",at:"prepare",start:["living","optional","选择起始角色"],
    seats:["clockwise","exceptOwner","ceilLiving",1,2],
    reveal:["each","hand","one","展示一张手牌"],
    take:["suits",[0,2],"receive","exemptWhileHeld","turn"],otherwise:"discard",cue:"base"},
  {id:1900002,versionKey:"msgs-2475-classic",key:"msgs-2475-classic/sk-2476",title:"缮甲",
    collection:"discount",at:"play",limit:"phase",draw:["owner",3,"base"],
    cost:["owned","discard",3,"equipmentExits","match","弃置牌"],
    offer:["absent",["基本"],"virtual","杀","withinReach","preserveAttackQuota","使用一张杀"],
    distance:["absent",["锦囊","延时"],"unlimited",["锦囊","延时"],"phase"],
    cues:["none","slash","range","both"]},
] as const satisfies readonly CollectionProgram[];
