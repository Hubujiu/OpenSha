import type {Command,Frame} from "../kernel.ts";
import type {Effect,Option} from "../model.ts";
import {catalog} from "../generated.ts";
import {rangeProfile,rulesView} from "../intent.ts";
import {decide} from "../ruleset/permissions.ts";
import {transferAt} from "../skill-dsl/transfer-book.ts";
import {targetRadius} from "./transfers.ts";

type Ticket={id:number;stage:"offer"|"give"|"equip"|"reply"|"follow";
  owner:number;source:number|null;target:number;card:number|null;menu:number[];claim?:string;materials?:number[]};
const cards=(opts:Option[])=>opts.flatMap(o=>o.card==null?[]:[o.card]);

/** This witness stays in the server kernel. Only the normal, redacted
 * owner menu is part of a player's perspective. */
export function transferTicket(first:Effect|undefined,opts:Option[]):Ticket|undefined{
  if(first?.kind==="giftOffer"){
    const {owner,id}=first;
    if(first.stage==="accept")return {id,owner,stage:"offer",source:first.use.actor,target:first.use.target!,card:first.use.card,menu:[],
      ...(first.use.as===undefined?{}:{claim:first.use.as}),...(first.use.materials===undefined?{}:{materials:first.use.materials})};
    if(first.stage==="transfer")return {id,owner,stage:"give",source:null,target:first.target,card:null,menu:cards(opts)};
    if(first.stage==="equip")return {id,owner,stage:"equip",source:null,target:first.target,card:first.card,menu:[]};
  }
  if(first?.kind==="replyAllocation"){
    const {dodge,defender,actor,as,materials}=first.receipt;
    return {id:first.id,owner:actor,stage:"reply",source:null,target:defender,card:dodge,...(as?{claim:as}:{}),...(materials?{materials}:{}),menu:opts.flatMap(o=>o.target==null?[]:[o.target])};
  }
  if(first?.kind==="launch"&&first.transferId!==undefined)return {
    id:first.transferId,owner:first.use.actor,stage:"follow",source:null,target:first.use.target!,card:null,menu:cards(opts)};
}
const eq=(x:readonly number[],y:readonly number[])=>x.length===y.length&&x.every((n,i)=>n===y[i]);
const hand=(i:number)=>3+4*i;
function giftCards(s:Frame,owner:number){
  const p=s.people[owner],a=transferAt("targeted",p.general);
  const pool=a?.branches[0].body.some(op=>op[0]==="giveOther"&&op[1]==="owned")?[...p.hand,...p.equipment]:p.hand;
  if(!s.book.some(r=>r.point==="@canGift"))return pool;
  return pool.filter(id=>!!decide(s.book,rulesView(s),"@canGift",owner,null,
    {name:catalog[id][0],family:["基本","锦囊","延时","装备"][catalog[id][1]]},1,0,1));
}
// A virtual attack has no physical settlement between the decision and
// the next draw phase. The offer and that owner's regular draw can be
// adjacent, even after a decline. Account for the exact draw phase and
// compare the issued query's hand/stock *before* the ordinary cards arrive.
function charged(s:Frame,t:Frame,owner:number,due:number){
  // A lethal attack can immediately pay its source a rebel bounty. The
  // independently checked death interval is never an offer payment.
  const award=t.deaths.find(d=>d.stop>d.start);
  let prefix=0;
  for(const m of t.transfers.slice(0,award?.start)){
    if(m.src===1&&m.dst===0)continue;
    if(m.src!==0||m.dst!==hand(owner)||m.bottom)break;
    prefix++;
  }
  if(prefix===due)return true;
  const advanced=s.turn<t.turn||s.turn===t.turn&&s.owner===owner&&s.phase<2;
  if(prefix<due||!advanced||t.owner!==owner||t.phase<3||
     !t.ticks.some(e=>e.kind===2&&e.value===2))return false;
  const stock=s.draw.length+s.discard.length-due;
  const expected=(draw:number)=>prefix===due+Math.min(draw,stock);
  if(!s.book.some(r=>r.point==="@drawCount"))return expected(2);
  return t.journal.some(obs=>{
    if(obs==="finish"||!("query" in obs))return false;
    const {event,view,lo,hi,result}=obs.query;
    return event.point==="@drawCount"&&event.actor===owner&&event.amount===2&&event.target===null&&
      view.anchor===owner&&view.turn===t.turn&&view.stock===stock&&
      view.people[owner]?.hand===s.people[owner].hand.length+due&&lo===0&&hi===catalog.length&&expected(result);
  });
}
function valid(s:Frame,w:Ticket){
  const {stage,menu,owner,target,card}=w,p=s.people[owner],q=s.people[target];
  if((stage==="offer")!==(w.source!==null)||s.prompt!==2||s.actor!==(stage==="equip"?target:owner)||!p||!q||q.life!==0)return false;
  if(stage!=="offer"&&!(stage==="reply"&&s.ruleEdition===1)&&(w.claim!==undefined||w.materials!==undefined))return false;
  if(stage==="reply"||stage==="follow"){
    const a=transferAt("lastReply",p.general);
    if(!a||a.id!==w.id||owner!==s.owner||s.phase!==3||p.life!==0||owner===target||
        !menu.length||s.count!==menu.length+1||new Set(menu).size!==menu.length)return false;
    if(stage==="reply"){
      if(card===null||(w.claim??catalog[card]?.[0])!==a.reply)return false;
      const paid=w.materials??[card];
      return (!w.materials||!!w.claim&&paid.length>1)&&paid[0]===card&&new Set(paid).size===paid.length&&
        paid.every(id=>s.resolving.includes(id))&&eq(menu,s.people.flatMap((t,i)=>i!==target&&t.life===0?[i]:[]));
    }
    return card===null&&a.branches[0].body.some(o=>o[0]==="followAttack")&&
      eq(s.followUps,menu.map((_,i)=>i))&&menu.every(id=>{
        if(!p.hand.includes(id)||catalog[id][6]!==1)return false;
        const {d,range}=rangeProfile(s,owner,target,[id]);return d<=range;
      });
  }
  const a=transferAt("targeted",p.general);
  if(!a||a.id!==w.id)return false;
  if(stage==="offer"){
    if(card===null||!catalog[card])return false;
    const costs=w.materials??[card];
    const attack=w.claim===undefined?catalog[card][6]===1&&eq(costs,[card]):catalog.some(row=>row[0]===w.claim&&row[6]===1);
    return attack&&new Set(costs).size===costs.length&&costs.every(id=>s.resolving.includes(id))&&
      s.count===2&&!menu.length&&p.life===0&&
    w.source!==null&&!!s.people[w.source]&&targetRadius(owner,w.source,target,owner===target?0:rangeProfile(s,owner,target,[]).d,a.limit);
  }
  if(owner===target)return false;
  if(stage==="give")return card===null&&p.life===0&&s.count===menu.length&&!!menu.length&&eq(menu,giftCards(s,owner));
  return stage==="equip"&&card!==null&&s.count===2&&!menu.length&&q.hand.includes(card)&&
    !!catalog[card]?.[4]&&a.branches[0].body.some(op=>op[0]==="useEquipment");
}
export function transferMatches(s:Frame,t:Frame,c:Command){
  // A successful defence (including an ally's payment) cannot open a
  // capture for an unanswered use of these same physical materials.
  if(s.ruleEdition===1&&s.demand===1&&c.kind===6&&s.pilot.aims.includes(s.aidedTarget)&&
      s.pilot.slash.length&&t.pilot.tag==="loyalty"&&eq(s.pilot.slash,t.pilot.slash)&&!t.pilot.dodges.length)return false;
  const w=s.pilot.transfer,v=t.pilot.transfer;
  if(v&&(!valid(t,v)||
    v.stage==="give"&&(w?.stage!=="offer"||c.choice!==0||v.id!==w.id||v.owner!==w.owner||v.target!==w.target)||
    v.stage==="equip"&&(w?.stage!=="give"||v.id!==w.id||v.owner!==w.owner||v.target!==w.target||v.card!==w.menu[c.choice])||
    v.stage==="reply"&&(s.demand!==1||c.kind!==6||v.target!==s.actor||s.ruleEdition===1&&s.aidedTarget!==s.actor||
      c.name!==(v.claim??"")||!eq(c.costs,v.materials??[v.card!])||!c.costs.every(id=>
        t.transfers.some(m=>m.id===id&&m.dst===2&&!m.bottom&&
          (m.src===hand(s.actor)||s.ruleEdition===1&&[1,3].includes(m.src-hand(s.actor))))))||
    v.stage==="follow"&&(w?.stage!=="reply"||w.id!==v.id||w.owner!==v.owner||v.target!==w.menu[c.choice])))return false;
  if(!w)return true;
  if(!valid(s,w)||c.kind!==0||c.choice<0||c.choice>=s.count)return false;
  const {owner,target,card,menu}=w,n=c.choice;
  const moved=(id:number,src:number,dst:number)=>t.transfers.some(m=>m.id===id&&m.src===src&&m.dst===dst&&!m.bottom);
  switch(w.stage){
    case "offer":{
      const plan=transferAt("targeted",s.people[owner].general)!;
      const draw=plan.branches[0].body.find(op=>op[0]==="draw")?.[1]??0;
      if(n===1)return v?.stage!=="give"&&charged(s,t,owner,0);
      if(!charged(s,t,owner,Math.min(draw,s.draw.length+s.discard.length)))return false;
      return v?.stage==="give"||owner===target||!giftCards(t,owner).length;
    }
    case "give":
      return moved(menu[n],hand(owner)+Number(!s.people[owner].hand.includes(menu[n])),hand(target));
    case "equip":return moved(card!,hand(target),2)===(n===0);
    case "reply":return (w.materials??[card!]).every(id=>moved(id,2,n<menu.length?hand(menu[n]):1));
    case "follow":return n===menu.length?
      !menu.some(id=>moved(id,hand(owner),2)&&t.modes.includes(3)):
      moved(menu[n],hand(owner),2)&&t.modes.includes(3);
  }
}
