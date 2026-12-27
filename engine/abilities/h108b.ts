import {exactSeat} from "./h108.ts";
// Private version-bound host hooks. No registration by display name.
import type {Game,Player} from "../model.ts";
import {isBlack} from "../cards.ts";
import {attached,deck,discard,move,processCard,receive,table} from "../movement.ts";
import {detach,draw,emit,randomIndex,remove,settle,takeTop} from "../zones.ts";
import {canTake,canGift} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {lose} from "../damage.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";

export const bHeroes=[
  {versionKey:"msgs-2797-classic",revision:37907,hp:3,skillIds:["sk-2833","sk-2834"]},
  {versionKey:"msgs-3486-classic",revision:41682,hp:4,skillIds:["sk-3487","sk-3488"]},
  {versionKey:"msgs-3562-classic",revision:35626,hp:3,skillIds:["sk-3563","sk-3564"]},
] as const;
type Binding={owner:number;versionKey:string;matchId:string;revision:number};
type Pending={kind:"return"|"give"|"top"|"star"|"drop";actor:number;target:number;count:number;
  seq:number;turn:number;phase:string;depth:number;red?:number};
export type State={
  binding:Binding;pending?:Pending;used:Record<string,number>;
  pile:{card:number;actor:number}[];free?:number[];
  replay?:{turn:number;depth:number;card?:number};
  afterTop?:number;
  star?:{target:number;red:number;from:number;turn?:number;drawn?:boolean};
};
type Trial=Game & {h108b?:State};
// Only the exact Deng Zhi pairs pilot may extend the original standalone
// identity/training binding. Other B profiles stay outside all contests.
function modeB(g:Game,versionKey:string){
  return g.scenario.contest ? versionKey==="msgs-2797-classic" &&
    g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===versionKey :
    !!g.scenario.identity || !!g.scenario.training;
}
export function bindB(g:Trial,owner:number,versionKey:string,matchId:string):Binding|undefined{
  const row=bHeroes.find(h=>h.versionKey===versionKey);
  if(!row || !exactSeat(g,owner,versionKey) || !Number.isSafeInteger(owner) || g.players[owner]?.seat!==owner || typeof matchId!=="string" || !matchId.trim() ||
    g.draft || g.result!==null || g.h108b || !modeB(g,versionKey))return;
  const binding={owner,versionKey,matchId,revision:row.revision};
  g.h108b={binding:{...binding},used:{},pile:[]};
  return binding;
}
function state(g:Trial,b:Binding){
  const s=g.h108b;
  if(!s || !exactSeat(g,b.owner,b.versionKey) || g.result!==null || g.draft || !modeB(g,b.versionKey) ||
    s.binding.owner!==b.owner || s.binding.versionKey!==b.versionKey || s.binding.matchId!==b.matchId ||
    s.binding.revision!==b.revision || !bHeroes.some(h=>h.versionKey===b.versionKey && h.revision===b.revision))return;
  return s;
}
const names={"sk-2833":"急盟","sk-2834":"率言","sk-3487":"破降","sk-3488":"绝勇","sk-3563":"知命","sk-3564":"星卜"};
type Skill=keyof typeof names;
function ready(g:Trial,b:Binding,id:Skill,seq:number){
  const s=state(g,b),p=g.players[b.owner];
  const play=id==="sk-3487" && g.prompt?.kind==="play" && g.prompt.actor===b.owner;
  if(!s || s.pending || (g.prompt && !play) || seq!==g.sequence || p.life!=="alive" || p.concealed || muted(p) ||
    p.withheld===names[id] || p.pressure && id!=="sk-3488" ||
    !bHeroes.some(h=>h.versionKey===b.versionKey && h.skillIds.some(x=>x===id)))return;
  return s;
}
function announce(g:Game,b:Binding,skillId:Skill){
  const event={type:"skill" as const,actor:b.owner,name:names[skillId],
    origin:{versionKey:b.versionKey,skillId,sourceId:"printed" as const,branchId:"base"}};
  emit(g,event);
}
function phase(g:Game,b:Binding,name:string,skipped=false){
  const e=g.events[g.events.length-1];
  return g.turn.seat===b.owner && g.turn.phase===name && e?.type===(skipped?"skip":"phase") &&
    e.phase===name && e.actor===b.owner && e.seq===g.sequence && e.turn===g.turn.number &&
    g.turn.skipped.some(x=>x===name)===skipped;
}
const others=(g:Game,owner:number)=>g.players.filter(p=>p.seat!==owner && p.life==="alive").map(p=>p.seat);
function ask(g:Game,s:State,kind:Pending["kind"],actor:number,target:number,count:number,red?:number){
  s.pending={kind,actor,target,count,seq:g.sequence,turn:g.turn.number,phase:g.turn.phase,depth:g.stack.length,red};
}
export function choicesB(g:Trial,b:Binding,viewer:number){
  const q=state(g,b)?.pending;
  if(!q || g.prompt || q.actor!==viewer || q.seq!==g.sequence || q.turn!==g.turn.number ||
    q.phase!==g.turn.phase || q.depth!==g.stack.length || g.players[viewer].life!=="alive" ||
    g.players[q.target].life!=="alive")return;
  const p=g.players[viewer];
  const options=q.kind==="star"?others(g,viewer):q.kind==="drop"?[...p.hand]:q.kind==="top"?owned(p):gifts(g,p);
  return {...q,options};
}
// Sidecar validates against an independently restored authoritative Game.
export function saveB(g:Trial,b:Binding){
  const s=state(g,b);
  if(!s || s.pending && !choicesB(g,b,s.pending.actor))return;
  return JSON.stringify([g.scenario.id,g.seed,g.revision,g.sequence,g.turn.number,g.turn.phase,g.turn.seat,
    s,s.pending?choicesB(g,b,s.pending.actor):null]);
}
export function restoreB(g:Trial,b:Binding,raw:string){
  return typeof raw==="string" && raw===saveB(g,b);
}
const gifts=(g:Game,p:Player)=>owned(p).filter(id=>canGift(g,p.seat,id));
function give(g:Game,p:Player,t:Player,ids:number[]){
  for(const [i,card] of ids.entries())receive(g,t,card,detach(g,p,card,i===0));
}
export function answerB(g:Trial,b:Binding,actor:number,seq:number,ids:number[]|null){
  const q=choicesB(g,b,actor),s=state(g,b);
  if(!s || !q || q.seq!==seq)return false;
  const p=g.players[actor],t=g.players[q.target];
  if(ids===null){
    if(q.kind!=="top" && q.kind!=="star")return false;
  }else{
    if(!Array.isArray(ids) || ids.length!==q.count || new Set(ids).size!==ids.length ||
      !Array.from(ids).every(i=>q.options.includes(i)))return false;
    const id=ids[0];
    switch(q.kind){
      case "top":
        move(g,id,detach(g,p,id),deck);
        g.drawPile.push(id);
        break;
      case "star":
        s.star={target:id,red:q.red!,from:g.turn.number};
        break;
      case "drop":
        discard(g,id,detach(g,p,id,true,"discard"));
        emit(g,{type:"discard",actor,card:id});
        break;
      default:give(g,p,t,ids);
    }
  }
  if(q.kind==="top" && g.turn.phase==="end")s.afterTop=g.sequence;
  delete s.pending;
  return true;
}

