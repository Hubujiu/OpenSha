import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {deck,hand,gear} from "../movement.ts";
import type {HuomoReceipt} from "./h4c-zhong-huomo-active.ts";
const same=(a:HuomoReceipt,b:HuomoReceipt)=>a.actor===b.actor&&a.target===b.target&&a.cost===b.cost&&a.name===b.name&&a.mode===b.mode&&a.need===b.need&&a.turn===b.turn&&a.token===b.token&&a.src===b.src;
const slash=(name:string)=>["杀","火杀","雷杀"].includes(name);
const budget=(actor:number,name:string)=>"huomo/"+actor+"/"+(slash(name)?"杀":name);
const natural=(x:number)=>Number.isSafeInteger(x)&&x>=0;
export function huomoSource(s:Frame,c:Command){
  const p=s.people[s.actor],id=c.costs[0],raw=catalog[id],d=s.pilot.huomoDemand,target=s.pilot.huomoTarget-1;
  if(c.choice!==2658||c.actor!==s.actor||p?.general!=="msgs-2593-classic"||c.costs.length!==1||!raw||raw[1]===0||raw[2]%2!==0||
    !(p.hand.includes(id)||p.equipment.includes(id))||s.flags.includes(budget(s.actor,c.name))||s.pilot.huomoActive.length)return false;
  if(c.kind===2)return d===1&&p.life===0&&s.prompt===3&&s.phase===3&&s.actor===s.owner&&
    ["杀","火杀","雷杀","桃","酒"].includes(c.name)&&(slash(c.name)?c.targets.length===1&&c.targets[0]!==s.actor&&s.people[c.targets[0]]?.life===0:c.targets.length===0);
  if(c.kind!==6||s.prompt!==5||c.targets.length)return false;
  if(d===2)return s.demand===1&&p.life===0&&target===s.actor&&s.pilot.huomoNeed>0&&c.name==="闪";
  if(d===3)return s.borrowUse&&s.demand===2&&p.life===0&&target!==s.actor&&s.people[target]?.life===0&&slash(c.name);
  if(d===4)return s.demand===4&&target===s.patient&&s.people[target]?.life===1&&
    (p.life===0||p.life===1&&target===s.actor)&&(c.name==="桃"||c.name==="酒"&&target===s.actor);
  return false;
}
export function huomoPrice(s:Frame,c:Command,m:Frame["transfers"][number]){
  if(!huomoSource(s,c))return false;
  const id=c.costs[0],p=s.people[c.actor];
  return m.id===id&&m.src===(p.hand.includes(id)?hand(c.actor):gear(c.actor))&&m.dst===deck&&!m.bottom;
}
export function huomoLedger(s:Frame,t:Frame,c:Command){
  const old=s.flags.filter(f=>f.startsWith("huomo/")),now=t.flags.filter(f=>f.startsWith("huomo/"));
  const expected=t.turn!==s.turn?[]:c.choice===2658?[...old,budget(c.actor,c.name)]:old;
  if(new Set(old).size!==old.length||now.length!==expected.length||now.some((f,i)=>f!==expected[i]))return false;
  if(s.pilot.huomoActive.length>1||t.pilot.huomoActive.length>1||t.pilot.huomoIssued.length>1||t.pilot.huomoClosed.length>1||s.pilot.huomoResolved.length>1||t.pilot.huomoResolved.length>1)return false;
  let active:HuomoReceipt|undefined=s.pilot.huomoActive[0];
  let resolved:number|undefined=s.pilot.huomoResolved[0];
  if(resolved!==undefined&&(!active||slash(active.name)||resolved!==active.token))return false;
  if(c.choice===2658){
    if(!huomoSource(s,c)||active||t.pilot.huomoIssued.length!==1)return false;
    const id=c.costs[0],price=t.transfers.filter(m=>huomoPrice(s,c,m));
    if(price.length!==1)return false;
    const r=t.pilot.huomoIssued[0];
    const mode=c.kind===2?"active":s.pilot.huomoDemand===2?"evade":s.pilot.huomoDemand===3?"borrow":"rescue",target=c.kind===2?(c.targets[0]??c.actor):s.pilot.huomoTarget-1;
    if(r.actor!==c.actor||r.target!==target||r.cost!==id||r.name!==c.name||r.mode!==mode||r.need!==(mode==="evade"?s.pilot.huomoNeed:0)||r.turn!==s.turn||r.token!==c.stamp||
      r.src!==price[0].src||t.turn===s.turn&&!t.flags.includes(budget(c.actor,c.name))||t.receipts.some(x=>x.id===id))return false;
    active=r;
  }else if(t.pilot.huomoIssued.length)return false;
  const keys=new Set<string>();
  for(const hit of t.pilot.huomoHits){
    const delta=t.people[hit.target]?.changes[hit.index],key=hit.target+"/"+hit.index;
    if(!active||!slash(active.name)||hit.token!==active.token||hit.source!==active.actor||!natural(hit.target)||!natural(hit.index)||
      !natural(hit.amount)||!hit.amount||keys.has(key)||!delta||delta.kind!==0||delta.amount!==hit.amount)return false;
    keys.add(key);
  }
  const effectKeys=new Set<string>();
  for(const e of t.pilot.huomoEffects){
    const key=e.kind+"/"+e.index;
    if(!active||e.token!==active.token||e.actor!==active.actor||e.target!==active.target||effectKeys.has(key)||!natural(e.index)||!natural(e.amount)||resolved!==undefined)return false;
    if(e.kind==="heal"){
      const p=t.people[e.target],d=p?.changes[e.index];
      if(!(active.name==="桃"||active.name==="酒"&&active.mode==="rescue")||!p||e.amount>0&&(!d||d.kind!==2||d.amount!==e.amount)||e.amount===0&&(p.hp!==p.cap||d?.kind===2))return false;
    }else if(e.kind==="wine"){if(active.name!=="酒"||active.mode!=="active"||e.amount!==1||t.modes[e.index]!==5)return false;}
    else if(e.kind==="evade"){if(active.name!=="闪"||active.mode!=="evade"||e.amount!==1||e.index!==active.need||!e.index)return false;}
    else return false;
    effectKeys.add(key);resolved=e.token;
  }
  if(t.pilot.huomoEffects.length>1)return false;
  if(t.pilot.huomoClosed.length){
    if(!active||t.pilot.huomoClosed[0]!==active.token||!slash(active.name)&&t.result===0&&resolved!==active.token)return false;
    active=undefined;resolved=undefined;
  }
  return (resolved===undefined?t.pilot.huomoResolved.length===0:t.pilot.huomoResolved.length===1&&t.pilot.huomoResolved[0]===resolved)&&
    (active?t.pilot.huomoActive.length===1&&same(active,t.pilot.huomoActive[0]):t.pilot.huomoActive.length===0);
}
