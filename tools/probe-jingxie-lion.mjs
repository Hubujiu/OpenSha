import {lionReplay} from "../tests/jingxie-lion.ts";
import {gear} from "../engine/movement.ts";
import {createHash} from "node:crypto";
import {encode} from "../engine/index.ts";
const hash=x=>createHash("sha256").update(x).digest("hex");
for(const seed of [68,156,668,687]){
 const {match,trace,...r}=lionReplay(seed);
 const summary={seed,steps:trace.moves.length,winner:match.state.result,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(encode(match)),losses:r.losses.map(loss=>{
  const n=trace.moves.findIndex(x=>x.next.revision===loss.at+1);
  if(n<0)throw Error("missing exact loss revision");
  const prior=n===0?trace.initial:trace.moves[n-1].next,ev=trace.moves[n],next=ev.next,seat=loss.actor,p=prior.people[seat],q=next.people[seat];
  return {...loss,before:{hp:p.hp,cap:p.cap,life:p.life,phase:prior.phase,prompt:prior.prompt,seat:prior.actor,owner:prior.owner,armor:p.equipment.includes(153),result:prior.result},
    after:{hp:q.hp,cap:q.cap,life:q.life,phase:next.phase,prompt:next.prompt,result:next.result,armor:q.equipment.includes(153),changes:q.changes,deaths:next.deaths,departures:next.transfers.filter(x=>x.id===153&&x.src===gear(seat)),drawReceiptCount:next.transfers.filter(x=>x.dst===3+4*seat&&x.src===0).length},command:{kind:ev.action.kind,choice:ev.action.choice,actor:ev.action.actor}};
 })};console.log("lion-loss "+JSON.stringify(summary));
}
