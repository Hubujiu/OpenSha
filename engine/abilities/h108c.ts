import {exactSeat} from "./h108.ts";
// Isolated classic identity fixtures. A trusted host owns binding and choice
// checkpoints. Never serialize this extension into a public perspective.
import type {Action,DamageEffect,Game} from "../model.ts";
import {isBlack} from "../cards.ts";
import {playChoices,legalActions,responses,sameAction} from "../rules.ts";
import {canGift} from "../ruleset/permissions.ts";
import {deck,gear,hand,move,processCard,receive,table} from "../movement.ts";
import {detach,draw,emit,remove} from "../zones.ts";
import {heal,lose} from "../damage.ts";
import {commit} from "../use.ts";
import {answer} from "../responses.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";

export const h108c=[
  {versionKey:"msgs-2213-classic",revision:35799,hp:2,maxHp:6,skills:{"仁释":"sk-2240","武缘":"sk-2241","怀子":"sk-2242"}},
  {versionKey:"msgs-2481-classic",revision:39112,hp:3,maxHp:3,skills:{"祈禳":"sk-2482","羽化":"sk-2483"}},
  {versionKey:"msgs-2468-classic",revision:24282,hp:4,maxHp:4,skills:{"翊赞":"sk-2469","龙渊":"sk-2470"}},
] as const;
export type State={owner:number;versionKey:string;matchId:string;uses:number;awake:boolean;prayed?:string;marked:number[]};
type Trial=Game & {h108c?:State};
function modeC(g:Game,key:string){return !g.scenario.contest ? !!(g.scenario.identity || g.scenario.training) : g.scenario.contest==="pairs" && key==="msgs-2468-classic" && g.scenario.ranked?.versionKey===key;}
export function bindC(g:Trial,owner:number,versionKey:string,matchId:string){
  if(!exactSeat(g,owner,versionKey) || g.h108c || g.result!==null || g.draft || !modeC(g,versionKey) ||
    !Number.isSafeInteger(owner) || g.players[owner]?.seat!==owner || !h108c.some(r=>r.versionKey===versionKey) ||
    typeof matchId!=="string" || !matchId.trim())return false;
  g.h108c={owner,versionKey,matchId,uses:0,awake:false,marked:[]};
  return true;
}
function gate(g:Trial,actor:number,name:string){
  const s=g.h108c,p=g.players[actor];
  if(!s || !exactSeat(g,actor,s.versionKey) || s.owner!==actor || !p || p.life==="dead" || p.concealed || muted(p) || p.withheld===name ||
    g.result!==null || g.draft || !modeC(g,s.versionKey))return;
  const row=h108c.find(r=>r.versionKey===s.versionKey);
  if(row && Object.hasOwn(row.skills,name))return s;
}
function announce(g:Trial,name:string){
  const {owner:actor,versionKey}=g.h108c!;
  const row=h108c.find(r=>r.versionKey===versionKey)!;
  const skillId=(row.skills as Record<string,string>)[name];
  const event={type:"skill" as const,actor,name,origin:{versionKey,skillId,sourceId:"printed" as const,branchId:"base"}};
  emit(g,event);
}
// Compare against the trusted private snapshot, never accept a client counter.
export function saveC(g:Trial){
  if(g.h108c)return JSON.stringify([g.scenario.id,g.seed,g.revision,g.sequence,g.turn.number,g.turn.phase,
    g.prompt,g.h108c,g.turn,g.stack,g.transfers,g.drawPile,g.players.map(p=>[p.hp,p.maxHp,p.life,p.hand,p.equipment])]);
}
export function restoreC(g:Trial,raw:string){
  return typeof raw==="string" && raw===saveC(g)?JSON.parse(raw)[7] as State:undefined;
}

