import type {Command,Frame} from "../kernel.ts";
import {exactGift,giftFlag,giftFor,giftPhase} from "../skill-dsl/gift-book.ts";
import {gear,hand,stored,table,trash} from "../movement.ts";
import type {Effect,Game} from "../model.ts";
import {catalog} from "../generated.ts";
import {rulesView} from "../intent.ts";
import {decide} from "../ruleset/permissions.ts";

type Mark=NonNullable<Frame["pilot"]["gifts"]>[number];
const same=(x:Mark,y:Mark)=>x.id===y.id&&x.owner===y.owner&&x.target===y.target&&x.turn===y.turn&&x.program===y.program;
const inDeck=(z:number)=>Number(z===0||z===1);

// A single choice can finish several turns, including skipped and extra turns.
function expired(s:Frame,t:Frame,g:Mark){
  let {owner,turn}=s;
  const alive=s.people.map(p=>p.life!==2);
  for(const {kind,value} of t.ticks){
    if(kind===4)alive[value]=false;
    if(kind===0||kind===1&&alive[value]){
      if(owner===g.target&&turn>g.turn)return true;
      owner=value;turn++;
    }
  }
  return false;
}

// Build the debt from the original hand and phase payment. A later transfer
// cannot revive a previously consumed mark, even for the same physical id.
export function giftMatches(s:Frame,t:Frame,c:Command){
  const old=s.pilot.gifts??[],actual=t.pilot.gifts??[],rewards=t.pilot.giftRewards??[];
  const fresh:Mark[]=[],expected:Mark[]=[];
  const a=giftFor(s.people[s.owner]?.general);
  if(a?.reward[0]==="trackUse"&&s.turn===t.turn&&s.phase===3&&s.prompt===2&&c.kind===0&&c.actor===s.owner){
    for(const [i] of s.people.entries()){
      const flag=giftFlag(a,i);
      if(i===s.owner||s.flags.includes(flag)||!t.flags.includes(flag))continue;
      for(const m of t.transfers)if(m.src===hand(s.owner)&&m.dst===hand(i)&&!m.bottom)
        fresh.push({program:a.id,owner:s.owner,target:i,id:m.id,turn:s.turn});
    }
  }
  let cursor=0;
  for(const g of old){
    const program=giftFor(s.people[g.owner]?.general);
    if(!program||program.id!==g.program||program.reward[0]!=="trackUse"||
      g.owner===g.target||g.turn>s.turn||!s.people[g.target]?.hand.includes(g.id))return false;
    const pos=t.transfers.findIndex(m=>m.id===g.id&&m.src===hand(g.target));
    if(pos<0){
      if(!expired(s,t,g))expected.push(g);
      continue;
    }
    const physical=c.actor===g.target&&!c.name&&c.costs.length===1&&c.costs[0]===g.id;
    const used=physical&&(c.kind===2||c.kind===6&&s.borrowUse);
    if(!used||t.transfers[pos].dst!==table||s.people[g.owner].life!==0||s.pilot.silenced?.includes(g.owner))continue;
    const r=rewards[cursor++];
    if(!r||r.id!==g.id||r.owner!==g.owner||r.start<=pos||r.start>r.stop||r.stop>t.transfers.length||
       !Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.stop))return false;
    let left=s.draw.length+s.discard.length;
    for(const m of t.transfers.slice(0,r.start))left+=inDeck(m.dst)-inDeck(m.src);
    const moves=t.transfers.slice(r.start,r.stop);
    if(moves.some(m=>m.bottom||!(m.src===1&&m.dst===0||m.src===0&&m.dst===hand(g.owner)))||
      moves.filter(m=>m.src===0).length!==Math.min(left,program.reward[3][2]))return false;
  }
  expected.push(...fresh);
  return cursor===rewards.length&&expected.length===actual.length&&
    expected.every((x,i)=>same(x,actual[i]))&&new Set(actual.map(x=>x.id)).size===actual.length;
}

type Ticket={id:number;stage:"reveal"|"obtain"|"exact";other:number;paid:number[];shown:number[];menu:number[][]};
const eq=(xs:number[],ys:number[])=>xs.length===ys.length&&xs.every((n,i)=>n===ys[i]);
export function giftChoice(g:Game,e:Effect|undefined):Ticket|undefined{
  if(g.prompt?.kind!=="pick"||e?.kind!=="donate"||
    e.stage!=="reveal"&&e.stage!=="obtain"&&e.stage!=="exact")return;
  const paid=e.stage==="exact"?e.cards.slice(0,-1):[];
  const other=e.stage!=="exact"?0:e.giver===e.owner?e.target:e.giver;
  const menu=g.prompt.options.map(o=>{
    const x=o.steps[0];
    if(!x)return [];
    if(x.kind!=="donate"||e.id!==x.id||e.stage!==x.stage||e.owner!==x.owner)
      throw Error("Mixed request menu");
    if(x.stage==="obtain")return [x.target,(x.card??-1)+1];
    if(x.stage==="reveal")return [x.target];
    if(x.stage==="exact"&&e.stage==="exact"&&e.giver===x.giver&&e.target===x.target&&
        eq(x.cards.slice(0,-1),paid)&&o.card===x.cards.at(-1)&&o.card!==undefined)return [o.card];
    throw Error("Mixed exact payment");
  });
  const shown=e.stage==="exact"&&e.giver!==e.owner?
    g.events.slice(-g.players[e.owner].hand.length).flatMap(x=>x.type==="reveal"&&x.actor===e.owner?[x.card]:[]):[];
  return {id:e.id,stage:e.stage,other,paid,shown,menu};
}

