import {jingxieBaguaTrial} from "../standard/jingxie-bagua-pilot.ts";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {printed} from "../engine/abilities/filters.ts";
import {item} from "../engine/rules.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
import type {Game,Action} from "../engine/model.ts";
import type {Suit} from "../engine/cards.ts";
const mode=jingxieBaguaTrial(),isBagua=(id:number|undefined)=>id===148||id===149;
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message);};
function equippedUpgrade(g:Game,seat:number){const id=g.players[seat].equipment.armor;return isBagua(id)&&g.jingxie?.entries.some(e=>e.card===id);}
export function selectBagua(g:Game):Action{
 const q=g.prompt!,v=perspective(g,q.actor),a=legalActions(g),p=g.players[q.actor];
 if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===maJunVersion);if(i>=0)return a[i];}
 if(g.jingxieTicket)return a[Math.max(0,g.jingxieTicket.ids.findIndex(isBagua))];
 if(q.kind==="pick"){
  const k=q.options.findIndex(o=>o.steps.some(e=>e.kind==="judgeStart"&&e.judge.jingxieBagua!==undefined));if(k>=0)return a[k];
  if(q.title.startsWith("鬼才")||q.title.startsWith("鬼道"))return a.at(-1)!;
  if(q.title==="护驾"&&g.players.some(t=>t.seat!==p.seat&&equippedUpgrade(g,t.seat)))return a[0];
  if(q.title==="护驾"&&equippedUpgrade(g,p.seat))return a.at(-1)!;
 }
 if(q.kind==="evade"&&g.players.some(t=>t.seat!==p.seat&&equippedUpgrade(g,t.seat))){const help=a.find(x=>x.type==="activate"&&x.name==="护驾");if(help)return help;}
 if(q.kind==="play"){
  const act=a.find(x=>x.type==="activate"&&x.name===jingxieKey);if(act)return act;
  const armor=a.find(x=>x.type==="play"&&isBagua(x.card)&&g.jingxie?.entries.some(e=>e.card===x.card));if(armor)return armor;
  const attack=a.find(x=>x.type==="play"&&x.target!==null&&equippedUpgrade(g,x.target)&&(g.scenario.cards[x.card].effect.kind==="attack"||["杀","火杀","雷杀"].includes(x.as??""))&&item(g,p,"weapon")!=="青釭剑");if(attack)return attack;
 }
 return chooseBotAction(v);
}
type Judgment={at:number;actor:number;issuer:number;armor:number;card:number;suit:Suit;success:boolean;next:string|null;assist:boolean};
export function baguaReplay(seed:number,limit=1500,restoreTicket=true){
 let m=newMatch(mode,seed),selected=false,upgrades=0,stale=0,restores=0,transfer=0,saved=false,judgeSaved=false,assistant=false;
 const judgments:Judgment[]=[],trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
 while(m.state.prompt&&trace.moves.length<limit){
  const g=m.state,q=g.prompt!,a=selectBagua(g);selected ||= g.players.some(p=>p.general?.versionKey===maJunVersion);
  if(g.jingxieTicket?.ids.some(isBagua)&&restoreTicket&&!saved){const recovered=restore(mode,encode(m));check(JSON.stringify(project(recovered.state))===JSON.stringify(project(g)),"Actual v3 upgrade ticket restore");m=recovered;saved=true;restores++;}
  if(q.kind==="pick"&&a.type==="choose"&&q.options[a.index]?.steps.some(e=>e.kind==="judgeStart"&&e.judge.jingxieBagua!==undefined)){
   assistant=q.title==="护驾 · 八卦阵";
   if(restoreTicket&&!judgeSaved){const recovered=restore(mode,encode(m));check(JSON.stringify(recovered.state.prompt)===JSON.stringify(g.prompt),"Actual private sealed judge reopen");m=recovered;judgeSaved=true;restores++;}
  }
  m=submit(m,a);checkState(m.state);
  for(const e of m.state.jingxie?.entries??[])if(isBagua(e.card)&&!g.jingxie?.entries.some(t=>t.card===e.card)){
   check(e.issuer===q.actor&&e.at===m.state.revision&&m.state.transfers.length===0&&m.state.events.some(x=>x.seq>g.sequence&&x.type==="reveal"&&x.card===e.card),"Exact Bagua issue receipt and reveal");
   check(trySubmit(m,a).accepted===false,"Stale Bagua pick refused");upgrades++;stale++;
  }
  if(g.jingxie?.entries.some(e=>isBagua(e.card)&&m.state.transfers.some(t=>t.id===e.card)))transfer++;
  for(const e of m.state.events.filter(x=>x.seq>g.sequence))if(e.type==="judge"&&e.jingxieArmor!==undefined){
   const issue=m.state.jingxie?.entries.find(x=>x.card===e.jingxieArmor),suit=printed(m.state,m.state.players[e.actor],e.card).suit;
   check(issue&&isBagua(issue.card)&&e.success===(suit!=="♠"),"Actual final effective non-spade judgment resolution");
   judgments.push({at:g.revision,actor:e.actor,issuer:issue!.issuer,armor:e.jingxieArmor,card:e.card,suit,success:e.success!,next:m.state.prompt?.kind??null,assist:assistant});assistant=false;
  }
  trace.moves.push({action:command(a),next:project(m.state)});
 }
 return {match:m,trace,selected,upgrades,stale,restores,transfer,judgments};
}
export {mode};
