import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {nextVitals} from "../health.ts";
import {lordLedger,lordSourceRequired} from "./native-lord-check.ts";
import {bladeLedger,bladeSourceCommand} from "./native-blade-check.ts";
import {rulesView} from "../intent.ts";
import {decide,aliasOf} from "../ruleset/permissions.ts";
import type {ZhongSource,ZhongOffer} from "./h4c-zhong-zuoding.ts";
const ver="msgs-2593-classic",prefix=ver+"/sk-2659/seen/";
const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const setEq=(a:readonly number[],b:readonly number[])=>new Set(a).size===a.length&&new Set(b).size===b.length&&a.length===b.length&&a.every(i=>b.includes(i));
const key=(s:ZhongSource)=>s.token+"/"+s.source+"/"+s.card;
const src=(s:ZhongSource):ZhongSource=>({owner:s.owner,source:s.source,payer:s.payer,card:s.card,targets:s.targets,token:s.token,turn:s.turn,face:s.face,form:s.form,suit:s.suit});
const offer=(s:ZhongOffer):ZhongOffer=>({...src(s),sourceSeq:s.sourceSeq,eligible:s.eligible});
const hasZhong=(s:Frame)=>s.people.some(p=>p.general===ver);
function clockAt(s:Frame,t:Frame,at:number){
 let {turn,owner,phase}=s,reset=0;const alive=s.people.map(p=>p.life!==2);
 for(const [i,tick] of t.ticks.slice(0,at).entries()){
  if(tick.kind===4)alive[tick.value]=false;
  if(tick.kind===0||tick.kind===1&&alive[tick.value]){turn++;owner=tick.value;phase=0;reset=i+1;}
  if(tick.kind===2){phase=tick.value;reset=i+1;}
 }
 return {turn,owner,phase,reset};
}
function hurtAt(s:Frame,t:Frame,at:number,n:number){
 const clock=clockAt(s,t,at);if(clock.phase!==3)return [];
 const old=clock.reset===0?s.pilot.zhongHurt:[];
 return [...new Set([...old,...t.pilot.zhongDamage.slice(0,n).filter(d=>d.at>=clock.reset&&d.at<=at&&d.turn===clock.turn&&d.phase===3).map(d=>d.target)])];
}
function damageOK(s:Frame,t:Frame){
 const ds=t.pilot.zhongDamage,expected=t.people.flatMap((p,target)=>p.changes.flatMap((d,index)=>d.kind===0?[target+"/"+index]:[]));
 if(!hasZhong(t))return !ds.length&&!s.pilot.zhongHurt.length&&!t.pilot.zhongHurt.length;
 const keys=new Set<string>();let previous=0;
 for(const d of ds){
  const delta=t.people[d.target]?.changes[d.index],id=d.target+"/"+d.index;
  if(!natural(d.at)||d.at<previous||d.at>t.ticks.length||keys.has(id)||!delta||delta.kind!==0||delta.amount!==d.amount||d.amount<=0)return false;
  const time=clockAt(s,t,d.at);if(time.turn!==d.turn||time.phase!==d.phase)return false;
  if(!natural(d.target)||!natural(d.index))return false;
  keys.add(id);previous=d.at;
 }
 return keys.size===expected.length&&expected.every(k=>keys.has(k))&&
  eq(hurtAt(s,t,t.ticks.length,ds.length),t.pilot.zhongHurt);
}
function targets(s:Frame,c:Command,id:number){
 const living=s.people.flatMap((p,i)=>p.life!==2?[i]:[]),name=c.name||catalog[id]?.[0];
 if(name==="五谷丰登")return living;
 if(name==="桃园结义")return living.filter(i=>s.people[i].hp<s.people[i].cap);
 if(name==="南蛮入侵"||name==="万箭齐发")return living.filter(i=>i!==c.actor);
 if(name==="借刀杀人")return c.targets.slice(0,1);
 return c.targets.length?c.targets:[c.actor];
}
const families=["基本","锦囊","延时","装备"];
function effectiveSuit(s:Frame,id:number){
 const row=catalog[id];if(!row)return -1;
 return s.book.some(r=>r.point==="@suit")?decide(s.book,rulesView(s),"@suit",s.actor,null,{name:row[0],family:families[row[1]]},row[2],0,3):row[2];
}
function sourceForm(s:Frame,c:Command):{form:ZhongSource["form"];face:string}|null{
 if(c.kind!==2||c.choice!==0||c.costs.length!==1)return null;
 const id=c.costs[0],raw=catalog[id],p=s.people[c.actor];if(!raw||!p)return null;
 if(c.name==="")return {form:"printed",face:raw[0]};
 const unaliased=aliasOf(s.book,rulesView(s),s.actor,{name:raw[0],family:families[raw[1]]})===raw[0];
 const stored=p.storage.includes(id)&&p.equipment.some(i=>catalog[i]?.[0]==="木牛流马");
 if(c.name==="过河拆桥"&&raw[0]!==c.name&&p.general==="甘宁"&&(p.hand.includes(id)||p.equipment.includes(id)||stored)&&unaliased)return {form:"qixi",face:c.name};
 if(c.name==="火杀"&&raw[0]==="杀"&&(p.hand.includes(id)||stored)&&p.equipment.some(i=>catalog[i]?.[0]==="朱雀羽扇")&&unaliased)return {form:"fan",face:c.name};
 return null;
}
function relevantSingle(s:Frame,c:Command){
 return s.phase===3&&s.owner===c.actor&&c.actor===s.actor&&c.kind===2&&c.costs.length===1&&
  s.people.some((p,i)=>p.general===ver&&p.life===0&&i!==c.actor)&&targets(s,c,c.costs[0]).length>0;
}
function queueRequired(s:Frame,c:Command){
 return relevantSingle(s,c)&&!!sourceForm(s,c)&&catalog[c.costs[0]]?.[2]===0&&effectiveSuit(s,c.costs[0])===0;
}
function sourceZone(s:Frame,z:ZhongSource){
 const p=s.people[z.source];if(!p)return -1;
 if(p.hand.includes(z.card))return 3+4*z.source;
 if(p.equipment.includes(z.card))return 4+4*z.source;
 if((z.form==="printed"||z.form==="qixi"||z.form==="fan")&&p.storage.includes(z.card)&&p.equipment.some(id=>catalog[id]?.[4]==="treasure"))return 6+4*z.source;
 return -1;
}
function queueOK(s:Frame,t:Frame,c:Command,z:ZhongSource){
 const form=sourceForm(s,c);
 return z.payer===z.source&&!!form&&queueRequired(s,c)&&z.form===form.form&&z.face===form.face&&z.suit===0&&
  z.turn===s.turn&&s.phase===3&&s.owner===c.actor&&z.source===c.actor&&z.owner!==z.source&&
  s.people[z.owner]?.general===ver&&s.people[z.owner]?.life===0&&z.token===c.stamp&&c.costs[0]===z.card&&
  t.transfers.some(m=>m.id===z.card&&m.src===sourceZone(s,z)&&m.dst===2&&!m.bottom)&&
  z.targets.length>0&&setEq(z.targets,targets(s,c,z.card));
}
function lordQueueOK(s:Frame,t:Frame,c:Command,z:ZhongSource){
 const a=s.pilot.lordAsk[0];return !!a&&lordSourceRequired(s,c)&&z.form==="lord"&&z.face==="杀"&&z.suit===0&&
   z.source===a.lord&&z.payer===a.payer&&z.owner!==a.lord&&s.people[z.owner]?.general===ver&&s.people[z.owner]?.life===0&&
   z.token===c.stamp&&z.turn===s.turn&&z.card===c.costs[0]&&setEq(z.targets,[a.target])&&
   t.transfers.some(m=>m.id===z.card&&m.src===3+4*z.payer&&m.dst===2&&!m.bottom);
}
function lifeAt(s:Frame,t:Frame,target:number,n:number){
 const p=s.people[target],q=t.people[target];if(!p||!q||!natural(n)||n>q.changes.length)return -1;
 try{return q.changes.slice(0,n).reduce((v,d)=>nextVitals(v,d),{hp:p.hp,cap:p.cap,life:p.life}).life;}catch{return -1;}
}
function tableAt(s:Frame,t:Frame,id:number,at:number){
 const last=t.transfers.slice(0,at).findLast(m=>m.id===id);
 return last?last.dst===2:s.resolving.includes(id);
}
function stockAt(s:Frame,t:Frame,at:number){
 let n=s.draw.length+s.discard.length;
 for(const m of t.transfers.slice(0,at))n+=Number(m.dst<=1)-Number(m.src<=1);
 return n;
}
// The only proved intervening prompt is printed Huang Yueying's rule 2:
// exact ordinary trick source, use-time ask, announce one draw, no other effects.
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?
 Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
