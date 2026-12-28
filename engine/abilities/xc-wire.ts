import type {Frame,Command} from "../kernel.ts";
import {basePack,catalog,roster} from "../generated.ts";
import {xcVersion,muzhenKey} from "./xc-binding.ts";
import type {XcPaid,XcHeld,XcReceipt} from "./xc-native.ts";
type Xc=NonNullable<Frame["pilot"]["xc"]>;
type Menu={kind:string,stage:string,actor:number,at:number,target?:number,card?:number,first?:number,second?:number,choice?:string};
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const nat=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const card=(n:number)=>nat(n)&&n<catalog.length;
const hand=(i:number)=>3+4*i,gear=(i:number)=>4+4*i,own=(i:number,z:number)=>z===hand(i)||z===gear(i);
const owned=(s:Frame,i:number)=>[...s.people[i].hand,...s.people[i].equipment];
const valid=(s:Frame,i:number)=>nat(i)&&i<s.people.length;
const live=(s:Frame,i:number)=>valid(s,i)&&s.people[i].life===0;
const other=(s:Frame,i:number)=>s.people.flatMap((p,j)=>j!==i&&p.life===0?[j]:[]);
const giftTargets=(s:Frame,i:number)=>other(s,i).filter(j=>s.people[j].equipment.length>0);
const placeTargets=(s:Frame,i:number,c:number)=>card(c)&&catalog[c][1]===3?other(s,i).filter(j=>!(s.people[j].slots as readonly string[]).includes(catalog[c][4])):[];
const places=(s:Frame,i:number)=>owned(s,i).filter(c=>placeTargets(s,i,c).length);
const flag=(k:1|2)=>muzhenKey+"/"+k;
const modes=(s:Frame,i:number)=>[
 ...(!s.flags.includes(flag(1))&&owned(s,i).length>=2&&giftTargets(s,i).length?["giftTarget"]:[]),
 ...(!s.flags.includes(flag(2))&&places(s,i).length?["placeCard"]:[])];
