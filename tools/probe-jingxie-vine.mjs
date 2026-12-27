import {createHash} from "node:crypto";
import {newMatch,submit,encode,restore} from "../engine/index.ts";
import {vineReplay,mode,select,isVine} from "../tests/jingxie-vine.ts";
import {maJunVersion} from "../engine/abilities/jingxie-overlay.ts";
const hash=x=>createHash("sha256").update(x).digest("hex");
const started=Date.now(),stats={scanned:0,maInDraft:0,initialOwner:0};
const results=[],copies=new Set();
for(let seed=1;seed<=1024;seed++){
 stats.scanned++;
 let match=newMatch(mode,seed);
 if(!match.state.draft?.pool.some(pool=>pool.some(h=>h.versionKey===maJunVersion)))continue;
 stats.maInDraft++;
 while(match.state.prompt?.kind==="draft")match=submit(match,select(match.state));
 const g=match.state,p=g.players.find(t=>t.general?.versionKey===maJunVersion);
 if(!p)throw Error("Actual draft selection absent");
 if(!p.hand.some(isVine)&&!isVine(p.equipment.armor))continue;
 stats.initialOwner++;
 const start=Date.now(),{match:result,trace,...r}=vineReplay(seed);
 if(result.state.result&&r.upgrades&&r.prevented.some(x=>x.name==="铁索连环")){
  if(encode(restore(mode,encode(result)))!==encode(result))throw Error("Terminal cold restore changed");
  for(const e of r.prevented)if(e.name==="铁索连环")copies.add(e.armor);
 }
 const summary={seed,steps:trace.moves.length,winner:result.state.result,elapsedMs:Date.now()-start,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(encode(result)),...r};
 results.push(summary);console.log("vine-candidate "+JSON.stringify(summary));
 if(copies.size===2||results.length>=24)break;
}
console.log("vine-probe "+JSON.stringify({elapsedMs:Date.now()-started,stats,copies:[...copies],results}));
