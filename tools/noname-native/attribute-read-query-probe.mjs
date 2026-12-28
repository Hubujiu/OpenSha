// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash,createHmac} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {createReadQuery} from "./read-query.ts";
import {createPhysicalAttributeReadQuery} from "./attribute-read-query.ts";
const require=createRequire(import.meta.url),acorn=require("internal/deps/acorn/acorn/dist/acorn");
const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280",NATIVE="b4d4f4d220772b09362a5d91a15752358bebba99",TREE="625874c3a23bdf984891e8ad59e27e9ff52ce360";
const sourceRepo=resolve(process.argv[2]),nativeRepo=resolve(process.argv[3]);
const paths={
 "apps/core/noname/get/index.js":"2aa678d3d8be792ec9972784fe00c9f9192797b5",
 "apps/core/noname/library/index.js":"7f87dd7b19c2ab8d5e029d61e127353fdd0b81d5",
 "apps/core/noname/library/element/card.js":"f101821002820ae957b9fd87f3297a8f2ee54713",
 "apps/core/card/standard.js":"2a01668b8d45ca5d0ced2ba5e91fc9d63dd54af8",
 "apps/core/card/extra.js":"720fb12ba4ecccd52aa8799a6ec51e39a1ebed51"
};
const git=(r,args)=>execFileSync("git",["-C",r,...args],{maxBuffer:32*1024*1024});
assert.equal(git(sourceRepo,["rev-parse",SOURCE+"^{commit}"]).toString().trim(),SOURCE);
assert.equal(git(nativeRepo,["rev-parse","HEAD"]).toString().trim(),NATIVE);assert.equal(git(nativeRepo,["rev-parse","HEAD^{tree}"]).toString().trim(),TREE);assert.equal(git(nativeRepo,["status","--porcelain"]).toString(),"");
const src={};for(const [p,blob] of Object.entries(paths)){
 assert.equal(git(sourceRepo,["rev-parse",SOURCE+":"+p]).toString().trim(),blob);
 const raw=git(sourceRepo,["cat-file","blob",blob]);assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),blob);src[p]=raw.toString();
}
const parse=s=>acorn.parse(s,{ecmaVersion:"latest",sourceType:"module"});
const cls=(s,name)=>parse(s).body.find(n=>["ExportNamedDeclaration","ExportDefaultDeclaration"].includes(n.type)&&n.declaration?.id?.name===name)?.declaration;
function methods(s,name,wanted){
 const c=cls(s,name);assert.equal(c.type,"ClassDeclaration");return wanted.map(k=>{const rows=c.body.body.filter(n=>n.type==="MethodDefinition"&&!n.computed&&n.key.name===k);assert.equal(rows.length,1,k);return s.slice(rows[0].start,rows[0].end);}).join(",\n");
}
const keys=p=>p.key?.name??p.key?.value;
const prop=(o,k)=>o.properties.find(p=>p.type==="Property"&&keys(p)===k)?.value;
function literal(n){
 if(n?.type==="Literal")return n.value;
 if(n?.type==="ArrayExpression")return n.elements.map(literal);
 if(n?.type==="ObjectExpression"&&n.properties.every(p=>p.type==="Property"&&!p.computed))return Object.fromEntries(n.properties.map(p=>[keys(p),literal(p.value)]));
 return undefined;
}
const libCls=cls(src["apps/core/noname/library/index.js"],"Library");assert.equal(libCls.type,"ClassDeclaration");
const lib=Object.fromEntries(["suit","suits","color"].map(k=>{const rows=libCls.body.body.filter(n=>n.type==="PropertyDefinition"&&n.key.name===k);assert.equal(rows.length,1);return [k,literal(rows[0].value)];}));
assert.deepEqual(lib.suit,["club","spade","diamond","heart"]);assert.deepEqual(lib.color,{black:["club","spade"],red:["diamond","heart"],none:["none"]});
const cardSrc=src["apps/core/noname/library/element/card.js"];assert.ok(cardSrc.includes("this.suit = card[0];")&&cardSrc.includes("this.number = parseInt(card[1]) || 0;")&&cardSrc.includes("this.name = card[2];"));
const sourceMethods=methods(src["apps/core/noname/get/index.js"],"Get",["suit","color","number","owner","position"]);
const defs=new Map(),list=[];
for(const p of ["apps/core/card/standard.js","apps/core/card/extra.js"]){
 const root=parse(src[p]).body.find(n=>n.type==="ExportDefaultDeclaration").declaration,card=prop(root,"card"),translate=prop(root,"translate"),ls=prop(root,"list");assert.equal(ls.type,"ArrayExpression");
 for(const d of card.properties){if(d.type!=="Property"||d.value.type!=="ObjectExpression")continue;const id=keys(d),type=literal(prop(d.value,"type")),label=literal(prop(translate,id));if(["basic","trick","delay","equip"].includes(type)&&typeof label==="string"){if(defs.has(id))assert.equal(defs.get(id).type,type);defs.set(id,{type,label});}}
 for(const [listIndex,entry] of ls.elements.entries()){const tuple=literal(entry);if(!Array.isArray(tuple)||tuple.length<3||tuple.length>4||!lib.suit.includes(tuple[0])||!Number.isSafeInteger(tuple[1])||tuple[1]<1||tuple[1]>13||typeof tuple[2]!=="string"||tuple[3]!==undefined&&typeof tuple[3]!=="string")continue;
  list.push({sourceBlob:paths[p],listIndex,sourceCardId:tuple[2],suit:tuple[0],number:tuple[1],nature:tuple[3]??null});
 }
}
const api=await import(pathToFileURL(resolve(nativeRepo,"engine/index.ts"))),{identity}=await import(pathToFileURL(resolve(nativeRepo,"standard/identity.ts")));
const SC=identity(),key="9".repeat(64),matchKey="attribute-oracle-native";
const SCOPE={schema:"noname-printed-physical-face/1",sourceCommit:SOURCE,noRawFaceMutation:true,noExplicitColorOverride:true};
const suits={"♠":"spade","♥":"heart","♣":"club","♦":"diamond"},families={"基本":"basic","锦囊":"trick","延时":"delay","装备":"equip"};
const used=new Set(),bindings=new Map(),unbound=[];
for(const [id,c] of SC.cards.entries()){
 const nature=c.effect.kind==="attack"&&c.effect.nature!=="normal"?c.effect.nature:null;
 // Exact source printed ID + type + declared rank/suit/nature. A label only locates a uniquely
 // eligible definition; it never determines attributes or collapses variants.
 const eligible=list.filter(r=>{
  const d=defs.get(r.sourceCardId);if(!d||d.type!==families[c.family]||r.suit!==suits[c.suit]||r.number!==c.rank||r.nature!==nature)return false;
  if(r.sourceCardId==="sha"&&nature!==null)return (nature==="fire"&&c.name==="火杀")||(nature==="thunder"&&c.name==="雷杀");
  return nature===null&&d.label===c.name;
 });
 const ids=new Set(eligible.map(r=>r.sourceCardId));
 const row=ids.size===1?eligible.find(r=>!used.has(r.sourceBlob+":"+r.listIndex)):null;
 if(!row){unbound.push({nativeFamily:c.family,reason:ids.size>1?"ambiguous-source-face":eligible.length?"source-tuple-multiplicity-exhausted":"no-exact-source-tuple"});continue;}
 used.add(row.sourceBlob+":"+row.listIndex);bindings.set(id,{id,sourceCommit:SOURCE,...row});
}
assert.equal(bindings.size+unbound.length,SC.cards.length);
assert.ok(bindings.size>0&&unbound.length>0);
assert.equal(new Set([...bindings.values()].map(r=>r.sourceBlob+":"+r.listIndex)).size,bindings.size);
const reasonCounts={};for(const row of unbound)reasonCounts[row.reason]=(reasonCounts[row.reason]??0)+1;
const stats={duplicateBindingRejects:0,games:0,moves:0,snapshots:0,restores:0,suit:0,color:0,number:0,hiddenHolds:0,scopeHolds:0,defaultModifierHolds:0,unboundHolds:0,wrongBindingHolds:0,sourceNegativeFixtures:0,positiveBySuit:{},positiveByNumber:{}};
const klass=xs=>({contains:x=>xs.includes(x)});
function sourceFixture(g){
 const game={players:[],dead:[],checkMod:(card,p,value,kind,owner)=>card.fixtureMod?(kind==="cardnumber"?2:kind==="cardsuit"||kind==="suit"?"club":value):value};
 const get={itemtype:x=>x?.kind};
 Object.assign(get,Function("get","game","lib","return ({"+sourceMethods+"});")(get,game,lib));
 const node=(name,id)=>({id,classList:klass([name]),children:[]});
 const players=g.players.map(p=>({id:p.seat,judging:[],node:{handcards1:node("handcards"),handcards2:node("handcards"),equips:node("equips"),judges:node("judges"),expansions:node("expansions")}}));
 game.players=g.players.filter(p=>p.life!=="dead").map(p=>players[p.seat]);game.dead=g.players.filter(p=>p.life==="dead").map(p=>players[p.seat]);
 const cards=new Map();
 const place=(id,n)=>{const b=bindings.get(id);const raw=g.scenario.cards[id];const c={id,kind:"card",name:b?.sourceCardId??"unbound",suit:b?.suit??suits[raw.suit],number:b?.number??raw.rank,parentNode:n,classList:klass([]),classListContains:()=>false};n.children.push(c);cards.set(id,c);};
 for(const p of g.players){const n=players[p.seat].node;p.hand.forEach(id=>place(id,n.handcards1));Object.values(p.equipment).forEach(id=>place(id,n.equips));p.delays.forEach(d=>place(d.card,n.judges));}
 const discard=node("pile","discardPile"),ordering=node("pile","ordering");g.discardPile.forEach(id=>place(id,discard));g.market.forEach(id=>place(id,ordering));
 return {cards,get,game,players};
}
const ref=(rev,v,id)=>({kind:"physical",token:createHmac("sha256",Buffer.from(key,"hex")).update(JSON.stringify(["opensha-query-card/1",matchKey,rev,v,id])).digest("hex")});
for(const seed of [0,1,2,3]){
 let m=api.newMatch(SC,seed),stale=null,seen=-1;
 function audit(){
  const g=m.state;if(g.draft||g.veil||seen===g.revision)return;seen=g.revision;
  const before=api.encode(m),source=sourceFixture(g);
  if(stats.duplicateBindingRejects===0){const dup=new Map(bindings),[first,second]=[...dup.keys()];dup.set(second,{...dup.get(first),id:second});assert.throws(()=>createPhysicalAttributeReadQuery(api,()=>m,0,matchKey,key,dup,SCOPE),/duplicate/);stats.duplicateBindingRejects++;}
  for(let viewer=0;viewer<g.players.length;viewer++){
   const base=createReadQuery(api,()=>m,viewer,matchKey,key),q=createPhysicalAttributeReadQuery(api,()=>m,viewer,matchKey,key,bindings,SCOPE);
   for(const [id,c] of source.cards){
    const owner=source.get.owner(c),z=source.get.position(c,true),r=ref(g.revision,viewer,id);
    if(z==="h"&&owner?.id!==viewer){
     for(const op of ["get.suit","get.color","get.number"])assert.deepEqual(q.query({op,card:r,player:false}),{status:"hold",reason:"card-not-visible-in-query-scope"});stats.hiddenHolds+=3;continue;
    }
    assert.equal(base.query({op:"get.position",card:r,ordering:true}).status,"ok");
    for(const attr of ["suit","color","number"]){
     const op="get."+attr;
     if(bindings.has(id)){
      const val=source.get[attr](c,false);assert.deepEqual(q.query({op,card:r,player:false}),{status:"ok",kind:attr,value:val});stats[attr]++;
      if(attr==="suit")stats.positiveBySuit[val]=(stats.positiveBySuit[val]??0)+1;
      if(attr==="number")stats.positiveByNumber[val]=(stats.positiveByNumber[val]??0)+1;
     }else{assert.deepEqual(q.query({op,card:r,player:false}),{status:"hold",reason:"unproved-physical-source-face-binding"});stats.unboundHolds++;}
     assert.deepEqual(q.query({op,card:r}),{status:"hold",reason:"source-owner-modifier-context-unproved"});stats.defaultModifierHolds++;
    }
   }
   const own=g.players[viewer].hand.find(id=>bindings.has(id));
   if(own!==undefined){
    const r=ref(g.revision,viewer,own),other=ref(g.revision,(viewer+1)%g.players.length,own);
    assert.equal(q.query({op:"get.suit",card:other,player:false}).status,"hold");stats.hiddenHolds++;
    const absent=createPhysicalAttributeReadQuery(api,()=>m,viewer,matchKey,key,bindings);
    assert.equal(absent.query({op:"get.color",card:r,player:false}).status,"hold");stats.scopeHolds++;
    const wrong=new Map(bindings),b=wrong.get(own);wrong.set(own,{...b,number:b.number===1?2:1});
    const bad=createPhysicalAttributeReadQuery(api,()=>m,viewer,matchKey,key,wrong,SCOPE);
    assert.equal(bad.query({op:"get.number",card:r,player:false}).status,"hold");stats.wrongBindingHolds++;
    const none=createPhysicalAttributeReadQuery(api,()=>m,viewer,matchKey,key,undefined,SCOPE);
    assert.equal(none.query({op:"get.suit",card:r,player:false}).status,"hold");stats.wrongBindingHolds++;
    const forged={kind:"virtual",token:r.token};assert.equal(q.query({op:"get.number",card:forged,player:false}).status,"hold");stats.scopeHolds++;
   }
  }
  assert.equal(api.encode(m),before,"attribute query changed native state");
  const restored=api.restore(SC,before),a=createPhysicalAttributeReadQuery(api,()=>m,0,matchKey,key,bindings,SCOPE),b=createPhysicalAttributeReadQuery(api,()=>restored,0,matchKey,key,bindings,SCOPE);
  for(const id of g.players[0].hand){const input={op:"get.number",card:ref(g.revision,0,id),player:false};assert.deepEqual(a.query(input),b.query(input));}
  stats.restores++;stats.snapshots++;stale=a;
 }
 while(m.state.prompt&&m.state.result===null&&m.state.revision<1400){
  const g=m.state,q=g.prompt,view=api.perspective(g,q.actor);
  if(!g.draft&&(g.revision%12===0||g.market.length))audit();
  let a=api.chooseBotAction(view);if(q.kind==="play"){const special=view.actions.find(x=>x.type==="play"&&["装备","延时"].includes(g.scenario.cards[x.card]?.family));if(special)a=special;}
  m=api.submit(m,a);api.checkState(m.state);stats.moves++;
  if(stale){assert.deepEqual(stale.query({op:"get.number",card:{kind:"physical",token:"0".repeat(64)},player:false}),{status:"hold",reason:"stale-native-snapshot"});stale=null;stats.scopeHolds++;}
 }
 assert.notEqual(m.state.result,null);audit();stats.games++;
}
// Exact original methods show implicit owner modifiers, explicit face color, unknown and virtual branches.
const F=sourceFixture(api.newMatch(SC,15).state),owner=F.players[0],node=owner.node.handcards1;
const c={kind:"card",suit:"heart",number:12,parentNode:node,classList:klass([]),classListContains:()=>false,fixtureMod:true};
assert.equal(F.get.suit(c),"club");assert.equal(F.get.suit(c,false),"heart");stats.sourceNegativeFixtures++;
assert.equal(F.get.number(c),2);assert.equal(F.get.number(c,false),12);stats.sourceNegativeFixtures++;
assert.equal(F.get.color(c),"black");assert.equal(F.get.color(c,false),"red");stats.sourceNegativeFixtures++;
c.color="black";assert.equal(F.get.color(c,false),"black");stats.sourceNegativeFixtures++;
assert.equal(F.get.suit({suit:"unsure"},false),"unsure");assert.equal(F.get.number({number:"unsure"},false),"unsure");stats.sourceNegativeFixtures++;
assert.equal(F.get.suit([c,c],false),"none");assert.equal(F.get.number([c,c],false),null);stats.sourceNegativeFixtures++;
assert.ok(stats.games===4&&stats.suit&&stats.color&&stats.number&&stats.hiddenHolds&&stats.defaultModifierHolds&&stats.wrongBindingHolds&&Object.keys(stats.positiveBySuit).length===4);
console.log(JSON.stringify({sourceCommit:SOURCE,nativeCommit:NATIVE,nativeTree:TREE,sourceBlobs:paths,sourceListTuples:list.length,nativePhysicalCards:SC.cards.length,boundPhysicalTuples:bindings.size,unboundPhysicalTuples:unbound.length,unboundReasons:reasonCounts,scope:"pinned original methods in minimal DOM-shaped fixtures, source list tuple and physical native ID bindings; actual complete native matches, no source full bootstrap",...stats,productionEligible:false,mediaReads:0}));
