import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {cardTag,rangeProfile,visible,allows} from "../intent.ts";
import {deferredFor,equipFor,extendFor,adjusted,keepBlock,firstUse,nextAim,vacancies} from "../skill-dsl/staged-book.ts";
import {hand,gear,stored,deck,trash,table} from "../movement.ts";
import {rankFor,rankRelation} from "../skill-dsl/set-book.ts";
import {namedUse} from "./reserve-check.ts";

const same=(xs:number[],ys:number[])=>xs.length===ys.length&&xs.every((x,i)=>x===ys[i]);
const owned=(s:Frame)=>[...s.people[s.owner].hand,...s.people[s.owner].equipment];
const privateStep=(s:Frame,t:Frame)=>!t.transfers.length&&s.owner===t.owner&&s.turn===t.turn;
const living=(s:Frame,ok:(p:Frame["people"][number],i:number)=>boolean)=>
  s.people.flatMap((p,i)=>p.life===0&&ok(p,i)?[i]:[]);
const recipientRank=(s:Frame,i:number)=>{
  const p=s.people[i],a=rankFor(p?.general);
  return a&&visible(s,p,i).includes(a.key)?a:undefined;
};

// Each equipment use belongs to its recipient. The command itself belongs
// to the grantor, or to the player resolving an interrupted weapon attack.
// A held card has already been paid for and must not advance the rank twice.
export function grantedRank(s:Frame,t:Frame,c:Command){
  const grant=equipFor(s.people[s.owner]?.general);
  if(!t.pilot.spent||s.turn!==t.turn||s.owner!==t.owner||!grant)return;
  for(const [i,p] of s.people.entries()){
    if(!recipientRank(s,i))continue;
    if(s.pilot.tag==="muster"){
      if(living(s,p=>vacancies(grant,p.slots).length>0)[c.choice]!==i)continue;
    }else if(!s.pilot.spent||!p.equipment.some(id=>catalog[id][0]==="银月枪")||
      !t.transfers.some(m=>m.src===table&&m.dst===gear(i)&&s.resolving.includes(m.id)))continue;
    const paid=t.transfers.findLast((m,n)=>{
      const use=t.transfers[n+1];
      return m.src===table&&m.dst===hand(i)&&catalog[m.id][4]!==""&&use?.id===m.id&&
        use.src===hand(i)&&use.dst===table;
    });
    if(paid)return catalog[paid.id][3];
  }
}
export function installMatches(s:Frame,t:Frame,c:Command){
  const i=s.owner,p=s.people[i],a=equipFor(p?.general);
  const opening=c.kind===1&&c.name===a?.key;
  if(!opening&&s.pilot.tag!=="muster")return t.pilot.tag!=="muster"&&t.pilot.spent===s.pilot.spent;
  if(!a||s.actor!==i||s.phase!==3||p.life!==0||s.pilot.spent||!visible(s,p,i).includes(a.key))return false;
  const seats=living(s,p=>vacancies(a,p.slots).length>0);
  if(opening)return seats.length>0&&privateStep(s,t)&&!t.pilot.spent&&t.pilot.tag==="muster"&&t.count===seats.length+1;
  if(c.kind!==0||s.count!==seats.length+1||c.choice>=s.count)return false;
  const j=seats[c.choice];
  if(j===undefined)return privateStep(s,t)&&!t.pilot.spent&&t.prompt===3;
  if(!t.pilot.spent||s.owner!==t.owner||s.turn!==t.turn)return false;
  // Deck search moves skipped cards through processing. Only the selected
  // card enters the recipient's hand and is then committed as equipment.
  const slots=vacancies(a,s.people[j].slots),stock=s.draw.slice();
  const nextSlot=()=>slots.findIndex(k=>stock.some(id=>catalog[id][4]===k));
  const rule=recipientRank(s,j);
  let previous=s.atlasRank;
  const paid:number[]=[],installed:number[]=[];
  for(const [n,m] of t.transfers.entries()){
    if(m.src===table&&m.dst===hand(j)){
      const use=t.transfers[n+1],slot=nextSlot(),index=stock.indexOf(m.id);
      if(index<0||use?.id!==m.id||use.src!==hand(j)||use.dst!==table||slots[slot]!==catalog[m.id][4])return false;
      slots.splice(0,slot+1);
      stock.splice(index,1);
      paid.push(m.id);
      // A divisor reward is due immediately after the physical payment,
      // before installing the piece or searching the remaining vacancies.
      const rank=catalog[m.id][3];
      if(rule&&rankRelation(rule,previous,rank).draw){
        let at=n+2;
        for(const op of rule.body)if(op[0]==="divisor")for(let left=op[2];left>0;left--){
          if(!stock.length){
            while(t.transfers[at]?.src===trash&&t.transfers[at].dst===deck)stock.push(t.transfers[at++].id);
            if(!stock.length&&!s.discard.length)break;
          }
          const draw=t.transfers[at++];
          if(!draw||draw.src!==deck||draw.dst!==hand(j)||draw.bottom||draw.id!==stock.pop())return false;
        }
      }
      previous=rank;
    }
    if(m.dst===gear(j))installed.push(m.id);
  }
  if(!same(t.draw,stock)||
    !same(t.people[j].equipment,[...s.people[j].equipment,...installed])||
    !same(installed,paid.slice(0,installed.length)))return false;
  if(paid.length===installed.length)return nextSlot()===-1;
  return paid.length===installed.length+1&&t.prompt!==3&&t.depth>0&&t.resolving.includes(paid.at(-1)!);
}
export function restrictionMatches(s:Frame,t:Frame,c:Command){
  const i=s.owner,p=s.people[i],a=deferredFor(p?.general),r=s.pilot,u=t.pilot;
  if(r.tag!=="answer"&&u.blocked!==keepBlock(r.blocked,s.turn,t.turn))return false;
  if(r.tag!=="show"&&r.tag!=="duel"&&r.tag!=="answer")
    return (!u.shown||u.shown===r.shown)&&u.tag!=="answer";
  if(!a||p.life!==0||!visible(s,p,i).includes(a.key)||c.kind!==0||c.choice>=s.count)return false;
  if(r.tag==="show"){
    const xs=owned(s);
    return s.actor===i&&s.phase===5&&s.count===xs.length+1&&u.shown===(xs[c.choice]??-1)+1;
  }
  if(!r.shown||s.phase!==3)return false;
  if(r.tag==="duel"){
    const seats=living(s,(q,j)=>j!==i&&!!q.hand.length);
    if(s.actor!==i||s.count!==seats.length+1||!privateStep(s,t))return false;
    const j=seats[c.choice];
    return j===undefined?!u.shown&&t.prompt===3:t.actor===j&&u.tag==="answer"&&u.shown===r.shown;
  }
  const xs=s.people[s.actor]?.hand,id=r.shown-1,other=xs?.[c.choice];
  const paid=t.transfers.filter(m=>m.dst===trash&&m.src!==stored(i)&&m.src!==stored(s.actor));
  return s.actor!==i&&s.count===xs?.length&&catalog[id]!==undefined&&catalog[other]!==undefined&&
    paid[0]?.id===id&&paid[1]?.id===other&&u.shown===0&&u.blocked===(adjusted(a,catalog[id][3])<=catalog[other][3]);
}
function price(s:Frame,t:Frame,c:Command){
  const i=s.owner,p=s.people[i],xs=owned(s),r=s.pilot,u=t.pilot;
  const left=xs.filter(id=>!r.cost.includes(id));
  if(s.count!==left.length+1+Number(!!r.cost.length)||r.range||!r.cost.every(id=>xs.includes(id))||
    new Set(r.cost).size!==r.cost.length||c.choice>=s.count)return false;
  if(c.choice<left.length)return privateStep(s,t)&&u.tag==="raidPay"&&!u.range&&same(u.cost,[...r.cost,left[c.choice]]);
  if(t.prompt!==3||u.tag!=="")return false;
  if(c.choice===s.count-1)return privateStep(s,t)&&!u.cost.length&&!u.range;
  if(u.range!==r.cost.length||!same(r.cost,u.cost))return false;
  const moves=r.cost.flatMap(id=>{
    const src=p.hand.includes(id)?hand(i):gear(i);
    const cargo=src===gear(i)&&catalog[id][4]==="treasure"?p.storage.map(id=>({id,src:stored(i)})):[];
    return [...cargo,{id,src}];
  });
  return moves.every(({id,src},j)=>{
    const m=t.transfers[j];
    return m?.src===src&&m.id===id&&m.dst===trash&&!m.bottom;
  });
}