function trick(g:Game,id:number){
  const f=g.scenario.cards[id]?.family;
  return f==="锦囊" || f==="延时";
}
export function pray(g:Trial,actor:number,accept:boolean,seq=g.sequence){
  const s=gate(g,actor,"祈禳"),entry=g.transfers.filter(t=>t.dst===gear(actor)).at(-1);
  if(!s || typeof accept!=="boolean" || seq!==g.sequence || !entry ||
     !Object.values(g.players[actor].equipment).includes(entry.id))return false;
  const key=[g.revision,g.transfers.indexOf(entry),entry.id].join("/");
  if(s.prayed===key)return false;
  g.h108c={...s,prayed:key};
  if(!accept)return "declined";
  const id=g.drawPile.findLast(c=>trick(g,c));
  if(id===undefined)return "empty";
  announce(g,"祈禳");
  const skipped:number[]=[];
  while(g.drawPile.at(-1)!==id){
    const c=g.drawPile.pop()!;
    processCard(g,c,deck);skipped.push(c);
  }
  g.drawPile.pop();
  receive(g,g.players[actor],id,deck);
  for(const c of skipped.reverse()){remove(g.resolving,c);move(g,c,table,deck);g.drawPile.push(c)}
  g.h108c.marked=[...new Set([...s.marked,id])];
  return "gained";
}
// Call for every physical departure from this hand, including a gift or a
// discard. Only an actual, unconverted use earns the draw.
export function prayerLoss(g:Trial,actor:number,id:number){
  const s=g.h108c,t=g.transfers.filter(t=>t.id===id && t.src===hand(actor)).at(-1);
  if(!s || s.owner!==actor || !s.marked.includes(id) || !t)return false;
  g.h108c={...s,marked:s.marked.filter(c=>c!==id)};
  const e=g.events.at(-1);
  if(t.dst!==table || !gate(g,actor,"祈禳") || e?.type!=="play" || e.actor!==actor || e.card!==id || e.as)return false;
  draw(g,g.players[actor],1);
  return true;
}
export function prayerPlays(g:Trial,actor:number,id:number){
  const s=gate(g,actor,"祈禳"),c=g.scenario.cards[id];
  if(!s?.marked.includes(id) || !g.players[actor].hand.includes(id) || g.prompt?.kind!=="play" ||
    g.prompt.actor!==actor || !trick(g,id))return [];
  const cards=g.scenario.cards.slice();
  if(c.effect.kind==="delay" || c.effect.kind==="remove")cards[id]={...c,effect:{...c.effect,distance:undefined}};
  return legalActions({...g,scenario:{...g.scenario,cards}}).filter(a=>a.type==="play" && a.card===id && !a.as);
}
export function handLimit(g:Trial,actor:number){
  const p=g.players[actor];
  if(gate(g,actor,"怀子"))return {limit:p.maxHp,counted:p.hand.slice()};
  if(gate(g,actor,"羽化"))return {limit:p.hp,counted:p.hand.filter(id=>g.scenario.cards[id].family==="基本")};
}
function phase(g:Game,actor:number,name:"end"|"prepare"){
  const e=g.events.at(-1);
  return !g.prompt && g.turn.seat===actor && g.turn.phase===name && !g.turn.skipped.includes(name) &&
    e?.type==="phase" && e.actor===actor && e.phase===name && e.seq===g.sequence && e.turn===g.turn.number;
}
// Owner-only. Arrays are ordered by next draw from the respective edge.
export function featherView(g:Trial,actor:number){
  if(!gate(g,actor,"羽化") || !phase(g,actor,"end"))return;
  const p=g.players[actor];
  if(p.hand.length<=p.hp)return;
  const n=new Set(p.hand.map(id=>trick(g,id)?"锦囊":g.scenario.cards[id].family)).size;
  if(n && g.drawPile.length>=n)return g.drawPile.slice(-n).reverse();
}
export function feather(g:Trial,actor:number,raw:string,top:number[],bottom:number[]){
  const cards=featherView(g,actor);
  if(!cards || !restoreC(g,raw) || !Array.isArray(top) || !Array.isArray(bottom))return false;
  const chosen=[...top,...bottom];
  if(chosen.length!==cards.length || !cards.every(c=>chosen.includes(c)))return false;
  announce(g,"羽化");
  for(const id of cards){g.drawPile.pop();move(g,id,deck,table)}
  for(const id of top.slice().reverse()){move(g,id,table,deck);g.drawPile.push(id)}
  for(const id of bottom.slice().reverse()){move(g,id,table,deck,true);g.drawPile.unshift(id)}
  return true;
}

