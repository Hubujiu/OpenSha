// One answer per applied hit. The second operation can never re-open
// its own guard on the same ticket, even for a self-inflicted hit.
export const skillCounters = [{
  id:2600001,versionKey:"msgs-13676-classic",key:"msgs-13676-classic/sk-13702",
  title:"刚烈",counterRule:"afterDamage",order:["discard","damage"],
  discard:["selfOrSource","hand","equipment","blindOther","弃置一张牌","弃置","discard"],
  damage:["source",1,"造成一点伤害","damage"],
  follow:[["discard","black","damage","black-damage"],["damage","equalHands","discard","equal-discard"]]
}] as const;