const struct=(a:unknown,b:unknown)=>eq(stable(a),stable(b));
const jizhiRule={id:2,point:"使用时",bindTo:{general:{name:"黄月英"}},order:{priority:0,layer:0,later:false},
 requireAll:[{isActor:{who:"owner"}},{family:{name:"锦囊"}}],replace:null,
 body:{ask:{yes:{seq:{first:{act:{effect:"announce"}},rest:{act:{effect:{draw:{who:"owner",n:1}}}}}},no:"skip"}}};
export function delayedZuodingOK(s:Frame,t:Frame,c:Command,w:Frame["pilot"]["zhongChecked"][number]):boolean{
 const z=src(w),key={owner:z.source,id:2},event={point:"使用时",actor:z.source,target:null,name:catalog[z.card]?.[0],family:"锦囊",amount:0,card:z.card};
 if(z.token+1!==c.stamp||s.prompt!==2||s.count!==2||c.kind!==0||(c.choice!==0&&c.choice!==1)||c.actor!==z.source||s.actor!==z.source||s.owner!==z.source||
    s.people[z.source]?.general!=="黄月英"||z.form!=="printed"||z.suit!==0||z.face!==catalog[z.card]?.[0]||catalog[z.card]?.[1]!==1||catalog[z.card]?.[2]!==0||
    z.turn!==s.turn||t.turn!==s.turn||s.phase!==3||t.phase!==3||t.owner!==z.source||t.ticks.length||
    !s.resolving.includes(z.card)||!t.resolving.includes(z.card)||!eq(s.pilot.zhongSources,[z])||
    !eq(t.pilot.zhongConsumed,[z])||t.pilot.zhongQueued.length||t.pilot.zhongChecked.length!==1||!w.offered||
    t.people.some(p=>p.changes.length)||t.pilot.zhongDamage.length||w.at!==0||w.damageCount!==0||w.vitals.some(n=>n!==0)||
    s.draw.length===0||
    (c.choice===0?(w.moveCount!==1||t.transfers.length!==1||!eq(t.transfers[0],{id:s.draw.at(-1),src:0,dst:3+4*z.source,bottom:false})):
      (w.moveCount!==0||t.transfers.length!==0))||
    !s.book.some(r=>r.id===2&&struct(r,jizhiRule)))return false;
 const before=s.journal,after=t.journal,begin=before[0];
 if(before.length!==3||typeof begin!=="object"||!begin||!("begin" in begin)||!struct(begin.begin.event,event)||
    !struct(before.slice(1),[{step:{label:{automatic:{note:{opened:{event,anchor:z.source,keys:[key]}}}}}},
      {step:{label:{automatic:{note:{entered:{key}}}}}}]))return false;
 const note=(n:unknown)=>({step:{label:{automatic:{note:n}}}});
 const isOutput=(x:unknown)=>!!x&&typeof x==="object"&&"output" in x;
 if(c.choice===1)return after.length===4&&struct(after[0],{step:{label:{answer:{key,yes:false}}}})&&
   struct(after[1],note({returned:{key}}))&&struct(after[2],note({closed:{event}}))&&after[3]==="finish";
 return after.length===8&&struct(after[0],{step:{label:{answer:{key,yes:true}}}})&&
   struct(after[1],note({execute:{key,effect:"announce"}}))&&isOutput(after[2])&&
   struct(after[3],note({execute:{key,effect:{draw:{who:"owner",n:1}}}}))&&isOutput(after[4])&&
   struct(after[5],note({returned:{key}}))&&struct(after[6],note({closed:{event}}))&&after[7]==="finish";
}
export type ZuodingScopeHold=0|1|2|3|4|5|6|7|8|9;
// 0 is supported by the current immediate-source proof. Other codes are
// unresolved legal-interaction classes, not declarations that a game rule is invalid.
export function deadZuodingQuiescent(s:Frame,t:Frame):boolean{
 const old=s.people.flatMap((p,i)=>p.general===ver?[{p,i}]:[]),now=t.people.flatMap((p,i)=>p.general===ver?[{p,i}]:[]);
 return old.length===1&&now.length===1&&old[0].i===now[0].i&&old[0].p.life===2&&now[0].p.life===2&&
  old[0].p.hp===0&&now[0].p.hp===0&&now[0].p.changes.length===0&&
  !s.pilot.bladeEvade.length&&!s.pilot.bladeOffer.length&&!t.pilot.bladeEvade.length&&!t.pilot.bladeOffer.length&&
  !s.pilot.lordMenu.length&&!s.pilot.lordAsk.length&&!t.pilot.lordMenu.length&&!t.pilot.lordAsk.length&&
  !s.pilot.zhongSources.length&&!s.pilot.zhongOffer.length&&!t.pilot.zhongSources.length&&!t.pilot.zhongOffer.length&&
  !t.pilot.zhongQueued.length&&!t.pilot.zhongConsumed.length&&!t.pilot.zhongChecked.length&&!t.pilot.zhongJournal.length;
}
export function zuodingHold(s:Frame,t:Frame,c:Command):ZuodingScopeHold{
 const p=t.pilot;if(!lordLedger(s,t,c))return 9;if(!bladeLedger(s,t,c))return 8;if(!hasZhong(t))return 0;
 const use=bladeSourceCommand(s,c);
 if(relevantSingle(s,use)){
   const raw=catalog[use.costs[0]]?.[2],eff=effectiveSuit(s,use.costs[0]);
   if(raw!==eff&&(raw===0||eff===0))return 6;
   if(eff===0&&use.name!==""&&!sourceForm(s,use))return 7;
 }
 if(t.phase===3&&(s.phase!==3||s.turn!==t.turn)&&p.zhongDamage.length&&!deadZuodingQuiescent(s,t))return 1;
 if(p.zhongChecked.some(w=>w.token!==c.stamp&&!delayedZuodingOK(s,t,c,w))){if(c.stamp===32)console.error("LORD_HOLD2_FRAME "+JSON.stringify({c,s:{turn:s.turn,phase:s.phase,actor:s.actor,owner:s.owner,prompt:s.prompt,zhong:s.pilot.zhongSources,offer:s.pilot.zhongOffer,people:s.people.map(q=>({general:q.general,hand:q.hand,equipment:q.equipment,life:q.life})),journal:s.journal,resolving:s.resolving},t:{turn:t.turn,phase:t.phase,actor:t.actor,prompt:t.prompt,checked:p.zhongChecked,consumed:p.zhongConsumed,queue:p.zhongQueued,damage:p.zhongDamage,transfers:t.transfers,ticks:t.ticks,journal:t.journal,bladeEvents:p.bladeEvents,lordEvents:p.lordEvents,resolving:t.resolving}}));return 2;}
 if(p.zhongChecked.some(w=>w.damageCount>0||w.vitals.some(n=>n>0)))return 3;
 if(p.zhongQueued.length&&!sourceForm(s,use)&&!lordSourceRequired(s,c))return 4;
 if(p.zhongConsumed.length>p.zhongChecked.length)return 5;
 return 0;
}
export function zuodingLedger(s:Frame,t:Frame,c:Command):boolean{
 if(zuodingHold(s,t,c)!==0||!damageOK(s,t))return false;
 const before=s.pilot,after=t.pilot,use=bladeSourceCommand(s,c);
 if(after.zhongQueued.length!==Number(queueRequired(s,use)||lordSourceRequired(s,c))||after.zhongConsumed.length>1||after.zhongChecked.length!==after.zhongConsumed.length||
   before.zhongOffer.length>1||after.zhongOffer.length>1||after.zhongJournal.length>1)return false;
 if(!after.zhongQueued.every(z=>z.form==="lord"?lordQueueOK(s,t,c,z):queueOK(s,t,use,z)))return false;
 let pending=[...before.zhongSources,...after.zhongQueued];
 if(new Set(pending.map(key)).size!==pending.length)return false;
 let menu:ZhongOffer|undefined=before.zhongOffer[0];
 const marks=before.zhongOffer.length?before.zhongOffer[0]:undefined;
 for(const [i,used] of after.zhongConsumed.entries()){
  if(!pending.some(z=>eq(z,used)))return false;
  pending=pending.filter(z=>!eq(z,used));
  const w=after.zhongChecked[i];if(!w||!eq(src(w),used)||!natural(w.at)||w.at>t.ticks.length||
   !natural(w.damageCount)||w.damageCount>after.zhongDamage.length||!natural(w.moveCount)||w.moveCount>t.transfers.length||
   w.vitals.length!==t.people.length||w.vitals.some((n,i)=>!natural(n)||n>t.people[i].changes.length)||!natural(w.sourceSeq)||!w.sourceSeq||w.checkedSeq<w.sourceSeq||
   s.flags.includes(prefix+w.sourceSeq)||!tableAt(s,t,w.card,w.moveCount))return false;
  const time=clockAt(s,t,w.at);
  if(time.phase!==3||time.turn!==w.turn||time.owner!==w.source||lifeAt(s,t,w.owner,w.vitals[w.owner])!==0||
    !after.zhongDamage.every((d,i)=>i<w.damageCount?d.at<=w.at&&d.index<w.vitals[d.target]:d.at>=w.at&&d.index>=w.vitals[d.target]))return false;
  const hurt=hurtAt(s,t,w.at,w.damageCount),alive=w.targets.filter(i=>lifeAt(s,t,i,w.vitals[i])===0);
  if(!eq(w.hurt,hurt)||!eq(w.alive,alive))return false;
  const expected=w.targets.filter(i=>alive.includes(i)&&(!hurt.includes(w.owner)||!hurt.includes(i)));
  if(!eq(w.eligible,expected)||w.offered!==(expected.length>0)||menu)return false;
  if(w.offered)menu=offer(w);
 }
 if(!eq(pending,after.zhongSources)||pending.some(z=>!t.resolving.includes(z.card)))return false;
 let flag:string|undefined;
 if(after.zhongJournal.length){
  const j=after.zhongJournal[0];
  if(!marks||!menu||!eq(offer(j),menu)||!eq(offer(j),marks)||s.prompt!==2||s.actor!==j.owner||c.kind!==0||c.actor!==j.owner||
    s.count!==j.eligible.length+1||c.choice>=s.count||j.turn!==s.turn||s.flags.includes(prefix+j.sourceSeq)||
    !natural(j.start)||!natural(j.end)||j.start>j.end||j.end>t.transfers.length||!s.resolving.includes(j.card))return false;
  const chosen=c.choice===j.eligible.length?null:j.eligible[c.choice];
  if(j.target!==chosen)return false;
  if(chosen===null){if(j.draw!==0||j.start!==j.end)return false;}
  else {
   const ms=t.transfers.slice(j.start,j.end),n=stockAt(s,t,j.start);
   const draw=Math.min(1,n);if(n<0||j.draw!==draw||ms.filter(m=>m.src===0&&m.dst===3+4*chosen&&!m.bottom).length!==draw||
      !ms.every(m=>m.src===0&&m.dst===3+4*chosen&&!m.bottom||m.src===1&&m.dst===0&&!m.bottom))return false;
  }
  menu=undefined;flag=prefix+j.sourceSeq;
 }else if(marks)return false;
 const old=s.flags.filter(f=>f.startsWith(prefix)),now=t.flags.filter(f=>f.startsWith(prefix));
 const expected=t.turn!==s.turn?[]:flag?[...old,flag]:old;
 return new Set(old).size===old.length&&eq(now,expected)&&eq(menu?[menu]:[],after.zhongOffer)&&
  (!menu||t.prompt===2&&t.actor===menu.owner&&t.count===menu.eligible.length+1&&t.resolving.includes(menu.card));
}