export function giftSlash(g:Trial,actor:number,raw:string,target:number|null,id:number){
  const p=g.players[actor],e=g.scenario.cards[id]?.effect;
  if(!gate(g,actor,"武缘") || !restoreC(g,raw) || target===null || target===actor ||
    !Number.isSafeInteger(target) || g.players[target]?.life!=="alive" || !p.hand.includes(id) ||
    g.prompt?.kind!=="play" || g.prompt.actor!==actor || g.turn.phase!=="play" || g.turn.seat!==actor ||
    g.turn.flags.includes("武缘") || e.kind!=="attack" || e.aim!=="other" || !canGift(g,actor,id))return false;
  const t=g.players[target];
  announce(g,"武缘");
  g.turn.flags.push("武缘");
  receive(g,t,id,detach(g,p,id));
  heal(g,p,1);draw(g,t,1);
  if(!isBlack(g.scenario.cards[id]))heal(g,t,1);
  if(e.nature!=="normal")draw(g,t,1);
  return true;
}
// The host calls once with the actual pending damage, before applying HP loss.
// A true return consumes that hit even if its card already left processing.
export function preventSlash(g:Trial,hit:DamageEffect){
  const p=g.players[hit.target];
  if(!gate(g,hit.target,"仁释") || hit.kind!=="damage" || !hit.slash || hit.propagated ||
    hit.damage<=0 || p.hp>=p.maxHp)return false;
  const ids=hit.materials??(hit.card===undefined?[]:[hit.card]);
  announce(g,"仁释");
  for(const id of ids)if(g.resolving.includes(id)){
    remove(g.resolving,id);receive(g,p,id,table);
  }
  lose(g,{kind:"loseMaxHp",amount:1,target:hit.target});
  return true;
}

const via="msgs-2468-classic/sk-2469";
export function startYizan(g:Game){
  if(!(g.scenario.identity || (g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey==="msgs-2468-classic")) || g.h108c)return;
  const p=g.players.find(p=>p.general?.versionKey==="msgs-2468-classic");
  if(p && !bindC(g,p.seat,"msgs-2468-classic",g.scenario.id))throw Error("Unbound 翊赞");
}

export function recordYizan(g:Game,actor:number){
  const s=gate(g,actor,"翊赞");
  if(!s)throw Error("Invalid 翊赞 owner");
  g.h108c={...s,uses:s.uses+1};
  announce(g,"翊赞");
}

// Include actual equipment costs in the normal card/response legality pass.
// Hand pairs use the opposite order from Spear, so even the existing
// material-based selection menu keeps the two otherwise identical uses apart.
export function yizanForms(g:Game,actor:number){
  const s=gate(g,actor,"翊赞"),p=g.players[actor];
  if(!s || g.turn.lockedHand===actor)return [];
  const pool=owned(p),basics=[...new Set(g.scenario.cards.filter(c=>c.family==="基本").map(c=>c.name))];
  const sets=s.awake?pool.map(i=>[i]):pool.flatMap((a,i)=>pool.slice(i+1).map(b=>g.scenario.identity || g.scenario.ranked?.versionKey==="msgs-2468-classic" || !p.hand.includes(b)?[b,a]:[a,b]));
  return sets.filter(ids=>ids.some(id=>g.scenario.cards[id].family==="基本"))
    .flatMap(materials=>basics.map(as=>({as,card:materials[0],materials,via} as const)));
}

export function yizanChoices(g:Trial,actor:number,ids:number[]):Action[]{
  const q=g.prompt;
  if(!q || q.actor!==actor || !Array.isArray(ids) || new Set(ids).size!==ids.length ||
    q.kind==="draft" || q.kind==="discard" || q.kind==="pick")return [];
  const inputs=yizanForms(g,actor).filter(m=>m.materials.length===ids.length && ids.every(id=>m.materials.includes(id)));
  if(q.kind!=="play")return responses(g,q,inputs);
  const out:Action[]=[];
  playChoices(g,g.players[actor],inputs,out,false);
  return out;
}
export function yizan(g:Trial,actor:number,raw:string,selection:Action|null){
  if(!selection || !restoreC(g,raw) || (selection.type!=="play" && selection.type!=="respond"))return false;
  const a=yizanChoices(g,actor,selection.materials??[]).find(x=>sameAction(x,selection)),q=g.prompt;
  if(!a || !q || q.kind==="draft" || q.kind==="discard" || q.kind==="pick" ||
    (a.type!=="play" && a.type!=="respond"))return false;
  g.prompt=null;
  recordYizan(g,actor);
  if(a.type==="play")commit(g,{actor,card:a.card,target:a.target,extra:a.extra,as:a.as,materials:a.materials});
  else if(q.kind!=="play")answer(g,q,a);
  return true;
}
export function awaken(g:Trial,actor:number){
  const s=gate(g,actor,"龙渊");
  if(!s || s.awake || s.uses<3 || !phase(g,actor,"prepare"))return false;
  announce(g,"龙渊");
  g.h108c={...s,awake:true};
  return true;
}
