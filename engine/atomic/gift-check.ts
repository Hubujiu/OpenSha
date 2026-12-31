import type {Command,Frame} from "../kernel.ts";
import {giftFlag,giftFor} from "../skill-dsl/gift-book.ts";
import {routed} from "./physical-cost.ts";
import {hand,table} from "../movement.ts";
import {committedCosts} from "./use-history.ts";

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
  const a=giftFor(s.people[s.owner]?.general),w=s.pilot.giftChoice;
  if(a?.reward[0]==="trackUse"&&w?.stage==="target"&&w.id===a.id&&
    s.turn===t.turn&&s.phase===3&&s.prompt===2&&c.kind===0&&c.actor===s.owner){
    const i=w.menu[c.choice]?.[0];
    if(i!==undefined&&i!==s.owner){
      const flag=giftFlag(a,i);
      if(s.flags.includes(flag)||!t.flags.includes(flag)||routed(s,t,s.owner,i,w.paid)<=0)return false;
      for(const id of w.paid)fresh.push({program:a.id,owner:s.owner,target:i,id,turn:s.turn});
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
    // A weapon can consume the gifted attack by menu index. The choice
    // itself has no card IDs. Require the attack debit and exactly this
    // material from the original recipient, excluding virtual launches.
    const launch=c.kind===0&&c.actor===g.target&&!c.name&&!c.costs.length&&
      t.modes.includes(3)?committedCosts(s,t,c):undefined;
    const used=physical&&(c.kind===2||c.kind===6&&s.borrowUse)||launch?.length===1&&launch[0]===g.id;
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
