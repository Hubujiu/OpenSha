import {neutral} from "./set-check.ts";
import type {Game,Effect} from "../model.ts";
import type {Command,Frame} from "../kernel.ts";
import {attached,hand,gear,delay,table,trash} from "../movement.ts";
import {allowedGrant,canSwap,collection,readyThreshold,thresholdFor,uniqueCards} from "../skill-dsl/field-book.ts";

// Mirror OpenSha.attachedGate. An exchange must match both sides of the private choice.
export function attachedGate(s:Frame,t:Frame,i:number){
  const p=s.people[i],q=t.people[i];
  const a=thresholdFor(p.general);
  if(!p.awakened&&q.awakened&&(!a||!readyThreshold(a,p.fields.length,s.people.filter(t=>t.life===2).length)||
    s.actor!==i||s.owner!==i||s.phase!==0||s.prompt!==2||p.life!==0))return false;
  if(collection(p.general)?.listen[0]!=="playUse")return true;
  const controlled=s.actor===i && s.owner===i && s.prompt===2 && p.life===0;
  const moved=(id:number,src:number,dst:number)=>t.transfers.some(m=>m.id===id&&m.src===src&&m.dst===dst&&!m.bottom);
  const gained=q.fields.filter(id=>!p.fields.includes(id)),lost=p.fields.filter(id=>!q.fields.includes(id));
  if(!p.awakened && q.awakened){
    // Measure the actual exchange before a following judgement or death
    // can move the new pile again within the same revision.
    const given=t.transfers.filter(m=>m.src===table&&m.dst===attached(i)).map(m=>m.id);
    const taken=t.transfers.filter(m=>m.src===attached(i)&&m.dst===table).map(m=>m.id);
    return controlled && s.phase===0 && !!a && readyThreshold(a,p.fields.length,s.people.filter(t=>t.life===2).length) &&
      given.length===taken.length && new Set([...given,...taken]).size===2*given.length &&
      given.every(id=>p.hand.includes(id)&&moved(id,hand(i),table)) &&
      taken.every(id=>p.fields.includes(id)&&moved(id,table,hand(i))) &&
      (q.life===2 ? q.fields.length===0 : gained.length===given.length&&lost.length===taken.length&&
        gained.every(id=>given.includes(id))&&lost.every(id=>taken.includes(id)));
  }
  if(q.life===2 || (!gained.length&&!lost.length))return true;
  if(!controlled||s.phase!==3)return false;
  if(gained.length===1&&!lost.length)return moved(gained[0],table,attached(i)) &&
    s.people.some((a,j)=>j!==i&&a.life===0&&(moved(gained[0],hand(j),table)||moved(gained[0],gear(j),table)));
  return !gained.length && lost.length===1 && p.awakened && moved(lost[0],attached(i),table) &&
    moved(lost[0],table,trash) && s.people.some((a,j)=>a.life===0 &&
      (a.equipment.some(n=>moved(n,gear(j),trash))||a.delays.some(n=>moved(n,delay(j),trash))));
}


type Ticket={id:number;stage:string;bound:number;given:number[];taken:number[];menu:number[][]};
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const code=(i:number)=>[i+1];

// Index 0 in a card vector is reserved for "finish". The empty vector
// declines. Only replay sees these identities and partial selections.
export function fieldView(g:Game,e:Effect|undefined):Ticket|undefined{
  if(e?.kind!=="field"||g.prompt?.kind!=="pick")return;
  const frame=g.stack.at(-1);
  let given:number[]=[],taken:number[]=[],bound=0;
  if(e.stage==="select"){
    if(frame?.kind!=="afterDamage")throw Error("No damage frame");
    bound=frame.amount;
    given=e.done?e.cards:e.cards.slice(0,-1);
  }else if(e.stage==="exchange"){
    given=e.given;taken=e.taken;
    if(!e.done){
      if(given.length>taken.length)given=given.slice(0,-1);
      else taken=taken.slice(0,-1);
    }
  }
  const menu=g.prompt.options.map(o=>{
    const x=o.steps[0];
    if(x?.kind!=="field")return [];
    if(x.id!==e.id||x.actor!==e.actor||x.stage!==e.stage)throw Error("Mixed field menu");
    switch(x.stage){
      case "accept":return [1];
      case "store":return x.accept?[1]:[];
      case "sample":return code(x.target);
      case "reward":return [x.choice==="heal"?2:1];
      case "grant":return [x.card+1,x.target+1,(x.discard??-1)+1];
      case "select":if(x.pass)return [];if(x.done)return [0];break;
      case "exchange":if(x.done)return [0];break;
    }
    return o.card===undefined?[]:code(o.card);
  });
  return {id:e.id,stage:e.stage,bound,given,taken,menu};
}