export function xcFrameAvailable(s:Frame){
 const x=s.pilot.xc;return !!x&&x.owner===s.actor&&s.actor===s.owner&&s.phase===3&&live(s,s.actor)&&modes(s,s.actor).length>0;
}
const scope=(s:Frame)=>s.people.length===5&&same(s.book,basePack.rules)&&s.pool.flat().every(n=>n===xcVersion||roster.some(h=>h.name===n))&&s.people.every(p=>!p.general||p.general===xcVersion||roster.some(h=>h.name===p.general));
const norm=(m:Menu|null)=>m?[m.kind,m.stage,m.actor,m.at,m.target??-1,m.card??-1,m.first??-1,m.second??-1,m.choice??""]:null;
function menu(s:Frame,x:Xc){
 const ms=x.menu as readonly (Menu|null)[];
 if(!Array.isArray(ms)||!ms.every(m=>m===null||typeof m==="object"&&!Array.isArray(m)))return false;
 if(!ms.length)return !x.held;
 if(s.prompt!==2||s.count!==ms.length||!live(s,s.actor))return false;
 const i=x.owner,head=ms[0];if(!head)return false;
 const make=(stage:string,attrs:Partial<Menu>={})=>({kind:"xc",stage,actor:s.actor,at:s.revision,...attrs});
 let expected:(Menu|null)[]=[];
 const all=owned(s,i),gifts=giftTargets(s,i);
 const h=head;
 if(h.stage==="compensate"){
  if(!x.held||s.actor!==s.owner||s.actor===i)return false;
  expected=[...(owned(s,s.actor).length?[make("compensate",{choice:"give"})]:[]),make("compensate",{choice:"return"})];
 }else if(h.stage==="pay"){
  if(x.held||!x.debt||s.owner!==i||s.actor!==i||s.phase!==0)return false;
  expected=all.map(card=>make("pay",{card}));
 }else{
  if(x.held||s.actor!==i||s.owner!==i||s.phase!==3)return false;
  const t=h.target??-1,c=h.card??-1,f=h.first??-1,d=h.second??-1;
  if(h.stage==="giftTarget"||h.stage==="placeCard"){
   expected=modes(s,i).map(stage=>make(stage));
  }else if(h.stage==="giftFirst"){
   if(s.flags.includes(flag(1))||all.length<2)return false;expected=gifts.map(target=>make("giftFirst",{target}));
  }else if(h.stage==="giftSecond"){
   if(s.flags.includes(flag(1))||!gifts.includes(t)||all.length<2)return false;expected=all.map(first=>make("giftSecond",{target:t,first}));
  }else if(h.stage==="giftTake"){
   if(s.flags.includes(flag(1))||!gifts.includes(t)||!all.includes(f))return false;expected=all.filter(j=>j!==f).map(second=>make("giftTake",{target:t,first:f,second}));
  }else if(h.stage==="giftDone"){
   if(s.flags.includes(flag(1))||!gifts.includes(t)||f===d||!all.includes(f)||!all.includes(d))return false;
   expected=s.people[t].equipment.map(card=>make("giftDone",{target:t,first:f,second:d,card}));
  }else if(h.stage==="placeTarget"){
   if(s.flags.includes(flag(2)))return false;expected=places(s,i).map(card=>make("placeTarget",{card}));
  }else if(h.stage==="placeDone"){
   if(s.flags.includes(flag(2))||!places(s,i).includes(c))return false;
   expected=placeTargets(s,i,c).map(target=>make("placeDone",{card:c,target}));
  }else return false;
  expected.push(null);
 }
 return same(ms.map(norm),expected.map(norm));
}
const shapePaid=(s:Frame,i:number,r:XcPaid|XcHeld)=>card(r.card)&&nat(r.turn)&&r.turn>0&&r.turn<=s.turn&&nat(r.at)&&r.at>0&&r.at<=s.revision&&own(i,r.src)&&s.resolving.includes(r.card);
export function xcFields(s:Frame){
 const x=s.pilot.xc,owners=s.people.flatMap((p,i)=>p.general===xcVersion?[i]:[]);
 if(x===undefined)return owners.length===0;
 if(!x||typeof x!=="object"||Array.isArray(x)||!(x.held===null||x.held&&typeof x.held==="object"&&!Array.isArray(x.held)))return false;
 if(!scope(s)||owners.length!==1||owners[0]!==x.owner||!nat(x.usedTurn)||x.usedTurn>s.turn||!nat(x.debt)||x.debt>s.turn||
  !Array.isArray(x.paid)||new Set(x.paid.map(r=>r.card)).size!==x.paid.length||!x.paid.every(r=>shapePaid(s,x.owner,r)&&["use","response"].includes(r.kind)))return false;
 if(x.held&&(!shapePaid(s,x.owner,x.held)||x.held.turn!==s.turn||x.held.at!==s.revision||x.usedTurn===s.turn||s.owner===x.owner||!live(s,x.owner)||!["use","response","discard"].includes(x.held.kind)))return false;
 if(!Array.isArray(x.receipts)||new Set(x.receipts.map(r=>r.kind)).size!==x.receipts.length||!x.receipts.every((r,i)=>r.at===s.revision&&r.actor===x.owner&&valid(s,r.target)&&card(r.card)&&nat(r.cursor)&&r.cursor<=s.transfers.length&&(i===0||r.cursor>=x.receipts[i-1].cursor)&&nat(r.turn)&&r.turn>0&&r.turn<=s.turn&&Array.isArray(r.ids)&&r.ids.every(card)))return false;
 const take=x.takeMenu;
 if(take!==undefined&&(!Array.isArray(take)||!take.length||x.menu.length||s.prompt!==2||s.count!==take.length||s.actor===x.owner||
  !take.every(m=>m.actor===s.actor&&m.target===x.owner&&(m.card===null?s.people[x.owner].hand.length>0:owned(s,x.owner).includes(m.card)||s.people[x.owner].delays.includes(m.card)))))return false;
 return menu(s,x);
}
export function xcOpening(s:Frame){
 return s.pilot.xc===undefined&&(!s.pool.flat().includes(xcVersion)||scope(s));
}
const physical=(t:Frame,r:XcReceipt,id:number,src:number,dst:number)=>t.transfers.slice(0,r.cursor).some(m=>m.id===id&&m.src===src&&m.dst===dst);
function ownedAt(s:Frame,t:Frame,i:number,cursor:number){
 const cards=new Set(owned(s,i));
 for(const m of t.transfers.slice(0,cursor)){if(own(i,m.src))cards.delete(m.id);if(own(i,m.dst))cards.add(m.id);}
 return cards;
}
const departed=(t:Frame,id:number)=>t.transfers.some(m=>m.id===id&&m.src===2);
function sameStep(r:XcReceipt,m:Menu|undefined|null,k:string){return m?.stage===k&&m.actor===r.actor;}
export function xcMatches(s:Frame,t:Frame,c:Command){
 const a=s.pilot.xc,b=t.pilot.xc;
 if(!xcFields(s)||!xcFields(t))return false;
 if(!a&&!b)return true;
 if(!a)return !!b&&s.prompt===1&&c.kind===0&&b.owner===c.actor&&t.people[b.owner].general===xcVersion&&!b.usedTurn&&!b.debt&&!b.paid.length&&!b.held&&!b.receipts.length&&!b.menu.length;
 if(!b||a.owner!==b.owner)return false;
 const i=a.owner,rs=b.receipts,m=c.kind===0?a.menu[c.choice] as Menu|null|undefined:undefined;
 let debt=a.debt,last=a.usedTurn,held=a.held,holdCount=0;
 const trackRows=rs.filter(r=>r.kind==="track");
 for(const r of rs){
  if(r.turn<s.turn)return false;
  const k=r.kind;
  if(k==="track"){
   if(r.target===i||r.turn!==s.turn||a.usedTurn===r.turn||c.actor!==i||![2,6].includes(c.kind)||!same(c.costs,[r.card])||!own(i,r.src)||!physical(t,r,r.card,r.src,2)||r.ids.length)return false;
  }else if(k==="hold"){
   const h=b.held;
   if(!h||held||++holdCount!==1||r.target===i||last===r.turn||!live(t,i)||r.turn!==t.turn||r.target!==t.owner||
      h.card!==r.card||h.src!==r.src||h.at!==r.at||h.turn!==r.turn||r.ids.length)return false;
   if(h.kind==="discard"){
    const take=c.kind===0?a.takeMenu?.[c.choice]:undefined;
    if(!take||take.actor!==c.actor||take.target!==i||r.target!==s.owner||
      !(take.card===r.card||take.card===null&&r.src===hand(i)&&s.people[i].hand.includes(r.card))||!physical(t,r,r.card,r.src,2))return false;
   }else if(!a.paid.some(p=>p.card===r.card&&p.turn===r.turn&&p.src===r.src&&p.kind===h.kind)&&!trackRows.some(p=>p.card===r.card&&p.turn===r.turn&&p.src===r.src&&p.cursor<=r.cursor))return false;
   held=h;
  }else if(k==="give"||k==="return"){
   if(!held||held.card!==r.card||held.turn!==r.turn||r.turn!==s.turn||last===r.turn||r.target!==s.owner||s.actor!==r.target||c.kind!==0||m?.stage!=="compensate"||m.choice!==k)return false;
   if(k==="give"){
    if(r.ids.length!==1||!own(r.target,r.src)||!physical(t,r,r.card,2,1)||!physical(t,r,r.ids[0],r.src,hand(i)))return false;
   }else if(r.src!==2||!same(r.ids,[r.card])||!physical(t,r,r.card,2,hand(i))||
      catalog[r.card][1]===3&&(!t.transfers.some(v=>v.id===r.card&&v.src===hand(i)&&v.dst===2)||!t.transfers.some(v=>v.id===r.card&&v.src===2&&v.dst===gear(i))))return false;
   debt++;last=r.turn;held=null;
  }else if(k==="pay"){
   if(!debt||!sameStep(r,m,"pay")||m?.card!==r.card||r.target!==i||s.owner!==i||s.phase!==0||r.turn!==s.turn||!same(r.ids,[r.card])||!own(i,r.src)||!physical(t,r,r.card,r.src,1))return false;debt--;
  }else if(k==="clear"){
   if(!debt||r.target!==i||r.card!==0||r.src!==0||r.ids.length||ownedAt(s,t,i,r.cursor).size||
     !(s.owner===i&&s.phase===0||t.owner===i&&t.turn===r.turn))return false;debt=0;
  }else if(k==="gift"){
   if(!sameStep(r,m,"giftDone")||m?.card!==r.card||m.target!==r.target||!same(r.ids,[m.first,m.second])||r.ids[0]===r.ids[1]||s.owner!==i||s.phase!==3||s.flags.includes(flag(1))||!t.flags.includes(flag(1))||
      !r.ids.every(id=>physical(t,r,id,hand(i),hand(r.target))||physical(t,r,id,gear(i),hand(r.target)))||r.src!==gear(r.target)||!physical(t,r,r.card,r.src,hand(i)))return false;
  }else if(k==="place"){
   if(!sameStep(r,m,"placeDone")||m?.card!==r.card||m.target!==r.target||s.owner!==i||s.phase!==3||s.flags.includes(flag(2))||!t.flags.includes(flag(2))||!placeTargets(s,i,r.card).includes(r.target)||!own(i,r.src)||
      !(r.src===hand(i)?physical(t,r,r.card,r.src,2)&&physical(t,r,r.card,2,gear(r.target)):physical(t,r,r.card,r.src,gear(r.target)))||
      r.ids.length>1||!r.ids.every(id=>physical(t,r,id,hand(r.target),hand(i)))||(!r.ids.length&&s.people[r.target].hand.length))return false;
  }else return false;
 }
 if(debt!==b.debt||last!==b.usedTurn||!same(held,b.held))return false;
 const keep=a.paid.filter(p=>t.resolving.includes(p.card)&&!departed(t,p.card));
 if(!keep.every(p=>b.paid.some(q=>same(p,q))))return false;
 if(!b.paid.every(p=>keep.some(q=>same(p,q))||trackRows.some(r=>p.card===r.card&&p.turn===r.turn&&p.src===r.src&&p.at===r.at&&t.resolving.includes(p.card)&&!t.transfers.slice(r.cursor).some(m=>m.id===p.card&&m.src===2))))return false;
 if(!trackRows.every(r=>!t.resolving.includes(r.card)||t.transfers.slice(r.cursor).some(m=>m.id===r.card&&m.src===2)||b.paid.some(p=>p.card===r.card&&p.at===r.at&&p.src===r.src&&p.turn===r.turn)))return false;
 if(m===null&&(!same(s.flags,t.flags)||t.transfers.length||rs.length||b.menu.length))return false;
 if(m){
  const requires={compensate:m.choice,pay:"pay",giftDone:"gift",placeDone:"place"} as Record<string,string|undefined>;
  if(requires[m.stage]&&!rs.some(r=>r.kind===requires[m.stage]))return false;
  const next={giftTarget:"giftFirst",giftFirst:"giftSecond",giftSecond:"giftTake",giftTake:"giftDone",placeCard:"placeTarget",placeTarget:"placeDone"} as Record<string,string|undefined>;
  if(next[m.stage]){
   const n=b.menu[0] as Menu|undefined|null;
   if(!n||n.stage!==next[m.stage]||(m.target!==undefined&&n.target!==m.target)||(m.card!==undefined&&n.card!==m.card)||(m.first!==undefined&&n.first!==m.first)||(m.second!==undefined&&n.second!==m.second))return false;
  }
 }
 if(c.kind===1&&c.name===muzhenKey&&(!b.menu.length||!["giftTarget","placeCard"].includes((b.menu[0] as Menu).stage)))return false;
 return true;
}
