import type { Game, Use } from "../model.ts";
import { deck, move, processCard, receive, table } from "../movement.ts";
import { def, draw, emit, remove, takeTop } from "../zones.ts";
import { dispatch } from "../triggers.ts";
import { loseOne, others } from "./jobs.ts";
import { muted } from "./loadout.ts";

// BWIKI 17491@43492, 17626@43515 and 17624@43517. No preview-only 乘势.
export const zhugezhan={
  versionKey:"msgs-17491-classic",name:"界诸葛瞻",version:"经典",
  skills:{"sk-17626":"罪论","sk-17624":"父荫"},
} as const;
function cue(skillId:keyof typeof zhugezhan.skills,branchId:"prepare"|"gain"|"penalty"|"both"|"ward"){
  return {kind:"skill",versionKey:zhugezhan.versionKey,sourceId:"printed",skillId,branchId} as const;
}

// Private match continuation. The host pauses the end phase until settlement.
// Discard this round's preview after settlement; never put it in a public event.
export type ZhanState={
  actor:number;versionKey:string;
  prepareTurn?:number;drawn?:number;endTurn?:number;
  preview?:{cards:number[];score:number;record:number};
  wardTurn?:number;lastTarget?:number;
};
function enabled(g:Game,s:ZhanState){
  const p=g.players[s.actor];
  return s.versionKey===zhugezhan.versionKey&&p?.life==="alive"&&
    !p.concealed&&!muted(p)&&g.result===null;
}
function ownPhase(g:Game,s:ZhanState,at:number,phase:"prepare"|"end"){
  const p=g.players[s.actor];
  return enabled(g,s)&&at===g.revision&&!p.pressure&&p.withheld!=="罪论"&&
    g.turn.seat===s.actor&&g.turn.phase===phase&&!g.turn.skipped.includes(phase);
}

// Declining is different from recording zero. Record actual draws if the
// stock and waste together contain fewer than the selected number of cards.
export function zuilunPrepare(g:Game,s:ZhanState,at:number,n:number|null){
  if(!ownPhase(g,s,at,"prepare")||s.prepareTurn===g.turn.number||s.preview||
      n!==null&&(!Number.isInteger(n)||n<0||n>3))return;
  s.prepareTurn=g.turn.number;
  delete s.drawn;
  if(n===null)return;
  const p=g.players[s.actor],before=p.hand.length;
  if(n)draw(g,p,n);
  s.drawn=p.hand.length-before;
  return cue("sk-17626","prepare");
}

// Training already tracks actual harm and discards throughout the turn.
// Both published inequalities are inclusive: equality activates BOTH clauses.
export function zuilunEnd(g:Game,s:ZhanState,at:number){
  if(!ownPhase(g,s,at,"end")||s.prepareTurn!==g.turn.number||s.drawn===undefined||
    s.endTurn===g.turn.number||s.preview)return false;
  const p=g.players[s.actor];
  const score=Number(others(g,p).every(t=>t.hand.length>=p.hand.length))+
    Number((g.turn.harm??0)>0)+Number(!g.turn.threw);
  const cards:number[]=[];
  for(let i=0;i<3;i++){
    const id=takeTop(g);
    if(id===null)break;
    processCard(g,id,deck);
    cards.push(id);
  }
  s.endTurn=g.turn.number;
  s.preview={score,record:s.drawn,cards};
  return true;
}
export function zuilunChoices(s:ZhanState,viewer:number){
  const w=s.preview;
  if(!w||s.actor!==viewer||s.versionKey!==zhugezhan.versionKey)return;
  return {cards:w.cards.slice(),limit:w.score>=w.record?Math.min(w.score,w.cards.length):0,
    penalty:w.score<=w.record};
}

// top is supplied next draw first. When below the record the text grants
// no right to reorder, so require the original order as well as zero gains.
// Push returned HP-loss steps in execution order through the host resolver.
export function finishZuilun(g:Game,s:ZhanState,actor:number,at:number,
    keep:readonly number[],top:readonly number[],target:number|null){
  const w=s.preview,q=zuilunChoices(s,actor);
  if(!w||!q||!ownPhase(g,s,at,"end")||s.endTurn!==g.turn.number||
      keep.length>q.limit||w.score<w.record&&top.some((c,i)=>w.cards[i]!==c))return;
  const all=[...keep,...top];
  if(all.length!==w.cards.length||new Set(all).size!==all.length||
      all.some(c=>!w.cards.includes(c)||!g.resolving.includes(c)))return;
  const eligible=others(g,g.players[actor]);
  if(q.penalty&&eligible.length?!eligible.some(p=>p.seat===target):target!==null)return;
  delete s.preview;
  for(const id of top.slice().reverse()){
    remove(g.resolving,id);
    move(g,id,table,deck);
    g.drawPile.push(id);
  }
  for(const id of keep){
    remove(g.resolving,id);
    receive(g,g.players[actor],id,table,false);
  }
  if(keep.length)dispatch(g,{point:"获得牌后",actor,amount:keep.length});
  const effects=q.penalty?[loseOne(actor),...(target===null?[]:[loseOne(target)])]:[];
  return {address:cue("sk-17626",w.score===w.record?"both":q.penalty?"penalty":"gain"),effects};
}

// On the confirmed target window, after costs, before this seat's card effect.
// Use the monotonic target sequence, not a card ID. The host skips only this
// target when the returned address is present. A failed comparison does not
// spend the turn's immunity, unlike the legacy first-target skill.
export function fuyin(g:Game,s:ZhanState,at:number,targetSeq:number,u:Use){
  const p=g.players[s.actor],source=g.players[u.actor];
  if(!enabled(g,s)||at!==g.revision||p.withheld==="父荫"||s.wardTurn===g.turn.number||
      !Number.isSafeInteger(targetSeq)||targetSeq<=(s.lastTarget??-1)||
      u.target!==s.actor||!source||source===p)return;
  const e=def(g,u).effect;
  if(e.kind!=="challenge"&&!(e.kind==="attack"&&e.aim==="other"))return;
  s.lastTarget=targetSeq;
  if(source.hand.length<p.hand.length)return;
  s.wardTurn=g.turn.number;
  emit(g,{type:"immune",actor:s.actor,card:u.card,as:u.as});
  return cue("sk-17624","ward");
}
