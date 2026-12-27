import type {Game} from "../model.ts";

// The table is sealed and authenticated at opening. Membership in the
// standard pairs pool alone never grants an identity pilot's skills.
export function pilotMode(g:Game,key:string){
  return !!g.scenario.identity || (g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===key);
}
