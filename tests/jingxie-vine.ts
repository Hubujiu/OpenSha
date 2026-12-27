import {jingxieVineTrial} from "../standard/jingxie-vine-pilot.ts";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
import type {Game,Action} from "../engine/model.ts";
export const mode=jingxieVineTrial();
export const isVine=(id:number|undefined)=>id===151||id===152;
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message);};
const upgraded=(g:Game,id:number|undefined)=>isVine(id)&&!!g.jingxie?.entries.some(e=>e.card===id);
const wearer=(g:Game)=>g.players.find(p=>p.life==="alive"&&upgraded(g,p.equipment.armor));
export function select(g:Game):Action{
 const q=g.prompt!,a=legalActions(g),v=perspective(g,q.actor),p=g.players[q.actor],h=wearer(g);
 if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===maJunVersion);if(i>=0)return a[i];}
 if(g.jingxieTicket){const i=g.jingxieTicket.ids.findIndex(isVine);return a[i<0?0:i];}
 if(q.kind==="play"){
  if([...p.hand,...Object.values(p.equipment)].some(id=>isVine(id)&&!upgraded(g,id))){const activate=a.find(x=>x.type==="activate"&&x.name===jingxieKey);if(activate)return activate;}
  const equip=a.find(x=>x.type==="play"&&upgraded(g,x.card));if(equip)return equip;
  if(h){
   const chain=a.find(x=>x.type==="play"&&x.target===h.seat&&(x.as??g.scenario.cards[x.card].name)==="铁索连环");if(chain)return chain;
   const normal=a.find(x=>x.type==="play"&&x.target===h.seat&&(x.as??g.scenario.cards[x.card].name)==="杀");if(normal)return normal;
  }
 }
 return chooseBotAction(v);
}
export function vineReplay(seed:number,limit=900,restoreTicket=true){
 let m=newMatch(mode,seed),selected=false,upgrades=0,restores=0,stale=0,transfer=0,saved=false;
 const prevented:{at:number;actor:number;armor:number;issuer:number;card:number;name:string;linkedBefore:boolean;linkedAfter:boolean;edits:number}[]=[],trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
 while(m.state.prompt&&trace.moves.length<limit){
  const g=m.state,q=g.prompt!,a=select(g);selected ||= g.players.some(p=>p.general?.versionKey===maJunVersion);
  if(g.jingxieTicket?.ids.some(isVine)&&restoreTicket&&!saved){const recovered=restore(mode,encode(m));check(JSON.stringify(project(recovered.state))===JSON.stringify(project(g)),"Actual v5 upgrade ticket restore");m=recovered;saved=true;restores++;}
  m=submit(m,a);checkState(m.state);
  for(const e of m.state.jingxie?.entries??[])if(isVine(e.card)&&!g.jingxie?.entries.some(t=>t.card===e.card)){
   check(e.issuer===q.actor&&e.at===m.state.revision&&m.state.transfers.length===0&&m.state.events.some(x=>x.seq>g.sequence&&x.type==="reveal"&&x.card===e.card),"Exact Vine issue receipt and reveal");
   check(!trySubmit(m,a).accepted,"Stale Vine choice refused");upgrades++;stale++;
  }
  if(g.jingxie?.entries.some(e=>isVine(e.card)&&m.state.transfers.some(t=>t.id===e.card)))transfer++;
  for(const event of m.state.events.filter(x=>x.seq>g.sequence))if(event.type==="immune"){
   const before=g.players[event.actor],after=m.state.players[event.actor],armor=before.equipment.armor,issue=g.jingxie?.entries.find(t=>t.card===armor);
   if(!isVine(armor)||!issue||after.equipment.armor!==armor)continue;
   const name=event.as??g.scenario.cards[event.card].name;
   const edits=m.state.edits[event.actor].filter(e=>e.kind===0).length;
   if(name==="铁索连环")check(!before.linked&&!after.linked&&edits===0,"Blocked entry produced a real chain change");
   prevented.push({at:g.revision,actor:event.actor,armor:armor!,issuer:issue.issuer,card:event.card,name,linkedBefore:before.linked,linkedAfter:after.linked,edits});
  }
  trace.moves.push({action:command(a),next:project(m.state)});
 }
 return {match:m,trace,selected,upgrades,stale,restores,transfer,prevented};
}