function allowed(s:Frame,c:Command,x:number,distance:number){
  const i=x%16,j=Math.floor(x/16)-1,k=cardTag(c),borrow=k===8;
  const q=s.people[i];
  if(!q||q.life!==0||s.actor===i||(borrow?c.targets.slice(0,1):c.targets).includes(i)||
    rangeProfile(s,s.actor,i,c.costs).d!==distance)return false;
  if(borrow)return s.people[j]?.life===0&&allows(s,c,k,s.actor,i)&&allows(s,c,1,i,j);
  const name=c.name||catalog[c.costs[0]]?.[0];
  return j===-1&&(name==="无中生有"||name==="桃"&&q.hp<q.cap||[1,5,6,7,9,10].includes(k)&&allows(s,c,k,s.actor,i));
}
function selection(s:Frame,t:Frame,c:Command){
  const r=s.pilot,u=t.pilot,xs=r.candidates,x=xs[c.choice];
  if(c.kind!==0||s.actor!==s.owner||s.prompt!==2||!xs.length||s.count!==xs.length+1||c.choice>=s.count||
    !r.raidCard||r.settled)return false;
  const more=x===undefined?r.added:[...r.added,x];
  const rest=x===undefined?[]:xs.filter(i=>i%16!==x%16);
  const ask=nextAim(more.length,r.range,rest.length);
  return more.length<=r.range&&same(u.added,more)&&same(u.candidates,ask?rest:[])&&
    ask===(u.tag==="raidAim")&&(!ask||privateStep(s,t));
}
const families=new Map<string,string>(catalog.map(row=>[row[0],["基本","锦囊","延时","装备"][row[1]]]));
function aimMenu(s:Frame){
  return s.pilot.tag==="raidAim"&&s.actor===s.owner&&s.prompt===2&&s.pilot.candidates.length>0&&
    s.count===s.pilot.candidates.length+1&&!s.pilot.settled;
}
function cutWindow(s:Frame){
  const w=s.pilot.reserve;
  return w?.stage==="cut"&&s.prompt===2&&s.count===2&&s.actor===w.owner&&w.target===s.owner&&
    w.owner!==w.target&&s.pilot.tag===""&&s.pilot.raidCard>0&&!s.pilot.added.length&&
    !s.pilot.settled&&s.resolving.includes(s.pilot.raidCard-1);
}

