import {distributionCredit} from "./effect-contracts.ts";
import type {Frame,Command} from "../kernel.ts";
import type {Game} from "../model.ts";
import {offerById} from "../skill-dsl/offer-book.ts";
import {rankFor,selectedOrder,setById} from "../skill-dsl/set-book.ts";
import {heldRankDraw,selection} from "./set-check.ts";

export function queuedDraws(g:Game){
  const tasks=g.stack.flatMap(e=>e.kind==="draw"&&e.distribution!==undefined?
    [{id:e.distribution,seat:e.actor,count:e.count}]:[]);
  return tasks.reverse();
}

function issue(s:Frame,c:Command){
  if(c.kind!==0)return [];
  const w=s.pilot.offer;
  if(w?.stage==="seats"&&w.menu[c.choice]===301){
    const a=offerById(w.id),op=a.cases[0].find(x=>x[0]==="draw");
    if(!op||op[0]!=="draw"||typeof op[2]!=="number")throw Error("Missing seat distribution");
    const count=op[2];
    return selectedOrder(s.people.length,s.owner,w.paid).map(seat=>({id:w.id,seat,count}));
  }
  const group=s.pilot.group;
  if(group?.stage!=="select"||c.choice+2!==s.count)return [];
  const a=setById(group.id);
  if(a?.form!=="activate"||!selection(s,a,group)?.ready)return [];
  const op=a.body.find(op=>op[0]==="each"&&op[1]==="draw");
  if(!op||op[0]!=="each")return [];
  return selectedOrder(s.people.length,s.owner,group.targets).map(seat=>({id:a.id,seat,count:op[2]}));
}

// The first gain may itself open another window. Bind the already executed
// spans and keep the exact remaining suffix through any nested resolution.
// A later turn's ordinary draw must not count toward this selection.
export function distribution(s:Frame,t:Frame,c:Command){
  const opened=issue(s,c),held=heldRankDraw(s,t,c),prior=s.pilot.queuedDraws??[];
  const tasks=[...opened,...(held?[held]:[]),...prior];
  const visits=t.pilot.visits??[],pending=t.pilot.queuedDraws??[];
  if(held&&(opened.length||visits.length))return false;
  const first=prior[0];
  if(first&&first.id===rankFor(s.people[first.seat]?.general)?.id&&
    (s.pilot.reserve?.stage!=="cut"||s.pilot.reserve.target!==first.seat||
      c.kind!==0||c.actor!==s.actor||c.choice>=2||!visits.length||opened.length||held))return false;
  if(!tasks.length)return !visits.length&&!pending.length;
  if((opened.length&&!visits.length)||visits.length+pending.length!==tasks.length||
    pending.length&&(!t.prompt||t.turn!==s.turn||t.depth<pending.length))return false;
  if(tasks.some(x=>!Number.isSafeInteger(x.seat)||!s.people[x.seat]||!distributionCredit(x.id,x.count)))return false;
  let cursor=0,left=s.draw.length+s.discard.length;
  const inPile=(n:number)=>Number(n===0||n===1);
  for(const [i,row] of visits.entries()){
    const {seat,id,count}=tasks[i];
    if(row.id!==id||row.seat!==seat||row.start<cursor||row.stop<row.start||row.stop>t.transfers.length||
      !Number.isInteger(row.start)||!Number.isInteger(row.stop)||i===0&&opened.length&&row.start!==0)return false;
    for(const m of t.transfers.slice(cursor,row.start))left+=inPile(m.dst)-inPile(m.src);
    const span=t.transfers.slice(row.start,row.stop),n=Math.min(count,left);
    if(span.some(m=>m.bottom||!(m.src===1&&m.dst===0||m.src===0&&m.dst===3+4*seat))||
       span.filter(m=>m.src===0).length!==n)return false;
    cursor=row.stop;left-=n;
  }
  return pending.every((task,i)=>{
    const expected=tasks[visits.length+i];
    return task.id===expected.id&&task.seat===expected.seat&&task.count===expected.count;
  });
}
