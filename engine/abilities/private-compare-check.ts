import {comparisonRank} from "../intent.ts";
import {challengePrograms} from "../skill-dsl/installed.ts";
import type {Frame,Command} from "../kernel.ts";
import {roster,pilotRoster} from "../generated.ts";
import {hand,table,trash} from "../movement.ts";
const {versionKey:v,key}=challengePrograms.find(a=>a.compare?.channel===1)!;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const ownsComparison=(s:Frame)=>s.people[s.owner]?.general===v&&s.people[s.owner].life===0&&!!s.people[s.owner].hand.length&&s.phase===3;
const skills=new Map<string,readonly string[]>([...roster,...pilotRoster].map(h=>[h.name,h.skills]));
const targets=(s:Frame)=>s.people.flatMap((p,i)=>i!==s.owner&&p.life===0&&p.hand.length&&
  !skills.get(p.general)?.includes("谦节")?[i]:[]);
export function compareMatches(s:Frame,t:Frame,c:Command){
  const p=s.pilot,q=t.pilot,tag=p.tag,next=q.tag,ask=c.kind===1&&c.name===key;
  const tags=["compareTarget","compareOwner","comparePeer"],quiet=!t.transfers.length&&
    s.people.every((x,i)=>same(x.hand,t.people[i].hand)&&x.hp===t.people[i].hp);
  const empty=q.compareTargets.length===0&&q.compareCards.length===0&&q.comparePending.length===0&&q.compareResults.length===0;
  const noCompare=!tags.includes(next)&&empty;
  const sameTurn=s.turn===t.turn&&s.owner===t.owner&&t.phase===3;
  const targetOK=(x:number)=>targets(s).includes(x);
  const endChoice=c.kind===0&&c.choice===s.count-1;
  if(ask)return ownsComparison(s)&&s.actor===s.owner&&!s.flags.includes(key)&&targets(s).length>0&&
    p.comparePending.length===0&&quiet&&sameTurn&&next==="compareTarget"&&t.actor===s.owner&&t.prompt===2&&
    same(q.compareTargets,targets(s))&&t.count===q.compareTargets.length+1&&q.compareCards.length===0&&q.comparePending.length===0&&q.compareResults.length===0&&!t.flags.includes(key);
  if(tag==="compareTarget"){
    if(!ownsComparison(s)||s.actor!==s.owner||s.prompt!==2||s.flags.includes(key)||c.kind!==0||
      !same(p.compareTargets,targets(s))||s.count!==p.compareTargets.length+1||p.comparePending.length!==0||!quiet||!sameTurn)return false;
    if(endChoice)return noCompare&&!t.flags.includes(key);
    const target=p.compareTargets[c.choice];
    return target!==undefined&&targetOK(target)&&next==="compareOwner"&&t.actor===s.owner&&t.prompt===2&&
      t.flags.includes(key)&&same(q.comparePending,[{owner:s.owner,target,first:0}])&&q.compareTargets.length===0&&
      same(q.compareCards,s.people[s.owner].hand)&&t.count===q.compareCards.length&&q.compareResults.length===0;
  }
  if(tag==="compareOwner"||tag==="comparePeer"){
    const a=p.comparePending[0];
    if(!a||p.comparePending.length!==1||!ownsComparison(s)||a.owner!==s.owner||!targetOK(a.target)||!s.flags.includes(key)||s.prompt!==2||
       c.kind!==0||s.actor!==(tag==="compareOwner"?s.owner:a.target)||!same(p.compareCards,s.people[s.actor].hand)||s.count!==p.compareCards.length)return false;
    const card=p.compareCards[c.choice];if(card===undefined)return false;
    if(tag==="compareOwner")return a.first===0&&quiet&&sameTurn&&next==="comparePeer"&&t.actor===a.target&&t.prompt===2&&
      t.flags.includes(key)&&same(q.comparePending,[{...a,first:card+1}])&&q.compareTargets.length===0&&
      same(q.compareCards,s.people[a.target].hand)&&t.count===q.compareCards.length&&q.compareResults.length===0;
    const first=a.first-1;if(a.first<=0||first===card||!s.people[s.owner].hand.includes(first)||tags.includes(next)||
      q.comparePending.length||q.compareTargets.length||q.compareCards.length)return false;
    const ar=comparisonRank(s,a.owner,first),br=comparisonRank(s,a.target,card);
    const result={owner:a.owner,target:a.target,cards:[first,card],ranks:[ar,br],
      winner:ar===br?0:(ar>br?a.owner:a.target)+1,loser:ar===br?0:(ar>br?a.target:a.owner)+1};
    const move=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});
    const expected=[move(first,hand(a.owner),table),move(card,hand(a.target),table),move(first,table,trash),move(card,table,trash)];
    return same(q.compareResults,[result])&&same(t.transfers.slice(0,4),expected)&&
      (s.turn!==t.turn||t.flags.includes(key));
  }
  return p.comparePending.length===0&&p.compareTargets.length===0&&p.compareCards.length===0&&noCompare&&
    (s.turn!==t.turn||s.flags.includes(key)===t.flags.includes(key));
}
