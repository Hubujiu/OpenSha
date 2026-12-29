// Printed suits use deck order. Cue names are part of the replay and voice contract.
export const skillSuits=[
  {id:2200001,versionKey:"msgs-1532-classic",key:"msgs-1532-classic/sk-1549",title:"瑰藻",
    suitRule:"distinct",at:"discardEnd",count:["phaseScraps","distinct",2],
    options:[["draw",1,"摸一张牌","draw"],["heal",1,"回复一点体力","heal"]]},
  {id:2200002,versionKey:"msgs-1532-classic",key:"msgs-1532-classic/sk-1550",title:"讥谀",
    suitRule:"payment",at:"play",select:["living","includingSelf","onceEach","令一名角色弃牌"],
    pay:["target","hand","discardOne","弃置一张手牌"],
    prohibit:["owner","printedSuit","use","turn","lock"],
    when:["paidSuit",0,"turnOverOwner","loseHpTarget",1,"spade"],
    again:["playableHand","unusedTarget"]},
] as const;
