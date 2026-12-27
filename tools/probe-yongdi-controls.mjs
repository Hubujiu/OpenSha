import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,legalActions,trySubmit} from "../engine/index.ts";
import {project,command,certify,authorize} from "../engine/kernel.ts";
import {yongdiTrial} from "../standard/yongdi-pilot.ts";
import {identity} from "../standard/identity.ts";
import {yongdiVersion} from "../engine/abilities/yongdi-binding.ts";
const mode=yongdiTrial(),hash=x=>createHash("sha256").update(x).digest("hex"),started=Date.now();
function trial(seed,policy="grant"){
 const selectedMode=policy==="normal"?identity(5):mode;
 let m=newMatch(selectedMode,seed),trace={initial:project(m.state),moves:[]},cancelled=0,restoreCount=0,invalid=0,stale=0,withoutGrant=0,normal=0,grantedCalls=0,assisted=0,grant=null,negatives=0;
 const first=m.state.first;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,p=g.players[q.actor],a=legalActions(g),v=perspective(g,q.actor),before=project(g),y=before.pilot.yongdi??{grant:[],menu:[]};let choice=chooseBotAction(v);
  if(q.kind==="draft"){
   const wantJia=!g.players.some(p=>p.general?.versionKey===yongdiVersion);
   let i=wantJia?v.candidates.findIndex(c=>c.versionKey===yongdiVersion):-1;
   if(i<0&&q.actor!==first&&!g.players.some(p=>p.general?.name==="曹操"))i=v.candidates.findIndex(c=>c.name==="曹操");
   if(policy==="normal")i=q.actor===first?v.candidates.findIndex(c=>c.name==="曹操"):-1;
   if(i>=0)choice=a[i];
  }
  if(q.kind==="pick"&&y.menu.length){
   m=restore(selectedMode,encode(m));assert.deepEqual(project(m.state),before);restoreCount++;
   assert.equal(trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,false);invalid++;
   choice=a[policy==="deny"?a.length-1:cancelled?0:a.length-1];if(choice.index===a.length-1)cancelled++;
  }
  if(q.kind==="evade"&&p.general?.name==="曹操"){
   const ask=a.find(x=>x.type==="activate"&&x.name==="护驾");
   if(p.role!=="主公"&&!y.grant.length){assert.equal(ask,undefined);withoutGrant++;
    assert.throws(()=>authorize(before,{...command(choice),kind:1,name:"护驾",choice:0,costs:[],targets:[]}));}
   if(ask){
    if(p.role==="主公")normal++;
    else {assert.equal(y.grant[1],p.seat);grantedCalls++;}
    choice=ask;
   }
  }
  if(q.kind==="assist"&&q.request.kind==="evade"){
   const r=a.find(x=>x.type==="respond");if(r){choice=r;if(y.grant[1]===q.request.actor)assisted++;}
  }
  // Favor genuine attacks toward Jia Xu until authorization, then genuine
  // attacks toward the recipient; no cards, HP, roles or RNG are rewritten.
  if(q.kind==="play"){
   const who=g.players.find(t=>t.life==="alive"&&(policy!=="grant"?t.general?.name==="曹操":y.grant.length?t.seat===y.grant[1]:t.general?.versionKey===yongdiVersion));
   const attack=who&&a.find(x=>x.type==="play"&&x.target===who.seat&&["杀","火杀","雷杀"].includes(x.as??g.scenario.cards[x.card].name));
   if(attack)choice=attack;
  }
  try{m=submit(m,choice);checkState(m.state);}catch(error){console.log("yongdi-error "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,choice,error:String(error)}));throw error;}
  const n=m.state,t=project(n),ny=t.pilot.yongdi??{grant:[],menu:[]};
  assert.deepEqual(t.people.map(x=>x.role),before.people.map(x=>x.role));
  if(y.menu.length){
   assert.equal(trySubmit(m,choice).accepted,false);stale++;
   if(choice.index===1)assert.deepEqual(ny.grant,[]);
  }
  if(!y.grant.length&&ny.grant.length){
   const [issuer,recipient,at]=ny.grant;assert.equal(issuer,q.actor);assert.equal(recipient,y.menu[0]);assert.equal(at,n.revision);
   assert.equal(before.people[recipient].role,t.people[recipient].role);
   assert.equal(t.people[recipient].cap,before.people[recipient].cap+1);
   assert.equal(t.people[recipient].hp,before.people[recipient].hp);
   assert.deepEqual(t.people[recipient].changes.filter(d=>d.kind===5),[{kind:5,amount:1}]);
   assert.throws(()=>certify(before,{...t,pilot:{...t.pilot,yongdi:{...ny,grant:[issuer,first,at]}}},command(choice)));negatives++;
   assert.throws(()=>certify(before,{...t,pilot:{...t.pilot,yongdi:{...ny,grant:[]}}},command(choice)));negatives++;
   assert.throws(()=>certify(before,{...t,pilot:{...t.pilot,yongdi:{...ny,grant:[issuer,recipient,at+1]}}},command(choice)));negatives++;
   grant={revision:g.revision,issuer,recipient,role:t.people[recipient].role,capBefore:before.people[recipient].cap,capAfter:t.people[recipient].cap,hp:t.people[recipient].hp};
   m=restore(selectedMode,encode(m));assert.deepEqual(project(m.state),t);restoreCount++;
  }
  if(y.grant.length)assert.deepEqual(ny.grant,y.grant);
  trace.moves.push({action:command(choice),next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(selectedMode,save)),save);
 if(process.argv.includes("--capture")){const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,"yongdi-"+policy+"-"+seed+".trace.ndjson"),JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"yongdi-"+policy+"-"+seed+".save.json"),save);}
 return {seed,steps:trace.moves.length,winner:m.state.result,first,cancelled,restoreCount,invalid,stale,withoutGrant,normal,grantedCalls,assisted,grant,negatives,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
if(process.argv.includes("--fixed")){
 for(const [policy,seed] of [["grant",2],["deny",2],["normal",11]])console.log("yongdi-fixed "+JSON.stringify({policy,...trial(seed,policy)}));
}else if(process.argv.includes("--controls")){
 const results=[];
 let denied=false,normal=false;
 for(const policy of ["deny","normal"]){
  let tried=0;
  for(let seed=0;seed<120&&tried<24;seed++){
   const g=newMatch(policy==="normal"?identity(5):mode,seed).state;
   if(policy==="normal"?!g.draft?.pool[g.first].some(p=>p.name==="曹操"):
     !g.draft?.pool.some(row=>row.some(p=>p.versionKey===yongdiVersion))||!g.draft.pool.some((row,i)=>i!==g.first&&row.some(p=>p.name==="曹操")))continue;
   const r=trial(seed,policy);tried++;results.push({policy,...r});console.log("yongdi-control "+JSON.stringify({policy,...r}));
   if(policy==="deny"&&r.winner&&r.withoutGrant>0&&!r.grant&&!r.grantedCalls){denied=true;break;}
   if(policy==="normal"&&r.winner&&r.normal>0&&!r.grant&&!r.grantedCalls){normal=true;break;}
  }
 }
 console.log("yongdi-control-summary "+JSON.stringify({denied,normal,tries:results.length,elapsedMs:Date.now()-started}));
 assert.ok(denied&&normal,"No qualifying true ordinary-lord / denied nonlord games in bounded control search");
}else{
const results=[];let found=false;
for(let seed=0;seed<240&&results.length<60;seed++){
 const g=newMatch(mode,seed).state;
 if(!g.draft?.pool.some(row=>row.some(p=>p.versionKey===yongdiVersion))||
    !g.draft.pool.some((row,i)=>i!==g.first&&row.some(p=>p.name==="曹操")))continue;
 const r=trial(seed);results.push(r);console.log("yongdi-trial "+JSON.stringify(r));
 if(r.winner&&r.grant&&r.grantedCalls>0&&r.assisted>0&&r.cancelled){found=true;break;}
}
console.log("yongdi-summary "+JSON.stringify({found,tries:results.length,elapsedMs:Date.now()-started}));
assert.ok(found,"No completed true Yongdi grant and non-lord Hujia response within bounded search");

}
