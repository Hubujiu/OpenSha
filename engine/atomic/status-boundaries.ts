import type {CardId,Seat} from "../cards.ts";
import type {Game} from "../model.ts";
import {planFor} from "../contest/types.ts";
import {emit} from "../zones.ts";
import {permitted} from "./access.ts";

// These mutations are outside the identity status edit protocol. In
// particular, a scenario may not forge a skill or shield-credit receipt.
type Boundary=
  |readonly ["death"]
  |readonly ["contestOpen"]
  |readonly ["contestRescue"]
  |readonly ["trainingOpen"]
  |readonly ["trainingFlip"]
  |readonly ["trainingLink"]
  |readonly ["trainingRescue"]
  |readonly ["cardFlip",card:CardId];

function requireBoundary(ok:boolean){
  if(!ok)throw Error("Invalid status boundary");
}

export function hostStatus(g:Game,seat:Seat,...action:Boundary){
  permitted(g,"address",seat);
  const p=g.players[seat];
  requireBoundary(action.length===(action[0]==="cardFlip"?2:1));
  switch(action[0]){
    case "death":
      requireBoundary(p.life==="dead");
      p.faceDown=p.linked=false;
      p.shield=0;
      return;
    case "contestOpen":{
      const key=g.scenario.contest;
      if(!key||!g.contest||g.turn.number||p.life!=="alive")throw Error("Invalid contest deployment");
      const position=(seat-g.first+g.players.length)%g.players.length;
      if(key==="fort"&&(position===0||position===4))p.shield=2;
      else if(position===0)p.shield=planFor(key).hostGuard;
      return;
    }
    case "contestRescue":
      requireBoundary(g.scenario.contest==="stratagem"&&g.contest?.disguise===seat&&g.contest.spared&&p.life==="dying");
      p.linked=p.faceDown=false;
      return;
    case "trainingOpen":
      requireBoundary(!!g.scenario.training&&!g.turn.number&&p.life==="alive");
      p.linked=true;
      return;
    case "trainingLink":
      requireBoundary(!!g.scenario.training&&p.life==="alive"&&!p.linked);
      p.linked=true;
      emit(g,{type:"link",actor:seat,active:true});
      return;
    case "trainingRescue":
      requireBoundary(!!g.scenario.training&&p.life==="dying");
      // This window historically publishes link then flip before the reset.
      if(p.linked)emit(g,{type:"link",actor:seat,active:false});
      if(p.faceDown)emit(g,{type:"flip",actor:seat,active:false});
      p.linked=p.faceDown=false;
      return;
    case "trainingFlip":case "cardFlip":
      requireBoundary(p.life!=="dead"&&(action[0]==="trainingFlip"?!!g.scenario.training:
        !g.scenario.identity&&Number.isSafeInteger(action[1])&&g.resolving.includes(action[1])));
      p.faceDown=!p.faceDown;
      emit(g,{type:"flip",actor:seat,active:p.faceDown});
      return;
    default:throw Error("Unknown status boundary");
  }
}
