import {jingxieLionTrial} from "../standard/jingxie-lion-pilot.ts";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {gear} from "../engine/movement.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
import type {Game,Action} from "../engine/model.ts";
export const mode=jingxieLionTrial();
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message);};
const issued=(g:Game)=>g.jingxie?.entries.find(e=>e.card===153);
const holder=(g:Game)=>issued(g)&&g.players.find(p=>p.equipment.armor===153);
const armor=(g:Game,id:number)=>{const e=g.scenario.cards[id].effect;return e.kind==="equipment"&&e.slot==="armor";};
function select(g:Game):Action{
 const q=g.prompt!,a=legalActions(g),v=perspective(g,q.actor),p=g.players[q.actor],h=holder(g);
 if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===maJunVersion);if(i>=0)return a[i];}
 if(g.jingxieTicket){const i=g.jingxieTicket.ids.indexOf(153);return a[i<0?0:i];}
 if(q.kind==="pick"&&h&&h.seat!==p.seat){
  const i=q.options.findIndex(o=>o.card===153);if(i>=0)return a[i];
 }
 if(q.kind==="play"){
  if(!issued(g)&&(p.equipment.armor===153||p.hand.includes(153))){const a0=a.find(x=>x.type==="activate"&&x.name===jingxieKey);if(a0)return a0;}
  const equip=a.find(x=>x.type==="play"&&x.card===153&&!!issued(g));if(equip)return equip;
  if(h?.seat===p.seat){const replace=a.find(x=>x.type==="play"&&x.card!==153&&armor(g,x.card));if(replace)return replace;}
  if(h&&h.seat!==p.seat){const remove=a.find(x=>x.type==="play"&&x.target===h.seat&&["过河拆桥","顺手牵羊"].includes(g.scenario.cards[x.card].name));if(remove)return remove;}
 }
 return chooseBotAction(v);
}
export function lionReplay(seed:number,limit=900,restoreTicket=true){
 let m=newMatch(mode,seed),selected=false,upgrades=0,restores=0,stale=0,transfer=0,losses:{at:number;actor:number;issuer:number;healed:number;drawn:number;wounded:boolean}[]=[],saved=false;
 const trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
 while(m.state.prompt&&trace.moves.length<limit){
  const g=m.state,q=g.prompt!,a=select(g),h=holder(g);selected ||= g.players.some(p=>p.general?.versionKey===maJunVersion);
  if(g.jingxieTicket?.ids.includes(153)&&restoreTicket&&!saved){const recovered=restore(mode,encode(m));check(JSON.stringify(project(recovered.state))===JSON.stringify(project(g)),"Actual v4 upgrade ticket restore");m=recovered;saved=true;restores++;}
  m=submit(m,a);checkState(m.state);
  if(!issued(g)&&issued(m.state)){
   const e=issued(m.state)!;check(e.issuer===q.actor&&e.at===m.state.revision&&m.state.transfers.length===0&&m.state.events.some(x=>x.seq>g.sequence&&x.type==="reveal"&&x.card===153),"Exact Lion issue receipt and reveal");
   check(!trySubmit(m,a).accepted,"Stale Lion choice refused");upgrades++;stale++;
  }
  if(issued(g)&&m.state.transfers.some(t=>t.id===153))transfer++;
  if(h&&m.state.transfers.some(t=>t.id===153&&t.src===gear(h.seat))){
   const events=m.state.events.filter(e=>e.seq>g.sequence&&"actor" in e&&e.actor===h.seat);
   const healed=events.reduce((sum,e)=>sum+(e.type==="heal"?e.amount:0),0),drawn=events.reduce((sum,e)=>sum+(e.type==="draw"?e.amount:0),0);
   losses.push({at:g.revision,actor:h.seat,issuer:issued(g)!.issuer,healed,drawn,wounded:h.hp<h.maxHp});
  }
  trace.moves.push({action:command(a),next:project(m.state)});
 }
 return {match:m,trace,selected,upgrades,restores,stale,transfer,losses};
}
