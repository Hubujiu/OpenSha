import {accountOwner} from "./training.ts";
import { enqueueEffects, retainEffects } from "../atomic/stack.ts";
import type { Seat,Slot } from "../cards.ts";
import type { Action,Game,Option,Player } from "../model.ts";
import {loanOptions} from "./acquisition.ts";
import { has,threatens } from "../rules.ts";
import { pick } from "../zones.ts";
import { gear,hand,trash } from "../movement.ts";
import { closeSlots,slots } from "./slots.ts";
import { announce,omit } from "./jobs.ts";
import type { Hit } from "./injury.ts";

export type Loan={owner:Seat;target:Seat;skill:string};
type Cause="夺锐"|"受伤"|"拼点"|"决斗";
type Window={owner:Seat;target:Seat;cause:Cause};
export type Clash={owner:Seat;target:Seat;cards:readonly number[]};
export type Exchange={slot:Slot|null;skill:string};
export type Seizure=
  | {kind:"seizure";window:Window;choice?:Exchange}
  | {kind:"seizure";grant:Loan};

// A receipt commits the loan at payment. A third party may still be
// answering an equipment loss, so neither skill list changes until the
// corresponding continuation runs.
function deferred(g:Game) {
  return g.stack.flatMap(e=>e.kind==="seizure" && "grant" in e?[e.grant]:[]);
}

const captions:Record<Slot,string>={weapon:"武器",armor:"防具",offensive:"进攻坐骑",defensive:"防御坐骑",treasure:"宝物"};

function skills(g:Game,t:Player) {
  // A mask, a learned ability and a caption supplied by a rule pack
  // are never a source of new authority.
  const hero=g.scenario.seats[t.seat].general;
  return !t.concealed ? loanOptions(hero).filter(s=>has(t,s)) : [];
}

export function intimidates(g:Game,p:Player,t:Player){
  return p!==t && p.life==="alive" && t.life==="alive" && t.hp<t.maxHp &&
    has(p,"止啼") && threatens(g,p,t.seat);
}

function eligible(g:Game,w:Window) {
  const p=g.players[w.owner],t=g.players[w.target];
  if(!p || !t || p===t || !accountOwner(g,p,"loan") || p.life!=="alive" || t.life!=="alive")return false;
  if(w.cause!=="夺锐")return !!p.disabled?.length && intimidates(g,p,t);
  return !p.seized && !deferred(g).length && g.turn.seat===p.seat && g.turn.phase==="play" &&
    has(p,"夺锐") && !!skills(g,t).length;
}

export function afterInjury(g:Game,hit:Hit) {
  const {source,target}=hit;
  if(source==null || source===target)return;
  const p=g.players[source],t=g.players[target];
  if(has(p,"夺锐") && !p.seized && !deferred(g).length && source===g.turn.seat && g.turn.phase==="play")
    enqueueEffects(g,{kind:"seizure",window:{owner:source,target,cause:"夺锐"}});
  if(has(t,"止啼") && t.disabled?.length)
    enqueueEffects(g,{kind:"seizure",window:{owner:target,target:source,cause:"受伤"}});
}

/** Only an actual comparison win or the last unanswered duel request
 * qualifies. The loser may become wounded while resolving the duel. */
export function wonClash(g:Game,owner:Seat,target:Seat,cards:readonly number[]=[]) {
  if(owner===target || !has(g.players[owner],"止啼"))return;
  (g.clashes??=[]).push({owner,target,cards});
  enqueueEffects(g,{kind:"seizure",window:{owner,target,cause:cards.length?"拼点":"决斗"}});
}

function choices(g:Game,w:Window):Option[] {
  if(!eligible(g,w))return [];
  const p=g.players[w.owner],t=g.players[w.target];
  const make=(label:string,slot:Slot|null,skill:string,priority:number):Option=>({
    label,target:w.target,priority,steps:[{kind:"seizure",window:w,choice:{slot,skill}}],
  });
  if(w.cause!=="夺锐")return p.disabled!.map(slot=>make("恢复"+captions[slot],slot,"",1));
  const open=slots.filter(slot=>!p.disabled?.includes(slot));
  const out:Option[]=[];
  for(const skill of skills(g,t)){
    const value=p.team===t.team?-2:2;
    if(!open.length)out.push(make(skill,null,skill,value));
    for(const slot of open)out.push(make(skill+" · 废除"+captions[slot],slot,skill,
      value-Number(p.equipment[slot]!=null)+(slot==="treasure"?0.1:0)));
  }
  return [...out,omit];
}

export function seizure(g:Game,e:Seizure) {
  if("grant" in e){
    const {owner,target,skill}=e.grant;
    if(owner===target||g.players[owner].seized||!loanOptions(g.scenario.seats[target].general).includes(skill))
      throw Error("Unbound skill loan");
    g.players[owner].seized=e.grant;
    g.players[target].withheld=skill;
    return;
  }
  const {window:w,choice}=e,p=g.players[w.owner],t=g.players[w.target];
  const taking=w.cause==="夺锐";
  if(!choice){
    pick(g,w.owner,taking?"夺锐":"止啼 · "+w.cause,choices(g,w));
    return;
  }
  if(!eligible(g,w) || g.exchange)throw Error("Expired skill decision");
  const {skill,slot}=choice;
  g.exchange=choice;
  announce(g,p.seat,taking?"夺锐":"止啼");
  if(taking){
    if(!skills(g,t).includes(skill) || (slot===null ? p.disabled?.length!==slots.length :
        !slots.includes(slot) || p.disabled?.includes(slot)))throw Error("Invalid seizure cost");
    // Stack order matters. An acquired 枭姬 or 淑慎 cannot react
    // retroactively to this price or its 白银狮子 recovery.
    enqueueEffects(g,{kind:"seizure",grant:{owner:p.seat,target:t.seat,skill}});
    if(slot!==null)closeSlots(g,p,[slot]);
  }else{
    if(!slot || !p.disabled?.includes(slot) || skill)throw Error("Expected closed slot");
    p.disabled=p.disabled.filter(s=>s!==slot);
  }
}