const face=(id:number|null)=>id===null?{name:"",family:""}:
  {name:catalog[id][0],family:["基本","锦囊","延时","装备"][catalog[id][1]]};
function allowed(s:Frame,actor:number,target:number|null,id:number|null){
  const point=target===null?"@canGift":"@canGain";
  return !s.book.some(r=>r.point===point)||!!decide(s.book,rulesView(s),point,actor,target,face(id),1,0,1);
}
function cardsOf(s:Frame,i:number){
  const p=s.people[i];
  return [...p.hand,...p.equipment].filter(id=>allowed(s,i,null,id));
}
function plan(s:Frame){
  return giftPhase(s.phase===3?"play":s.phase===4?"discard":"",s.people[s.owner]?.general);
}
function menuFor(s:Frame,w:Ticket){
  const a=plan(s),p=s.people[s.owner];
  if(!a||a.id!==w.id||s.prompt!==2||p.life!==0||s.pilot.silenced?.includes(s.owner)||p.hand.length<a.minimum)return;
  const from=a.transfer[1]==="owner";
  if(w.stage==="exact"){
    const giver=from?s.owner:w.other,ids=w.paid,t=s.people[w.other];
    if(!t||t.life!==0||s.owner===w.other||giver!==s.actor||!eq(w.shown,from?[]:p.hand))return;
    const pool=cardsOf(s,giver),count=exactGift(a.transfer[3],p.hp,pool.length);
    if(ids.length>=count||new Set(ids).size!==ids.length||ids.some(id=>!pool.includes(id)))return;
    return pool.filter(id=>!ids.includes(id)).map(id=>[id]);
  }
  if(w.stage!==a.before[0]||s.owner!==s.actor||w.other||w.paid.length||w.shown.length)return;
  const choices:number[][]=[];
  for(const [i,t] of s.people.entries()){
    if(i===s.owner||t.life!==0||!(t.hand.length||t.equipment.length))continue;
    if(!from&&!exactGift(a.transfer[3],p.hp,cardsOf(s,i).length))continue;
    if(w.stage==="reveal")choices.push([i]);
    else{
      if(t.hand.length&&allowed(s,s.owner,i,null))choices.push([i,0]);
      for(const id of t.equipment)if(allowed(s,s.owner,i,id))choices.push([i,id+1]);
    }
  }
  if(choices.length)return [...choices,[]];
}
function valid(s:Frame,w:Ticket){
  const expected=menuFor(s,w);
  return !!expected&&s.count===expected.length&&w.menu.length===s.count&&expected.every((row,i)=>eq(row,w.menu[i]));
}
function start(s:Frame,t:Frame,w:Ticket,other:number,paid:number[]){
  const v=t.pilot.giftChoice;
  return t.turn===s.turn&&t.owner===s.owner&&t.phase===s.phase&&v?.id===w.id&&v.stage==="exact"&&
    v.other===other&&eq(v.paid,paid);
}
// The cargo of a detached treasure is discarded before that item moves.
function routed(s:Frame,t:Frame,giver:number,target:number,ids:number[]){
  const p=s.people[giver];
  let cursor=0;
  function expect(id:number,src:number,dst:number){
    const m=t.transfers[cursor++];
    return m?.id===id&&m.src===src&&m.dst===dst&&!m.bottom;
  }
  for(const id of ids){
    const equipped=p.equipment.includes(id);
    if(equipped&&catalog[id][4]==="treasure"&&
       !p.storage.every(i=>expect(i,stored(giver),trash)))return -1;
    if(!expect(id,equipped?gear(giver):hand(giver),hand(target)))return -1;
  }
  return cursor;
}
export function requestMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.giftChoice,v=t.pilot.giftChoice;
  if(!v&&t.phase===3&&(t.prompt===2||t.prompt===3)&&t.actor===t.owner&&
    t.ticks.some(x=>x.kind===2&&x.value===3)){
    const a=plan(t);
    if(a&&menuFor({...t,prompt:2},{id:a.id,stage:a.before[0],other:0,paid:[],shown:[],menu:[]}))return false;
  }
  if((t.pilot.tag==="dengOffer"||t.pilot.tag==="dengGive")&&!v)return false;
  if(v&&!valid(t,v))return false;
  if(v&&v.stage!=="exact"&&!t.ticks.some(x=>x.kind===2&&x.value===t.phase))return false;
  if(!w)return v?.stage!=="exact";
  const a=plan(s),choice=w.menu[c.choice];
  if(!a||!choice||!valid(s,w)||c.kind!==0||c.actor!==s.actor)return false;
  const p=s.people[s.owner],closed=v?.stage!=="exact";
  if(!choice.length)return closed;
  if(w.stage==="reveal")return !t.transfers.length&&start(s,t,w,choice[0],[]);
  if(w.stage==="obtain"){
    const [other,code]=choice,m=t.transfers[0],q=s.people[other];
    if(!code&&(!m||!q.hand.includes(m.id)))return false;
    const used=routed(s,t,other,s.owner,[code?code-1:m.id]);
    if(used<0)return false;
    if(!exactGift(a.transfer[3],p.hp,cardsOf(t,s.owner).length))return closed;
    return t.transfers.length===used&&start(s,t,w,other,[]);
  }
  const from=a.transfer[1]==="owner",giver=from?s.owner:w.other,target=from?w.other:s.owner;
  const ids=[...w.paid,choice[0]];
  if(ids.length<exactGift(a.transfer[3],p.hp,cardsOf(s,giver).length))
    return !t.transfers.length&&start(s,t,w,w.other,ids);
  return closed&&routed(s,t,giver,target,ids)>0;
}