// Deng Zhi. null declines. A null material on the selected player means
// a seeded blind hand draw. Never accept a remote private hand id.
export function pactB(g:Trial,b:Binding,actor:number,seq:number,choice:{target:number;card:number|null}|null){
  const s=ready(g,b,"sk-2833",seq);
  if(!s || actor!==b.owner || !phase(g,b,"play") || s.used.pact===g.turn.number)return false;
  if(choice===null){s.used.pact=g.turn.number;return true}
  const {target,card}=choice,p=g.players[actor],t=g.players[target];
  if(!others(g,actor).includes(target) || !(card===null?t.hand.length:Object.values(t.equipment).includes(card)) ||
    !canTake(g,actor,target,true,card))return false;
  const id=card??t.hand[randomIndex(g,t.hand.length)];
  s.used.pact=g.turn.number;
  announce(g,b,"sk-2833");
  receive(g,p,id,detach(g,t,id));
  emit(g,{type:"take",actor,target,card,obtain:true});
  const count=Math.min(p.hp,gifts(g,p).length);
  if(count>0)ask(g,s,"return",actor,target,count);
  return true;
}
export function revealB(g:Trial,b:Binding,actor:number,seq:number,target:number|null){
  const s=ready(g,b,"sk-2834",seq),p=g.players[b.owner];
  if(!s || actor!==b.owner || !phase(g,b,"discard") || p.hand.length<2 || s.used.reveal===g.turn.number)return false;
  if(target===null){s.used.reveal=g.turn.number;return true}
  if(!others(g,actor).includes(target) || !gifts(g,g.players[target]).length)return false;
  s.used.reveal=g.turn.number;
  announce(g,b,"sk-2834");
  for(const card of p.hand)emit(g,{type:"reveal",actor,card});
  ask(g,s,"give",target,actor,1);
  return true;
}

