// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {sourceIdentity,skillName,ruleId,proposal} from './candidate.mjs';
const source=resolve(process.argv[2]),native=resolve(process.argv[3]),output=resolve(process.argv[4]??'.');
const SRC='8bacf20aa4be118c50b573678a53b12bf7e34280',SRC_TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const NATIVE='2957cf875d2da4cf9d7472ea8a6e824f5a9a0b3b',NATIVE_TREE='4115bfa49bfbf96c192195efdfd1aedf9fe5d373';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const git=(folder,...args)=>execFileSync('git',['-C',folder,...args],{encoding:'utf8'}).trim();
for(const [dir,head,tree] of [[source,SRC,SRC_TREE],[native,NATIVE,NATIVE_TREE]]){
 assert.equal(git(dir,'rev-parse','HEAD'),head);assert.equal(git(dir,'rev-parse','HEAD^{tree}'),tree);assert.equal(git(dir,'status','--porcelain'),'');
}
const b=readFileSync(resolve(source,sourceIdentity.path));const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
assert.equal(blob(b),sourceIdentity.blob);
const altered=Buffer.from(b);altered[0]^=1;assert.notEqual(blob(altered),sourceIdentity.blob);
const property=b.toString().split('\n').slice(9517,9526).join('\n').trimStart().replace(/,$/,'');
assert.equal(sha(property),sourceIdentity.propertySha256);
const E=await import(pathToFileURL(resolve(native,'engine/index.ts')));
const {sealScenario}=await import(pathToFileURL(resolve(native,'engine/ruleset/pack.ts')));
const once=await import(pathToFileURL(resolve(native,'engine/compat/noname-once.ts')));
const candidate=proposal(E,once);
assert.equal(candidate.admission,false);
const hit=180002,hitName='fixture-strike';
const sourceSkill=candidate.rule;
const pack=JSON.parse(E.definePack([sourceSkill,{id:hit,title:'fixture hit',point:'卡牌效果',bindTo:{card:{name:hitName}},body:E.actOn({loseHp:{who:'target',n:1}})}]));
const makeScenario=(target,enabled)=>{
 const owner=2;
 const seats=[0,1,2].map(seat=>({team:seat===target?1:0,maxHp:seat===target?1:5,
   general:{name:'LAB-'+seat,hp:seat===target?1:5,gender:'男',faction:'群',skills:[],portable:enabled&&seat===owner?[skillName]:[]}}));
 const cards=Array.from({length:96},(_,i)=>i%2?{name:'桃',family:'基本',suit:'♥',rank:1+i%13,effect:{kind:'recover',amount:1}}:
   {name:hitName,suit:'♠',rank:1+i%13,effect:{kind:'program',aim:'any'}});
 return sealScenario({id:'nhguizhu-lab-'+target+'-'+enabled,seats,cards,initialHand:14,drawCount:1,attackLimit:1,baseRange:1,rulePack:JSON.stringify(pack)});
};
const rows=[],bundles=[];
function trial(target,seed,enabled=true){
 const scenario=makeScenario(target,enabled),owner=2;
 let m=E.newMatch(scenario,seed),strike1=0,strike2=0,nwindows=0,accepted=0,declined=0,suppressed=0,rescued=0;
 let invalid=0,restored=0,fores=[],timeline=[],journal=[...m.state.journal],trace=[],staged=[];
 const mark=g=>g.ruleMarks.some(k=>k.id===ruleId&&k.owner===owner);
 const save=m=>E.encode(m);
 const notes=g=>g.journal.flatMap(x=>x?.step?.label?.automatic?.note?[x.step.label.automatic.note]:[]);
 const info=g=>notes(g).filter(o=>o.opened?.event.point==='濒死').map(o=>o.opened);
 const currentDying=g=>g.players.filter(p=>p.life==='dying').map(p=>p.seat);
 const newEvents=(before,after,type)=>after.events.filter(e=>e.seq>before.sequence&&e.type===type);
 function checkRestore(m){const restoredMatch=E.restore(scenario,save(m));assert.deepEqual(restoredMatch.state,m.state);assert.equal(save(restoredMatch),save(m));restored++;return restoredMatch;}
 function reject(match,bad){const r=E.trySubmit(match,bad);assert.equal(r.accepted,false);assert.equal(r.match,match);invalid++;}
 function step(a){
  const g=m.state,old=save(m),next=E.submit(m,a);E.checkState(next.state);assert.equal(save(m),old);
  trace.push({action:a,state:next.state});journal.push(...next.state.journal);m=next;return {g,next:next.state};
 }
 for(let i=0;i<300&&m.state.result===null;i++){
  const g=m.state,q=g.prompt;if(!q)throw Error('missing native prompt');const moves=E.legalActions(g);assert(moves.length);
  if(q.kind==='pick'&&q.title===skillName){
   assert(enabled);assert.equal(q.actor,owner);assert.deepEqual(currentDying(g),[target]);assert.equal(mark(g),false);
   const dying=g.journal.find(x=>x.step?.label?.automatic?.note?.opened?.event?.point==='濒死')?.step.label.automatic.note.opened.event;
   assert.equal(dying?.actor,target,'global source dying actor not native source target');
   // The actor/target relation is proven in trusted journal metadata, not
   // equivalent source logSkill targets event or visible arrow.
   assert.equal(g.players[target].hp,0);
   const before=save(m);
   assert.equal(moves.length,2);const yes=moves.find(a=>a.index===0),no=moves.find(a=>a.index===1);assert(yes&&no);
   const branches=[E.submit(m,yes),E.submit(m,no)];
   for(let j=0;j<2;j++){
    const z=branches[j].state;E.checkState(z);const note=notes(z);
    const actualAnswer=z.journal.find(o=>o.step?.label?.answer)?.step.label.answer;
    assert.deepEqual(actualAnswer,{key:{id:ruleId,owner},yes:j===0});
    const operations=note.filter(o=>o.execute?.key.id===ruleId).map(o=>o.execute.effect);
    if(j===0){
     assert.deepEqual(operations,[{mark:{n:ruleId}},'announce',{draw:{who:'owner',n:2}}]);
     assert(mark(z));const ds=newEvents(g,z,'draw');assert.deepEqual(ds.map(e=>[e.actor,e.amount]),[[owner,2]]);
     const top=g.drawPile.slice(-2).reverse();assert.equal(top.length,2);assert(top.every(id=>z.players[owner].hand.includes(id)&&!z.drawPile.includes(id)));
     assert.equal(z.players[owner].hand.length,g.players[owner].hand.length+2);
     assert(z.events.some(e=>e.seq>g.sequence&&e.type==='skill'&&e.actor===owner&&e.name===skillName));
    }else{
     assert.deepEqual(operations,[]);assert.equal(mark(z),false);assert.equal(newEvents(g,z,'draw').length,0);
     assert.deepEqual(z.players[owner].hand,g.players[owner].hand);assert.deepEqual(z.drawPile,g.drawPile);
    }
    assert.equal(z.prompt?.kind,'rescue');assert.equal(z.prompt?.target,target);assert.equal(z.players[target].life,'dying');
    checkRestore(branches[j]);
   }
   assert.equal(save(m),before);
   const outsider=(owner+1)%3;const privateView=E.perspective(g,outsider);assert.deepEqual(privateView.actions,[]);assert.deepEqual(privateView.prompt.options,[]);
   reject(m,{...yes,actor:outsider});reject(m,{...yes,index:99});reject(branches[0],yes);
   m=checkRestore(m);
   const choose=declined===0?no:yes;
   if(choose.index===0)accepted++;else declined++;
   timeline.push({kind:'choice',turn:g.turn.number,owner,dying:target,yes:choose.index===0,revision:g.revision});
   step(choose);continue;
  }
  if(q.kind==='rescue'){
   assert.equal(q.target,target);
   const final=strike2>=2;
   const resp=final?null:moves.find(a=>a.type==='respond');
   const choice=resp??moves.find(a=>a.type==='pass');assert(choice);
   if(resp){assert(g.players[q.actor].hand.includes(resp.card));assert.equal(scenario.cards[resp.card].name,'桃');}
   const {g:prior,next}=step(choice);
   if(resp){
    assert.equal(next.players[target].life,'alive');assert.equal(next.players[target].hp,1);
    assert(newEvents(prior,next,'heal').some(e=>e.actor===target&&e.amount===1));
    assert(!next.players[q.actor].hand.includes(resp.card));rescued++;
    timeline.push({kind:'rescue',turn:prior.turn.number,actor:q.actor,dying:target,revision:prior.revision});
   }
   continue;
  }
  if(q.kind==='play'){
   const turn=g.turn.number;
   if(turn>2)return null;
   const want=turn===1?strike1<3:strike2<2;
   if(want){
    const a=moves.find(a=>a.type==='play'&&a.target===target&&scenario.cards[a.card].name===hitName);
    if(!a)return null;
    const wasMarked=mark(g);assert(g.players[q.actor].hand.includes(a.card));
    if(turn===1)strike1++;else strike2++;
    const {g:prior,next}=step(a);const windows=info(next);assert.equal(windows.length,1);
    const open=windows[0];assert.equal(open.event.actor,target);assert.equal(open.event.target,null);
    assert(newEvents(prior,next,'dying').some(e=>e.actor===target));
    nwindows++;
    const expected=enabled&&!wasMarked;
    assert.deepEqual(open.keys,expected?[{owner,id:ruleId}]:[]);
    if(expected)assert.equal(next.prompt?.kind,'pick');
    else {assert.equal(next.prompt?.kind,'rescue');suppressed++;}
    if(turn===2&&strike2===1)assert.equal(wasMarked,false,'turn budget not reset');
    if(!expected)timeline.push({kind:'suppressed',turn,owner,dying:target,revision:prior.revision,marked:wasMarked});
    continue;
   }
   const end=moves.find(a=>a.type==='end');assert(end);step(end);continue;
  }
  if(q.kind==='discard'){step(moves[0]);continue;}
  throw Error('unexpected native prompt '+q.kind);
 }
 if(m.state.result===null||strike1!==3||strike2!==2||rescued!==4)return null;
 assert.equal(nwindows,5);
 if(enabled){assert.equal(accepted,2);assert.equal(declined,1);assert.equal(suppressed,2);}
 else {assert.equal(accepted+declined,0);assert.equal(suppressed,5);}
 assert.equal(m.state.players[target].life,'dead');assert.equal(m.state.result,0);
 checkRestore(m);
 return {row:{target,owner,seed,enabled,steps:m.state.revision,windows:nwindows,accepted,declined,suppressed,rescued,invalid,restored,
  timeline,result:m.state.result,save:sha(save(m)),trace:sha(trace),journalSha:sha(journal),journalObservations:journal.length},
  bundle:{pack:JSON.parse(JSON.stringify(m.state.rules)),seats:scenario.seats.length,cards:scenario.cards.length,journal}};
}
for(const [target,enabled] of [[1,true],[2,true],[1,false]]){
 let chosen;
 for(let seed=0;seed<32;seed++){chosen=trial(target,seed,enabled);if(chosen)break;}
 assert(chosen,'no actual complete trial for '+target+'/'+enabled);
 rows.push(chosen.row);bundles.push(chosen.bundle);
}
mkdirSync(output,{recursive:true});
for(let i=0;i<bundles.length;i++)writeFileSync(resolve(output,'journal-'+i+'.json'),JSON.stringify(bundles[i])+'\n');
const receipt={schema:'opensha/noname-native-dying-budget/1',source:{commit:SRC,tree:SRC_TREE,identity:sourceIdentity},native:{commit:NATIVE,tree:NATIVE_TREE,mainBase:'b4d4f4d220772b09362a5d91a15752358bebba99'},sourceOracle:{commit:'d9e03c6f41d259e0281c37a39c04cca851971c03',run:52226288976,job:161503564919,scope:'separate actual source fixture; native logSkill event/AI/timing not equated'},candidate,rows,
 scope:'native portable rule using exact shared optional-once helper; actual global dying before rescue; explicit choice, owner-bound turn mark, physical draw2, same-turn repeat suppression, source exact logTarget owner/dying relation in internal journal only; no complete source logSkill/AI or timing equivalence, no identity kernel, no hero admission',productionEligible:false};
writeFileSync(resolve(output,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
