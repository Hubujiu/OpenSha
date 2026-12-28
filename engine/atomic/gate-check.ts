import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {interceptAt,discounted} from "../skill-dsl/intercept-book.ts";
const gate=(s:Frame)=>interceptAt("prepare",s.people[s.owner]?.general);
const menus=["daiOffer","daiPay","daiTarget"];
const equal=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const owner=(s:Frame)=>!!gate(s)&&s.people[s.owner]?.life===0&&s.turn>0;
const costs=(s:Frame)=>{const p=s.people[s.owner];return gate(s)?.body[2][1]==="hand"?p.hand:[...p.hand,...p.equipment];};
const targets=(s:Frame)=>{
 const live=s.people.map((p,i)=>p.life===2?-1:i).filter(i=>i>=0),a=live.indexOf(s.owner),p=s.people[s.owner];if(a<0)return [];
 return s.people.flatMap((q,i)=>{if(q.life!==0||i===s.owner)return [];const z=Math.abs(a-live.indexOf(i)),gap=Math.min(z,live.length-z);
 const d=discounted(Math.max(1,gap+Number(q.slots.includes("defensive"))-Number(p.slots.includes("offensive"))),p.general,!s.pilot.silenced?.includes(s.owner),p.hp,p.cap);
 return d===gate(s)?.body[3][2]?[i]:[];});
};
function frame(s:Frame){
 const p=s.pilot,tag=p.tag,active=s.people.some(x=>interceptAt("prepare",x.general));
 if(!active)return p.daiTurn===0&&p.daiPaid===0&&!p.daiBan.length&&!p.daiMenu.length&&!menus.includes(tag);
 if(p.daiTurn!==0&&(p.daiTurn!==s.turn||!gate(s)))return false;
 if(p.daiBan.length&&!(p.daiTurn===s.turn&&p.daiBan.length===2&&p.daiBan[0]!==s.owner&&!!s.people[p.daiBan[0]]&&[0,1].includes(p.daiBan[1])))return false;
 if(!menus.includes(tag))return p.daiPaid===0&&!p.daiMenu.length;
 if(!owner(s)||s.actor!==s.owner||s.phase!==0||s.prompt!==2)return false;
 if(tag==="daiOffer")return s.count===2&&p.daiTurn===0&&p.daiPaid===0&&!p.daiBan.length&&!p.daiMenu.length;
 if(p.daiTurn!==s.turn||p.daiBan.length)return false;
 if(tag==="daiPay")return p.daiPaid===0&&equal(p.daiMenu,costs(s))&&s.count===p.daiMenu.length&&s.count>0;
 return p.daiPaid>0&&p.daiPaid<=catalog.length&&s.discard.includes(p.daiPaid-1)&&equal(p.daiMenu,targets(s))&&s.count===p.daiMenu.length&&s.count>0;
}
export function gateMatches(s:Frame,t:Frame,c:Command){
 if(!frame(s)||!frame(t))return false;
 const a=s.pilot,b=t.pilot,same=s.turn===t.turn,tag=a.tag,next=b.tag;
 const expectedTurn=same?a.daiTurn:0,oldBan=same?a.daiBan:[];
 if(tag==="daiOffer"){
  if(c.kind!==0||c.choice>1||b.daiTurn!==(same?s.turn:0)||b.daiBan.length)return false;
  if(c.choice===1)return next!=="daiPay"&&next!=="daiTarget"&&b.daiPaid===0;
  const draw=t.transfers.filter(m=>m.src===0&&m.dst===3+4*s.owner);
  if(draw.length!==Math.min(gate(s)!.body[0][1],s.draw.length+s.discard.length))return false;
  if(!same)return next!=="daiTarget"&&next!=="daiPay";
  return next==="daiPay" || !costs(t).length&&next!=="daiTarget";
 }
 if(tag==="daiPay"){
  if(c.kind!==0||c.choice>=a.daiMenu.length)return false;
  const id=a.daiMenu[c.choice];
  if(t.transfers.filter(m=>m.id===id&&m.dst===1&&[3+4*s.owner,4+4*s.owner].includes(m.src)).length!==1)return false;
  if(b.daiTurn!==expectedTurn||b.daiBan.length)return false;
  if(next==="daiTarget")return same&&b.daiPaid===id+1;
  return next!=="daiPay"&&b.daiPaid===0&&(!same||!targets(t).length);
 }
 if(tag==="daiTarget"){
  if(c.kind!==0||c.choice>=a.daiMenu.length||b.daiTurn!==expectedTurn||b.daiPaid!==0||next==="daiPay"||next==="daiTarget")return false;
  return equal(b.daiBan,same?[a.daiMenu[c.choice],catalog[a.daiPaid-1][2]%2]:[]);
 }
 return b.daiTurn===expectedTurn&&equal(b.daiBan,oldBan)&&b.daiPaid===0&&next!=="daiPay"&&next!=="daiTarget"&&(next!=="daiOffer"||t.ticks.some(k=>k.kind===2&&k.value===0)||same&&s.phase===0&&s.owner===t.owner&&a.awaitingPrepare&&!b.awaitingPrepare);
}
