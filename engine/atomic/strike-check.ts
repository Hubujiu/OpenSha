import type {Frame,Command} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {Suit} from "../cards.ts";
import {catalog} from "../generated.ts";
import {hand,deck,trash,table} from "../movement.ts";
import {routed} from "./physical-cost.ts";
import {strikeFor,strikeById} from "../skill-dsl/strike-book.ts";
import {visible,frameSuit} from "../intent.ts";

type Bound={owner:number;serial:number;target:number};
type Menu=Bound&{stage:string;plan:number;choices:number[]};
type Lock=Bound&{suits:number[]};
type Bank={owner:number;suits:number[]};
type Note=Bound&{kind:string;user:number;card:number;suit:number;cue:string;bonus:number;shown:number[]};
type Ledger={menu?:Menu;notes:Note[];locks:Lock[];banks:Bank[];evading:number};
const encode=(s:Suit)=>["♠","♥","♣","♦"].indexOf(s);
const same=(xs:number[],ys:number[])=>xs.length===ys.length&&xs.every((x,i)=>x===ys[i]);
const bound=(w:Bound,e:Bound)=>w.owner===e.owner&&w.serial===e.serial&&w.target===e.target;
const stages=["planOffer","sealPlan","counterPlan","planObtain","suitOffer"];
const sequence=(n:number)=>Array.from({length:n},(_,i)=>i);
const unique=(xs:number[])=>new Set(xs).size===xs.length;
const marks=(banks:Bank[],owner:number)=>banks.find(b=>b.owner===owner)?.suits??[];
const published=(a:{key:string},cue:string)=>a.key+"/printed/"+cue;

// These fields stay on the private transaction boundary. In particular a
// defender sees an ordinary menu and never receives the sealed plan index.
export function strikeView(g:Game,first:Effect|undefined):Ledger|undefined{
  const listeners=g.strikes?.listeners;
  if(!listeners)return;
  const banks:Bank[]=[],locks:Lock[]=[];
  let menu:Menu|undefined;
  for(const s of listeners){
    const a=strikeById(s.id)!;
    if(a.strike==="onlyTarget"){
      if(s.marks.length)banks.push({owner:s.owner,suits:s.marks.map(encode)});
      for(const t of s.targets)if(t.accepted)
        locks.push({owner:s.owner,serial:t.serial,target:t.target,suits:t.suits.map(encode)});
    }
    if(first?.kind!=="strikeChoice"||first.owner!==s.owner)continue;
    const q=g.prompt;
    if(q?.kind!=="pick"||a.id!==first.id)throw Error("Detached strike menu");
    const offer=first.stage==="offer",owner=s.owner;
    const stage=offer?(a.strike==="onlyTarget"?"suitOffer":"planOffer"):
      first.stage==="obtain"?"planObtain":first.actor===owner?"sealPlan":"counterPlan";
    const target=offer?first.use.target!:s.pending!.target;
    const serial=offer?first.use.strikeId!:s.pending!.serial;
    const choices=q.options.map(row=>{
      const e=row.steps[0];
      if(row.steps.length!==1||e.kind!=="strikeChoice"||e.actor!==q.actor||e.id!==s.id||
        e.owner!==owner||e.stage!==first.stage)throw Error("Mixed strike choices");
      if(e.stage==="offer"){
        if(e.use.actor!==owner||e.use.target!==target||e.use.strikeId!==serial||
          a.strike==="onlyTarget"&&(e.use.chosen?e.use.chosen.length!==1||e.use.chosen[0]!==target:!!e.use.extra?.length))
          throw Error("Wrong strike scope");
        return e.accept?0:1;
      }
      return e.stage==="plan"?e.plan:(e.card??-1)+1;
    });
    menu={owner,serial,target,stage,plan:(s.pending?.plan??-1)+1,choices};
  }
  const notes:Note[]=(g.strikeRecords??[]).map(r=>{
    const note={kind:r.kind,owner:r.owner,serial:r.serial,target:r.target,user:0,card:0,suit:0,cue:"",bonus:0,shown:[]};
    if(r.kind==="record")return {...note,user:r.user,card:r.card,suit:encode(r.suit)};
    if(r.kind==="clear")return note;
    const e=g.events.findLast(x=>x.seq===r.seq);
    if(r.start!==0||e?.type!=="skill"||e.actor!==r.owner||!e.origin)throw Error("Detached strike declaration");
    return {...note,cue:[e.origin.versionKey,e.origin.skillId,e.origin.sourceId,e.origin.branchId].join("/"),
      bonus:r.bonus,shown:r.shown.slice()};
  });
  const q=g.prompt;
  const evading=q?.kind==="evade"?q.attack.strikeId??0:0;
  if(!menu&&!banks.length&&!locks.length&&!notes.length)return;
  return {...(menu?{menu}:{}),banks,locks,notes,
    evading:locks.some(w=>w.serial===evading&&w.target===q?.actor)?evading:0};
}

