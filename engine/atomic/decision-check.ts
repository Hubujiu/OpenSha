import type {Frame,Command} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import {visible} from "../intent.ts";
import {hand,gear,stored,delay} from "../movement.ts";
import {matrixFor,matrixAction} from "../skill-dsl/decision-book.ts";

type Menu={id:number;stage:string;actor:number;target:number;row:number;column:number;count:number;cards:number[];choices:number[]};
type View={decision?:Menu;claims?:number[];consumed?:number[];issued?:number[]};
const eq=(a:number[],b:number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const range=(n:number)=>Array.from({length:n},(_,i)=>i+1);
const empty=(frame:Frame)=>!frame.pilot.decision&&!frame.decisionBranch;
const peers=(s:Frame)=>s.people.flatMap((p,i)=>p.life===0&&i!==s.owner?[i+1]:[]);
const unique=(xs:number[])=>new Set(xs).size===xs.length;
function offers(p:Frame["people"][number]){
  return [...p.hand.length?[0]:[],...[...p.equipment,...p.delays].map(id=>id+1)];
}

export function decisionView(g:Game,e:Effect|undefined):View{
  const out:View={};
  if(g.drawClaims?.length)out.claims=g.drawClaims.slice();
  if(g.consumedDraws?.length)out.consumed=g.consumedDraws.slice();
  if(g.decisionResult?.issued)out.issued=g.decisionResult.issued.slice();
  const q=g.prompt;
  if(q?.kind!=="pick")return out;
  if(e?.kind==="decisionChoice"){
    const stage=e.row===undefined?"target":e.column===undefined?"order":e.code===undefined?"reply":"take";
    const choices=q.options.map(o=>{
      const step=o.steps[0];
      if(!step&&!o.steps.length&&(stage==="target"||stage==="order"))return 0;
      if(o.steps.length!==1||step.kind!=="decisionChoice"||step.id!==e.id||step.actor!==e.actor||
        stage!=="target"&&step.target!==e.target||stage==="reply"&&step.row!==e.row||
        stage==="take"&&(step.row!==e.row||step.column!==e.column))throw Error("Mixed sealed ballot");
      return stage==="target"?step.target+1:stage==="order"?step.row!+1:stage==="reply"?step.column!+1:step.code!;
    });
    out.decision={id:e.id,stage,actor:e.actor,target:stage==="target"?0:e.target,
      row:stage==="reply"||stage==="take"?e.row!+1:0,column:stage==="take"?e.column!+1:0,count:0,cards:[],choices};
  }else if(e?.kind==="payment"&&e.decisionId!=null){
    const cards=e.cards.slice(0,-1);
    const choices=q.options.map(o=>{
      const step=o.steps[0];
      if(o.steps.length!==1||step.kind!=="payment"||step.decisionId!==e.decisionId||
        step.actor!==e.actor||step.to!==e.to||step.count!==e.count||!eq(step.cards.slice(0,-1),cards)||
        step.cards.at(-1)!==o.card)throw Error("Mixed return price");
      return o.card!;
    });
    out.decision={id:e.decisionId,stage:"pay",actor:e.actor,target:e.to!,row:0,column:0,count:e.count,cards,choices};
  }
  return out;
}
export function decisionResult(g:Game){
  const r=g.decisionResult;
  if(!r)return {decisionBranch:"",decisionTarget:0};
  const event=g.events.findLast(e=>e.seq===r.seq);
  const a=matrixFor(g.players[r.actor].general?.versionKey);
  if(!a||event?.type!=="skill"||event.actor!==r.actor||event.origin?.versionKey!==a.versionKey||
    event.origin.sourceId!=="printed"||a.versionKey+"/"+event.origin.skillId!==a.key||!event.origin.branchId)
    throw Error("Detached decision notice");
  return {decisionBranch:event.origin.branchId,decisionTarget:r.target};
}
function valid(s:Frame){
  const m=s.pilot.decision;
  if(!m)return true;
  const p=s.people[s.owner],a=matrixFor(p?.general),q=s.people[m.target];
  if(!a||m.id!==a.id||s.phase!==3||s.prompt!==2||!m.choices.length||s.count!==m.choices.length||
    !unique(m.choices)||m.actor>=s.people.length||!q||s.people[m.actor]?.life!==0)return false;
  if(m.stage==="pay"){
    const payer=s.people[m.actor],pool=[...payer.hand,...payer.equipment];
    return m.actor===s.actor&&m.actor!==m.target&&(s.owner===m.actor||s.owner===m.target)&&s.flags.includes(a.key)&&
      m.count>m.cards.length&&m.count<=pool.length&&m.row===0&&m.column===0&&unique(m.cards)&&
      m.cards.every(id=>pool.includes(id))&&eq(m.choices,pool.filter(i=>!m.cards.includes(i)));
  }
  if(!visible(s,p,s.owner).includes(a.key)||m.actor!==s.owner||s.flags.includes(a.key)||m.count!==0||m.cards.length||
    s.actor!==(m.stage==="reply"?m.target:m.actor))return false;
  if(m.stage==="target")return !m.row&&!m.column&&!m.target&&eq(m.choices,[...peers(s),0]);
  if(m.actor===m.target||q.life!==0)return false;
  if(m.stage==="order")return !m.row&&!m.column&&eq(m.choices,[...range(a.orders.length),0]);
  if(m.row<1||m.row>a.orders.length)return false;
  if(m.stage==="reply")return !m.column&&eq(m.choices,range(a.answers.length));
  return m.stage==="take"&&a.cells[m.row-1][m.column-1]?.[0]==="obtain"&&eq(m.choices,offers(q));
}
function quiet(s:Frame,t:Frame){
  return s.owner===t.owner&&s.phase===t.phase&&s.turn===t.turn&&!t.decisionBranch&&!t.transfers.length&&
    s.flags.length===t.flags.length&&s.flags.every((x,i)=>x===t.flags[i])&&s.people.every((p,i)=>{
      const q=t.people[i];
      return !q.edits.length&&!q.changes.length&&p.hp===q.hp&&p.life===q.life&&p.cap===q.cap&&
        eq(p.hand,q.hand)&&eq(p.equipment,q.equipment)&&eq(p.delays,q.delays)&&eq(p.storage,q.storage);
    });
}
function skipTransition(s:Frame,t:Frame,added:number|undefined){
  const expected=s.pilot.claims?.slice()??[];
  if(added!=null&&!expected.includes(added))expected.push(added);
  if(!expected.length)return !t.pilot.consumed?.length&&!t.pilot.claims?.length;
  let owner=s.owner;
  const consumed:number[]=[];
  const dead=new Set(s.people.flatMap((p,i)=>p.life===2?[i]:[]));
  // A face-down turn records all phase ticks but has no draw window.
  const faceUps=t.people.map(p=>p.edits.filter(e=>e.kind===2).length);
  for(const tick of t.ticks){
    if(tick.kind===0||tick.kind===1)owner=tick.value;
    if(tick.kind===4)dead.add(tick.value);
    if(tick.kind!==2||tick.value!==2||dead.has(owner))continue;
    if(faceUps[owner]>0){faceUps[owner]--;continue;}
    const i=expected.indexOf(owner);
    if(i<0)continue;
    consumed.push(owner);expected.splice(i,1);
  }
  return eq(t.pilot.consumed??[],consumed)&&eq(t.pilot.claims??[],expected);
}
function payment(s:Frame,t:Frame,m:Menu,id:number){
  const cards=[...m.cards,id],w=t.pilot.decision;
  if(cards.length<m.count)return quiet(s,t)&&w?.stage==="pay"&&w.id===m.id&&m.actor===w.actor&&
    m.target===w.target&&m.count===w.count&&eq(cards,w.cards);
  const p=s.people[m.actor],paid=t.transfers.filter(x=>x.src!==stored(m.actor));
  return empty(t)&&cards.every((id,i)=>paid[i]?.id===id&&!paid[i].bottom&&paid[i].dst===hand(m.target)&&
    paid[i].src===(p.hand.includes(id)?hand(m.actor):gear(m.actor)));
}
function decision(s:Frame,t:Frame,c:Command){
  const m=s.pilot.decision,w=t.pilot.decision,a=matrixFor(s.people[s.owner]?.general);
  const advancing=(stage:string)=>quiet(s,t)&&w?.stage===stage&&w.actor===s.owner&&w.id===a?.id;
  if(!m){
    if(c.kind!==1||!matrixAction(c.name))return empty(t);
    return a?.key===c.name&&peers(s).length>0&&advancing("target");
  }
  if(!a||c.kind!==0||c.actor!==s.actor||m.choices[c.choice]===undefined)return false;
  const choice=m.choices[c.choice];
  if(m.stage==="pay")return payment(s,t,m,choice);
  if(m.stage==="target"||m.stage==="order"){
    if(choice===0)return quiet(s,t)&&!w&&t.actor===s.owner&&t.prompt===3;
    if(m.stage==="target")return advancing("order")&&w?.target===choice-1;
    return advancing("reply")&&w?.target===m.target&&w.row===choice;
  }
  const target=m.target,q=s.people[target],col=m.stage==="reply"?choice:m.column;
  const cell=a.cells[m.row-1][col-1];
  if(!cell)return false;
  if(m.stage==="reply"&&cell[0]==="obtain"&&offers(q).length)return advancing("take")&&
    w?.target===target&&w.row===m.row&&w.column===col;
  if(t.decisionTarget!==target||t.turn===s.turn&&!t.flags.includes(a.key))return false;
  const due=(payer:number,receiver:number,count:number)=>count===0?!w:
    w?.stage==="pay"&&w.id===a.id&&w.actor===payer&&w.target===receiver&&!w.cards.length&&w.count===count;
  if(cell[0]==="damage")return t.decisionBranch===cell[6]&&!w;
  if(cell[0]==="give"){
    const shortage=q.hand.length+q.equipment.length<cell[2];
    return t.decisionBranch===cell[shortage?5:4]&&due(target,s.owner,shortage?0:cell[2]);
  }
  if(m.stage==="take"){
    const take=t.transfers.find(x=>x.src!==stored(target));
    if(!take||take.dst!==hand(s.owner)||take.bottom)return false;
    if(choice===0?take.src!==hand(target)||!q.hand.includes(take.id):
      take.id!==choice-1||take.src!==(q.equipment.includes(take.id)?gear(target):delay(target)))return false;
  }
  const p=t.people[s.owner];
  return t.decisionBranch===cell[5]&&due(s.owner,target,Math.min(p.hand.length+p.equipment.length,cell[3]));
}
export function decisionMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t)||!decision(s,t,c))return false;
  const m=s.pilot.decision,a=matrixFor(s.people[s.owner]?.general);
  const cell=m?.stage==="reply"?a?.cells[m.row-1]?.[c.choice]:undefined;
  if(cell?.[0]==="damage"&&m){
    const payload=[cell[1]==="owner"?s.owner:m.target,cell[2]==="owner"?s.owner+1:0,cell[3],s.owner,cell[5]];
    if(!eq(t.pilot.issued??[],payload))return false;
  }else if(t.pilot.issued!==undefined)return false;
  if(!t.decisionBranch&&t.decisionTarget!==0)return false;
  const skip=cell?.[0]==="give"&&t.decisionBranch===cell[5]?m?.target:undefined;
  return skipTransition(s,t,skip);
}
