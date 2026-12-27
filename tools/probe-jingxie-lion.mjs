import {createHash} from "node:crypto";
import {newMatch,submit,legalActions,perspective,chooseBotAction,encode} from "../engine/index.ts";
import {lionReplay,mode} from "../tests/jingxie-lion.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
const hash=x=>createHash("sha256").update(x).digest("hex");
const started=Date.now(),stats={scanned:0,maInDraft:0,initialOwner:0,firstDrawNear:0};
const candidates=[],completed=[];
for(let seed=1;seed<=2048;seed++){
 stats.scanned++;
 let match=newMatch(mode,seed);
 // Read the real host draft solely to prefilter test cases. Each candidate
 // still completes the normal draft, draws and accepts real legal actions.
 if(!match.state.draft?.pool.some(pool=>pool.some(h=>h.versionKey===maJunVersion)))continue;
 stats.maInDraft++;
 while(match.state.prompt?.kind==="draft"){
  const g=match.state,p=g.prompt.actor,v=perspective(g,p),a=legalActions(g),i=v.candidates.findIndex(c=>c.versionKey===maJunVersion);
  match=submit(match,i>=0?a[i]:chooseBotAction(v));
 }
 const g=match.state,p=g.players.find(p=>p.general?.versionKey===maJunVersion);
 if(!p)throw Error("Actual draft selection absent");
 const initial=p.hand.includes(153)||p.equipment.armor===153,near=g.drawPile.slice(-4).includes(153)&&g.turn.seat===p.seat;
 if(initial)stats.initialOwner++;
 if(near)stats.firstDrawNear++;
 if(!initial&&!near)continue;
 const actions=g.prompt?.kind==="play"&&g.prompt.actor===p.seat?legalActions(g):[];
 candidates.push({seed,seat:p.seat,turn:g.turn.seat,initial,near,prompt:g.prompt?.kind??null,canActivate:actions.some(x=>x.type==="activate"&&x.name===jingxieKey)});
 const start=Date.now(),{match:result,trace,...details}=lionReplay(seed);
 const summary={seed,elapsedMs:Date.now()-start,steps:trace.moves.length,winner:result.state.result,selected:details.selected,upgrades:details.upgrades,losses:details.losses,stale:details.stale,restores:details.restores,transfer:details.transfer,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(encode(result))};
 completed.push(summary);
 console.log("candidate "+JSON.stringify({...candidates.at(-1),...summary}));
 if(result.state.result&&details.upgrades&&details.losses.some(x=>x.wounded&&x.healed===1&&x.drawn===2))break;
 if(completed.length>=48)break;
}
console.log("lion-probe "+JSON.stringify({elapsedMs:Date.now()-started,stats,candidates,completed,qualifyingFull:completed.filter(x=>x.winner&&x.upgrades&&x.losses.some(l=>!l.wounded&&l.healed===0&&l.drawn===2)).map(x=>x.seed),qualifyingWounded:completed.filter(x=>x.winner&&x.upgrades&&x.losses.some(l=>l.wounded&&l.healed===1&&l.drawn===2)).map(x=>x.seed)}));