function valid(s:Frame){
  const w=s.pilot.strike,m=w?.menu;
  const relevant=s.demand===1?w?.locks.filter(l=>l.target===s.actor)??[]:[];
  if(relevant.length?!relevant.some(l=>l.serial===w?.evading):!!w?.evading)return false;
  if(!m)return !stages.includes(s.pilot.tag);
  const p=s.people[m.owner],t=s.people[m.target],a=strikeFor(p?.general);
  if(!a||!p||!t||m.serial<=0||m.target===m.owner||p.life!==0||t.life!==0||s.prompt!==2||
    s.count!==m.choices.length||s.pilot.tag!==m.stage||!visible(s,p,m.owner).includes(a.key)||
    s.actor!==(m.stage==="counterPlan"?m.target:m.owner))return false;
  if(m.stage==="suitOffer")return a.strike==="onlyTarget"&&m.plan===0&&same(m.choices,[0,1]);
  if(a.strike!=="eachTarget")return false;
  if(m.stage==="planOffer")return m.target===s.pilot.silenceTarget&&m.plan===0&&same(m.choices,[0,1]);
  if(!s.pilot.silenced?.includes(m.target))return false;
  if(m.stage==="sealPlan")return m.target===s.pilot.silenceTarget&&m.plan===0&&same(m.choices,sequence(a.plans.length));
  const chosen=a.plans[m.plan-1];
  if(!chosen)return false;
  if(m.stage==="counterPlan")return same(m.choices,sequence(a.plans.length));
  return m.stage==="planObtain"&&chosen.reward[0]==="obtain"&&m.choices.length>0&&
    same(m.choices,[...t.hand.length?[0]:[],...t.equipment.map(i=>i+1)]);
}

function advance(s:Frame,t:Frame){
  const old=s.pilot.strike,next=t.pilot.strike;
  const banks=(old?.banks??[]).map(b=>({owner:b.owner,suits:b.suits.slice()}));
  const locks=old?.locks.slice()??[];
  for(const n of next?.notes??[]){
    const a=strikeFor(t.people[n.owner]?.general);
    if(!a||!n.serial||!t.people[n.target])return false;
    if(n.kind==="publish"){
      if(n.user||n.card||n.suit)return false;
      if(a.strike==="onlyTarget"){
        if(locks.some(w=>w.serial===n.serial))return false;
        locks.push({owner:n.owner,serial:n.serial,target:n.target,suits:marks(banks,n.owner).slice()});
      }
      continue;
    }
    if(a.strike!=="onlyTarget"||n.bonus||n.shown.length||n.cue)return false;
    const i=banks.findIndex(b=>b.owner===n.owner);
    if(n.kind==="record"){
      if(!t.people[n.user]||n.user!==n.owner&&n.target!==n.owner||!catalog[n.card]||
        !s.resolving.includes(n.card)&&!t.transfers.some(m=>m.id===n.card&&m.dst===table)||
        n.suit!==frameSuit(t,n.user,n.card)||marks(banks,n.owner).includes(n.suit))return false;
      if(i<0)banks.push({owner:n.owner,suits:[n.suit]});
      else banks[i].suits.push(n.suit);
    }else if(n.kind==="clear"){
      const idx=locks.findIndex(w=>bound(w,n));
      if(idx<0||n.user||n.card||n.suit)return false;
      locks.splice(idx,1);
      if(i>=0)banks.splice(i,1);
    }else return false;
  }
  const after=next?.banks??[],active=next?.locks??[];
  return banks.length===after.length&&banks.every(b=>same(b.suits,marks(after,b.owner)))&&
    locks.length===active.length&&locks.every(l=>active.some(w=>bound(w,l)&&same(w.suits,l.suits)));
}

