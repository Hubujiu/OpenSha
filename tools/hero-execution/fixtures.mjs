import {chooseBotAction} from "../../engine/bot.ts";
import {installedIdentity} from "../../standard/unified-identity.ts";
import {specialistCases} from "./specialist-fixtures.mjs";

// Only public action indices are overridden. The normal bot finishes
// each game from the selected branch, without editing deck or hands.
const permissions=[
  [[141,355,13406,12405,561],0,{5:23,7:0,28:3,39:2,45:7,50:1,59:1,60:0,62:5}],
  [[2122,1416,1016,1379,561],0,{24:1,25:1,28:0,35:1,42:1,56:2,63:1}],
  [[13406,355,12405,561,2078],0,{5:21,20:3,21:1,25:6,28:1,32:1,40:3,45:6,53:1,55:3,65:3,70:0,72:2,73:2}],
  [[13406,355,12405,561,2078],5,{5:1,16:1,19:2,28:1,31:0,39:0,46:2,50:2}],
];

export function* supplements(){
  yield* specialistCases();
  for(const [ids,seed,choices] of permissions){
    const keys=ids.map(id=>"msgs-"+id+"-classic");
    yield {scenario:installedIdentity(keys),keys,seed,choose(view){
      const index=choices[view.actions[0].at];
      return index===undefined?chooseBotAction(view):view.actions[index];
    }};
  }
}
