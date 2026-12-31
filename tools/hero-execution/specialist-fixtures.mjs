import {installedIdentity} from "../../standard/unified-identity.ts";
import {chooseBotAction} from "../../engine/bot.ts";

// Supplement the existing identity cases with the ten uncovered bearers.
// A schedule only selects an index from this actor's public legal menu.
const schedules=[
  // Paid healing, hand gift, delayed-card judgment claim, draw exchange.
  [[679,2047,141,2136,1602],{
    5:1,6:1,7:1,13:4,14:3,15:1,16:6,24:7,28:3,30:1,42:0,46:1,67:1,74:3,82:1,90:3,96:1,
  }],
  // HP payment, face conversion, paid recovery, rank use and chain release.
  [[1065,13237,3602,4367,4743],{
    5:7,7:15,11:3,13:0,16:3,17:5,21:0,22:2,23:2,25:21,26:0,27:21,28:0,29:5,30:1,31:1,32:2,
    33:3,36:1,39:4,40:0,41:0,42:1,44:1,46:4,51:2,53:2,54:1,55:3,63:2,64:1,65:4,67:1,68:3,
  }],
];

export function* specialistCases(){
  for(const [ids,choices] of schedules){
    const keys=ids.map(id=>"msgs-"+id+"-classic");
    yield {scenario:installedIdentity(keys),keys,seed:1,choose(view){
      const index=choices[view.actions[0].at];
      return index===undefined?chooseBotAction(view):view.actions[index];
    }};
  }
}