export function expansionMatches(s:Frame,t:Frame,c:Command){
  const i=s.owner,p=s.people[i],a=extendFor(p?.general),r=s.pilot,u=t.pilot;
  if(!a||t.turn!==s.turn||t.phase!==3)return !u.range&&!u.cost.length&&!u.raidCard&&!u.hit&&!u.settled&&
    !u.added.length&&!u.candidates.length;
  if(r.tag==="raidPay")return c.kind===0&&s.actor===i&&s.phase===3&&visible(s,p,i).includes(a.key)&&
    !u.raidCard&&!u.hit&&!u.settled&&!u.added.length&&!u.candidates.length&&price(s,t,c);
  const family=families.get(c.name||catalog[c.costs[0]]?.[0]);
  const first=firstUse(a,r.range,!!r.raidCard,family??"")&&c.actor===i&&
    (c.kind===2||c.kind===6&&(s.borrowUse||s.demand===4));
  const active=!!u.raidCard&&!r.settled;
  const amount=active?t.people.reduce((sum,p)=>p.changes.reduce((n,d)=>d.kind===0?n+d.amount:n,sum),0):0;
  if(u.range!==r.range||!same(u.cost,r.cost)||u.raidCard!==(first?c.costs[0]+1:r.raidCard)||
    u.hit<r.hit||u.hit>r.hit+amount||r.settled&&!u.settled||u.settled&&!u.raidCard||
    active&&t.prompt===3&&!u.settled)return false;
  if(active&&u.settled&&u.hit&&t.transfers.filter(m=>m.src===deck&&m.dst===hand(i)).length<a.after[3])return false;
  if(r.tag==="raidAim")return selection(s,t,c);
  if(!same(u.added,r.added))return false;
  if(r.candidates.length){
    if(!cutWindow(s)||c.kind!==0||c.actor!==s.actor)return false;
    if(c.choice===1)return aimMenu(t)&&same(u.candidates,r.candidates);
    return c.choice===0&&!u.candidates.length&&u.tag!=="raidAim"&&u.settled&&!u.hit;
  }
  if(!u.candidates.length)return u.tag!=="raidAim";
  return first&&new Set(u.candidates).size===u.candidates.length&&
    u.candidates.every(x=>allowed(s,c,x,a.add[2]))&&(aimMenu(t)||cutWindow(t)&&namedUse(t,c));
}
