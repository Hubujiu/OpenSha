import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,legalActions,trySubmit} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {jianshuTrial} from "../standard/jianshu-pilot.ts";
import {yongdiVersion} from "../engine/abilities/yongdi-binding.ts";
const mode=jianshuTrial(),hash=x=>createHash("sha256").update(x).digest("hex"),start=Date.now();
function game(seed,strategy,edge=false){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},cancel=0,restores=0,invalid=0,stale=0,privacy=0,compared=null,cancelStages=[],edgeChoices=[],forkChecked=false;
 const rank=(g,id)=>g.scenario.cards[id].rank;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,p=g.players[q.actor],acts=legalActions(g),v=perspective(g,q.actor),s=project(g),j=s.pilot.jianshu;
  let choice=chooseBotAction(v);
  if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===yongdiVersion);if(i>=0)choice=acts[i];}
  if(q.kind==="play"&&p.general?.versionKey===yongdiVersion){
   const a=acts.find(a=>a.type==="activate"&&a.name==="间书");
   if(j.receipt)assert.equal(a,undefined);else if(a)choice=a;
  }
  if(q.kind==="pick"&&j.stage){
   const cold=restore(mode,encode(m));assert.deepEqual(project(cold.state),s);m=cold;restores++;
   assert.equal(trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,false);invalid++;
   if((j.stage==="card"&&!cancel)||(edge&&["left","right"].includes(j.stage)&&!cancelStages.includes(j.stage))){choice=acts.at(-1);cancel++;cancelStages.push(j.stage);}
   else if(j.stage==="first"||j.stage==="second"){
    const other=(q.actor+1)%g.players.length,view=perspective(g,other);assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);assert.ok(!("jianshuReceipt" in view));privacy++;
    let indices=j.menu.map((_,i)=>i),r=j.receipt;
    if(strategy==="tie"){
     const otherHand=g.players[j.stage==="first"?r.right:r.left].hand;
     const desired=j.stage==="second"?rank(g,r.first-1):null;
     const i=indices.find(i=>desired!==null?rank(g,j.menu[i])===desired:otherHand.some(id=>rank(g,id)===rank(g,j.menu[i])));
     choice=acts[i??0];
    }else{
     const hi=(strategy==="left")===(j.stage==="first");
     indices.sort((a,b)=>(hi?-1:1)*(rank(g,j.menu[a])-rank(g,j.menu[b])));
     choice=acts[indices[0]];
    }
   }else choice=acts[0];
  }
  const retained=m.state,old=JSON.stringify(project(retained));
  if(!forkChecked&&j.stage==="first"&&acts.length>=2){
   const a=submit(m,acts[0]),aFrame=project(a.state),aBytes=JSON.stringify(aFrame),b=submit(m,acts[1]),bFrame=project(b.state);
   assert.equal(JSON.stringify(project(retained)),old,"retained decision boundary mutated by sibling actions");
   assert.equal(JSON.stringify(project(a.state)),aBytes,"second branch contaminated first");
   assert.equal(aFrame.pilot.jianshu.receipt.first,j.menu[0]+1);
   assert.equal(bFrame.pilot.jianshu.receipt.first,j.menu[1]+1);
   assert.notEqual(aFrame.pilot.jianshu.receipt.first,bFrame.pilot.jianshu.receipt.first);
   assert.deepEqual(project(restore(mode,encode(a)).state),aFrame);
   assert.deepEqual(project(restore(mode,encode(b)).state),bFrame);
   assert.equal(trySubmit(a,acts[1]).accepted,false);assert.equal(trySubmit(b,acts[0]).accepted,false);
   forkChecked=true;
   console.log("jianshu-fork-isolation "+JSON.stringify({seed,strategy,revision:g.revision,first:aFrame.pilot.jianshu.receipt.first,second:bFrame.pilot.jianshu.receipt.first,firstSHA:hash(aBytes),secondSHA:hash(JSON.stringify(bFrame)),stale:2}));
  }
  try{m=submit(m,choice);checkState(m.state);assert.equal(JSON.stringify(project(retained)),old,"previous Match.state was mutated by this action");}catch(error){console.log("jianshu-error "+JSON.stringify({seed,strategy,revision:g.revision,prompt:q.kind,choice,stage:j.stage,receipt:j.receipt,error:String(error)}));throw error;}
  const n=m.state,t=project(n),k=t.pilot.jianshu;
  if(q.kind==="pick"&&j.stage){assert.equal(trySubmit(m,choice).accepted,false);stale++;}
  if(edge&&["card","left","right"].includes(j.stage)&&choice.index===j.menu.length){assert.equal(k.receipt,null);assert.equal(t.transfers.length,0);assert.deepEqual(t.people,s.people.map(p=>({...p,changes:[],edits:[]})));}
  if(edge&&k.stage==="penalty")edgeChoices.push({revision:n.revision,seat:n.prompt.actor,menu:k.menu,hand:n.players[n.prompt.actor].hand,equipment:Object.values(n.players[n.prompt.actor].equipment)});
  if(j.stage==="first"&&k.receipt?.first){
   const card=k.receipt.first-1;assert.equal(n.events.some(e=>e.seq>g.sequence&&e.type==="reveal"&&e.card===card),false);
  }
  if(j.receipt?.second===0&&k.receipt?.second){
   const r=k.receipt,first=r.first-1,second=r.second-1;
   assert.ok(n.events.some(e=>e.seq>g.sequence&&e.type==="reveal"&&e.card===first&&e.actor===r.left));
   assert.ok(n.events.some(e=>e.seq>g.sequence&&e.type==="reveal"&&e.card===second&&e.actor===r.right));
   compared={revision:g.revision,left:r.left,right:r.right,first,second,ranks:[rank(g,first),rank(g,second)],winner:r.winner,physical:t.transfers.filter(m=>m.id===first||m.id===second)};
   assert.throws(()=>certify(s,{...t,pilot:{...t.pilot,jianshu:{...k,receipt:{...r,winner:r.winner?0:r.left+1}}}},command(choice)));
  }
  trace.moves.push({action:command(choice),next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(mode,save)),save);
 if(process.argv.includes("--capture")){const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,"jianshu-"+seed+"-"+strategy+".trace.ndjson"),JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"jianshu-"+seed+"-"+strategy+".save.json"),save);}
 const receipt=project(m.state).pilot.jianshu.receipt;
 return {...(edge?{cancelStages,edgeChoices}:{}),seed,strategy,steps:trace.moves.length,winner:m.state.result,cancel,restores,invalid,stale,privacy,compared,receipt,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
if(process.argv.includes("--edges")){
 let found=false,tries=0;
 for(let seed=0;seed<120&&tries<48&&!found;seed++){
  if(!newMatch(mode,seed).state.draft?.pool.some(row=>row.some(x=>x.versionKey===yongdiVersion)))continue;
  for(const strategy of ["left","right"]){
   const r=game(seed,strategy,true);tries++;console.log("jianshu-edge "+JSON.stringify(r));
   if(r.winner&&r.cancel===3&&r.receipt?.phase==="done"&&r.receipt.winner&&r.receipt.discarded.length===1&&r.receipt.losses.length===1&&r.edgeChoices.some(e=>e.menu.length===1&&e.hand.length+e.equipment.length===1)){found=true;break;}
   if(tries>=48)break;
  }
 }
 console.log("jianshu-edge-summary "+JSON.stringify({found,tries,elapsedMs:Date.now()-start}));
 assert.ok(found,"No actual one-card winner and all three precommit cancellations in bounded search");
}else if(process.argv.includes("--fixed")){
 for(const [seed,strategy,edge] of [[1,"left",false],[1,"right",false],[1,"tie",false],[0,"left",false],[13,"left",true],[12,"left",true]])console.log("jianshu-fixed "+JSON.stringify(game(seed,strategy,edge)));
}else{
let covered=new Set(),results=[];
for(let seed=0;seed<100&&results.length<42;seed++){
 if(!newMatch(mode,seed).state.draft?.pool.some(row=>row.some(x=>x.versionKey===yongdiVersion)))continue;
 for(const strategy of ["left","right","tie"]){
  if(covered.has(strategy))continue;
  const r=game(seed,strategy);results.push(r);console.log("jianshu-trial "+JSON.stringify(r));
  const rec=r.receipt;
  if(r.winner&&r.compared&&rec?.phase==="done"&&r.cancel&&r.privacy===2&&rec.losses.length===(rec.winner?1:2)&&(!rec.winner||rec.discarded.length===2)){
   covered.add(rec.winner===0?"tie":rec.winner===rec.left+1?"left":"right");
  }
 }
 if(covered.size===3)break;
}
console.log("jianshu-summary "+JSON.stringify({elapsedMs:Date.now()-start,tries:results.length,covered:[...covered]}));
assert.equal(covered.size,3,"Bounded true complete games did not cover all three comparison outcomes");

}
