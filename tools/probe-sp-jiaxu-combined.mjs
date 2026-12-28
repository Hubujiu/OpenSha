import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,legalActions,trySubmit} from "../engine/index.ts";
import {project,command,authorize,certify} from "../engine/kernel.ts";
import {spJiaXuCombined} from "../standard/sp-jiaxu-combined.ts";
import {yongdiVersion} from "../engine/abilities/yongdi-binding.ts";
import {catalog} from "../engine/generated.ts";
const mode=spJiaXuCombined(),hash=x=>createHash("sha256").update(x).digest("hex"),start=Date.now();
const face=(g,a)=>a.as??g.scenario.cards[a.card]?.name;
const family=(g,a)=>catalog.find(c=>c[0]===face(g,a))?.[1];
function game(seed,strategy){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},grant=null,comparison=null,ordinary=[],counter=[],delayed=[],assisted=[],calls=[],restores=0,stale=0,invalid=0,privacy=0,retained=0,fork=0,deny=0;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,p=g.players[q.actor],acts=legalActions(g),v=perspective(g,q.actor),s=project(g),j=s.pilot.jianshu,y=s.pilot.yongdi,z=s.pilot.zhenlue;
  assert.equal(s.pilot.spCombined,true);assert.ok(j&&y&&z);
  assert.ok(!(j.stage&&y.menu.length),"two private continuations overlap");
  let choice=chooseBotAction(v),owner=g.players.find(x=>x.general?.versionKey===yongdiVersion);
  if(q.kind==="draft"){
   let i=v.candidates.findIndex(x=>x.versionKey===yongdiVersion);
   if(i<0&&q.actor!==g.first&&!g.players.some(x=>x.general?.name==="曹操"))i=v.candidates.findIndex(x=>x.name==="曹操");
   if(i>=0)choice=acts[i];
  }
  if(q.kind==="pick"&&(j.stage||y.menu.length)){
   m=restore(mode,encode(m));assert.deepEqual(project(m.state),s);restores++;
   assert.equal(trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,false);invalid++;
   if(y.menu.length){assert.ok(s.people[q.actor].changes.some(d=>d.kind===0&&d.amount>0));choice=acts[0];}
   else if(j.stage==="first"||j.stage==="second"){
    const other=(q.actor+1)%g.players.length,view=perspective(g,other);assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);assert.ok(!("jianshuReceipt" in view));privacy++;
    const hi=(strategy!=="right")===(j.stage==="first");
    const indexes=j.menu.map((_,i)=>i).sort((a,b)=>(hi?-1:1)*(g.scenario.cards[j.menu[a]].rank-g.scenario.cards[j.menu[b]].rank));
    choice=acts[indexes[0]];
   }else choice=acts[0];
  }
  if(q.kind==="evade"&&p.general?.name==="曹操"){
   const a=acts.find(x=>x.type==="activate"&&x.name==="护驾");
   if(p.role!=="主公"&&!y.grant.length){assert.equal(a,undefined);assert.throws(()=>authorize(s,{...command(choice),kind:1,name:"护驾",choice:0,costs:[],targets:[]}));deny++;}
   if(a){choice=a;if(p.role!=="主公"){assert.equal(y.grant[1],p.seat);calls.push({rev:g.revision,recipient:p.seat,issuer:y.grant[0]});}}
  }
  if(q.kind==="assist"&&q.request.kind==="evade"){
   const a=acts.find(x=>x.type==="respond");
   if(a){choice=a;if(y.grant[1]===q.request.actor)assisted.push({rev:g.revision,recipient:q.request.actor,assistant:q.actor,card:a.card});}
  }
  if(q.kind==="counter"){
   const a=acts.find(x=>x.type==="respond");if(a)choice=a;
  }
  if(q.kind==="play"){
   if(owner?.life==="alive"){
    for(const a of acts.filter(a=>a.type==="play"&&family(g,a)===2&&a.target!==owner.seat&&a.target!==null)){
     const fake={...a,target:owner.seat},cmd=command(fake),without={...s,pilot:{...s.pilot}};delete without.pilot.zhenlue;
     try{authorize(without,cmd);}catch{continue;}
     assert.equal(trySubmit(m,fake).accepted,false);assert.throws(()=>authorize(s,cmd));
     delayed.push({rev:g.revision,actor:q.actor,card:a.card,target:owner.seat,legalTarget:a.target});break;
    }
   }
   if(p===owner){
    const a=acts.find(x=>x.type==="activate"&&x.name==="间书");
    if(j.receipt)assert.equal(a,undefined);
    const open=!!a&&(strategy!=="grant-first"||y.grant.length>0);
    if(open)choice=a;
    if(!open){if(choice.type==="activate"&&choice.name==="间书")choice=acts.find(x=>x.type==="end")??acts.find(x=>x.type!=="activate")??choice;const trick=acts.find(x=>x.type==="play"&&family(g,x)===1);if(trick)choice=trick;}
   }else{
    const who=g.players.find(x=>x.life==="alive"&&(y.grant.length?x.seat===y.grant[1]:x.general?.versionKey===yongdiVersion));
    const atk=who&&acts.find(x=>x.type==="play"&&x.target===who.seat&&["杀","火杀","雷杀"].includes(face(g,x)));
    if(atk)choice=atk;
    else if(owner?.hand.some(id=>g.scenario.cards[id].name==="无懈可击")){const trick=acts.find(x=>x.type==="play"&&family(g,x)===1);if(trick)choice=trick;}
   }
  }
  const old=m.state,oldBytes=JSON.stringify(project(old));
  if(j.stage==="first"&&!fork&&acts.length>=2){
   const left=submit(m,acts[0]),lf=project(left.state),bytes=JSON.stringify(lf),right=submit(m,acts[1]),rf=project(right.state);
   assert.notEqual(lf.pilot.jianshu.receipt.first,rf.pilot.jianshu.receipt.first);assert.equal(JSON.stringify(project(left.state)),bytes);assert.equal(JSON.stringify(project(old)),oldBytes);
   assert.deepEqual(lf.pilot.yongdi,y);assert.deepEqual(rf.pilot.yongdi,y);assert.deepEqual(lf.pilot.zhenlue.active,z.active);assert.deepEqual(rf.pilot.zhenlue.active,z.active);
   assert.deepEqual(project(restore(mode,encode(left)).state),lf);assert.deepEqual(project(restore(mode,encode(right)).state),rf);
   assert.equal(trySubmit(left,acts[1]).accepted,false);assert.equal(trySubmit(right,acts[0]).accepted,false);fork++;
  }
  try{m=submit(m,choice);checkState(m.state);assert.equal(JSON.stringify(project(old)),oldBytes);retained++;}
  catch(error){console.log("sp-combined-error "+JSON.stringify({seed,strategy,rev:g.revision,prompt:q.kind,choice,j,y,z,error:String(error)}));throw error;}
  const t=project(m.state),nj=t.pilot.jianshu,ny=t.pilot.yongdi,nz=t.pilot.zhenlue;
  assert.equal(t.pilot.spCombined,true);assert.deepEqual(t.people.map(x=>x.role),s.people.map(x=>x.role));
  if(q.kind==="pick"&&(j.stage||y.menu.length)){assert.equal(trySubmit(m,choice).accepted,false);stale++;}
  if(!y.grant.length&&ny.grant.length){
   const [issuer,recipient,at]=ny.grant;
   assert.equal(issuer,q.actor);assert.equal(recipient,y.menu[0]);assert.equal(at,t.revision);assert.equal(t.people[recipient].cap,s.people[recipient].cap+1);assert.equal(t.people[recipient].hp,s.people[recipient].hp);assert.deepEqual(nj,j);
   grant={rev:g.revision,issuer,recipient,at,damage:s.people[issuer].changes,capBefore:s.people[recipient].cap,capAfter:t.people[recipient].cap,jianshuDone:j.receipt?.phase==="done"};
   m=restore(mode,encode(m));assert.deepEqual(project(m.state),t);restores++;
  }
  if(y.grant.length)assert.deepEqual(ny.grant,y.grant);
  if(j.receipt?.second===0&&nj.receipt?.second){
   const r=nj.receipt;assert.ok(t.transfers.some(x=>x.id===r.first-1&&x.dst===1));assert.ok(t.transfers.some(x=>x.id===r.second-1&&x.dst===1));assert.deepEqual(ny,y);
   comparison={rev:g.revision,left:r.left,right:r.right,first:r.first-1,second:r.second-1,winner:r.winner,grant:y.grant.slice()};
  }
  for(const o of nz.vetoes){
   const origin=[...z.active,...nz.created].find(x=>x.card===o.card&&x.actor===o.actor&&x.locked);assert.ok(origin);
   assert.ok(!nz.windows.some(w=>w.latest===o.card&&t.windows.some(x=>x.kind===0&&x.subject===w.subject&&x.seats.length)));
   (o.kind==="trick"?ordinary:counter).push({...o,rev:g.revision,jDone:nj.receipt?.phase==="done",granted:ny.grant.length>0});
  }
  trace.moves.push({action:command(choice),next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(mode,save)),save);
 if(process.argv.includes("--capture")){const work=resolve(fileURLToPath(new URL("../",import.meta.url)),".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,"sp-combined-"+seed+"-"+strategy+".trace.ndjson"),JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"sp-combined-"+seed+"-"+strategy+".save.json"),save);}
 return {seed,strategy,steps:trace.moves.length,winner:m.state.result,grant,comparison,receipt:project(m.state).pilot.jianshu.receipt,ordinary,counter,delayed,assisted,calls,restores,stale,invalid,privacy,retained,fork,deny,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
if(process.argv.includes("--fixed")){for(const strategy of ["left","grant-first"])console.log("sp-combined-fixed "+JSON.stringify(game(2,strategy)));}else{
const reverse=process.argv.includes("--reverse");
let tries=0,found=false,foundCounter=false;
for(let seed=0;seed<240&&tries<120;seed++){
 const g=newMatch(mode,seed).state;
 if(!g.draft?.pool.some(row=>row.some(p=>p.versionKey===yongdiVersion))||!g.draft.pool.some((row,i)=>i!==g.first&&row.some(p=>p.name==="曹操")))continue;
 for(const strategy of reverse?["grant-first"]:["left","right"]){
  const r=game(seed,strategy);tries++;console.log("sp-combined-trial "+JSON.stringify(r));
  if(r.winner&&r.grant&&r.comparison&&r.receipt?.phase==="done"&&r.privacy===2&&r.fork&&r.ordinary.length&&r.calls.length&&r.assisted.length&&(!reverse||r.comparison.grant.length)){found=true;if(r.counter.length)foundCounter=true;}
  if(found&&(reverse||foundCounter))break;
 }
 if(found&&foundCounter)break;
}
console.log("sp-combined-summary "+JSON.stringify({tries,found,foundCounter,elapsedMs:Date.now()-start}));
assert.ok(found,"No full combined three-skill real game within bounded search");
}
