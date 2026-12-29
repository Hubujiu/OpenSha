import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {interceptAt,discounted} from "../skill-dsl/intercept-book.ts";
const gate=(s:Frame)=>interceptAt("prepare",s.people[s.owner]?.general);
const menus=["gateOffer","gatePay","gateTarget"];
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
 if(!active)return p.gateTurn===0&&p.gatePaid===0&&!p.materialBan.length&&!p.gateMenu.length&&!menus.includes(tag);
 if(p.gateTurn!==0&&(p.gateTurn!==s.turn||!gate(s)))return false;
 if(p.materialBan.length&&!(p.gateTurn===s.turn&&p.materialBan.length===2&&p.materialBan[0]!==s.owner&&!!s.people[p.materialBan[0]]&&[0,1].includes(p.materialBan[1])))return false;
 if(!menus.includes(tag))return p.gatePaid===0&&!p.gateMenu.length;
 if(!owner(s)||s.actor!==s.owner||s.phase!==0||s.prompt!==2)return false;
 if(tag==="gateOffer")return s.count===2&&p.gateTurn===0&&p.gatePaid===0&&!p.materialBan.length&&!p.gateMenu.length;
 if(p.gateTurn!==s.turn||p.materialBan.length)return false;
 if(tag==="gatePay")return p.gatePaid===0&&equal(p.gateMenu,costs(s))&&s.count===p.gateMenu.length&&s.count>0;
 return p.gatePaid>0&&p.gatePaid<=catalog.length&&s.discard.includes(p.gatePaid-1)&&equal(p.gateMenu,targets(s))&&s.count===p.gateMenu.length&&s.count>0;
}
export function gateMatches(s:Frame,t:Frame,c:Command){
 if(!frame(s)||!frame(t))return false;
 const a=s.pilot,b=t.pilot,same=s.turn===t.turn,tag=a.tag,next=b.tag;
 const expectedTurn=same?a.gateTurn:0,oldBan=same?a.materialBan:[];
 if(tag==="gateOffer"){
  if(c.kind!==0||c.choice>1||b.gateTurn!==(same?s.turn:0)||b.materialBan.length)return false;
  if(c.choice===1)return next!=="gatePay"&&next!=="gateTarget"&&b.gatePaid===0;
  const draw=t.transfers.filter(m=>m.src===0&&m.dst===3+4*s.owner);
  if(draw.length!==Math.min(gate(s)!.body[0][1],s.draw.length+s.discard.length))return false;
  if(!same)return next!=="gateTarget"&&next!=="gatePay";
  return next==="gatePay" || !costs(t).length&&next!=="gateTarget";
 }
 if(tag==="gatePay"){
  if(c.kind!==0||c.choice>=a.gateMenu.length)return false;
  const id=a.gateMenu[c.choice];
  if(t.transfers.filter(m=>m.id===id&&m.dst===1&&[3+4*s.owner,4+4*s.owner].includes(m.src)).length!==1)return false;
  if(b.gateTurn!==expectedTurn||b.materialBan.length)return false;
  if(next==="gateTarget")return same&&b.gatePaid===id+1;
  return next!=="gatePay"&&b.gatePaid===0&&(!same||!targets(t).length);
 }
 if(tag==="gateTarget"){
  if(c.kind!==0||c.choice>=a.gateMenu.length||b.gateTurn!==expectedTurn||b.gatePaid!==0||next==="gatePay"||next==="gateTarget")return false;
  return equal(b.materialBan,same?[a.gateMenu[c.choice],catalog[a.gatePaid-1][2]%2]:[]);
 }
 return b.gateTurn===expectedTurn&&equal(b.materialBan,oldBan)&&b.gatePaid===0&&next!=="gatePay"&&next!=="gateTarget"&&(next!=="gateOffer"||t.ticks.some(k=>k.kind===2&&k.value===0)||same&&s.phase===0&&s.owner===t.owner&&a.awaitingPrepare&&!b.awaitingPrepare);
}