// A reshuffle moves only discards back to the deck. Every reserved card
// must still go to processing before the first one can reach the discard.
function reserve(s:Frame,t:Frame,n:Note,subtract:number,scale:number){
  const suits=marks(s.pilot.strike?.banks??[],n.owner);
  const count=Math.min(Math.max(0,suits.length-subtract),s.draw.length+s.discard.length);
  if(!unique(n.shown)||n.shown.length!==count||n.shown.some(i=>!catalog[i])||
    n.bonus!==n.shown.filter(i=>suits.includes(catalog[i][2])).length*scale)return false;
  let j=0;
  for(const id of n.shown){
    while(t.transfers[j]?.src===trash&&t.transfers[j]?.dst===deck)j++;
    const r=t.transfers[j++];
    if(!r||r.id!==id||r.src!==deck||r.dst!==table||r.bottom)return false;
  }
  return n.shown.every(id=>{
    const r=t.transfers[j++];
    return r?.id===id&&r.src===table&&r.dst===trash&&!r.bottom;
  });
}
function draws(s:Frame,t:Frame,owner:number,amount:number){
  let j=0;
  for(let i=0;i<Math.min(amount,s.draw.length+s.discard.length);i++){
    while(t.transfers[j]?.src===trash&&t.transfers[j]?.dst===deck)j++;
    const move=t.transfers[j++];
    if(!move||move.src!==deck||move.dst!==hand(owner)||move.bottom)return false;
  }
  return true;
}
export function strikeMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t)||!advance(s,t))return false;
  const menu=s.pilot.strike?.menu,next=t.pilot.strike?.menu;
  const notes=t.pilot.strike?.notes??[],pub=notes.filter(n=>n.kind==="publish");
  const after=!next||next.stage==="planOffer"||next.stage==="suitOffer";
  const quiet=t.transfers.every(m=>m.src!==deck||m.dst!==table);
  if(!menu)return after&&!pub.length;
  const {stage,owner,target,plan,choices}=menu;
  const sealed=!!next&&bound(menu,next)&&t.owner===s.owner&&s.turn===t.turn&&!t.transfers.length&&
    s.people.every((p,i)=>p.hp===t.people[i].hp&&p.life===t.people[i].life&&same(p.hand,t.people[i].hand));
  if(c.kind!==0||c.actor!==s.actor||choices[c.choice]==null)return false;
  if(stage==="planOffer")return !pub.length&&(c.choice===0?sealed&&next?.stage==="sealPlan":after);
  if(stage==="sealPlan")return sealed&&!notes.length&&next?.stage==="counterPlan"&&next.plan===c.choice+1;
  if(stage==="planObtain"){
    const code=choices[c.choice],p=s.people[target],id=code===0?t.transfers[0]?.id:code-1;
    return !pub.length&&after&&id!==undefined&&(code===0?p.hand:p.equipment).includes(id)&&
      routed(s,t,target,owner,[id])>0;
  }
  if(stage==="suitOffer"&&c.choice!==0)return after&&!pub.length&&quiet;
  const n=pub[0],a=strikeFor(s.people[owner].general)!;
  if(pub.length!==1||notes[0]!==n||!bound(menu,n))return false;
  if(a.strike==="onlyTarget")return after&&n.cue===published(a,a.cue)&&reserve(s,t,n,a.reveal[2],a.reveal[4]);
  const p=plan===c.choice+1?undefined:a.plans[plan-1];
  if(n.shown.length||n.bonus||n.cue!==published(a,p?.cue??a.contest[3]))return false;
  if(!p)return after;
  if(p.reward[0]==="draw")return after&&draws(s,t,owner,p.reward[1]);
  const player=s.people[target];
  return player.hand.length+player.equipment.length>0?
    sealed&&next?.stage==="planObtain"&&next.plan===plan:after;
}
