// Inside a union the narrower step takes precedence over the family. The
// full set of stage literals must match the TypeScript types exactly.
export const stages={
  challenge:{owner:'compare select',peer:'compare select',target:'target',choose:'option compare'},
  claim:{
    initial:'resource option',offer:'ask history',reclaim:'gain draw history',decline:'history',
    debitOffer:'resource ask',debit:'resource',pay:'pay face',targets:'target',inspect:'peek',
    suit:'face compareValue discard damage',creditOffer:'resource ask',credit:'resource',redirect:'transfer faction',
  },
  collection:{start:'target seat',visit:'seat sequence',show:'reveal',pay:'select pay',offer:'ask use',target:'target use'},
  damageResponse:{
    wait:'reserve damage',choose:'option damage',pay:'select pay',afterPay:'history sequence',
    extra:'damage',afterHit:'history discard',
  },
  delayAction:{offer:'ask delay',dismiss:'delay history',place:'delay target use',clear:'delay discard',finish:'history use'},
  donate:{
    target:'target',cards:'select',gift:'give',send:'give',reveal:'reveal',view:'peek',refill:'draw',
    exact:'give pay',obtain:'gain',return:'give discard',use:'use',
  },
  field:{
    store:'pile ask',reduce:'pile permit',select:'select pile',reward:'option heal draw',
    point:'history sequence',accept:'ask',deposit:'pile',sample:'random take',prepare:'query history',
    exchange:'exchange pile',use:'pile target',grant:'grant pile',
  },
  gateReply:{offer:'ask phase',pay:'select pay',target:'target permit'},
  giftOffer:{give:'give select',accept:'ask',reveal:'reveal',transfer:'give',equip:'equip'},
  handOrder:{pay:'select discard',settle:'history draw discard',close:'phase defer'},
  hitReply:{start:'window judge pay',collect:'select pay',bill:'pay damageMod'},
  judgment:{price:'select pay',target:'target judge',status:'window ask',answer:'option draw'},
  offer:{
    open:'window',choose:'option',pay:'select pay',ask:'ask',confirm:'ask pay',
    select:'select',reply:'respond',inspect:'peek',paid:'pay sequence',show:'reveal',
  },
  phaseCost:{plan:'option phase',attack:'use target',next:'sequence phase',settle:'phase history'},
  reaction:{
    open:'window history',bind:'target history',mirror:'damage heal',point:'history sequence',
    judge:'judge ask',category:'option face',impose:'permit face',offer:'ask',resolve:'option sequence',
    target:'target',cancel:'cancel',
  },
  reserve:{
    name:'option face',seal:'select pile',cut:'cancel pile',plan:'option history',price:'select pay',
    fill:'draw',offer:'ask',consent:'ask',inspect:'peek',collect:'gain',post:'pile',claim:'gain pile',
    death:'death move',rank:'compareValue',show:'reveal',reply:'respond',send:'give',return:'give history',
    retain:'reserve history',close:'phase history',
  },
  sequence:{choose:'option',pay:'select pay',recall:'history',commit:'use history'},
  staged:{
    show:'reveal history',decline:'history',duel:'compare',answer:'compare select',reward:'compare option',
    muster:'slot option',arm:'equip',price:'pay distance',aim:'target redirect',settle:'history draw',
  },
  strikeChoice:{plan:'simultaneous option',offer:'ask',obtain:'take'},
  suit:{pay:'pay face',reward:'history option'},
};

// These two unions have no literal discriminator below kind.
export const structural={
  seizure:{grant:'grant silence',window:'slot ask'},
  tribute:{target:'take random',left:'sequence flip'},
};
