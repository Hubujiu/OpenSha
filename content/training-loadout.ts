// The bench and contest reuse printed names from the standard roster.
// Their grants, scoring and slot payments are not production programs.
export const trainingLoadout = {
  // Derived names that have no printed bearer in the training pool.
  derived:["极略","急袭","清侧","怀柔","缠怨"],
  grants:[
    {source:"拜印",grant:"极略"},
    {source:"志继",grant:"观星"},
    {source:"魂姿",grant:"英姿",compulsory:true},
    {source:"魂姿",grant:"英魂"},
    {source:"若愚",grant:"激将"},
    {source:"凿险",grant:"急袭"},
    {source:"鸿举",grant:"清侧"},
    {source:"破势",grant:"怀柔",revoke:"决堰"},
  ],
  temporary:[
    {source:"无前",grant:"无双",when:"breaches"},
    {source:"极略",grant:"完杀",when:"finalBlow"},
    {source:"蛊惑",grant:"缠怨",when:"resent"},
    {source:"决堰",grant:"集智",when:"benefit",slot:"treasure"},
  ],
  locked:[
    "狂斧","耀武","义从","妄尊","八阵","截辎","血裔","完杀","帷幕",
    "肉林","崩坏","红颜","祸首","巨象","志继","魂姿","享乐","若愚","凿险","断肠",
    "兵略","怀橘","父荫","庸肆","掣政","存目","鸿举","谦节","破势","缠怨",
    "武神","武魂","绝境","飞影","龙怒","结营","军略","狂暴","无谋","止啼","忍戒","拜印",
  ],
  talents:["武圣","咆哮","龙胆","倾国","无双","奇才","空城","谦逊","刚烈","天妒","奸雄","制衡","反间","急救"],
  masks:{
    collect:"化身",gain:"新生",opening:2,gainPriority:2,retainBonus:0.25,
    exclude:["激将","护驾","救援"],
    scores:[
      {keys:["青囊"],wounded:true,start:5,end:0},
      {keys:["英姿","突袭","制衡","观星","裸衣","无双","武圣","咆哮","奇袭"],wounded:false,start:3,end:0},
      {keys:["倾国","空城","龙胆","反馈","奸雄","刚烈","连营","遗计","流离","同疾","忘隙","急救"],wounded:false,start:1,end:3},
    ],
  },
  slots:{
    // Group order is the decision order. The first member is the wire
    // receipt. Only the first payment also establishes a permanent bonus.
    disable:{key:"决堰",groups:[
      {members:["weapon"],caption:"武器",priority:2,draw:0,bonus:"attacks",permanent:1,turn:3,cumulative:true},
      {members:["armor"],caption:"防具",priority:3,draw:3,bonus:"limit",permanent:3,turn:3,cumulative:false},
      {members:["offensive","defensive"],caption:"坐骑",priority:1,draw:0,bonus:"range",permanent:1,turn:1,cumulative:false},
      {members:["treasure"],caption:"宝物",priority:1,draw:0,bonus:"skill",permanent:1,turn:1,cumulative:false},
    ]},
    awaken:{key:"破势",atHp:1,loseMaxHp:1},
    block:{key:"雄乱",ally:-2,enemy:2},
    donate:{key:"踞襄",faction:"群",ally:1,enemy:-1},
    share:{key:"从谏",minTargets:2,onUse:"锦囊",draw:1,extra:1,bonusFamily:"装备"},
    insight:{key:"集智",cost:"极略",slot:"treasure",onUse:["锦囊","延时"],discardFamily:"基本",discardTitle:"集智 · 基本牌",limit:1},
  },
} as const;
