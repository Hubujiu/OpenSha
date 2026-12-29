import type {Frame,Command} from "../kernel.ts";
import type {Game} from "../model.ts";
import {growthFor,recoveryFor,equipmentExit} from "../skill-dsl/progress-book.ts";
import {gear,hand,trash} from "../movement.ts";
import {visible} from "../intent.ts";

type Ledger={owner:number;pending:number;stage:string;menu:number[];cue:string;exits:number[];start?:number};
const same=(xs:number[],ys:number[])=>xs.length===ys.length&&xs.every((x,i)=>x===ys[i]);
export function rewardState(g:Game):Ledger|undefined{
  const s=g.rewards;
  if(!s||!s.offer&&!s.losses&&!g.rewardNotice&&!g.rewardExits&&g.rewardStart===undefined)return;
  const {owner,offer,losses:pending}=s,version=g.players[owner]?.general?.versionKey;
  const a=offer==="aid"?recoveryFor(version):growthFor(version);
  const q=g.prompt;
  if(offer&&(!a||q?.kind!=="pick"||q.actor!==owner))throw Error("Detached reward window");
  const menu=offer&&a&&q?.kind==="pick"?q.options.map(row=>{
    const e=row.steps[0];
    if(e?.kind!=="progress"||e.id!==a.id||e.actor!==owner)throw Error("Mixed reward window");
    return ["pass","healed","self","draw"].indexOf(e.choice);
  }):[];
  let cue="";
  if(g.rewardNotice){
    const e=g.events.findLast(x=>x.seq===g.rewardNotice);
    if(e?.type!=="skill"||!e.origin||e.actor!==owner||e.origin.branchId!=="base")
      throw Error("Missing reward notice");
    cue=[e.origin.versionKey,e.origin.skillId,e.origin.sourceId].join("/");
  }
  return {owner,pending,stage:offer??"",menu,cue,exits:g.rewardExits??[],
    ...(g.rewardStart===undefined?{}:{start:g.rewardStart})};
}
function valid(s:Frame){
  const w=s.pilot.reward;
  if(!w)return !s.people.some(p=>p.aiding);
  const p=s.people[w.owner],a=recoveryFor(p?.general),b=growthFor(p?.general);
  if(!p||!a||!b||!Number.isSafeInteger(w.pending)||w.pending<0||
    p.aiding!==(w.stage==="aid")||s.people.some((q,i)=>q.aiding&&i!==w.owner))return false;
  if(!w.stage)return !w.menu.length;
  if(s.pilot.giftChoice?.stage==="exact")return false;
  if(s.prompt!==2||s.actor!==w.owner||w.menu.length!==s.count||p.life!==0)return false;
  const skills=visible(s,p,w.owner);
  return w.stage==="aid"?!p.returned&&s.phase===3&&same(w.menu,[1,2,0])&&skills.includes(a.key):
    w.stage==="loss"&&p.returned&&w.pending>0&&same(w.menu,[3,0])&&skills.includes(b.grant.key);
}
function drawn(s:Frame,t:Frame,actor:number,n:number){
  const want=Math.min(s.draw.length+s.discard.length,n);
  const moves=t.transfers.filter(m=>m.src!==trash||m.dst!==0).slice(0,want);
  return moves.length===want&&moves.every(m=>m.src===0&&m.dst===hand(actor)&&!m.bottom);
}
function selected(s:Frame,t:Frame,c:Command){
  const w=s.pilot.reward,cue=t.pilot.reward?.cue??"";
  if(!w?.stage)return !cue;
  if(c.kind!==0||c.actor!==w.owner||c.choice>=w.menu.length)return false;
  const choice=w.menu[c.choice];
  if(choice===0)return !cue;
  const v=s.people[w.owner].general;
  if(choice===3){
    const d=growthFor(v)!.grant;
    return cue===d.key+"/"+d.origin&&drawn(s,t,w.owner,d.select[1]);
  }
  const a=recoveryFor(v)!,row=a.menu[choice-1];
  return cue===a.key+"/printed"&&drawn(s,t,row[0]==="healed"?s.owner:w.owner,row[1]);
}
export function rewardMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t)||!selected(s,t,c))return false;
  const w=s.pilot.reward,v=t.pilot.reward,exits=v?.exits??[];
  const i=t.people.findIndex(p=>growthFor(p.general));
  if(i===-1)return !w&&!v;
  if(w&&w.owner!==i||v&&v.owner!==i)return false;
  const p=s.people[i],q=t.people[i],start=v?.start??0,granted=!p.returned&&q.returned;
  if(granted!==(v?.start!==undefined)||!Number.isSafeInteger(start)||start<0||start>t.transfers.length)return false;
  const losses=t.transfers.flatMap((m,j)=>q.returned&&j>=start&&equipmentExit(m.src,m.dst,gear(i))?[j]:[]);
  // Losses prior to death or a change of suppression are eligible only
  // at their actual transfer index. With continuous eligibility all count.
  if(q.life===0&&!s.pilot.silenced?.includes(i)&&!t.pilot.silenced?.includes(i)){
    if(!same(exits,losses))return false;
  }else if(exits.some((n,k)=>!losses.includes(n)||k>0&&n<=exits[k-1]))return false;
  return (v?.pending??0)===(w?.pending??0)+exits.length-Number(w?.stage==="loss");
}
