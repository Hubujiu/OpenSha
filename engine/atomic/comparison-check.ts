import {challengeSeats,comparisonRank} from "../intent.ts";
import {instruction,processingProgram,quota,randomCost,prevention} from "../skill-dsl/challenge-book.ts";
import type {ChallengeProgram,Role} from "../skill-dsl/challenges.ts";
import {recordFor} from "../skill-dsl/record-book.ts";
import type {Frame,Command} from "../kernel.ts";
import {discardRoute} from "./physical-cost.ts";
import {hand,table,trash} from "../movement.ts";
import {intervened} from "../impact.ts";
import {comparisonView,effectsView} from "./comparison-wire.ts";
import {recordView} from "./record-wire.ts";
import type {Ward} from "./challenges.ts";

type View=ReturnType<typeof comparisonView>;
type Outcome=View["results"][number];
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const quiet=(s:Frame,t:Frame)=>!t.transfers.length&&s.turn===t.turn&&s.owner===t.owner&&t.phase===3&&
  s.people.every((p,i)=>same(p.hand,t.people[i].hand)&&same(p.equipment,t.people[i].equipment)&&
    p.hp===t.people[i].hp&&p.life===t.people[i].life);
const empty=(p:View)=>!p.stage&&!p.targets.length&&!p.cards.length&&!p.pending.length&&!p.results.length&&!p.rng;
const present=(s:Frame,a:ChallengeProgram)=>s.revision!==0&&s.people.some(p=>p.general===a.versionKey);
const clear=(p:View)=>!p.stage&&!p.targets.length&&!p.cards.length&&!p.pending.length&&!p.rng;
const move=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});

// An accepted target spends its quota before either hand is sealed.
// Recover just that reservation when rechecking the original candidates.
function seats(s:Frame,a:ChallengeProgram,target?:number){
  const owner=s.people[s.owner];
  if(!owner||s.result!==0)return [];
  const state=target===undefined?s:{...s,actor:s.owner,flags:s.flags.filter(k=>k!==quota(a,target))};
  return challengeSeats(state,owner,a);
}
function stage(s:Frame,a:ChallengeProgram,p:View){
  if(!present(s,a))return empty(p);
  if(!p.stage)return clear(p);
  if(s.prompt!==2||p.results.length)return false;
  if(p.stage==="target"){
    const targets=seats(s,a);
    return s.actor===s.owner&&targets.length>0&&same(p.targets,targets)&&s.count===targets.length+1&&
      !p.pending.length&&!p.cards.length&&!p.rng;
  }
  const pair=p.pending[0],first=p.stage==="owner";
  if(!pair||p.pending.length!==1||pair.owner!==s.owner||!s.flags.includes(quota(a,pair.target))||
     !seats(s,a,pair.target).includes(pair.target)||p.targets.length||s.actor!==(first?s.owner:pair.target)||
     !same(p.cards,s.people[s.actor].hand)||s.count!==p.cards.length)return false;
  if(first)return pair.first===0&&p.rng===0;
  return pair.first>0&&s.people[s.owner].hand.includes(pair.first-1)&&
    (randomCost(a)?Number.isSafeInteger(p.rng)&&p.rng>=0&&p.rng<4294967296:p.rng===0);
}
function transition(s:Frame,t:Frame,c:Command,a:ChallengeProgram,p:View,q:View){
  if(!stage(s,a,p)||!stage(t,a,q))return false;
  if(c.kind===1&&c.name===a.key)return clear(p)&&s.prompt===3&&s.actor===s.owner&&quiet(s,t)&&
    same(s.flags,t.flags)&&q.stage==="target"&&same(q.targets,seats(s,a));
  if(!p.stage)return empty(q)&&(s.turn!==t.turn||s.people.every((_,i)=>
    s.flags.includes(quota(a,i))===t.flags.includes(quota(a,i))));
  if(c.kind!==0||c.choice>=s.count)return false;
  if(p.stage==="target"){
    if(!quiet(s,t))return false;
    if(c.choice===s.count-1)return empty(q)&&same(s.flags,t.flags);
    const target=p.targets[c.choice];
    return target!==undefined&&q.stage==="owner"&&same(t.flags,[...s.flags,quota(a,target)])&&
      same(q.pending,[{owner:s.owner,target,first:0}]);
  }
  const pair=p.pending[0],card=p.cards[c.choice];
  if(card===undefined)return false;
  if(p.stage==="owner")return quiet(s,t)&&same(s.flags,t.flags)&&q.stage==="peer"&&
    same(q.pending,[{...pair,first:card+1}]);
  const {owner,target}=pair,first=pair.first-1;
  if(first===card||!clear(q)||s.turn===t.turn&&!t.flags.includes(quota(a,target)))return false;
  const ar=comparisonRank(s,owner,first),br=comparisonRank(s,target,card);
  const result={owner,target,cards:[first,card],ranks:[ar,br],
    winner:ar===br?0:(ar>br?owner:target)+1,loser:ar===br?0:(ar>br?target:owner)+1};
  return same(q.results,[result])&&same(t.transfers.slice(0,4),
    [move(first,hand(owner),table),move(card,hand(target),table),move(first,table,trash),move(card,table,trash)]);
}