// Fu Qian. Hook immediately before the unique target timing. Public
// attachments are available only in the training kernel.
export function captureB(g:Trial,b:Binding,seq:number){
  const s=ready(g,b,"sk-3488",seq),p=g.players[b.owner],top=g.stack[g.stack.length-1];
  if(!s || !g.scenario.training || top?.kind!=="time" || top.point!=="成为目标时" ||
    s.pile.length>=p.hp)return false;
  const u=top.use,{card,actor}=u;
  if(u.target!==b.owner || u.as!==undefined || u.materials || u.chosen && u.chosen.length>1 ||
    u.extra?.length || (s.replay?.turn===g.turn.number && s.replay.card===card) || !g.resolving.includes(card) ||
    ["桃","酒"].includes(g.scenario.cards[card].name))return false;
  const targets=g.stack.filter(e=>e.kind==="target" && e.use.card===card);
  if(targets.length!==1 || targets[0].kind!=="target" || targets[0].use.target!==b.owner ||
    !g.stack.some(e=>e.kind==="settle" && e.card===card))return false;
  announce(g,b,"sk-3488");
  g.stack=g.stack.filter(e=>!((e.kind==="target" || e.kind==="time" && e.point!=="使用结算结束后") &&
    e.use.card===card));
  emit(g,{type:"cancel",actor,card});
  remove(g.resolving,card);
  move(g,card,table,attached(b.owner));
  p.fields=[...p.fields??[],card];
  s.pile.push({card,actor});
  return true;
}
// Call again only after the preceding use fully unwinds, including responses.
// The original user acts, the attached card is paid for by its current holder.
export function replayB(g:Trial,b:Binding,seq:number){
  const s=ready(g,b,"sk-3488",seq),p=g.players[b.owner];
  if(!s || !g.scenario.training || g.turn.seat!==b.owner || g.turn.phase!=="end" ||
    g.turn.skipped.includes("end"))return false;
  const r=s.replay?.turn===g.turn.number?s.replay:undefined;
  if(r?r.depth!==g.stack.length:!phase(g,b,"end"))return false;
  const next=s.pile[0];
  if(!next){delete s.replay;return false}
  const {actor,card}=next;
  if(!p.fields?.includes(card))return false;
  if(!r)announce(g,b,"sk-3488");
  s.replay={turn:g.turn.number,depth:g.stack.length,card};
  s.pile.shift();
  if(g.players[actor].life==="dead")discard(g,card,detach(g,p,card));
  else commit(g,{actor,card,target:b.owner},false,b.owner,false);
  return true;
}
export function breakB(g:Trial,b:Binding,actor:number,seq:number,choice:{target:number;card:number}|null){
  const s=ready(g,b,"sk-3487",seq),p=g.players[b.owner];
  if(!s || actor!==b.owner || g.turn.seat!==actor || g.turn.phase!=="play" ||
    g.turn.skipped.includes("play") || s.used.break===g.turn.number ||
    !s.pile.every(x=>p.fields?.includes(x.card)))return false;
  if(choice===null)return true;
  if(!others(g,actor).includes(choice.target) || !gifts(g,p).includes(choice.card))return false;
  if(g.prompt){g.prompt=null;g.stack.push({kind:"resume"})}
  announce(g,b,"sk-3487");
  s.used.break=g.turn.number;
  give(g,p,g.players[choice.target],[choice.card]);
  const start=p.hand.length;
  draw(g,p,3);
  s.free=p.hand.slice(start);
  for(const {card} of s.pile)discard(g,card,detach(g,p,card));
  s.pile=[];
  lose(g,{kind:"loseHp",target:actor,amount:1});
  return true;
}
export function exemptB(g:Trial,b:Binding){
  const s=state(g,b);
  return s && s.used.break===g.turn.number && g.turn.seat===b.owner?
    s.free?.filter(id=>g.players[b.owner].hand.includes(id))??[]:[];
}

