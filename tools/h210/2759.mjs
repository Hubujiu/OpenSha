import * as liao from "./abilities/msgs-2759.ts";
import {emit,trace} from "./zones.ts";
import {legalActions} from "./rules.ts";
import {commit} from "./use.ts";
import {dispatch} from "./triggers.ts";
export function init(g,i){return liao.startLiao(i);}
export function step(g,i,s,say,e){
  if(e.kind==="start" && e.seat===i){
    say(liao.dangxian(g,s,g.sequence),"当先");
  }
  const r=liao.fuli(g,s,i,g.revision,g.sequence,true);
  if(!r)return;
  if(r===liao.cues.flip)g.edits[i].push({kind:5,value:1});
  say(r,"伏枥");
}
// The nested phase has its own start and end windows, outside the six
// ordinary phase ticks. Use a legal physical draw trick if available.
export function before(g,i,s,say,e){
  if(!s.extraActive || g.turn.seat!==i || s.extraTurn!==g.turn.number)return;
  if(e?.kind==="phase" && e.phase==="play" && g.stack.length===s.depth+1){
    g.stack.pop();
    g.turn.phase="play";
    emit(g,{type:"phase",actor:i,phase:"play"});
    g.stack.push({kind:"h210LiaoPlay"});
    trace(g,{point:"play",actor:i});
    return true;
  }
  if(e?.kind==="h210LiaoPlay"){
    g.stack.pop();
    g.stack.push({kind:"h210LiaoClose"});
    if(g.players[i].life!=="alive")return true;
    g.prompt={kind:"play",actor:i};
    const a=legalActions(g).find(a=>a.type==="play" && !a.as && g.scenario.cards[a.card].name==="无中生有");
    g.prompt=null;
    if(a){commit(g,{actor:i,card:a.card,target:a.target},false);s.extraCard=true;}
    return true;
  }
  if(e?.kind==="h210LiaoClose"){
    g.stack.pop();
    g.stack.push({kind:"h210LiaoDone"});
    dispatch(g,{point:"出牌阶段结束时",actor:i});
    return true;
  }
  if(e?.kind==="h210LiaoDone"){
    g.stack.pop();
    if(!liao.closeDangxian(g,s))throw Error("Unclosed 当先 phase");
    g.turn.phase="prepare";
    return true;
  }
}
