// SPDX-License-Identifier: GPL-3.0-only
// Trusted pinned source methods in a minimal DOM-shaped fixture and actual current native games.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash,createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {createReadQuery} from "./read-query.ts";
const require=createRequire(import.meta.url),acorn=require("internal/deps/acorn/acorn/dist/acorn");
const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280",NATIVE="b4d4f4d220772b09362a5d91a15752358bebba99";
const sourceRepo=resolve(process.argv[2]),nativeRepo=resolve(process.argv[3]);
const paths={
 "apps/core/noname/get/index.js":"2aa678d3d8be792ec9972784fe00c9f9192797b5",
 "apps/core/noname/library/element/player.js":"4351b4824b6c4b7128d1009d9c981271734c78fe",
 "apps/core/card/standard.js":"2a01668b8d45ca5d0ced2ba5e91fc9d63dd54af8",
 "apps/core/card/extra.js":"720fb12ba4ecccd52aa8799a6ec51e39a1ebed51"
};
const git=(root,args)=>execFileSync("git",["-C",root,...args],{maxBuffer:32*1024*1024});
assert.equal(git(sourceRepo,["rev-parse",SOURCE+"^{commit}"]).toString().trim(),SOURCE);
assert.equal(git(nativeRepo,["rev-parse","HEAD"]).toString().trim(),NATIVE);
assert.equal(git(nativeRepo,["status","--porcelain"]).toString(),"");
const sourceText={};
for(const [p,blob] of Object.entries(paths)){
 assert.equal(git(sourceRepo,["rev-parse",SOURCE+":"+p]).toString().trim(),blob);
 const raw=git(sourceRepo,["cat-file","blob",blob]);
 const actual=createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");assert.equal(actual,blob);sourceText[p]=raw.toString();
}
const parse=s=>acorn.parse(s,{ecmaVersion:"latest",sourceType:"module"});
function methods(src,name,wanted){
 const c=parse(src).body.find(n=>n.type==="ExportNamedDeclaration"&&n.declaration?.id?.name===name)?.declaration;
 assert.equal(c.type,"ClassDeclaration");
 return wanted.map(k=>{const entries=c.body.body.filter(n=>n.type==="MethodDefinition"&&!n.computed&&n.key.name===k);assert.equal(entries.length,1,k);return src.slice(entries[0].start,entries[0].end);}).join(",\n");
}
const sourceGet=methods(sourceText[Object.keys(paths)[0]],"Get",["type","type2","name","position","owner","iterableChildNodes"]);
const sourcePlayer=methods(sourceText[Object.keys(paths)[1]],"Player",["iterableGetCards","getCards","countCards"]);
const propKey=p=>p.key?.name??p.key?.value;
const prop=(obj,k)=>obj.properties.find(p=>p.type==="Property"&&propKey(p)===k)?.value;
function sourceTaxonomy(src){
 const root=parse(src).body.find(x=>x.type==="ExportDefaultDeclaration").declaration;
 const card=prop(root,"card"),translate=prop(root,"translate"),out=[];
 for(const p of card.properties){if(p.type!=="Property"||p.value.type!=="ObjectExpression")continue;const id=propKey(p),t=prop(p.value,"type")?.value,label=prop(translate,id)?.value;if(["basic","trick","delay","equip"].includes(t)&&typeof label==="string")out.push({id,type:t,label});}
 return out;
}
const declarations=[...sourceTaxonomy(sourceText[Object.keys(paths)[2]]),...sourceTaxonomy(sourceText[Object.keys(paths)[3]])];
const byLabel=new Map(),lib={card:Object.create(null),nature:new Set(["fire","thunder"])};
for(const d of declarations){if(lib.card[d.id])assert.equal(lib.card[d.id].type,d.type);lib.card[d.id]={type:d.type};if(!byLabel.has(d.label))byLabel.set(d.label,[]);byLabel.get(d.label).push(d);}
const sourceFace=c=>{
 if(c.effect.kind==="attack"&&c.name==="火杀")return "sha_fire";
 if(c.effect.kind==="attack"&&c.name==="雷杀")return "sha_thunder";
 const rows=byLabel.get(c.name)??[];
 if(rows.length===1)return rows[0].id;
 return "unbound_native_face"; // held when no exact unique source type declaration is present
};
const api=await import(pathToFileURL(resolve(nativeRepo,"engine/index.ts"))),{identity}=await import(pathToFileURL(resolve(nativeRepo,"standard/identity.ts")));
const SC=identity(),key="4".repeat(64),matchKey="native-query-actual";
const stats={matches:0,moves:0,snapshots:0,count:0,list:0,owner:0,position:0,type:0,type2:0,filter:0,holds:0,coldRestores:0,market:0,equipment:0,judges:0,hidden:0,unsupportedSourceFace:[],fixtureOnlyNegatives:0};
const token=(rev,viewer,id)=>createHmac("sha256",Buffer.from(key,"hex")).update(JSON.stringify(["opensha-query-card/1",matchKey,rev,viewer,id])).digest("hex");
const ref=(rev,v,id)=>({kind:"physical",token:token(rev,v,id)});
const expectedFamily={"基本":"basic","锦囊":"trick","延时":"delay","装备":"equip"};
const typeBindings=new Map(),typeGet={itemtype:x=>x?.kind};Object.assign(typeGet,Function("get","game","lib","return ({"+sourceGet+"});")(typeGet,{players:[],dead:[]},lib));
for(const [id,c] of SC.cards.entries()){
 const n=sourceFace(c);if(n==="unbound_native_face")continue;
 const t=typeGet.type({name:n},null,false);assert.equal(t,expectedFamily[c.family],"native family vs exact source definition "+n);typeBindings.set(id,t);
}