// Qiao Zhou. The native clock observes discard exit at end entry,
// including an end phase that is itself skipped.
export function fateB(g:Trial,b:Binding,seq:number){
  const s=ready(g,b,"sk-3563",seq),p=g.players[b.owner];
  const start=phase(g,b,"prepare"),key=start?"start":"exit";
  if(!s || s.used[key]===g.turn.number || !start && (g.turn.skipped.includes("discard") ||
    !(phase(g,b,"end") || phase(g,b,"end",true))))return false;
  s.used[key]=g.turn.number;
  announce(g,b,"sk-3563");
  draw(g,p,1);
  if(owned(p).length)ask(g,s,"top",b.owner,b.owner,1);
  else if(!start)s.afterTop=g.sequence;
  return true;
}
export function starB(g:Trial,b:Binding,actor:number,seq:number,accept:boolean){
  const s=ready(g,b,"sk-3564",seq);
  if(!s || typeof accept!=="boolean" || b.owner!==actor || g.turn.phase!=="end" || g.turn.seat!==actor || g.turn.skipped.includes("end") ||
    s.used.star===g.turn.number || (!phase(g,b,"end") && s.afterTop!==seq) ||
    (!g.turn.skipped.includes("discard") && g.players[actor].withheld!=="知命" && s.used.exit!==g.turn.number))return false;
  s.used.star=g.turn.number;
  if(!accept)return true;
  announce(g,b,"sk-3564");
  const shown:number[]=[];
  for(let i=0;i<3;i++){
    const card=takeTop(g);
    if(card===null)break;
    processCard(g,card,deck);
    shown.push(card);
    emit(g,{type:"reveal",actor,card});
  }
  for(const card of shown)settle(g,card);
  if(shown.length===3 && others(g,actor).length)
    ask(g,s,"star",actor,actor,1,shown.filter(id=>!isBlack(g.scenario.cards[id])).length);
  return true;
}
// Trial convention: consume the omen on the recipient's next turn.
// Call at preparation (even skipped), then at draw entry before normal draw.
export function omenB(g:Trial,b:Binding,seq:number){
  const s=state(g,b),m=s?.star;
  if(!s || !m || g.prompt || s.pending || seq!==g.sequence || m.target!==g.turn.seat ||
    g.turn.number<=m.from || g.players[m.target].life!=="alive")return false;
  const recipient={...b,owner:m.target};
  if(m.turn===undefined && (phase(g,recipient,"prepare") || phase(g,recipient,"prepare",true))){
    m.turn=g.turn.number;
    if(m.red===2 && !g.turn.skipped.includes("discard"))g.turn.skipped.push("discard");
    if(m.red<=1 && g.players[m.target].hand.length && !g.turn.skipped.includes("prepare"))
      ask(g,s,"drop",m.target,m.target,1);
    return true;
  }
  if(m.turn!==g.turn.number || m.red!==3 || m.drawn || !phase(g,recipient,"draw"))return false;
  m.drawn=true;
  draw(g,g.players[m.target],2);
  return true;
}
export function slashLimitB(g:Trial,b:Binding,base:number){
  const m=state(g,b)?.star;
  if(!m || m.turn!==g.turn.number || m.target!==g.turn.seat || g.turn.phase!=="play" ||
    g.turn.skipped.includes("play"))return base;
  return Math.max(0,base+(m.red===3?1:m.red===2?-1:0));
}
