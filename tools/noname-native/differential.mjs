import * as A from './opensha-code/engine/index.ts';
import * as B from './compiled-code/engine/index.ts';
import {project as pa} from './opensha-code/engine/kernel.ts';
import {project as pb} from './compiled-code/engine/kernel.ts';
import {identity as ia} from './opensha-code/standard/identity.ts';
import {identity as ib} from './compiled-code/standard/identity.ts';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const eq=(x,y)=>assert.deepEqual(x,y);
const logs=g=>g.journal.flatMap(x=>x?.step?.label?.automatic?.note?[x.step.label.automatic.note]:[]);
const target=[{name:'貂蝉',title:'闭月',id:1,source:'biyue'},{name:'黄月英',title:'集智',id:2,source:'jizhi'}];
let stats={moves:0,prompts:0,forks:0,coldRestores:0,rejections:0,privacy:0,draws:0,declines:0,delayNegatives:0,ordinaryWindows:0};
const rows=[];
const same=(a,b)=>{eq(pa(a.state),pb(b.state));eq(A.legalActions(a.state),B.legalActions(b.state));eq(A.encode(a),B.encode(b));eq(a.state.events,b.state.events);};
function trial(t,seed){
 const sa=ia(),sb=ib();let a=A.newMatch(sa,seed),b=B.newMatch(sb,seed),owner=-1,offers=0,negative=0,ordinary=0,stockedDraws=0,selected=false;
 const trace=createHash('sha256');let costs=[0,0];
 const sameState=(a,b)=>{same(a,b);A.checkState(a.state);B.checkState(b.state);};
 sameState(a,b);
 while(a.state.prompt&&a.state.result===null&&a.state.revision<1000){
  const g=a.state,q=g.prompt,view=A.perspective(g,q.actor),v2=B.perspective(b.state,q.actor);
  eq(view.actions,v2.actions);eq(view.hand,v2.hand);
  let x=A.chooseBotAction(view);eq(x,B.chooseBotAction(v2));
  if(q.kind==='draft'&&owner<0){const i=view.candidates.findIndex(z=>z.name===t.name);if(i>=0){x=view.actions.find(z=>z.index===i);owner=q.actor;selected=true;}}
  if(q.kind==='play'&&q.actor===owner&&t.id===2){
   const family=z=>z.type==='play'?(z.as?sa.cards.find(c=>c.name===z.as):sa.cards[z.card])?.family:undefined;
   const prefer=view.actions.find(z=>family(z)===(negative===0?'延时':'锦囊')); if(prefer)x=prefer;
  }
  if(q.kind==='pick'&&q.title===t.title&&q.actor===owner){
   const old=JSON.stringify(pa(g)),before=A.encode(a),bb=B.encode(b);
   eq(view.actions.length,2);eq(q.options.length,2);
   const spectator=(owner+1)%g.players.length;
   for(const [E,m] of [[A,a],[B,b]]){const s=E.perspective(m.state,spectator);eq(s.prompt.title,'选择中');eq(s.prompt.options,[]);eq(s.actions,[]);}
   stats.privacy++;let branches=[];
   for(const option of view.actions){
    const aa=A.submit(a,option),bb=B.submit(b,option);sameState(aa,bb);
    const yes=logs(aa.state).filter(n=>n.execute?.key.id===t.id&&n.execute.key.owner===owner&&n.execute.effect?.draw);
    const label=aa.state.journal.find(n=>n?.step?.label?.answer?.key.id===t.id)?.step.label.answer;
    assert(label);eq(yes.length,label.yes?1:0);
    if(label.yes){eq(yes[0].execute.effect,{draw:{who:'owner',n:1}});const physical=aa.state.events.filter(e=>e.seq>g.sequence&&e.type==='draw'&&e.actor===owner&&e.amount===1);if(g.drawPile.length){assert(physical.length);stockedDraws++;}stats.draws++;}
    else stats.declines++;
    const ar=A.restore(sa,A.encode(aa)),br=B.restore(sb,B.encode(bb));sameState(ar,br);eq(pa(ar.state),pa(aa.state));eq(pb(br.state),pb(bb.state));stats.coldRestores++;
    const invalid={...option,index:99},forged={...option,actor:spectator};
    for(const [E,m,n] of [[A,a,aa],[B,b,bb]]){for(const [state,action] of [[m,invalid],[m,forged],[n,option]]){const r=E.trySubmit(state,action);eq(r.accepted,false);assert.equal(r.match,state);stats.rejections++;}}
    branches.push({option,yes:label.yes,save:sha(A.encode(aa))});stats.forks++;
   }
   eq(JSON.stringify(pa(g)),old);eq(A.encode(a),before);eq(B.encode(b),bb);
   x=branches.find(z=>z.yes===(offers%2===0)).option;offers++;stats.prompts++;
  }
  const start=performance.now();
  if(g.revision%2===0){a=A.submit(a,x);costs[0]+=performance.now()-start;const s=performance.now();b=B.submit(b,x);costs[1]+=performance.now()-s;}
  else{b=B.submit(b,x);costs[1]+=performance.now()-start;const s=performance.now();a=A.submit(a,x);costs[0]+=performance.now()-s;}
  sameState(a,b);stats.moves++;
  for(const n of logs(a.state))if(n.opened?.event.point==='使用时'&&n.opened.event.actor===owner){
    const keys=n.opened.keys.filter(k=>k.id===t.id&&k.owner===owner);
    if(n.opened.event.family==='延时'&&t.id===2){eq(keys.length,0);assert(a.state.prompt?.kind!=='pick'||a.state.prompt.title!==t.title);negative++;stats.delayNegatives++;}
    if(n.opened.event.family==='锦囊'&&keys.length){ordinary++;stats.ordinaryWindows++;}
  }
  trace.update(JSON.stringify({action:x,state:pa(a.state)}));
 }
 if(!selected)return null;
 const result={source:t.source,seed,owner,offers,negative,ordinary,stockedDraws,steps:a.state.revision,result:a.state.result,save:sha(A.encode(a)),trace:trace.digest('hex'),submitMs:costs};
 if(a.state.result!==null&&offers>0){const ar=A.restore(sa,A.encode(a)),br=B.restore(sb,B.encode(b));sameState(ar,br);eq(pa(ar.state),pa(a.state));stats.coldRestores++;}
 return result;
}
for(const t of target){
 let needed=true;
 for(let s=0;s<60&&needed;s++){
  const r=trial(t,s);if(r){console.log(JSON.stringify(r));if(r.result!==null&&r.offers>0&&r.stockedDraws>0){rows.push(r);needed=t.id===2&&!rows.some(z=>z.source===t.source&&z.negative>0&&z.ordinary>0);}} 
 }
 assert(!needed,'No required completed trace '+t.source);
}
assert(stats.draws>0&&stats.declines>0&&stats.delayNegatives>0);
const receipt={scope:'historical native differential only; source AST mechanics projection; no upstream JS execution',stats,rows};
writeFileSync('differential-receipt.json',JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
