// SPDX-License-Identifier: GPL-3.0-only
// Exact original checkpoint projection counterexample; synthetic boundary fixture only.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createContext,Script} from 'node:vm';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
const SOURCE='8bacf20aa4be118c50b573678a53b12bf7e34280';
const TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const files={
 game:{path:'apps/core/noname/game/index.js',blob:'4104a4ef8ca604094676ee3479e897dfd142ff3c'},
 identity:{path:'apps/core/mode/identity.js',blob:'15de4e8e4885e9fe0076bc39c6cfb34f84ad7799'},
 get:{path:'apps/core/noname/get/index.js',blob:'2aa678d3d8be792ec9972784fe00c9f9192797b5'},
 player:{path:'apps/core/noname/library/element/player.js',blob:'4351b4824b6c4b7128d1009d9c981271734c78fe'},
};
const sha=x=>createHash('sha256').update(x).digest('hex');
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const sourceRoot=resolve(process.argv[2]??'');
const git=(...args)=>execFileSync('git',['-C',sourceRoot,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),SOURCE);
assert.equal(git('rev-parse','HEAD^{tree}'),TREE);
assert.equal(git('status','--porcelain'),'');
function pinned(bytes,want){assert.equal(gitBlob(bytes),want,'source blob mismatch');return bytes.toString('utf8');}
const input={};let sourceTamperRejects=0;
for(const [key,ref] of Object.entries(files)){
 const b=readFileSync(resolve(sourceRoot,ref.path));
 input[key]=pinned(b,ref.blob);
 const altered=Buffer.from(b);altered[0]^=1;
 assert.throws(()=>pinned(altered,ref.blob),/source blob mismatch/);sourceTamperRejects++;
}
function exactMethod(name,key,from,to,first,last){
 const raw=input[key].split('\n').slice(from-1,to).join('\n');
 const lines=raw.split('\n');
 assert.equal(lines[0].trim(),first,name);
 assert.equal(lines.at(-1).trim(),last,name);
 return {name,key,from,to,raw,sha256:sha(raw)};
}

