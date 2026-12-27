import type {Action,Game} from "../model.ts";
import {exactSeat} from "./h112.ts";
import {muted} from "./loadout.ts";
import {printed} from "./filters.ts";
import {isBlack} from "../cards.ts";
import {deck,move,processCard,receive,table} from "../movement.ts";
import {emit,remove} from "../zones.ts";
import {legalActions,sameAction} from "../rules.ts";
import {commit} from "../use.ts";
import {lose} from "../damage.ts";

const key="msgs-3412-classic";
type Choice="draw"|"red";
type State={owner:number;versionKey:string;matchId:string;
  blessing?:{turn:number;choice:Choice|null;bonus:number;spent:boolean};
  banquet?:{turn:number;target:number|null}};
type Trial=Game & {h112c?:State};
export function bindC(g:Trial,owner:number,versionKey:string,matchId:string){
  if(g.h112c || g.result || g.draft || g.scenario.contest || (!g.scenario.identity && !g.scenario.training) ||
    !Number.isSafeInteger(owner) || typeof matchId!=="string" || !matchId.trim() ||
    versionKey!==key || !exactSeat(g,owner,key))return false;
  g.h112c={owner,versionKey,matchId};
  return true;
}
function gate(g:Trial,owner:number,name:"福绵"|"怠宴"){
  const s=g.h112c,p=g.players[owner];
  if(s?.owner===owner && s.versionKey===key && exactSeat(g,owner,key) && g.turn.seat===owner &&
    !g.result && !g.draft && !g.scenario.contest && p.life==="alive" &&
    !p.concealed && !muted(p) && p.withheld!==name)return s;
}
function announce(g:Trial,actor:number,name:"福绵"|"怠宴"){
  const origin={versionKey:key,skillId:name==="福绵"?"sk-3413":"sk-3414",sourceId:"printed",branchId:"base"};
  const event={type:"skill" as const,actor,name,origin};
  emit(g,event);
}
function phase(g:Game,actor:number,name:"prepare"|"end",seq:number){
  const e=g.events.at(-1);
  return seq===g.sequence && g.turn.phase===name && !g.turn.skipped.includes(name) &&
    e?.type==="phase" && e.phase===name && e.actor===actor && e.turn===g.turn.number && e.seq===seq;
}
// Compare only with the previous personal turn. Missing history never creates
// a bonus. A skipped or declined turn breaks the sequence.
function previous(g:Game,actor:number){
  return g.events.findLast(e=>e.type==="turn" && e.actor===actor && e.turn<g.turn.number)?.turn;
}
// Host-only validation against a trusted complete Game, not a public view.
export function saveC(g:Trial){
  const s=g.h112c;
  if(s && exactSeat(g,s.owner,key))return JSON.stringify([s,g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.prompt,g.stack,g.transfers,g.drawPile,g.players.map(p=>[p.life,p.hp,p.hand,p.equipment])]);
}
export function restoreC(g:Trial,raw:string){
  if(typeof raw==="string" && raw===saveC(g))return JSON.parse(raw)[0] as State;
}
export function fumian(g:Trial,owner:number,choice:Choice|null,seq=g.sequence){
  const s=gate(g,owner,"福绵"),last=s?.blessing;
  if(!s || !phase(g,owner,"prepare",seq) || last?.turn===g.turn.number ||
    (choice!==null && choice!=="draw" && choice!=="red"))return 0;
  // Changing options earns +2 this time and resets the remembered choice.
  const changed=!!choice && !!last?.choice && last.bonus===1 &&
    last.turn===previous(g,owner) && last.choice!==choice;
  const bonus=choice===null?0:changed?2:1;
  g.h112c={...s,blessing:{turn:g.turn.number,choice,bonus,spent:false}};
  if(choice!==null)announce(g,owner,"福绵");
  return bonus;
}
export function fumianDraw(g:Trial,owner:number){
  const s=gate(g,owner,"福绵"),b=s?.blessing;
  if(!s || !b || b.spent || b.turn!==g.turn.number || b.choice!=="draw" ||
    g.turn.phase!=="draw" || g.turn.skipped.includes("draw"))return 0;
  g.h112c={...s,blessing:{...b,spent:true}};
  return b.bonus;
}
// Validate the original action and every extra target independently. No
// extension for globally targeted effects, borrowed victims or equipment.
export function fumianRed(g:Trial,owner:number,raw:string,a:Action,extras:number[]){
  const s=gate(g,owner,"福绵"),b=s?.blessing;
  if(!s || !b || b.spent || b.turn!==g.turn.number || b.choice!=="red" || !restoreC(g,raw) ||
    g.prompt?.kind!=="play" || g.prompt.actor!==owner || !Array.isArray(extras) ||
    !extras.length || extras.length>b.bonus || new Set(extras).size!==extras.length)return false;
  const list=legalActions(g),base=list.find(x=>sameAction(x,a));
  if(base?.type!=="play" || base.target===null || base.as || base.materials)return false;
  const face=printed(g,g.players[owner],base.card);
  if(isBlack(face) || !["attack","challenge","remove","status","fireAttack"].includes(face.effect.kind))return false;
  if(extras.some(t=>t===base.target || base.extra?.includes(t) || !list.some(x=>
    x.type==="play" && x.card===base.card && !x.as && x.target===t && !x.extra)))return false;
  g.h112c={...s,blessing:{...b,spent:true}};
  g.prompt=null;
  commit(g,{actor:owner,card:base.card,target:base.target,extra:[...base.extra??[],...extras]});
  return true;
}

export function daiyan(g:Trial,owner:number,target:number|null,seq=g.sequence){
  const s=gate(g,owner,"怠宴"),last=s?.banquet;
  if(!s || !phase(g,owner,"end",seq) || last?.turn===g.turn.number ||
    target!==null && (!Number.isSafeInteger(target) || target===owner || g.players[target]?.life!=="alive"))return false;
  g.h112c={...s,banquet:{turn:g.turn.number,target}};
  if(target===null)return false;
  const repeated=last?.target===target && last.turn===previous(g,owner);
  announce(g,owner,"怠宴");
  const id=g.drawPile.findLast(i=>{
    const c=g.scenario.cards[i];
    return c.family==="基本" && c.suit==="♥";
  });
  if(id!==undefined){
    const skipped:number[]=[];
    while(g.drawPile.at(-1)!==id){
      const c=g.drawPile.pop()!;
      processCard(g,c,deck);skipped.push(c);
    }
    g.drawPile.pop();
    receive(g,g.players[target],id,deck);
    for(const c of skipped.reverse()){
      remove(g.resolving,c);move(g,c,table,deck);g.drawPile.push(c);
    }
  }
  if(repeated)lose(g,{kind:"loseHp",target,amount:1});
  return true;
}
