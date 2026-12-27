import {jingxieCrossbowTrial} from "../standard/jingxie-crossbow-pilot.ts";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {distance,attackRange} from "../engine/rules.ts";
import {command,project,authorize,certify} from "../engine/kernel.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
import type {Game,Action} from "../engine/model.ts";
import type {Match} from "../engine/match.ts";
const mode=jingxieCrossbowTrial();
const assert=(ok:unknown,message:string)=>{if(!ok)throw Error(message);};
export function selectCrossbow(g:Game,decline=false):Action{
 const q=g.prompt!,v=perspective(g,q.actor),a=legalActions(g),p=g.players[q.actor],w=p.equipment.weapon;
 if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===maJunVersion);if(i>=0)return a[i];}
 if(g.jingxieTicket)return a[decline?a.length-1:0];
 if(q.kind==="play"){
  const x=a.find(x=>x.type==="activate"&&x.name===jingxieKey)??
    a.find(x=>x.type==="play"&&g.jingxie?.entries.some(e=>e.card===x.card)&&g.scenario.cards[x.card].effect.kind==="equipment")??
    a.find(x=>x.type==="play"&&x.target!==null&&(g.scenario.cards[x.card].effect.kind==="attack"||x.as==="杀")&&g.jingxie?.entries.some(e=>e.card===w)&&distance(g,p.seat,x.target)>1&&!(w!==undefined&&x.materials?.includes(w)));
  if(x)return x;
 }
 return chooseBotAction(v);
}
export function crossbowReplay(seed=0,declineFirst=false,limit=1400,restoreOnce=true){
 let m=newMatch(mode,seed),selected=false,upgrades=0,declines=0,restores=0,stale=0,far=0,damage=0,responses=0,other=0,repeat=0,rangeRejected=0,transfer=0;
 let saved=false,rangeProof=false,pending:{source:number;target:number;turn:number}|null=null;
 const trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]},farRecords:{at:number;source:number;target:number;weapon:number;distance:number;attacks:number;issuer:number}[]=[];
 while(m.state.prompt&&trace.moves.length<limit){
  const g=m.state,q=g.prompt!,p=g.players[q.actor],w=p.equipment.weapon;
  selected ||= g.players.some(t=>t.general?.versionKey===maJunVersion);
  const a=selectCrossbow(g,declineFirst&&declines===0);
  if(g.jingxieTicket){
   assert(q.kind==="pick"&&g.jingxieTicket.scope==="crossbow"&&g.jingxieTicket.ids.every(id=>id===135||id===136),"Exact private crossbow ticket");
   assert(perspective(g,(q.actor+1)%5).actions.length===0,"Other seat cannot answer");
   if(restoreOnce&&!saved){const restored=restore(mode,encode(m));assert(JSON.stringify(project(restored.state))===JSON.stringify(project(g)),"Private ticket restore");m=restored;saved=true;restores++;}
  }
  if(a.type==="play"&&a.target!==null&&w!==undefined&&g.jingxie?.entries.some(e=>e.card===w)&&distance(g,p.seat,a.target)>1&&(g.scenario.cards[a.card].effect.kind==="attack"||a.as==="杀")){
   const entry=g.jingxie!.entries.find(e=>e.card===w)!;assert(attackRange(g,p)===3,"Effective range three");assert(attackRange(g,p,w)===g.scenario.baseRange,"Paid weapon supplies no range");
   far++;if(entry.issuer!==p.seat)other++;if(g.turn.attacks>0)repeat++;
   farRecords.push({at:g.revision,source:p.seat,target:a.target,weapon:w,distance:distance(g,p.seat,a.target),attacks:g.turn.attacks,issuer:entry.issuer});
   pending={source:p.seat,target:a.target,turn:g.turn.number};
   if(!rangeProof){const before=project(g);before.jingxie={issued:[],offer:[]};try{authorize(before,command(a));}catch{rangeRejected++;}rangeProof=true;}
  }
  m=submit(m,a);checkState(m.state);
  if(g.jingxieTicket){
   assert(trySubmit(m,a).accepted===false,"Stale pick rejected");stale++;
   if(a.type==="choose"&&a.index===g.jingxieTicket.ids.length){declines++;assert(m.state.jingxie?.entries.length===g.jingxie?.entries.length,"Decline created no overlay");}
   else{
    const received=m.state.jingxie?.entries.find(e=>!g.jingxie?.entries.some(t=>t.card===e.card));assert(received?.issuer===q.actor&&received.at===m.state.revision,"Exact physical issue receipt");
    assert(m.state.transfers.length===0,"Presentation does not move cards");
    assert(m.state.events.some(e=>e.seq>g.sequence&&e.type==="reveal"&&e.actor===q.actor&&e.card===received!.card),"Physical reveal");upgrades++;
   }
  }
  for(const e of m.state.events.filter(e=>e.seq>g.sequence))if(pending&&e.turn===pending.turn){
   if(e.type==="damage"&&e.source===pending.source&&e.actor===pending.target)damage++;
   if(e.type==="respond"&&e.actor===pending.target)responses++;
  }
  if(pending&&(m.state.prompt?.kind==="play"||m.state.turn.number!==pending.turn||m.state.result))pending=null;
  if(g.jingxie?.entries.some(e=>m.state.transfers.some(x=>x.id===e.card)))transfer++;
  trace.moves.push({action:command(a),next:project(m.state)});
 }
 return {match:m,trace,selected,upgrades,declines,restores,stale,far,damage,responses,other,repeat,rangeRejected,transfer,farRecords};
}
export {mode};
