import {newMatch,submit} from "../engine/match.ts";
import {project,command} from "../engine/kernel.ts";
import {catalog} from "../engine/generated.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {poolKeys} from "../content/installed-pool.ts";
import {installedIdentity,heroScenarioById} from "../standard/unified-identity.ts";

// Keep the same draft and printed cards in the two rule editions. Seed 0
// reaches 3499@38755 on both sides of the hand limit. Seed 16 reaches two
// consecutive Duel replies, first by the opponent and then by the owner.
export function phaseSample(edition,seed=0){
  const reviewed=installedIdentity(poolKeys.slice(0,25));
  const mode=edition?reviewed:heroScenarioById(reviewed.id.replace("pool-3-","pool-2-"));
  let match=newMatch(mode,seed);
  const initial=project(match.state),moves=[],states=[];
  function step(action){
    match=submit(match,action);
    moves.push({action:command(action),next:project(match.state)});
  }
  while(match.state.revision<(seed===0?37:19)){
    const g=match.state,view=perspective(g,g.prompt.actor);
    states.push(match);
    const draft=view.candidates.findIndex(h=>h.name==="吕蒙");
    const opening=seed===16&&!g.draft&&g.players[g.turn.seat].general.name==="吕蒙"&&
      g.turn.phase==="play"&&!g.turn.flags.includes("usedAttack");
    const duel=opening&&view.actions.find(a=>a.type==="play"&&catalog[a.card][0]==="决斗");
    const slash=opening&&view.actions.find(a=>a.type==="respond"&&catalog[a.card][0].includes("杀"));
    step(g.draft&&draft>=0?view.actions[draft]:duel||slash||chooseBotAction(view));
  }
  states.push(match);
  function end(n,choice){
    let at=states[n];
    const trace={initial,moves:moves.slice(0,n)};
    function advance(a){
      at=submit(at,a);
      trace.moves.push({action:command(a),next:project(at.state)});
    }
    advance({type:"end",actor:2,at:n});
    if(choice!==undefined)advance({type:"choose",actor:2,at:n+1,index:choice});
    return {match:at,trace};
  }
  return {mode,states,end,trace:{initial,moves}};
}
