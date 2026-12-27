import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {deck,hand,gear} from "../movement.ts";
import type {HuomoReceipt} from "./h4c-zhong-huomo-active.ts";
const same=(a:HuomoReceipt,b:HuomoReceipt)=>a.actor===b.actor&&a.target===b.target&&a.cost===b.cost&&a.name===b.name&&a.turn===b.turn&&a.token===b.token&&a.src===b.src;
const budget=(actor:number)=>"huomo/"+actor+"/杀";
const natural=(x:number)=>Number.isSafeInteger(x)&&x>=0;
export function huomoSource(s:Frame,c:Command){
  const p=s.people[s.actor],id=c.costs[0],raw=catalog[id];
  return c.choice===2658&&c.kind===2&&s.prompt===3&&s.phase===3&&s.actor===s.owner&&c.actor===s.actor&&
    p?.general==="msgs-2593-classic"&&p.life===0&&c.costs.length===1&&!!raw&&raw[1]!==0&&raw[2]%2===0&&
    (p.hand.includes(id)||p.equipment.includes(id))&&["杀","火杀","雷杀"].includes(c.name)&&c.targets.length===1&&
    c.targets[0]!==s.actor&&s.people[c.targets[0]]?.life===0&&!s.flags.includes(budget(s.actor))&&!s.pilot.huomoActive.length;
}
export function huomoPrice(s:Frame,c:Command,m:Frame["transfers"][number]){
  if(!huomoSource(s,c))return false;
  const id=c.costs[0],p=s.people[c.actor];
  return m.id===id&&m.src===(p.hand.includes(id)?hand(c.actor):gear(c.actor))&&m.dst===deck&&!m.bottom;
}
export function huomoLedger(s:Frame,t:Frame,c:Command){
  if(s.pilot.huomoActive.length>1||t.pilot.huomoActive.length>1||t.pilot.huomoIssued.length>1||t.pilot.huomoClosed.length>1)return false;
  let active:HuomoReceipt|undefined=s.pilot.huomoActive[0];
  if(c.choice===2658){
    if(!huomoSource(s,c)||active||t.pilot.huomoIssued.length!==1)return false;
    const id=c.costs[0],price=t.transfers.filter(m=>huomoPrice(s,c,m));
    if(price.length!==1)return false;
    const r=t.pilot.huomoIssued[0];
    if(r.actor!==c.actor||r.target!==c.targets[0]||r.cost!==id||r.name!==c.name||r.turn!==s.turn||r.token!==c.stamp||
      r.src!==price[0].src||t.turn===s.turn&&!t.flags.includes(budget(c.actor))||t.receipts.some(x=>x.id===id))return false;
    active=r;
  }else if(t.pilot.huomoIssued.length)return false;
  const keys=new Set<string>();
  for(const hit of t.pilot.huomoHits){
    const delta=t.people[hit.target]?.changes[hit.index],key=hit.target+"/"+hit.index;
    if(!active||hit.token!==active.token||hit.source!==active.actor||!natural(hit.target)||!natural(hit.index)||
      !natural(hit.amount)||!hit.amount||keys.has(key)||!delta||delta.kind!==0||delta.amount!==hit.amount)return false;
    keys.add(key);
  }
  if(t.pilot.huomoClosed.length){
    if(!active||t.pilot.huomoClosed[0]!==active.token)return false;
    active=undefined;
  }
  return active?t.pilot.huomoActive.length===1&&same(active,t.pilot.huomoActive[0]):t.pilot.huomoActive.length===0;
}
