import type {Intervention} from "../skill-dsl/sequences.ts";
import type {Command,Frame} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {PlayedName,SequenceNotice} from "./sequences.ts";
import {targetsOf} from "./sequences.ts";
import {sequenceById,repeatFor} from "../skill-dsl/sequence-book.ts";
import {frameSuit,rulesView,visible} from "../intent.ts";
import {catalog} from "../generated.ts";
import {decide} from "../ruleset/permissions.ts";
import {deck,gear,hand,stored,table,trash} from "../movement.ts";

type Menu={id:number;owner:number;helper:number;patient:number;event:number;stage:string;
  selected:number[];choices:number[];targets:number[][]};
type Ledger={id:number;owner:number;round:number;denied:number;turn:number;seq:number;position:number;names:readonly string[]};
type Debt={id:number;owner:number;helper:number;patient:number;turn:number;depth:number};
type Receipt=SequenceNotice&{branch:string};
type Proof={ledger:Ledger[];played:PlayedName[];menu?:Menu;notice?:Receipt;due?:Debt;empty?:Receipt};
const eq=<T>(x:readonly T[],y:readonly T[])=>x.length===y.length&&x.every((k,i)=>k===y[i]);
const unique=(x:readonly number[])=>new Set(x).size===x.length;
const order=(p:Ledger,q:Ledger)=>p.id-q.id||p.owner-q.owner;
const blank=(id:number,owner:number):Ledger=>({id,owner,round:0,denied:0,turn:0,seq:0,position:0,names:[]});

export function seriesView(g:Game,first?:Effect):{series?:Proof}{
  if(!g.series&&!g.seriesEmpty&&!g.seriesNotice&&!g.seriesPlays&&first?.kind!=="sequence")return {};
  const ledger=(g.series??[]).flatMap(s=>{
    const m=s.memory;
    return m||s.spent||s.declined?[{id:s.id,owner:s.owner,round:s.spent??0,denied:s.declined??0,
      turn:m?.turn??0,seq:m?.seq??0,position:m?.next??0,names:m?.names??[]}]:[];
  }).sort(order);
  const out:Proof={ledger,played:g.seriesPlays??[]};
  for(const v of out.played){
    const event=g.events.findLast(e=>e.seq===v.seq);
    if(event?.type!=="play"||event.actor!==v.owner||event.turn!==v.turn||event.card!==v.card||
      (event.as||g.scenario.cards[v.card].name)!==v.name)throw Error("Detached recorded play");
  }
  for(const s of g.series??[])if(s.due){
    if(out.due)throw Error("Overlapping intervention debts");
    const debt=out.due={id:s.id,owner:s.owner,...s.due};
    const job=g.stack[debt.depth],rescue=g.stack[debt.depth-1];
    if(rescue?.kind!=="rescue"||rescue.target!==debt.patient||debt.turn!==g.turn.number||
      (g.stack.length===debt.depth?first?.kind!=="sequence"||first.stage!=="pay":
       job?.kind!=="sequence"||job.id!==s.id||job.owner!==s.owner||job.stage!=="pay"||job.cards.length))
      throw Error("Missing intervention continuation");
  }
  function notice(r:SequenceNotice):Receipt{
    const a=sequenceById(r.id),e=g.events.findLast(o=>o.seq===r.seq);
    if(!a||e?.type!=="skill"||e.actor!==r.owner||e.origin?.versionKey!==a.versionKey||
      e.origin.sourceId!=="printed"||a.key!==a.versionKey+"/"+e.origin.skillId||!e.origin.branchId)
      throw Error("Detached sequence announcement");
    if(r.face){
      const u=g.events.find(o=>o.seq>r.seq&&o.type==="play"&&o.actor===(a.sequence==="repeat"?r.owner:r.helper));
      if(u?.type!=="play"||u.as!==r.face||u.card!==r.cards[0]||
        !eq(r.targets,[...u.target===null?[]:[u.target],...u.extra??[]]))throw Error("Detached declared card");
    }
    return {...r,branch:e.origin.branchId};
  }
  if(g.seriesNotice)out.notice=notice(g.seriesNotice);
  if(g.seriesEmpty)out.empty=notice(g.seriesEmpty);
  const q=g.prompt;
  if(first?.kind==="sequence"&&q?.kind==="pick"){
    const {id,owner,stage}=first;
    const m:Menu={id,owner,stage,helper:0,patient:0,event:0,selected:[],choices:[],targets:[]};
    const s=g.series?.find(v=>v.id===id&&v.owner===owner);
    if(!s)throw Error("Detached sequence prompt");
    if(first.stage==="choose"){
      m.event=first.seq;m.patient=first.patient;
      const last=g.events.at(-1);
      if(last?.type!=="dying"||last.seq!==m.event||last.actor!==m.patient)throw Error("Expired distress event");
    }else if(first.stage==="pay"&&s.due){
      m.helper=s.due.helper;m.patient=s.due.patient;m.selected=first.cards.slice(0,-1);
      if(g.stack.length!==s.due.depth||g.turn.number!==s.due.turn)throw Error("Detached helper");
    }else if(first.stage!=="commit"||s.memory?.depth!=null&&s.memory.depth!==g.stack.length)
      throw Error("Invalid declaration window");
    for(const [i,o] of q.options.entries()){
      if(i===q.options.length-1&&stage==="commit"&&o.steps.length===0)continue;
      const k=o.steps[0];
      if(o.steps.length!==1||k.kind!=="sequence"||k.id!==id||k.owner!==owner||k.stage!==stage)
        throw Error("Mixed sequence menu");
      if(k.stage==="choose"&&k.patient===m.patient&&k.seq===m.event)m.choices.push(k.helper===null?0:k.helper+1);
      else if(k.stage==="pay"&&eq(k.cards.slice(0,-1),m.selected)&&o.card===k.cards.at(-1))m.choices.push(o.card!);
      else if(k.stage==="commit"&&k.action.at===g.revision&&k.action.actor===owner&&
        k.action.card===o.card&&k.action.as===s.memory?.names[s.memory.next]){
        m.choices.push(k.action.card);m.targets.push(targetsOf(k.action));
      }else throw Error("Unbound sequence option");
    }
    out.menu=m;
  }
  return ledger.length||out.menu||out.notice||out.due||out.empty||out.played.length?{series:out}:{};
}

