// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createContext,Script} from 'node:vm';
import {schema,proposeNonlethalMaxHp} from './conditional-maxhp.mjs';
const source=resolve(process.argv[2]),native=resolve(process.argv[3]);
const SRC='8bacf20aa4be118c50b573678a53b12bf7e34280',SRC_TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const NATIVE='b4d4f4d220772b09362a5d91a15752358bebba99',NATIVE_TREE='625874c3a23bdf984891e8ad59e27e9ff52ce360';
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const git=(folder,...args)=>execFileSync('git',['-C',folder,...args],{encoding:'utf8'}).trim();
for(const [dir,head,tree] of [[source,SRC,SRC_TREE],[native,NATIVE,NATIVE_TREE]]){
 assert.equal(git(dir,'rev-parse','HEAD'),head);assert.equal(git(dir,'rev-parse','HEAD^{tree}'),tree);assert.equal(git(dir,'status','--porcelain'),'');
}
const files={player:{path:'apps/core/noname/library/element/player.js',blob:'4351b4824b6c4b7128d1009d9c981271734c78fe'},content:{path:'apps/core/noname/library/element/content.ts',blob:'b8bbd780a0085f8d6a9ae54787bf9583e8633bc0'}};
const raw={},methods=[];let tamper=0;
for(const [k,f] of Object.entries(files)){
 const b=readFileSync(resolve(source,f.path)),blob=x=>createHash('sha1').update('blob '+x.length+'\0').update(x).digest('hex');assert.equal(blob(b),f.blob);const mut=Buffer.from(b);mut[0]^=1;assert.notEqual(blob(mut),f.blob);tamper++;raw[k]=b.toString();
}
function exact(name,file,a,b,first,last){
 const text=raw[file].split('\n').slice(a-1,b).join('\n'),lines=text.split('\n');
 assert.equal(lines[0].trim(),first);assert.equal(lines.at(-1).trim(),last);methods.push({name,file,from:a,to:b,sha256:sha(text)});return text;
}
const proposal=exact('loseMaxHp','player',9163,9182,'loseMaxHp(params) {','}');
const update=exact('update','player',4627,4648,'update() {','}');
const getHp=exact('getHp','player',3280,3282,'getHp(raw) {','}');
const content=exact('loseMaxHpContent','content',12315,12337,'async loseMaxHp(event, trigger, player) {','},');
async function runSource(v){
 const ctx=createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});ctx.fixture=v;
 const exec=code=>new Script(code,{filename:'source-vitals.vm.js'}).runInContext(ctx,{timeout:1500});
 exec('globalThis.P=class{'+proposal+'\n'+update+'\n'+getHp+'};globalThis.C=({'+content+'});');
 exec(`
 globalThis.calls=[];globalThis.lib={config:{background_audio:false}};
 globalThis._status={video:false};globalThis.get={cnNumber:n=>String(n),itemtype:()=>null};
 globalThis.p=Object.assign(new P(),{hp:fixture.hp,maxHp:fixture.cap,hujia:2,$update(){calls.push("render-boundary");},async die(event){calls.push("die-boundary");}});
 globalThis.game={createEvent(name){return {name,setContent(t){this.content=t;}};},broadcast(){calls.push("broadcast-boundary");},broadcastAll(){calls.push("broadcast-all-boundary");},callHook(name,args){calls.push(name);},log(){}};
 globalThis.ev=p.loseMaxHp(fixture.n);
 `);
 assert.equal(exec('ev.name'), 'loseMaxHp');assert.equal(exec('ev.content'),'loseMaxHp');assert.equal(exec('ev.player===p'),true);assert.equal(exec('ev.num'),v.n);
 await exec('C.loseMaxHp(ev,null,p)');
 return JSON.parse(exec('JSON.stringify({hp:p.hp,cap:p.maxHp,shield:p.hujia,originalHp:ev.originalHp,originalMaxHp:ev.originalMaxHp,changedHp:ev.changedHp,changedMaxHp:ev.changedMaxHp,loseHp:ev.loseHp,calls})'));
}
const samples=[
 {id:'healthy1',cap:4,hp:4,n:1,wound:0},
 {id:'below-new-cap1',cap:4,hp:2,n:1,wound:2},
 {id:'equal-new-cap1',cap:4,hp:3,n:1,wound:1},
 {id:'healthy2',cap:4,hp:4,n:2,wound:0},
 {id:'below-amount-but-positive-cap',cap:4,hp:1,n:2,wound:3},
 {id:'equal-new-cap2',cap:4,hp:2,n:2,wound:2}
];
const controls=[
 {id:'zero-cap-die-boundary',cap:1,hp:1,n:1},
 {id:'negative-cap-die-boundary',cap:1,hp:1,n:2},
 {id:'zero-change',cap:4,hp:4,n:0},
 {id:'negative-change-raises-cap',cap:4,hp:4,n:-1},
];
const sourceRows=[];
for(const v of [...samples,...controls]){
 const result=await runSource(v),cap=v.cap-v.n,expectedHp=Math.min(v.hp,cap);
 assert.equal(result.cap,cap);assert.equal(result.hp,expectedHp);assert.equal(result.shield,2);
 assert.equal(result.originalHp,v.hp);assert.equal(result.originalMaxHp,v.cap);assert.equal(result.changedMaxHp,cap-v.cap);assert.equal(result.loseHp,Math.max(0,v.hp-cap));assert.equal(result.changedHp,Math.max(0,expectedHp)-v.hp);
 assert(result.calls.includes('checkUpdate'));assert.equal(result.calls.includes('die-boundary'),cap<=0);
 sourceRows.push({fixture:v.id,...v,result});
}
const arg=(n,who='eventTarget')=>({schema,api:'player.loseMaxHp',n,who});
const plain=(n,who='target')=>({act:{effect:{loseMaxHp:{who,n}}}});
for(const n of [1,2])for(const [who,target] of [['owner','owner'],['eventTarget','target']]){
 const p=proposeNonlethalMaxHp(arg(n,who));assert.deepEqual(p.program,plain(n,target));assert.equal(p.admitted,false);assert.deepEqual(p.obligation,{kind:'nonlethal-finite-vitals',who:target,strictlyGreaterCap:n});
}
const unsupported=[arg(0),arg(-1),arg(1.5),arg(256),arg(1,'eventSource'),{...arg(1),forced:true},{...arg(1),source:'owner'},{...arg(1),schema:'wrong'},{...arg(1),api:'player.gainMaxHp'},{...arg(1),admitted:true}];
let rejects=0;for(const u of unsupported){assert.throws(()=>proposeNonlethalMaxHp(u),/Unsupported maxHp projection/);rejects++;}
const E=await import(pathToFileURL(resolve(native,'engine/index.ts')));
const loss=n=>({act:{effect:{loseHp:{who:'target',n}}}});
function table(v,compiled){
 // This complete fixture has a fixed four-HP opponent; the preceding
 // wound only decreases HP, not cap. Exactly one cap reduction happens,
 // followed by an independent lethal HP loss. No claim of generic guard.
 assert(v.cap===4&&v.n<v.cap&&v.wound<v.cap&&v.hp===v.cap-v.wound);
 const p=compiled?proposeNonlethalMaxHp(arg(v.n)).program:plain(v.n);
 const body=E.sequence(...(v.wound?[loss(v.wound)]:[]),p,loss(4));
 const pack=JSON.parse(E.definePack([{id:170002,title:'Native cap fixture',point:'卡牌效果',bindTo:{card:{name:'fixture'}},body}]));
 return E.readTable(JSON.stringify({version:1,id:'noname-cap-'+v.id,seats:[{name:'A',hp:4,team:0},{name:'B',hp:4,team:1}],cards:[{name:'fixture',aim:'other',copies:Array.from({length:20},(_,i)=>({rank:1+i%13,suit:'♠'}))}],initialHand:2,drawCount:1,pack}));
}
const rows=[];
for(const v of samples){
 const sa=table(v,false),sb=table(v,true);let a=E.newMatch(sa,13),b=E.newMatch(sb,13);
 function same(x,y){assert.deepEqual(x.state,y.state);assert.equal(E.encode(x),E.encode(y));E.checkState(x.state);E.checkState(y.state);}
 same(a,b);
 const action=E.legalActions(a.state).find(x=>x.type==='play');assert(action);
 const g=a.state;assert(g.players[action.actor].hand.includes(action.card));assert.equal(g.players[action.target].maxHp,4);
 const an=E.submit(a,action),bn=E.submit(b,action);same(an,bn);assert(an.state.result!==null);
 const journal=an.state.journal;
 const tag=journal.findIndex(x=>x?.step?.label?.automatic?.note?.execute?.effect?.loseMaxHp);
 assert(tag>=0,'native actual operation not issued');
 const next=journal.slice(tag+1).find(x=>x.output);assert(next,'native operation did not produce output before terminal');
 const seen=next.output.view.people[action.target];
 const sourceResult=sourceRows.find(x=>x.fixture===v.id).result;
 assert.equal(seen.cap,sourceResult.cap);assert.equal(seen.hp,sourceResult.hp);assert.equal(seen.alive,true);
 assert(an.state.events.some(e=>e.seq>g.sequence&&e.type==='loseMaxHp'&&e.actor===action.target&&e.amount===v.n));
 assert(an.state.events.some(e=>e.seq>g.sequence&&e.type==='loseHp'&&e.actor===action.target&&e.amount===4));
 assert(!an.state.players[action.actor].hand.includes(action.card));
 const old=E.encode(a);
 for(const [m,bad] of [[a,{...action,actor:1-action.actor}],[a,{...action,card:999999}],[a,{...action,at:action.at-1}],[an,action]]){
  const r=E.trySubmit(m,bad);assert.equal(r.accepted,false);assert.equal(r.match,m);rejects++;
 }
 assert.equal(E.encode(a),old);
 same(bn,E.restore(sb,E.encode(bn)));same(a,E.restore(sa,E.encode(a)));
 rows.push({fixture:v.id,amount:v.n,before:{hp:v.hp,cap:v.cap},nativeOperationOutput:{hp:seen.hp,cap:seen.cap},physicalPaid:true,terminalViaIndependentHpLoss:true,result:an.state.result,steps:an.state.revision,save:sha(E.encode(an)),trace:sha({action,state:an.state}),coldRestores:2,commandRejects:4});
}
const receipt={schema:'opensha/noname-atomic-vitals-receipt/1',source:{commit:SRC,tree:SRC_TREE,files},native:{commit:NATIVE,tree:NATIVE_TREE},methods,tamper,sourceRows,rows,shapeRejects:unsupported.length,allRejects:rejects,scope:'Original loseMaxHp/getHp/update/content with synthetic rendering and die boundaries; actual portable legal card and native operation journal clamp; independent later HP loss ends native lab. No generic cap guard, no admission, no source death or full scheduler proof.',productionEligible:false};
console.log(JSON.stringify(receipt));
if(process.env.VITALS_RECEIPT)writeFileSync(process.env.VITALS_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