function wards(s:Frame,t:Frame,added:Ward|undefined){
  const p=effectsView(s),q=effectsView(t);
  const live=s.people.map(p=>p.life!==2),expired:typeof q.expired=[];
  const history=added?[...p.wards.filter(w=>w.owner!==added.owner||w.source!==added.source),added]:p.wards;
  let active=history,owner=s.owner,turn=s.turn;
  for(const tick of t.ticks){
    if(tick.kind===4){live[tick.value]=false;continue;}
    if(tick.kind!==0&&tick.kind!==1)continue;
    const ending=active.filter(w=>w.source===owner&&w.opened<turn);
    for(const w of ending)expired.push({...w,closed:turn});
    active=active.filter(w=>!ending.includes(w));
    if(tick.kind===0||live[tick.value]){owner=tick.value;turn++;}
  }
  if(!same(active,q.wards)||!same(expired,q.expired))return false;
  return q.prevented.every(hit=>hit.amount>0&&hit.turn>=s.turn&&hit.turn<=t.turn&&
    history.some(w=>w.owner===hit.owner&&w.source===hit.source&&w.opened<=hit.turn&&
      !expired.some(x=>x.owner===w.owner&&x.source===w.source&&x.opened===w.opened&&x.closed<hit.turn)));
}
function discarded(s:Frame,t:Frame,r:Outcome,rngBefore:number){
  if(s.book.some(x=>x.point==="@discardable"))return false;
  const cost=effectsView(t).discard,p=s.people[r.owner],pool=[...p.hand.filter(id=>id!==r.cards[0]),...p.equipment];
  if(!pool.length)return !cost.length;
  const rng=(Math.imul(1664525,rngBefore)+1013904223)>>>0,card=pool[Math.floor(rng/4294967296*pool.length)];
  const route=discardRoute(p,r.owner,card);
  if(!route.length||!same(cost,[{owner:r.owner,card,rngBefore,rngAfter:rng}])||
    !same(t.transfers.slice(4,4+route.length),route))return false;
  return recordFor("discardLoss")?.versionKey!==p.general||
    recordView(t).losses.slice(recordView(s).losses.length).some(x=>
      x.owner===r.owner&&x.card===card&&x.turn===s.turn&&x.kind==="discard"&&x.index===4+route.length-1);
}
function participant(r:Outcome,role:Role){
  if(role==="owner"||role==="target")return r[role];
  if((role==="winner"||role==="loser")&&r[role]!==0)return r[role]-1;
}
const slots=[1,2] as const;
function effectsAllowed(s:Frame){
  const p=effectsView(s);
  const plans=slots.flatMap(i=>{
    const a=processingProgram(i);
    return a&&present(s,a)?[a]:[];
  });
  return [...p.wards,...p.expired,...p.prevented].every(w=>plans.some(a=>prevention(a)&&
    a.versionKey===s.people[w.owner]?.general))&&p.discard.every(r=>plans.some(a=>randomCost(a)&&
    a.versionKey===s.people[r.owner]?.general));
}
export function comparisonMatches(s:Frame,t:Frame,c:Command){
  if(!effectsAllowed(s)||!effectsAllowed(t))return false;
  let added:Ward|undefined,random=false;
  for(const slot of slots){
    const a=processingProgram(slot),p=comparisonView(s,slot),q=comparisonView(t,slot);
    if(!a){if(!empty(p)||!empty(q))return false;continue;}
    if(!transition(s,t,c,a,p,q))return false;
    const result=q.results[0];
    if(!result)continue;
    const [x,y]=result.ranks;
    for(const op of instruction(a,x>y?"win":x===y?"tie":"loss")){
      if(op[0]==="preventFrom"){
        if(added)return false;
        added={owner:result.owner,source:result[op[1]],opened:s.turn};
      }else if(op[0]==="discardRandom"){
        if(random||!discarded(s,t,result,p.rng))return false;
        random=true;
      }else if(op[0]==="damage"){
        const source=participant(result,op[1]),target=participant(result,op[2]);
        if(source===undefined||target===undefined)return false;
        const change=t.people[target]?.changes[0];
        if(!(change?.kind===0&&change.amount===op[3]||intervened(t,source,target,op[3])))return false;
      }else return false;
    }
  }
  return (random||!effectsView(t).discard.length)&&wards(s,t,added);
}
