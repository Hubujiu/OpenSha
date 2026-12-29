import type {Command,Frame} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import type {SuitResult,SuitStep} from "./suits.ts";
import type {Payment} from "../skill-dsl/suits.ts";
import {benefits,blockedSuit,distinctFor,distinctSuits,paymentByKey,paymentFor,
  penalizeSuit,pickedSeat,stopped,suitById} from "../skill-dsl/suit-book.ts";
import {validIntent,visible,cardTag,material,suitTargets,discardableHand} from "../intent.ts";
import {hand,trash,deck} from "../movement.ts";
import {catalog} from "../generated.ts";

type Window={program:number;scraps:readonly number[];menu:number[];note:SuitResult|null};
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const sameFlags=(a:string[],b:string[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const windowOf=(s:Frame):Window=>s.pilot.suitWindow;
const targeting=(s:Frame)=>s.pilot.tag==="suitTarget";
const paying=(s:Frame)=>s.pilot.tag==="suitPay";
const reward=(s:Frame)=>s.pilot.tag==="suitReward";
export const suitTag=(e:SuitStep)=>e.stage==="reward"?"suitReward":e.card==null?"suitTarget":"suitPay";

function receipt(g:Game){
  if(!g.suitReceipt)return null;
  const {seq,...r}=g.suitReceipt,a=suitById(r.program),event=g.events.findLast(e=>e.seq===seq);
  if(!a||g.players[r.actor]?.general?.versionKey!==a.versionKey||event?.type!=="skill"||
    event.actor!==r.actor||event.name!==a.title||event.origin?.versionKey!==a.versionKey||
    event.origin.sourceId!=="printed"||a.key!==a.versionKey+"/"+event.origin.skillId||event.origin.branchId!==r.branch)
    throw Error("Detached suit announcement");
  if(a.suitRule==="payment"){
    const prior=g.events.findLast(e=>e.seq===seq-1);
    if(prior?.type!=="discard"||prior.actor!==r.target||prior.card!==r.card)throw Error("Detached suit discard");
  }
  return r;
}

export function suitView(g:Game,first?:Effect):Window{
  const owner=g.turn.seat,version=g.players[owner]?.general?.versionKey;
  const x:Window={program:0,menu:[],scraps:distinctFor(version)?g.turn.scraps??[]:[],note:receipt(g)};
  if(first?.kind!=="suit")return x;
  const q=g.prompt,a=suitById(first.program);
  if(!a||q?.kind!=="pick"||a.versionKey!==version||first.actor!==owner)throw Error("Foreign suit choice");
  x.program=a.id;
  const tag=suitTag(first);
  for(const [i,o] of q.options.entries()){
    if(tag!=="suitPay"&&i+1===q.options.length&&!o.steps.length)continue;
    const e=o.steps[0];
    if(o.steps.length!==1||e.kind!=="suit"||e.program!==a.id||e.actor!==owner||suitTag(e)!==tag)
      throw Error("Mixed suit choices");
    if(e.stage==="reward"&&e.option!=null&&a.suitRule==="distinct"&&a.options[e.option]?.[2]===o.label)
      x.menu.push(e.option);
    else if(e.stage==="pay"&&a.suitRule==="payment"&&e.card==null&&e.target===o.target)x.menu.push(e.target);
    else if(e.stage==="pay"&&a.suitRule==="payment"&&e.card!=null&&e.card===o.card&&e.target===q.actor)x.menu.push(e.card);
    else throw Error("Invalid suit menu");
  }
  return x;
}

function valid(s:Frame){
  const x=windowOf(s),p=s.people[s.owner],v=p?.general,a=distinctFor(v);
  if(!x||Object.keys(x).length!==4||!Object.hasOwn(x,"note")||!Array.isArray(x.scraps)||!Array.isArray(x.menu)||
    !a&&x.scraps.length)return false;
  if(x.note!==null){
    const n=x.note,r=n&&suitById(n.program);
    if(!r||Object.keys(n).length!==6||!Array.isArray(n.playable)||r.versionKey!==s.people[n.actor]?.general)return false;
    if(r.suitRule==="distinct"){
      if(n.target!==null||n.card!==null||n.playable.length||!r.options.some(o=>o[3]===n.branch))return false;
    }else if(n.target==null||!s.people[n.target]||n.card==null||!catalog[n.card]||
      n.branch!==(penalizeSuit(r,catalog[n.card][2])?r.when[5]:r.prohibit[4]))return false;
  }
  if(!reward(s)&&!targeting(s)&&!paying(s))return x.program===0&&!x.menu.length;
  if(s.prompt!==2||!p||p.life!==0||!x.menu.length)return false;
  if(reward(s))return !!a&&a.id===x.program&&visible(s,p,s.owner).includes(a.key)&&!s.flags.includes(a.key)&&
    s.phase===5&&s.owner===s.actor&&distinctSuits(a,x.scraps.map(i=>catalog[i][2]))&&
    same(x.menu,benefits(a,p.hp,p.cap))&&s.count===x.menu.length+1;
  const b=paymentFor(v);
  if(!b||x.program!==b.id)return false;
  const targets=suitTargets(s,b);
  if(targeting(s))return s.owner===s.actor&&same(x.menu,targets)&&s.count===x.menu.length+1;
  return targets.includes(s.actor)&&same(x.menu,discardableHand(s,s.actor,s.actor))&&s.count===x.menu.length;
}
export function suitFlip(s:Frame,c:Command,i:number){
  if(!paying(s)||c.kind!==0||i!==s.owner||!valid(s))return;
  const card=windowOf(s).menu[c.choice],a=paymentFor(s.people[i].general);
  if(a&&card!=null&&penalizeSuit(a,catalog[card][2]))return card;
}

const faces=["",...new Set<string>(catalog.map(row=>row[0]))];
// Reconstruct the moment after paying and before the queued HP loss. A play
// must pass the intent checker, including costs, aliases, weapon and targets.
function remaining(s:Frame,a:Payment,card:number,locks:string[]){
  const people=s.people.map((p,i)=>i!==s.actor?p:{...p,hand:p.hand.filter(id=>id!==card)});
  const frame:Frame={...s,people,actor:s.owner,prompt:3,flags:[...s.flags,...locks],discard:[...s.discard,card]};
  const p=people[s.owner],seats=people.flatMap((q,i)=>q.life===0?[i]:[]),ids=[...p.hand,...p.storage];
  const check=(costs:number[],name:string)=>{
    const c={kind:2,actor:s.owner,choice:0,stamp:s.revision,name,costs,targets:[] as number[]};
    if(!material(frame,p,c))return false;
    if(cardTag(c)===8)return seats.some(i=>seats.some(j=>i!==j&&validIntent(frame,{...c,targets:[i,j]})));
    return validIntent(frame,c)||seats.some(i=>validIntent(frame,{...c,targets:[i]}));
  };
  return p.hand.filter((id,i)=>!frame.flags.includes(blockedSuit(a,s.owner,catalog[id][2]))&&
    (faces.some(name=>check([id],name))||ids.slice(i+1).some(j=>check([id,j],"杀"))));
}

function paid(s:Frame,t:Frame,c:Command,a:Payment,note:SuitResult|null){
  const card=windowOf(s).menu[c.choice];
  if(c.kind!==0||card==null||note?.program!==a.id||note.actor!==s.owner||note.target!==s.actor||note.card!==card)return false;
  const suit=catalog[card][2],n=penalizeSuit(a,suit);
  if(note.branch!==(n?a.when[5]:a.prohibit[4])||
    t.transfers.filter(m=>m.id===card&&m.src===hand(s.actor)&&m.dst===trash&&!m.bottom).length!==1||
    !same(t.people[s.actor].changes.filter(d=>d.kind===1).map(d=>d.amount),n?[n]:[]))return false;
  const locks=[a.key,pickedSeat(a,s.actor),blockedSuit(a,s.owner,suit)];
  if(!same(note.playable,remaining(s,a,card,locks)))return false;
  if(!note.playable.length)locks.push(stopped(a));
  const tracked=(f:string)=>f===a.key||f===stopped(a)||f.startsWith("suit/"+a.key+"/")||f.startsWith("picked/"+a.key+"/");
  return s.turn!==t.turn||sameFlags([...s.flags.filter(tracked),...locks],t.flags.filter(tracked));
}
function benefit(s:Frame,t:Frame,c:Command,note:SuitResult|null){
  const x=windowOf(s),a=distinctFor(s.people[s.owner].general);
  if(!a||c.kind!==0||c.choice>=s.count)return false;
  const draws=t.transfers.filter(m=>m.src===deck&&m.dst===hand(s.owner)).length;
  const heals=t.people[s.owner].changes.filter(d=>d.kind===2).map(d=>d.amount);
  if(c.choice===x.menu.length)return !note&&!draws&&!heals.length;
  const [op,n,,branch]=a.options[x.menu[c.choice]],p=s.people[s.owner];
  if(!note||note.program!==a.id||note.actor!==s.owner||note.target!==null||note.card!==null||
    note.playable.length||note.branch!==branch||s.turn===t.turn&&!t.flags.includes(a.key))return false;
  return op==="draw"?draws===Math.min(n,s.draw.length+s.discard.length)&&!heals.length:
    !draws&&same(heals,[Math.min(n,p.cap-p.hp)]);
}
export function suitMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t))return false;
  const x=windowOf(s),y=windowOf(t),p=s.people[s.owner],a=distinctFor(p?.general),b=paymentFor(p?.general);
  let scraps=s.turn===t.turn?x.scraps:[];
  if(a&&s.turn===t.turn&&p.life===0&&s.phase===4&&s.actor===s.owner&&s.prompt===4&&c.kind===5){
    const id=c.costs[0];
    if(c.costs.length!==1||!t.transfers.some(m=>m.id===id&&m.src===hand(s.owner)&&m.dst===trash&&!m.bottom))return false;
    scraps=[...scraps,id];
  }
  if(!same(scraps,y.scraps))return false;
  const ask=c.kind===1&&paymentByKey(c.name);
  if(ask?ask!==b||s.actor!==s.owner||!targeting(t)||t.owner!==s.owner||s.turn!==t.turn||
    !same(y.menu,suitTargets(s,ask)):targeting(t))return false;
  if(targeting(s)&&(c.kind!==0||c.choice>=s.count))return false;
  const target=targeting(s)?x.menu[c.choice]:undefined;
  if(target!=null?!paying(t)||t.actor!==target||t.owner!==s.owner||s.turn!==t.turn||
    !same(y.menu,discardableHand(s,target,target)):paying(t))return false;
  if(paying(s))return !!b&&paid(s,t,c,b,y.note);
  if(b&&s.turn===t.turn){
    const keep=(f:string)=>f.startsWith("suit/"+b.key+"/")||f.startsWith("picked/"+b.key+"/");
    if(!sameFlags(s.flags.filter(keep),t.flags.filter(keep)))return false;
  }
  return reward(s)?benefit(s,t,c,y.note):y.note===null;
}