/** Closing a skipped turn counts. Death of either party, permanent
 * loss by the borrower, and the end of the match release both sides. */
export function returnSkill(g:Game,seat?:Seat) {
  const pending=deferred(g)[0],loan=pending??g.players.find(x=>x.seized)?.seized;
  if(!loan)return;
  const {target,owner}=loan,p=g.players[owner];
  if(seat!==undefined && seat!==target && !(seat===p.seat && (p.life==="dead" || p.silenced)))return;
  if(pending)retainEffects(g,e=>!(e.kind==="seizure" && "grant" in e));
  delete g.players[target].withheld;
  delete p.seized;
}

function offer(g:Game) {
  const e=g.prompt?.kind==="pick"?g.prompt.options[0]?.steps[0]:null;
  return e?.kind==="seizure" && "choice" in e && e.choice ? e.window : null;
}
export function raidFrame(g:Game) {
  const waiting:Window[]=[];
  for(const e of g.stack)if(e.kind==="seizure" && "window" in e && !e.choice)waiting.push(e.window);
  const pending=deferred(g)[0];
  return {waiting,offer:offer(g),pending:!!pending,loan:pending??g.players.find(p=>p.seized)?.seized??null,
    exchange:g.exchange??null,clashes:g.clashes??[],playing:g.turn.phase==="play"};
}

function justified(g:Game,t:Game) {
  const next=raidFrame(t);
  if(next.offer && (next.offer.owner!==t.prompt?.actor || !eligible(t,next.offer)))return false;
  const events=raidFrame(g).waiting;
  for(const h of t.settledHits??[]){
    if(h.source===null || h.source===h.target)continue;
    events.push({owner:h.source,target:h.target,cause:"夺锐"},{owner:h.target,target:h.source,cause:"受伤"});
  }
  for(const {owner,target,cards} of t.clashes??[]){
    if(cards.length && (cards.length!==2 || t.scenario.cards[cards[0]].rank<=t.scenario.cards[cards[1]].rank ||
        !cards.every((id,i)=>t.transfers.some(m=>m.id===id && m.src===hand(i?target:owner) && m.dst===trash))))return false;
    events.push({owner,target,cause:cards.length?"拼点":"决斗"});
  }
  for(const w of next.offer?[...next.waiting,next.offer]:next.waiting){
    const i=events.findIndex(x=>x.owner===w.owner && x.target===w.target && x.cause===w.cause);
    if(i<0)return false;
    events.splice(i,1);
  }
  return true;
}

export function validSeizure(g:Game,t:Game,a:Action) {
  const p=g.players.find(x=>accountOwner(g,x,"loan"));
  const waiting=deferred(t);
  if(!p)return !waiting.length && !t.players.some(x=>x.seized || x.withheld) && !t.exchange && !t.clashes?.length;
  const q=t.players[p.seat],w=offer(g);
  const step=g.prompt?.kind==="pick" && a.type==="choose"?g.prompt.options[a.index]?.steps[0]:undefined;
  const cost=step?.kind==="seizure" && "choice" in step?step.choice:undefined;
  if(cost?.slot!==t.exchange?.slot || cost?.skill!==t.exchange?.skill || !justified(g,t))return false;
  const prior=deferred(g)[0];
  let expected:Loan|undefined=prior??p.seized;
  let closed=p.disabled??[];
  if(cost){
    if(!w || w.owner!==p.seat || a.actor!==p.seat || !eligible(g,w))return false;
    const {skill,slot}=cost;
    if(w.cause==="夺锐"){
      if(!skills(g,g.players[w.target]).includes(skill))return false;
      if(slot===null){
        if(closed.length!==slots.length)return false;
      }else{
        if(closed.includes(slot) || !slots.includes(slot))return false;
        closed=[...closed,slot];
        const id=p.equipment[slot];
        if(id!=null && !t.transfers.some(m=>m.id===id && m.src===gear(p.seat) && m.dst===trash))return false;
      }
      expected={owner:p.seat,target:w.target,skill};
    }else{
      if(!slot || !closed.includes(slot) || skill)return false;
      closed=closed.filter(s=>s!==slot);
    }
  }else if(w && w.cause!=="夺锐")return false;
  if(closed.length!==(q.disabled??[]).length || closed.some((s,i)=>q.disabled?.[i]!==s) || q.noJudge || q.benefit)return false;
  if(expected){
    const target=expected.target,starts=t.ticks.filter(x=>x.kind<=1).map(x=>x.value);
    if(q.silenced || q.life==="dead" || t.players[target].life==="dead" || t.result!==null ||
      (g.turn.seat===target && t.turn.number>g.turn.number) || starts.slice(0,-1).includes(target))expected=undefined;
  }
  if(waiting.length){
    const [loan]=waiting;
    if(waiting.length!==1 || !expected || expected.owner!==loan.owner || expected.target!==loan.target ||
        expected.skill!==loan.skill || !prior && !(cost?.slot && cost.skill && p.equipment[cost.slot]!=null))return false;
    expected=undefined;
  }
  return t.players.every(x=>x.withheld===(x.seat===expected?.target?expected.skill:undefined) &&
    (x.seat!==p.seat?!x.seized:x.seized?.owner===expected?.owner && x.seized?.target===expected?.target && x.seized?.skill===expected?.skill));
}