const klass=labels=>({contains:x=>labels.includes(x)});
const node=(name,id)=>({id,classList:klass([name]),children:[]});
function sourceFixture(g){
 const game={players:[],dead:[],checkMod:(card,p,base,kind)=>kind==="cardname"&&card.nameOverride?card.nameOverride:base};
 const env={game,lib,ui:{},_status:{}};
 // Execute only the exact whitelisted methods extracted from four independently pinned source blobs.
 const get={itemtype:x=>x?.kind};
 Object.assign(get,Function("get","game","lib","return ({"+sourceGet+"});")(get,game,lib));
 const PM=Function("get","game","lib","return ({"+sourcePlayer+"});")(get,game,lib);
 const seats=g.players.map(p=>Object.assign({kind:"player",id:p.seat,dataset:{position:String(p.seat)},judging:[],node:{handcards1:node("handcards"),handcards2:node("handcards"),equips:node("equips"),judges:node("judges"),expansions:node("expansions")}},PM));
 for(const p of g.players){(p.life==="dead"?game.dead:game.players).push(seats[p.seat]);}
 const cards=new Map();
 const place=(id,parent,labels=[],as)=>{const c={kind:"card",id,name:sourceFace(g.scenario.cards[id]),parentNode:parent,classList:klass(labels),classListContains:(...ls)=>ls.some(x=>labels.includes(x))};if(as)c.viewAs=as;parent.children.push(c);cards.set(id,c);return c;};
 for(const p of g.players){const n=seats[p.seat].node;p.hand.forEach((id,i)=>place(id,i%2?n.handcards2:n.handcards1));Object.values(p.equipment).forEach(id=>place(id,n.equips));p.delays.forEach(d=>place(d.card,n.judges,[],d.as?"converted-delay-fixture":undefined));}
 const discard=node("pile","discardPile"),ordering=node("pile","ordering");
 g.discardPile.forEach(id=>place(id,discard));g.market.forEach(id=>place(id,ordering));
 return {get,game,seats,cards,place,node,PM};
}
function equalCount(q,p,zone,f,s){
 const input={op:"player.countCards",seat:s,zones:zone,...(f===undefined?{}:{filter:f})};const expected=p.countCards(zone,f);
 const actual=q.query(input);assert.deepEqual(actual,{status:"ok",kind:"count",count:expected});stats.count++;
}
function audit(m,read,seed){
 const g=m.state;if(g.draft||g.veil)return;
 const before=api.encode(m),source=sourceFixture(g);
 for(let viewer=0;viewer<g.players.length;viewer++){
  const q=createReadQuery(api,read,viewer,matchKey,key,typeBindings);
  const {get,seats,cards}=source;
  for(let s=0;s<seats.length;s++){
   const p=seats[s];
   for(const zone of ["h","e","j","he","hej","jheh"]){
    equalCount(q,p,zone,undefined,s);
    const actual=q.query({op:"player.getCards",seat:s,zones:zone});
    if(s!==viewer&&zone.includes("h")){assert.deepEqual(actual,{status:"hold",reason:"hidden-hand-query"});stats.hidden++;continue;}
    assert.equal(actual.status,"ok");assert.equal(actual.order,"native-custody-order-not-source-DOM-order");
    const expected=p.getCards(zone).map(c=>token(g.revision,viewer,c.id)).sort();
    assert.deepEqual(actual.cards.map(r=>r.token).sort(),expected);stats.list++;
   }
   for(const z of ["e","j"])for(const f of [{type:"equip"},{type:"delay"},{type:["trick","delay"]}]){
    // Only compare if the actual card definitions are uniquely sourced (not guessed).
    if(p.getCards(z).every(c=>c.name!=="unbound_native_face")){equalCount(q,p,z,f,s);stats.filter++;}
   }
   if(s!==viewer&&g.players[s].hand.length){
    const id=g.players[s].hand[0],fake=ref(g.revision,viewer,id);
    for(const op of ["get.owner","get.position","get.type"])assert.deepEqual(q.query({op,card:fake}),{status:"hold",reason:"card-not-visible-in-query-scope"});
    stats.hidden+=3;
   }
  }
  for(const [id,c] of cards){
   const pos=get.position(c,true),owner=get.owner(c),visible=pos!=="h"||owner?.id===viewer;if(!visible)continue;
   const r=ref(g.revision,viewer,id);
   assert.deepEqual(q.query({op:"get.owner",card:r}),{status:"ok",kind:"owner",seat:owner?.id??null});stats.owner++;
   for(const ordering of [false,true]){assert.deepEqual(q.query({op:"get.position",card:r,ordering}),{status:"ok",kind:"position",position:get.position(c,ordering)});stats.position++;}
   if(pos==="o")stats.market++;if(pos==="e")stats.equipment++;if(pos==="j")stats.judges++;
   const expected=get.type(c,null,false);
   if(c.name!=="unbound_native_face"){
    assert.equal(expected,expectedFamily[g.scenario.cards[id].family]);
    assert.deepEqual(q.query({op:"get.type",card:r,player:false}),{status:"ok",kind:"type",type:expected});stats.type++;
    assert.deepEqual(q.query({op:"get.type2",card:r,player:false}),{status:"ok",kind:"type",type:get.type2(c,false)});stats.type2++;
   }
   if(c.name==="unbound_native_face"){assert.equal(q.query({op:"get.type",card:r,player:false}).status,"hold");stats.holds++;}
   if(pos==="h"){assert.deepEqual(q.query({op:"get.type",card:r}),{status:"hold",reason:"source-hand-cardname-modifier-unproved"});stats.holds++;}
  }
  for(const f of [()=>{throw Error("must not run");},"sha",{color:"red"},{type:"unknown"}, {type:"basic",name:"sha"}]){
   assert.equal(q.query({op:"player.countCards",seat:viewer,zones:"h",filter:f}).status,"hold");stats.holds++;
  }
  for(const zones of ["s","x","hes","c","d"]){assert.equal(q.query({op:"player.getCards",seat:viewer,zones}).status,"hold");stats.holds++;}
  assert.equal(q.query({op:"player.getCards",seat:viewer,zones:"h",orderSensitive:true}).status,"hold");stats.holds++;
  assert.equal(q.query({op:"player.countCards",seat:viewer,zones:"h",filter:{type:"basic"}}).status,"hold");stats.holds++;
  const ownHand=g.players[viewer].hand[0];if(ownHand!==undefined){
   const otherRef=ref(g.revision,(viewer+1)%g.players.length,ownHand);assert.equal(q.query({op:"get.position",card:otherRef}).status,"hold");stats.holds++;
   if(g.revision>0){assert.equal(q.query({op:"get.owner",card:ref(g.revision-1,viewer,ownHand)}).status,"hold");stats.holds++;}
  }
 }
 assert.equal(api.encode(m),before,"query changed actual native state");stats.snapshots++;
}
for(const c of SC.cards){if(sourceFace(c)==="unbound_native_face"&&!stats.unsupportedSourceFace.includes(c.name))stats.unsupportedSourceFace.push(c.name);}
for(const seed of [0,1,2,3]){
 let m=api.newMatch(SC,seed),lastQ=null;
 while(m.state.prompt&&m.state.result===null&&m.state.revision<1400){
  const g=m.state,q=g.prompt,view=api.perspective(g,q.actor);
  if(!g.draft&&!g.veil&&(g.revision%12===0||g.market.length)){
   audit(m,()=>m,seed);
   const observer=q.actor,scope=createReadQuery(api,()=>m,observer,matchKey,key,typeBindings);
   const before=scope.query({op:"player.getCards",seat:observer,zones:"h"}),save=api.encode(m),restored=api.restore(SC,save);
   const cold=createReadQuery(api,()=>restored,observer,matchKey,key,typeBindings);
   assert.deepEqual(cold.query({op:"player.getCards",seat:observer,zones:"h"}),before);stats.coldRestores++;
   lastQ=scope;
  }
  let a=api.chooseBotAction(view);
  if(q.kind==="play"){const special=view.actions.find(x=>x.type==="play"&&[ "装备","延时"].includes(g.scenario.cards[x.card]?.family));if(special)a=special;}
  m=api.submit(m,a);api.checkState(m.state);stats.moves++;
  if(lastQ){assert.deepEqual(lastQ.query({op:"player.countCards",seat:0}),{status:"hold",reason:"stale-native-snapshot"});lastQ=null;stats.holds++;}
 }
 assert.notEqual(m.state.result,null,"actual native match must complete");stats.matches++;
}
// Real source method differential for unsupported native zones, transient glyphs and modifiers.
const F=sourceFixture(api.newMatch(SC,13).state),p=F.seats[0],n=p.node;
const mk=(id,name,node,labels)=>{const c={kind:"card",id,name,parentNode:node,classList:klass(labels),classListContains:(...ls)=>ls.some(x=>labels.includes(x))};node.children.push(c);return c;};
const normal=mk(-1,"sha",n.handcards1,[]),special=mk(-2,"sha",n.handcards2,["glows"]),removing=mk(-3,"sha",n.handcards1,["removing"]),blocked=mk(-4,"bagua",n.equips,["feichu"]),empty=mk(-5,"bagua",n.equips,["emptyequip"]);
assert.ok(p.getCards("h").includes(normal)&&!p.getCards("h").includes(special)&&!p.getCards("h").includes(removing));stats.fixtureOnlyNegatives++;
assert.ok(p.getCards("s").includes(special)&&!p.getCards("e").includes(blocked)&&!p.getCards("e").includes(empty));stats.fixtureOnlyNegatives++;
assert.equal(F.get.position(special),"s");stats.fixtureOnlyNegatives++;
normal.nameOverride="lebu";assert.equal(F.get.type(normal),"delay");assert.equal(F.get.type(normal,null,false),"basic");stats.fixtureOnlyNegatives++;
assert.ok(stats.matches===4&&stats.equipment&&stats.judges&&stats.type&&stats.filter&&stats.hidden);
console.log(JSON.stringify({sourceCommit:SOURCE,nativeCommit:NATIVE,nativeTree:git(nativeRepo,["rev-parse","HEAD^{tree}"]).toString().trim(),sourceBlobs:paths,boundPhysicalTypes:typeBindings.size,scope:"actual original methods on minimal DOM-shaped source fixtures; actual native matches / no upstream full bootstrap",...stats,productionEligible:false,mediaReads:0}));