function eligible(s:Frame,actor:number){
  const p=s.people[actor],pool=[...p.hand,...p.equipment];
  if(!s.book.some(r=>r.point==="@canDiscard"))return pool;
  const v=rulesView(s);
  return pool.filter(id=>decide(s.book,v,"@canDiscard",actor,actor,
    {name:catalog[id][0],family:["基本","锦囊","延时","装备"][catalog[id][1]]},1,0,1));
}
const sameDebt=(a:Debt,b?:Debt)=>!!b&&a.id===b.id&&a.owner===b.owner&&a.patient===b.patient&&
  a.helper===b.helper&&a.turn===b.turn&&a.depth===b.depth;
function valid(s:Frame){
  const m=s.series?.menu,d=s.pilot.declaration,due=s.series?.due;
  if(due){
    const a=sequenceById(due.id);
    if(a?.sequence!=="intervention"||s.people[due.owner]?.general!==a.versionKey||
       !s.series?.ledger.some(x=>x.id===due.id&&x.owner===due.owner&&x.round===s.round)||
       !due.depth||due.turn!==s.turn||due.helper===due.owner||due.helper===due.patient||
       !s.people[due.patient]||!s.people[due.helper]||
       (m?m.stage!=="pay"||!sameDebt({...m,turn:s.turn,depth:s.depth},due):s.depth<=due.depth))return false;
  }else if(m?.stage==="pay")return false;
  if(!m)return !d;
  const p=s.people[m.owner],a=sequenceById(m.id);
  if(!a||!p||p.general!==a.versionKey||p.life===2||s.prompt!==2||!m.choices.length)return false;
  const record=s.series?.ledger.find(x=>x.id===a.id&&x.owner===m.owner);
  if(a.sequence==="repeat"){
    return !!d&&record?.turn===s.turn&&record.position===d.position&&eq(record.names,d.prior)&&
      d.prior.length<=a.cues.length&&d.prior[d.position]===d.name&&m.stage==="commit"&&p.life===0&&
      visible(s,p,m.owner).includes(a.key)&&s.phase===5&&s.actor===m.owner&&s.owner===m.owner&&
      !m.patient&&!m.event&&!m.helper&&!m.selected.length&&s.count===m.choices.length+1&&
      m.targets.length===m.choices.length&&eq(d.cards,m.choices)&&d.cards.every(id=>p.hand.includes(id))&&
      m.targets.every(xs=>unique(xs)&&xs.every(i=>s.people[i]?.life===0))&&
      new Set(m.targets.map((xs,i)=>[m.choices[i],...xs].join("/"))).size===m.choices.length;
  }
  if(d||m.choices.length!==s.count||m.targets.length||!unique(m.choices)||s.people[m.patient]?.life!==1)return false;
  if(m.stage==="choose"){
    const live=s.people.flatMap((q,i)=>q.life===0&&i!==m.owner&&i!==m.patient?[i+1]:[]);
    return s.actor===m.owner&&visible(s,p,m.owner).includes(a.key)&&record?.round!==s.round&&
      record?.denied!==m.event&&m.event>0&&!m.helper&&live.length>0&&!m.selected.length&&eq(m.choices,[...live,0]);
  }
  if(m.stage!=="pay"||m.event||m.helper!==s.actor||m.helper===m.patient||m.helper===m.owner||
    s.people[m.helper]?.life!==0||record?.round!==s.round)return false;
  const pool=eligible(s,m.helper);
  return m.selected.length<Math.min(a.price[3],pool.length)&&unique(m.selected)&&
    m.selected.every(i=>pool.includes(i))&&eq(m.choices,pool.filter(i=>!m.selected.includes(i)));
}
const rows=(s:Frame)=>s.series?.ledger??[];
function history(s:Frame,t:Frame,c:Command){
  const m=s.series?.menu,out=rows(s).map(r=>({...r}));
  function entry(id:number,owner:number){
    const current=out.find(x=>x.id===id&&x.owner===owner);
    if(current)return current;
    const row=blank(id,owner);out.push(row);return row;
  }
  if(m?.stage==="choose"){
    const r=entry(m.id,m.owner);
    if(m.choices[c.choice]===0)r.denied=m.event;
    else r.round=s.round;
  }
  if(m?.stage==="commit"&&c.choice<m.choices.length)entry(m.id,m.owner).position++;
  const plays=t.series?.played??[];
  for(const play of plays){
    const {owner,turn,seq,card,name}=play,a=repeatFor(t.people[owner]?.general),face=catalog.find(r=>r[0]===name);
    if(!a||!face||!a.record[2].some(k=>k===["基本","锦囊","延时","装备"][face[1]])||
      !t.transfers.some(v=>v.id===card&&v.dst===table)||turn<s.turn||turn>t.turn)return false;
    const row=entry(a.id,owner);
    if(seq<=row.seq||turn<row.turn)return false;
    if(turn!==row.turn){row.names=[];row.position=0;row.turn=turn;}
    if(row.names.length>=a.cues.length)return false;
    row.names=[...row.names,name];row.seq=seq;
  }
  const p=s.people[s.actor],a=repeatFor(p?.general);
  if(a&&s.phase===3&&s.owner===c.actor&&c.kind===2&&visible(s,p,s.actor).includes(a.key)){
    const held=rows(s).find(r=>r.id===a.id&&r.owner===s.actor);
    const name=c.name||catalog[c.costs[0]]?.[0],face=catalog.find(x=>x[0]===name);
    if(face&&a.record[2].some(k=>k===["基本","锦囊","延时","装备"][face[1]])&&
      (held?.turn!==s.turn||held.names.length<a.cues.length)&&
      !plays.some(r=>r.owner===c.actor&&r.turn===s.turn&&r.name===name&&r.card===c.costs[0]))return false;
  }
  const next=rows(t);
  return out.length===next.length&&out.sort(order).every((r,i)=>{
    const q=next[i];
    return r.id===q.id&&r.owner===q.owner&&r.round===q.round&&r.denied===q.denied&&r.turn===q.turn&&
      r.seq===q.seq&&r.position===q.position&&eq(r.names,q.names);
  });
}
function rescuePermitted(s:Frame,m:Menu,cards:number[],name:string){
  const current=s.people[s.owner];
  if(current.life!==2&&visible(s,current,s.owner).includes("完杀")&&m.helper!==s.owner&&m.helper!==m.patient)return false;
  if(!s.book.some(r=>r.point==="@canSave"||r.point==="@canRespond"))return true;
  const v=rulesView(s),payer=s.people[m.helper];
  v.stock+=cards.length;
  v.people[m.helper].hand=payer.hand.filter(i=>!cards.includes(i)).length;
  v.people[m.helper].equipment=payer.equipment.filter(i=>!cards.includes(i)).map(id=>catalog[id][0]);
  return (["@canRespond","@canSave"] as const).every(point=>
    decide(s.book,v,point,m.helper,null,{name,family:"基本"},1,0,1)===1);
}
// The assistance grant precedes any nested on-gain trigger. Distinguish
// an unstarted payment suspended below it from a fresh payment menu.
function continuation(s:Frame,t:Frame,a:Intervention,d:Debt,grant:boolean){
  const due=t.series?.due,z=t.series?.empty;
  const n=grant?Math.min(a.grant[1],s.draw.length+s.discard.length):0;
  const draw=t.transfers.filter(x=>x.src!==trash||x.dst!==deck).slice(0,n);
  if(draw.length!==n||draw.some(x=>x.src!==deck||x.dst!==hand(d.helper)||x.bottom))return false;
  if(due)return !z&&sameDebt(d,due)&&!t.series?.menu?.selected.length;
  if(!z)return t.result!==0||d.turn!==t.turn||t.people[d.helper]?.life!==0;
  if(z.id!==d.id||z.owner!==d.owner||z.helper!==d.helper||z.patient!==d.patient||
    z.branch!==a.price[5]||z.seq<=(t.series?.notice?.seq??0)||z.cards.length||z.targets.length||z.face)return false;
  const p=s.people[d.helper],people=s.people.slice();
  people[d.helper]={...p,hand:p.hand.concat(draw.map(x=>x.id))};
  const stock=[...s.draw,...s.discard].slice(n);
  return !eligible({...s,people,draw:stock,discard:[]},d.helper).length;
}
function resolved(s:Frame,t:Frame,c:Command){
  const m=s.series?.menu,r=t.series?.notice,next=t.series?.menu;
  const due=s.series?.due,clear=!t.series?.due&&!t.series?.empty;
  if(!m){
    if(!due)return clear&&!r&&next?.stage!=="pay";
    const program=sequenceById(due.id);
    return !r&&program?.sequence==="intervention"&&continuation(s,t,program,due,false);
  }
  const a=sequenceById(m.id);
  if(!a||c.kind!==0||s.actor!==c.actor||c.choice>=s.count||c.choice<0)return false;
  const chosen=m.choices[c.choice];
  if(r&&(r.id!==a.id||r.owner!==m.owner||r.seq<=0))return false;
  if(a.sequence==="repeat"){
    if(!clear)return false;
    if(chosen===undefined)return !r&&next?.stage!=="commit";
    const d=s.pilot.declaration!;
    return r?.branch===a.cues[d.position]&&r.face===d.name&&!r.patient&&!r.helper&&eq(r.cards,[chosen])&&
      eq(r.targets,m.targets[c.choice])&&t.transfers.some(x=>x.id===chosen&&x.src===hand(s.actor)&&x.dst===table&&!x.bottom);
  }
  if(m.stage==="choose"){
    if(chosen===0)return clear&&!r&&next?.stage!=="pay";
    const helper=chosen-1;
    return r?.branch===a.grant[2]&&r.patient===m.patient&&r.helper===helper&&r.seq>m.event&&
      !r.cards.length&&!r.face&&!r.targets.length&&continuation(s,t,a,
        {id:m.id,owner:m.owner,helper,patient:m.patient,turn:s.turn,depth:s.depth},true);
  }
  const cards=[...m.selected,chosen],price=Math.min(a.price[3],eligible(s,m.helper).length);
  if(cards.length<price)return !!due&&sameDebt(due,t.series?.due)&&!t.series?.empty&&!r&&next?.stage==="pay"&&next.id===m.id&&next.owner===m.owner&&
    next.helper===m.helper&&next.patient===m.patient&&eq(next.selected,cards)&&!t.transfers.length&&
    t.turn===s.turn&&t.phase===s.phase&&t.depth===s.depth&&t.people.every(p=>!p.changes.length&&!p.edits.length);
  if(!clear||!r||r.helper!==m.helper||r.patient!==m.patient||!eq(cards,r.cards))return false;
  const paid=t.transfers.filter(x=>x.src!==stored(m.helper));
  if(!cards.every((id,i)=>paid[i]?.id===id&&paid[i].src===(s.people[m.helper].hand.includes(id)?hand(m.helper):gear(m.helper))&&
    paid[i].dst===trash&&!paid[i].bottom))return false;
  const save=cards.length===a.price[3]&&unique(cards.map(i=>frameSuit(s,m.helper,i)))&&rescuePermitted(s,m,cards,a.rescue[2]);
  return r.branch===(save?a.rescue[3]:a.price[5])&&r.face===(save?a.rescue[2]:"")&&eq(r.targets,save?[m.patient]:[]);
}
export function sequenceMatches(s:Frame,t:Frame,c:Command){
  return valid(s)&&valid(t)&&resolved(s,t,c)&&history(s,t,c);
}
