// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createContext,Script} from 'node:vm';
import {lowerAtomic,schema} from './lower-atomic.mjs';
const source=resolve(process.argv[2]),native=resolve(process.argv[3]);
const SRC='8bacf20aa4be118c50b573678a53b12bf7e34280',SRC_TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const NATIVE='b4d4f4d220772b09362a5d91a15752358bebba99',NATIVE_TREE='625874c3a23bdf984891e8ad59e27e9ff52ce360';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const git=(folder,...args)=>execFileSync('git',['-C',folder,...args],{encoding:'utf8'}).trim();
for(const [dir,head,tree] of [[source,SRC,SRC_TREE],[native,NATIVE,NATIVE_TREE]]){
 assert.equal(git(dir,'rev-parse','HEAD'),head);assert.equal(git(dir,'rev-parse','HEAD^{tree}'),tree);assert.equal(git(dir,'status','--porcelain'),'');
}
const pin={
 player:{path:'apps/core/noname/library/element/player.js',blob:'4351b4824b6c4b7128d1009d9c981271734c78fe'},
 content:{path:'apps/core/noname/library/element/content.ts',blob:'b8bbd780a0085f8d6a9ae54787bf9583e8633bc0'}
};
let tamper=0;
const raw={};for(const [k,f] of Object.entries(pin)){
 const b=readFileSync(resolve(source,f.path));
 const blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');
 assert.equal(blob(b),f.blob);const m=Buffer.from(b);m[0]^=1;assert.notEqual(blob(m),f.blob);tamper++;raw[k]=b.toString();
}
const methods=[];
function extract(name,file,a,b,first,last){
 const text=raw[file].split('\n').slice(a-1,b).join('\n'),lines=text.split('\n');assert.equal(lines[0].trim(),first);assert.equal(lines.at(-1).trim(),last);
 methods.push({name,file,from:a,to:b,sha256:sha(text)});return text;
}
const draw=extract('draw','player',7894,7950,'draw(params) {','}');
const lose=extract('loseHp','player',9142,9156,'loseHp(num) {','}');
const lossContent=extract('loseHpContent','content',12284,12308,'async loseHp(event, trigger, player) {','},');
const change=extract('changeHpContent','content',12348,12397,'async changeHp(event, trigger, player) {','},');
async function sourceRun({n,hp,shield}){
 const c=createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 c.input={n,hp,shield};
 function exec(code){return new Script(code,{filename:'source-atomic.vm.js'}).runInContext(c,{timeout:1500});}
 exec('globalThis.P=class{'+draw+'\n'+lose+'};globalThis.C=({'+lossContent+'\n'+change+'});');
 exec(`
 globalThis.history={changeHp:[]};globalThis.hooks=[];globalThis.queued=[];
 globalThis.owner=Object.assign(new P(),{hp:input.hp,maxHp:4,hujia:input.shield,
  update(){},getHp(){return this.hp;},$damagepop(){},async dying(){hooks.push("dying-boundary");},
  async changeHp(num){const event={num,originalHp:this.hp,popup:false,getParent(){return {name:"loseHp"};},async trigger(name){hooks.push(name);}};await C.changeHp(event,null,this);}
 });
 globalThis._status={mode:"normal",dying:[],event:{player:owner,next:{remove(e){hooks.push("remove");}}}};
 globalThis.lib={config:{mode:"identity",background_audio:false}};
 globalThis.get={itemtype(x){return x===owner?"player":null;},cnNumber:n=>String(n)};
 globalThis.game={createEvent(name){const obj={name,setContent(content){this.content=content;},resolve(){hooks.push("resolve");},finish(){hooks.push("finish");}};queued.push(obj);return obj;},broadcast(){},log(){},getGlobalHistory(){return history;},async delayx(){}};
 globalThis.d=owner.draw(input.n);globalThis.l=owner.loseHp(input.n);
 `);
 const result=JSON.parse(exec('JSON.stringify({draw:{name:d.name,num:d.num,own:d.player===owner,sourceOwn:d.source===owner,content:d.content},lose:{name:l.name,num:l.num,own:l.player===owner,content:l.content}})'));
 const before=exec('owner.hp');await exec('C.loseHp(l,null,owner)');
 return {...result,before,after:exec('owner.hp'),shieldBefore:shield,shieldAfter:exec('owner.hujia'),changeHpHistory:exec('history.changeHp.length'),hooks:JSON.parse(exec('JSON.stringify(hooks)'))};
}
const proposals=[];for(const n of [1,2,0,-1]){
 const r=await sourceRun({n,hp:4,shield:2});assert.equal(r.draw.name,'draw');assert.equal(r.draw.num,n);assert.equal(r.draw.own,true);assert.equal(r.draw.sourceOwn,true);assert.equal(r.draw.content,'draw');
 assert.equal(r.lose.name,'loseHp');assert.equal(r.lose.num,n);assert.equal(r.lose.content,'loseHp');assert.equal(r.lose.own,true);
 assert.equal(r.after,n>0?4-n:4);assert.equal(r.shieldAfter,2);assert.equal(r.changeHpHistory,n>0?1:0);
 if(n>0)assert.deepEqual(r.hooks,['changeHp']);else assert.deepEqual(r.hooks,['remove','resolve']);
 proposals.push({n,...r});
}
const dying=await sourceRun({n:2,hp:1,shield:0});assert.equal(dying.after,-1);assert(dying.hooks.includes('dying-boundary')); // actual dying body not executed
const E=await import(pathToFileURL(resolve(native,'engine/index.ts'))),K=await import(pathToFileURL(resolve(native,'engine/kernel.ts')));
const input=(api,n,who)=>({schema,api,n,who});
const lower=(api,n,who)=>lowerAtomic(input(api,n,who));
const expected=(op,n,who)=>({act:{effect:{[op]:{who,n}}}});
const rows=[];let reject=0;
for(const n of [1,2])for(const [who,target] of [['owner','owner'],['eventTarget','target']]){
 assert.deepEqual(lower('player.draw',n,who),expected('draw',n,target));assert.deepEqual(lower('player.loseHp',n,who),expected('loseHp',n,target));
}
const unsupported=[
 {...input('player.draw',1,'owner'),bottom:true},{...input('player.draw',1,'owner'),source:'eventSource'},
 input('player.draw',0,'owner'),input('player.draw',-1,'owner'),input('player.draw',1.5,'owner'),
 input('player.draw',256,'owner'),input('player.draw',1,'eventSource'),input('player.damage',1,'owner'),
 input('player.recover',1,'owner'),input('player.loseHp',1,'owner-return'),input('player.addMark',1,'owner'),
 {...input('player.loseHp',1,'owner'),nodying:true},{...input('player.loseHp',1,'owner'),schema:'opensha/noname-atomic-operation/2'}
];
for(const x of unsupported){assert.throws(()=>lowerAtomic(x),/Unsupported atomic operation/);reject++;}
function table(n,compiled){
 const p=compiled?E.sequence(lower('player.draw',n,'owner'),lower('player.loseHp',n,'eventTarget')):E.sequence(expected('draw',n,'owner'),expected('loseHp',n,'target'));
 const pack=JSON.parse(E.definePack([{id:170001,title:'Atomic fixture',point:'卡牌效果',bindTo:{card:{name:'fixture'}},body:p}]));
 return E.readTable(JSON.stringify({version:1,id:'noname-atomic-proof-'+n,seats:[{name:'A',hp:4,team:0},{name:'B',hp:4,team:1}],cards:[{name:'fixture',aim:'other',copies:Array.from({length:40},(_,i)=>({rank:1+i%13,suit:'♠'}))}],initialHand:2,drawCount:1,pack}));
}
for(const n of [1,2]){
 const aS=table(n,false),bS=table(n,true);
 let a=E.newMatch(aS,13),b=E.newMatch(bS,13),physical=0,loss=0,branches=0,invalid=0,restore=0,ordinaryLoss=0,history=[];
 function same(a,b){assert.deepEqual(K.project(a.state),K.project(b.state));assert.deepEqual(a.state.events,b.state.events);assert.equal(E.encode(a),E.encode(b));E.checkState(a.state);E.checkState(b.state);}
 same(a,b);
 for(let i=0;i<250&&a.state.result===null;i++){
  const g=a.state;assert(g.prompt);const actions=E.legalActions(g);assert(actions.length);const selected=actions.find(x=>x.type==='play')??actions[0];
  assert(selected);assert(actions.some(x=>JSON.stringify(x)===JSON.stringify(selected)));
  const aNext=E.submit(a,selected),bNext=E.submit(b,selected);same(aNext,bNext);
  if(selected.type==='play'){
   const pre=E.encode(a),p=g.players[selected.actor],t=g.players[selected.target];assert(p.hand.includes(selected.card));assert(t);
   const draw=aNext.state.events.filter(e=>e.seq>g.sequence&&e.type==='draw'&&e.actor===selected.actor&&e.amount===n);
   const lose=aNext.state.events.filter(e=>e.seq>g.sequence&&e.type==='loseHp'&&e.actor===selected.target&&e.amount===n);
   assert(draw.length>=1);assert(lose.length>=1);assert(!aNext.state.events.some(e=>e.seq>g.sequence&&e.type==='damage'));
   physical++;loss++;if(t.hp>n){assert.equal(aNext.state.players[selected.target].hp,t.hp-n);ordinaryLoss++;}
   assert(!aNext.state.players[selected.actor].hand.includes(selected.card));assert.equal(E.encode(a),pre);
   for(const bad of [{...selected,actor:1-selected.actor},{...selected,card:999999},{...selected,at:selected.at-1}]){const r=E.trySubmit(a,bad);assert.equal(r.accepted,false);assert.equal(r.match,a);invalid++;}
   const stale=E.trySubmit(aNext,selected);assert.equal(stale.accepted,false);assert.equal(stale.match,aNext);invalid++;
   const r=E.restore(bS,E.encode(bNext));same(bNext,r);restore++;branches++;
  }
  history.push({action:selected,state:K.project(aNext.state)});a=aNext;b=bNext;
 }
 assert(a.state.result!==null);assert(physical>0);assert(ordinaryLoss>0);
 same(a,E.restore(aS,E.encode(a)));restore++;
 rows.push({amount:n,steps:a.state.revision,result:a.state.result,physical,loss,ordinaryLoss,branches,invalid,restore,save:sha(E.encode(a)),trace:sha(history)});
}
const receipt={schema:'opensha/noname-atomic-native-receipt/1',source:{commit:SRC,tree:SRC_TREE,files:pin},native:{commit:NATIVE,tree:NATIVE_TREE},methods,tamper,proposals,dyingHeld:dying,unsupportedRejects:reject,rows,scope:{sourceDraw:'actual event proposal only',sourceLoseHp:'actual loseHp/changeHp content on synthetic ordinary HP/shield/event boundaries; dying body and trigger scheduler held',native:'actual native portable table, installed checked rule, legal physical card actions, full terminal, restore and native identical authored program comparison',productionEligible:false,sourceCompleteGameplayEqual:false}};
console.log(JSON.stringify(receipt));
if(process.env.ATOMIC_RECEIPT)writeFileSync(process.env.ATOMIC_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
