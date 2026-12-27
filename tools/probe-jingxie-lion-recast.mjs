import {newMatch,submit,legalActions,perspective,chooseBotAction} from "../engine/index.ts";
import {rescueTrial,mode} from "./jingxie-rescue-trial.mjs";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
const start=Date.now();let scanned=0,eligible=0;const records=[];
for(let seed=1;seed<=2048;seed++){
 scanned++;let m=newMatch(mode,seed);
 if(!m.state.draft?.pool.some(pool=>pool.some(h=>h.versionKey===maJunVersion)))continue;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(c=>c.versionKey===maJunVersion),a=legalActions(g);
  m=submit(m,i<0?chooseBotAction(v):a[i]);
 }
 const p=m.state.players.find(t=>t.general?.versionKey===maJunVersion);
 if(!p?.hand.includes(153)&&p?.equipment.armor!==153)continue;
 eligible++;
 const t=Date.now(),{match,trace,...r}=rescueTrial(seed,"gear");
 const summary={...r,elapsedMs:Date.now()-t,firstOwner:p.seat};records.push(summary);console.log("lion-recast "+JSON.stringify(summary));
 if(r.winner&&r.events.some(x=>x.zone==="gear"&&x.card===153&&x.upgraded&&x.draws.reduce((n,v)=>n+v,0)===3&&x.afterHP===1&&x.afterLife==="alive"))break;
 if(eligible>=24)break;
}
console.log("lion-recast-summary "+JSON.stringify({elapsedMs:Date.now()-start,scanned,eligible,records,qualifying:records.filter(r=>r.winner&&r.events.some(x=>x.zone==="gear"&&x.card===153&&x.upgraded&&x.draws.reduce((n,v)=>n+v,0)===3&&x.afterHP===1&&x.afterLife==="alive")).map(x=>x.seed)}));
