import {jingxieShieldTrial} from "../standard/jingxie-shield-pilot.ts";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {printed} from "../engine/abilities/filters.ts";
import {item} from "../engine/rules.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
import type {Game,Action} from "../engine/model.ts";
import type {Suit} from "../engine/cards.ts";
const mode=jingxieShieldTrial();
const demand=(ok:unknown,why:string)=>{if(!ok)throw Error(why);};
function slash(g:Game,x:Action):x is Extract<Action,{type:"play"}>{return x.type==="play"&&x.target!==null&&(g.scenario.cards[x.card].effect.kind==="attack"||["杀","火杀","雷杀"].includes(x.as??""));}
export function selectShield(g:Game){
 const q=g.prompt!,v=perspective(g,q.actor),a=legalActions(g),p=g.players[q.actor];
 if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===maJunVersion);if(i>=0)return a[i];}
 if(g.jingxieTicket)return a[Math.max(0,g.jingxieTicket.ids.indexOf(150))];
 if(q.kind==="play"){
  const act=a.find(x=>x.type==="activate"&&x.name===jingxieKey);if(act)return act;
  const armor=a.find(x=>x.type==="play"&&x.card===150&&g.jingxie?.entries.some(e=>e.card===150));if(armor)return armor;
  if(g.jingxie?.entries.some(e=>e.card===150)){
   const possible=a.filter(x=>slash(g,x)&&g.players[x.target!].equipment.armor===150&&(x.materials??[x.card]).length===1) as Extract<Action,{type:"play"}>[];
   const suit=(x:Extract<Action,{type:"play"}>)=>printed(g,p,(x.materials??[x.card])[0]).suit;
   const atk=possible.find(x=>suit(x)==="♥")??possible.find(x=>suit(x)==="♦")??possible[0];if(atk)return atk;
  }
 }
 return chooseBotAction(v);
}
type AttackReceipt={at:number;source:number;target:number;card:number;suit:Suit;issuer:number;bypass:boolean;armorActive:boolean;immune:boolean;damage:boolean};
export function shieldReplay(seed:number,limit=1500,restoreTicket=true){
 let m=newMatch(mode,seed),upgrades=0,stale=0,restores=0,selected=false,transfer=0,saved=false;
 let pending:AttackReceipt|null=null;const attacks:AttackReceipt[]=[],trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
 while(m.state.prompt&&trace.moves.length<limit){
  const g=m.state,q=g.prompt!,p=g.players[q.actor],a=selectShield(g);
  selected ||= g.players.some(t=>t.general?.versionKey===maJunVersion);
  if(g.jingxieTicket?.ids.includes(150)&&restoreTicket&&!saved){const recovered=restore(mode,encode(m));demand(JSON.stringify(project(recovered.state))===JSON.stringify(project(g)),"Actual v2 private ticket restored");m=recovered;saved=true;restores++;}
  const issue=g.jingxie?.entries.find(e=>e.card===150);
  if(issue&&slash(g,a)&&g.players[a.target!].equipment.armor===150&&(a.materials??[a.card]).length===1){
   const suit=printed(g,p,(a.materials??[a.card])[0]).suit;
   pending={at:g.revision,source:p.seat,target:a.target!,card:a.card,suit,issuer:issue.issuer,bypass:item(g,p,"weapon")==="青釭剑",armorActive:item(g,g.players[a.target!],"armor")==="仁王盾",immune:false,damage:false};
  }
  m=submit(m,a);checkState(m.state);
  if(!issue&&m.state.jingxie?.entries.some(e=>e.card===150)){
   const entry=m.state.jingxie!.entries.find(e=>e.card===150)!;demand(entry.issuer===q.actor&&entry.at===m.state.revision,"Shield source receipt");upgrades++;
   demand(m.state.transfers.length===0&&m.state.events.some(e=>e.seq>g.sequence&&e.type==="reveal"&&e.card===150),"Upgrade actual reveal without physical move");
   demand(trySubmit(m,a).accepted===false,"Stale shield pick refused");stale++;
  }
  if(issue&&m.state.transfers.some(x=>x.id===150))transfer++;
  if(pending){
   for(const e of m.state.events.filter(e=>e.seq>g.sequence)){
    if(e.type==="immune"&&e.actor===pending.target&&e.card===pending.card)pending.immune=true;
    if(e.type==="damage"&&e.actor===pending.target&&e.source===pending.source)pending.damage=true;
   }
   if(m.state.prompt?.kind==="play"||m.state.turn.number!==g.turn.number||m.state.result){
    const expected=pending.armorActive&&!pending.bypass&&pending.suit!=="♦";
    demand(pending.immune===expected&&(!expected||!pending.damage),"Actual shield settlement did not match precise suit/bypass predicate");attacks.push(pending);pending=null;
   }
  }
  trace.moves.push({action:command(a),next:project(m.state)});
 }
 return {match:m,trace,selected,upgrades,restores,stale,transfer,attacks};
}
export {mode};
