// The bench keeps its own receipts. None of these rows is an entry in
// the production identity catalog. State belongs to a printed ability on
// the original seat. Temporary use of the ability never transfers its log.
export const trainingLedgers = {
  endurance:"忍戒", flame:"军略", deathSilence:"断肠", weather:"七星",
  lastStand:"不屈", fury:"狂暴", rotation:"龙怒", previousTargets:"飞军",
  tokenSupply:"怀橘", loan:"夺锐", nightmare:"武魂",
} as const;
export const openingDebits = [
  {ability:"劫营",amount:3},
] as const;

// A strategy receipt records the operation, independently of any
// ordinary card conversion sharing its historical wire name.
export const parityActions = [
  {parity:0,wire:"横置",mode:"linkAndDiscard",caption:"横置并弃牌"},
  {parity:1,wire:"奇袭",mode:"damage",caption:"造成伤害"},
] as const;

// Learned abilities have additional training windows. Their ordinary
// effects use the production program, including the rechecked owner.
export const learnedWindows = {
  repeat:{key:"观星",point:"end",flag:"尽置底",op:"repeatPreparation"},
  support:{key:"激将",point:"offTurnAttack",flag:"援军",op:"rewardCaptain",draw:1},
} as const;

// A closed set of decisions that spend a bench account. An ordinary
// skill of the same name is never a source of mark credit or authority.
export const trainingDecisions = {
  mark:"忍戒",unlock:{key:"拜印",threshold:4,loss:1},grant:"极略",
  actions:[
    {key:"鬼才",when:"judgement",op:"retrial",price:1,announce:"transfer"},
    {key:"放逐",when:"afterWound",op:"drawAndTurn",price:1,announce:"activation"},
    {key:"集智",when:"afterTrick",op:"insight",price:1,announce:"activation"},
    {key:"制衡",when:"play",op:"exchange",price:1,announce:"activation",allHandBonus:1},
    {key:"完杀",when:"play",op:"suppressRescue",price:1,announce:"activation"},
    {key:"连破",when:"endAfterKill",op:"extraTurn",price:0,announce:"printed"},
  ],
} as const;

// Only abilities with an append-only use receipt are admissible here.
export const limitedAbilities=[
  "绽火","拜印","业炎","涅槃","乱武","奇谋","雄乱","破势","鸿举","魂姿","志继","凿险","若愚",
] as const;
export const captainAbilities=["若愚"] as const;