type Person=Frame["people"][number];
const board=(p:Person)=>[...p.equipment,...p.delays];
const livingBoard=(s:Frame)=>s.people.some(t=>t.life===0&&board(t).length>0);
const remaining=(pool:number[],xs:number[])=>pool.filter(id=>!xs.includes(id)).map(code);
function expected(s:Frame,w:Ticket):number[][]|undefined{
  const {stage,id,bound,given:xs,taken:ys}=w,i=s.actor,p=s.people[i];
  if(s.prompt!==2||!s.count||!p||p.life!==0||!uniqueCards([...xs,...ys])||
    stage!=="select"&&bound!==0||stage!=="exchange"&&(ys.length||stage!=="select"&&xs.length))return;
  const a=collection(p.general);
  if(a?.id===id){
    if(stage==="store"&&a.listen[0]==="evade")return [[1],[]];
    if(stage==="reduce"&&a.release?.[0]==="otherPlay"&&s.phase===3&&i!==s.owner&&p.fields.length)
      return [...p.fields.map(code),[]];
    if(stage==="sample"&&a.listen[0]==="playUse"&&s.phase===3&&i===s.owner)
      return s.people.flatMap((t,j)=>j!==i&&t.life===0&&(t.hand.length||t.equipment.length)?[code(j)]:[]);
    if(a.listen[0]==="damagePoint"){
      if(stage==="accept")return [[1],[]];
      if(stage==="deposit")return p.hand.map(code);
    }
    if(stage==="select"&&a.listen[0]==="afterDamage"){
      const pool=[...p.hand,...p.equipment];
      if(xs.length>=Math.min(bound,pool.length)||!xs.every(k=>pool.includes(k)))return;
      return [...remaining(pool,xs),...xs.length?[[0]]:[],[]];
    }
    return;
  }
  const b=thresholdFor(p.general);
  if(!b||b.id!==id||s.owner!==i)return;
  if(stage==="grant"&&s.phase===3&&allowedGrant(b,p.fields.length,p.awakened,s.flags,livingBoard(s))){
    const seats=s.people.flatMap((t,j)=>t.life===0?[j]:[]);
    const choices=b.grant.seats==="board"?
      seats.flatMap(j=>board(s.people[j]).flatMap(k=>p.fields.map(n=>[n+1,j+1,k+1]))):
      p.fields.flatMap(n=>seats.map(j=>[n+1,j+1,0]));
    return [...choices,[]];
  }
  if(p.awakened||s.phase!==0||!readyThreshold(b,p.fields.length,s.people.filter(t=>t.life===2).length))return;
  if(stage==="reward"&&b.reward[0]==="choose")return p.hp<p.cap?[[1],[2]]:[[1]];
  if(stage==="exchange"&&b.reward[0]==="drawPer"&&xs.every(n=>p.hand.includes(n))&&ys.every(n=>p.fields.includes(n))){
    if(xs.length===ys.length+1)return remaining(p.fields,ys);
    if(xs.length===ys.length)return [...xs.length<p.fields.length?remaining(p.hand,xs):[],[0]];
  }
}
function valid(s:Frame,w:Ticket){
  const menu=expected(s,w);
  return menu?.length===s.count&&w.menu.length===s.count&&menu.every((row,j)=>same(row,w.menu[j]));
}
// A synchronous draw can refill the deck. Ignore only the concrete
// discard-to-deck hops and require the exact recipient of each top card.
function drawn(s:Frame,t:Frame,i:number,n:number,paid=0){
  const count=Math.min(s.draw.length+s.discard.length+paid,n);
  const span=t.transfers.slice(paid).filter(m=>m.src!==trash||m.dst!==0).slice(0,count);
  return span.length===count&&span.every(m=>m.src===0&&m.dst===hand(i)&&!m.bottom);
}
export function fieldMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.field,v=t.pilot.field;
  if(v&&!valid(t,v))return false;
  const i=s.actor,p=s.people[i],q=t.people[i];
  const b=thresholdFor(p?.general);
  if(v){
    if(v.stage==="deposit"&&!(w?.stage==="accept"&&w.id===v.id&&t.actor===i))return false;
    if(v.stage==="grant"&&!(b?.id===v.id&&c.kind===1&&c.name===b.grant.key))return false;
    if((v.given.length||v.taken.length)&&!(w?.id===v.id&&w.stage===v.stage&&i===t.actor))return false;
  }
  if(!w){
    if(b&&c.kind===1&&c.name===b.grant.key)return v?.stage==="grant"&&v.id===b.id&&neutral(s,t);
    return s.people.every((r,j)=>{
      const after=t.people[j],a=collection(r.general);
      return (r.awakened||!after.awakened)&&(!a||after.fields.every(n=>r.fields.includes(n))&&
        (after.life===2||a.release?.[0]==="prepare"||after.fields.length===r.fields.length));
    });
  }
  if(!valid(s,w)||c.kind!==0||c.actor!==i||!w.menu[c.choice])return false;
  const {stage,given:xs,taken:ys}=w,choice=w.menu[c.choice];
  const [x,y,z]=choice,card=x-1,target=y-1,discard=z-1;
  const moved=(id:number,src:number,dst:number)=>t.transfers.some(m=>m.id===id&&m.src===src&&m.dst===dst&&!m.bottom);
  const added=t.transfers.filter(m=>m.src===table&&m.dst===attached(i)).map(m=>m.id);
  const removed=t.transfers.filter(m=>m.src===attached(i)&&m.dst===table).map(m=>m.id);
  const stay=(given:number[],taken:number[])=>v?.id===w.id&&v.stage===stage&&t.actor===i&&v.bound===w.bound&&
    same(given,v.given)&&same(taken,v.taken)&&neutral(s,t);
  if(!choice.length){
    if(stage==="grant")return neutral(s,t)&&t.owner===i&&!v;
    if(stage==="reduce")return !p.fields.some(id=>moved(id,attached(i),trash)&&q.life!==2);
    if(stage==="accept")return !(v?.id===w.id&&v.stage==="deposit");
    return !added.length;
  }
  switch(stage){
    case "store":return added.length===1&&moved(added[0],0,table);
    case "reduce":{
      const r=collection(p.general)?.release;
      return r?.[0]==="otherPlay"&&moved(card,attached(i),trash)&&(s.turn!==t.turn||t.flags.includes(r[4][1]));
    }
    case "sample":return added.length===1&&(moved(added[0],hand(card),table)||moved(added[0],gear(card),table));
    case "accept":{
      const a=collection(p.general);
      if(a?.listen[0]!=="damagePoint")return false;
      if(s.pilot.silenced?.includes(i))return v?.stage!=="deposit"||v.id!==w.id;
      if(!p.hand.length&&!s.draw.length&&!s.discard.length)return !q.hand.length;
      return v?.id===w.id&&v.stage==="deposit"&&t.actor===i&&drawn(s,t,i,a.listen[2]);
    }
    case "deposit":return same(added,[card])&&moved(card,hand(i),table);
    case "select":{
      const chosen=x?[...xs,card]:xs;
      if(x&&chosen.length<Math.min(w.bound,p.hand.length+p.equipment.length))return stay(chosen,[]);
      return same(added,chosen)&&chosen.every(id=>moved(id,hand(i),table)||moved(id,gear(i),table));
    }
    case "reward":{
      if(b?.reward[0]!=="choose"||!q.awakened)return false;
      const first=q.changes[0];
      if(x===2)return first?.kind===2&&first.amount===Math.min(b.reward[2][1],p.cap-p.hp);
      return first?.kind===3&&first.amount===b.cost[1]&&drawn(s,t,i,b.reward[1][1]);
    }
    case "exchange":{
      if(x)return xs.length===ys.length?stay([...xs,card],ys):stay(xs,[...ys,card]);
      return q.awakened&&canSwap(p.fields,p.hand,xs,ys)&&same(added,xs)&&same(removed,ys);
    }
    case "grant":{
      if(!b)return false;
      const paid=b.grant.pay[1]==="direct"?moved(card,attached(i),trash):
        moved(card,attached(i),table)&&moved(card,table,trash);
      if(!paid)return false;
      if(z)return moved(discard,gear(target),trash)||moved(discard,delay(target),trash);
      return (t.turn!==s.turn||b.grant.limit!=="phase"||t.flags.includes(b.grant.key))&&
        b.grant.effect[0]==="draw"&&drawn(s,t,target,b.grant.effect[1],b.grant.pay[1]==="direct"?1:2);
    }
    default:return false;
  }
}