const methods=[
 exactMethod('identityState','identity',486,507,'getState() {','},'),
 exactMethod('updateState','identity',511,540,'updateState(state) {','},'),
 exactMethod('arenaState','get',2029,2048,'arenaState() {','}'),
 exactMethod('skillState','get',2049,2075,'skillState(player) {','}'),
 exactMethod('id','get',2076,2078,'id() {','}'),
 exactMethod('cardInfo','get',2343,2345,'cardInfo(card) {','}'),
 exactMethod('cards','get',3626,3657,'cards(num, putBack) {','}'),
 exactMethod('playerState','player',4440,4531,'getState() {','}'),
 exactMethod('addVideo','game',5003,5040,'addVideo(type, player, content) {','}'),
 exactMethod('playVideoContent','game',3506,3529,'playVideoContent(video) {','}'),
];
const by=n=>methods.find(m=>m.name===n).raw;
function run(variant){
 const ctx=createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 ctx.variant=structuredClone(variant);
 function exec(code){return new Script(code,{filename:'checkpoint-oracle.vm.js'}).runInContext(ctx,{timeout:1500});}
 exec('globalThis.I=({'+by('identityState')+by('updateState')+'});globalThis.G=class{'+['arenaState','skillState','id','cardInfo','cards'].map(by).join('\n')+'};globalThis.P=class{'+by('playerState')+'};globalThis.V=class{'+by('addVideo')+by('playVideoContent')+'};');
 exec(`
  globalThis.get=new G();globalThis.lib={playerOL:{},commonArea:new Map([["renku",{areaStatusName:"renku"}]]),inpile:["sha","shan"],inpile_nature:[],skill:{global:[]},status:{globalId:variant.counter},video:[],characterPack:{},character:{}};
  globalThis.window={isNonameServer:false};globalThis._status={mode:"normal",dying:[],over:false,renku:[],cardtag:{},videoInited:false,event:{name:variant.event}};
  Math.random=()=>variant.rng;
  const card=(id,name)=>({cardid:id,name,suit:"spade",number:7,nature:null,gaintag:[]});
  const ps=["zhu","fan"].map((identity,i)=>Object.assign(new P(),{playerid:"p"+i,hp:4,maxHp:4,nickname:"fixture"+i,sex:"male",group:"wei",name:"fixture"+i,name1:"fixture"+i,name2:null,identity,identityShown:i===0,isZhu:i===0,ai:{shown:0},hujia:0,phaseNumber:0,seatNum:i+1,side:null,extraEquip:false,vcardsMap:{},disabledSlots:{},expandedSlots:{},skills:[],hiddenSkills:[],invisibleSkills:[],additionalSkills:{},disabledSkills:{},tempSkills:{},storage:{},dataset:{position:String(i)},node:{identity:{innerHTML:identity,dataset:{color:"fixture"}}},history:[variant.history],
   getCards(zone){return zone==="hs"?[card("hand"+i,"shan")]:[];},getStat(){return {skill:{},card:{}};},isDisabledJudge(){return false;},isDead(){return false;},isLinked(){return false;},isTurnedOver(){return false;},isOut(){return false;},isUnseen(){return false;}
  }));
  for(const p of ps)lib.playerOL[p.playerid]=p;
  globalThis.game=Object.assign(new V(),{online:false,players:ps,zhu:ps[0],roomId:"fixture",getVideoName(){return ["fixture"];},updateRoundNumber(){},washCard(){throw Error("unexpected wash");},over(){throw Error("unexpected terminal");},createEvent(name){return {name,setContent(c){this.content=c;}};},loop(){globalThis.loopSeen=true;}});
  const deck=variant.deck.map(id=>card(id,id==="deck-a"?"sha":"shan"));
  const box=()=>({style:{},hide(){},classList:{remove(){}}});
  globalThis.ui={arena:Object.assign(box(),{dataset:{number:"2"}}),system:box(),window:box(),historybar:box(),cardPile:{hasChildNodes(){return deck.length>0;},get firstChild(){return deck[0];},removeChild(c){if(c!==deck[0])throw Error("bad removal");return deck.shift();},insertBefore(c,first){deck.unshift(c);}}};
  globalThis.clearTimeout=()=>{};
  get.time=()=>100;get.itemtype=x=>ps.includes(x)?"player":null;
  globalThis.snapshot=()=>JSON.stringify({identity:I.getState(),arena:get.arenaState(),skills:get.skillState(ps[0])});
  globalThis.deckIds=()=>deck.map(c=>c.cardid);
 `);
 const parse=x=>JSON.parse(exec(x));
 const projection=exec('snapshot()');
 const reality=parse('JSON.stringify({deck:deckIds(),event:_status.event.name,history:game.players[0].history,counter:lib.status.globalId})');
 exec('I.updateState(I.getState())');
 assert.equal(exec('snapshot()'),projection);
 assert.deepEqual(parse('JSON.stringify({deck:deckIds(),event:_status.event.name,history:game.players[0].history,counter:lib.status.globalId})'),reality);
 exec('game.addVideo("draw",game.players[0],99);');
 assert.equal(exec('lib.video.length'),0);
 exec('_status.videoInited=true;game.addVideo("init",null,game.players.map(p=>({name:p.name1,name2:p.name2,identity:p.identity,nickname:p.nickname})));');
 const video=exec('JSON.stringify(lib.video)');
 assert.equal(parse('JSON.stringify(lib.video.map(v=>v.type))').join(','),'init,cardtag');
 const draw=parse('JSON.stringify(get.cardInfo(get.cards(1)[0]))');
 const id=exec('get.id()');
 exec('game.playVideoContent(lib.video);');
 assert.equal(exec('_status.event.name'),'video');assert.equal(exec('_status.event.content'),'playVideoContent');
 assert.equal(exec('_status.video'),true);assert.equal(exec('loopSeen'),true);
 exec('game.addVideo("draw",game.players[0],1)');
 assert.equal(exec('JSON.stringify(lib.video)'),video);
 return {projectionSha:sha(projection),videoSha:sha(video),reality,draw,id,playbackEntry:'video/playVideoContent'};
}
const baseline={deck:['deck-a','deck-b'],event:'phaseDraw',history:'previousUseSha',counter:10,rng:0.1};
const variants=[
 {id:'baseline',...baseline},
 {id:'deck-order',...baseline,deck:['deck-b','deck-a']},
 {id:'rng',...baseline,rng:0.8},
 {id:'global-id-counter',...baseline,counter:20},
 {id:'event-stack',...baseline,event:'chooseToRespond'},
 {id:'omitted-history',...baseline,history:'previousUseShan'},
].map(v=>({fixture:v.id,...run(v)}));
for(const v of variants){assert.equal(v.projectionSha,variants[0].projectionSha);assert.equal(v.videoSha,variants[0].videoSha);}
assert.notDeepEqual(variants[1].draw,variants[0].draw);assert.notEqual(variants[2].id,variants[0].id);assert.notEqual(variants[3].id,variants[0].id);
assert.notEqual(variants[4].reality.event,variants[0].reality.event);assert.notDeepEqual(variants[5].reality.history,variants[0].reality.history);
const receipt={schema:'opensha/noname-checkpoint-counterexample/1',source:{commit:SOURCE,tree:TREE,files},methods:methods.map(({raw,...m})=>m),scope:'Original pinned projection, video entry and card selection methods against fresh synthetic Player/DOM/clock/event boundaries. Not real game restore or playback.',sourceTamperRejects,variants,authorityCheckpoint:false,fullReplay:false};
if(process.env.CHECKPOINT_RECEIPT)writeFileSync(process.env.CHECKPOINT_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify(receipt));
