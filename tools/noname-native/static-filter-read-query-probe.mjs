// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash,createHmac} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {buildPhysicalFaceManifest,readPhysicalFaceManifest} from "./attribute-read-source-bindings.mjs";
import {createStaticCardFilterQuery} from "./static-filter-read-query.ts";
const require=createRequire(import.meta.url),acorn=require("internal/deps/acorn/acorn/dist/acorn");
const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280",NATIVE="b4d4f4d220772b09362a5d91a15752358bebba99",TREE="625874c3a23bdf984891e8ad59e27e9ff52ce360";
const roots=[resolve(process.argv[2]),resolve(process.argv[3])];
const paths={
 "apps/core/noname/get/index.js":"2aa678d3d8be792ec9972784fe00c9f9192797b5",
 "apps/core/noname/library/element/player.js":"4351b4824b6c4b7128d1009d9c981271734c78fe",
 "apps/core/noname/library/index.js":"7f87dd7b19c2ab8d5e029d61e127353fdd0b81d5",
 "apps/core/noname/game/index.js":"4104a4ef8ca604094676ee3479e897dfd142ff3c",
 "apps/core/card/standard.js":"2a01668b8d45ca5d0ced2ba5e91fc9d63dd54af8",
 "apps/core/card/extra.js":"720fb12ba4ecccd52aa8799a6ec51e39a1ebed51"
};
const git=(r,as)=>execFileSync("git",["-C",r,...as],{maxBuffer:32*1024*1024});
assert.equal(git(roots[0],["rev-parse",SOURCE+"^{commit}"]).toString().trim(),SOURCE);assert.equal(git(roots[1],["rev-parse","HEAD"]).toString().trim(),NATIVE);assert.equal(git(roots[1],["rev-parse","HEAD^{tree}"]).toString().trim(),TREE);assert.equal(git(roots[1],["status","--porcelain"]).toString(),"");
const src={};for(const [p,b] of Object.entries(paths)){assert.equal(git(roots[0],["rev-parse",SOURCE+":"+p]).toString().trim(),b);const raw=git(roots[0],["cat-file","blob",b]);assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),b);src[p]=raw.toString();}
const parse=s=>acorn.parse(s,{ecmaVersion:"latest",sourceType:"module"});
const cls=(s,name)=>parse(s).body.find(n=>["ExportNamedDeclaration","ExportDefaultDeclaration"].includes(n.type)&&n.declaration?.id?.name===name)?.declaration;
function methods(s,name,wanted){const c=cls(s,name);assert.equal(c.type,"ClassDeclaration");return wanted.map(k=>{const rows=c.body.body.filter(n=>n.type==="MethodDefinition"&&!n.computed&&n.key.name===k);assert.equal(rows.length,1,k);return s.slice(rows[0].start,rows[0].end);}).join(",\n");}
const key=p=>p.key?.name??p.key?.value,prop=(o,k)=>o.properties.find(p=>p.type==="Property"&&key(p)===k)?.value;
function literal(n){if(n?.type==="Literal")return n.value;if(n?.type==="ArrayExpression")return n.elements.map(literal);if(n?.type==="ObjectExpression"&&n.properties.every(p=>p.type==="Property"&&!p.computed))return Object.fromEntries(n.properties.map(p=>[key(p),literal(p.value)]));return undefined;}
const libCls=cls(src["apps/core/noname/library/index.js"],"Library");
const lib=Object.fromEntries(["suit","suits","color"].map(k=>{const n=libCls.body.body.filter(n=>n.type==="PropertyDefinition"&&n.key.name===k);assert.equal(n.length,1);return [k,literal(n[0].value)];}));
lib.card=Object.create(null);lib.nature=new Set(["fire","thunder"]);
for(const p of ["apps/core/card/standard.js","apps/core/card/extra.js"]){
 const o=parse(src[p]).body.find(n=>n.type==="ExportDefaultDeclaration").declaration;
 for(const c of prop(o,"card").properties){if(c.type!=="Property"||c.value.type!=="ObjectExpression")continue;const type=literal(prop(c.value,"type"));if(["basic","trick","delay","equip"].includes(type))lib.card[key(c)]={type};}
}
const getMethods=methods(src["apps/core/noname/get/index.js"],"Get",["type","name","suit","color","number","position","owner","iterableChildNodes"]);
const checkModMethods=methods(src["apps/core/noname/game/index.js"],"Game",["checkMod"]);
const playerMethods=methods(src["apps/core/noname/library/element/player.js"],"Player",["iterableGetCards","getCards","countCards","hasCards","hasCard"]);
const api=await import(pathToFileURL(resolve(roots[1],"engine/index.ts"))),{identity}=await import(pathToFileURL(resolve(roots[1],"standard/identity.ts")));
const SC=identity(),secret="a".repeat(64),matchKey="static-filter-native";
const manifest=buildPhysicalFaceManifest(roots[0],SC.cards),bytes=Buffer.from(JSON.stringify(manifest)+"\n"),sha=createHash("sha256").update(bytes).digest("hex"),bindings=readPhysicalFaceManifest(bytes,sha,SC.cards);
assert.equal(sha,"066cc7615e0414433c5be37f0b1597dec1779bdb6c5c78dfb05b94116fe4a670");assert.equal(bindings.size,161);
const SCOPE={schema:"noname-printed-physical-face/1",sourceCommit:SOURCE,noRawFaceMutation:true,noExplicitColorOverride:true,noOwnerSuitNumberModifiers:true};
const stats={games:0,moves:0,snapshots:0,restores:0,sourceComparisons:0,unfilteredExists:0,hiddenHolds:0,filteredHandHolds:0,unboundHolds:0,viewAsHolds:0,dynamicHolds:0,modifierHolds:0,scopeHolds:0,fixtureNegatives:0,actualViewAsSnapshots:0,actualUnboundSnapshots:0,perShape:{}};
const klass=xs=>({contains:x=>xs.includes(x)});
function fixture(g){
 const game={players:[],dead:[]};
 const fixtureMod={mod:{suit:card=>card.fixtureMod?"club":undefined,cardsuit:card=>card.fixtureMod?"club":undefined,cardnumber:card=>card.fixtureMod?2:undefined,cardname:card=>card.fixtureMod?"shan":undefined}};
 const get={itemtype:x=>x?.kind,info:id=>id==="fixture-mod"?fixtureMod:undefined};
 Object.assign(game,Function("get","game","lib","return ({"+checkModMethods+"});")(get,game,lib));
 Object.assign(get,Function("get","game","lib","return ({"+getMethods+"});")(get,game,lib));
 const pm=Function("get","game","lib","return ({"+playerMethods+"});")(get,game,lib);
 const node=name=>({classList:klass([name]),children:[]});
 const players=g.players.map(p=>Object.assign({id:p.seat,judging:[],getModableSkills:()=>[],node:{handcards1:node("handcards"),handcards2:node("handcards"),equips:node("equips"),judges:node("judges"),expansions:node("expansions")}},pm));
 game.players=g.players.filter(p=>p.life!=="dead").map(p=>players[p.seat]);game.dead=g.players.filter(p=>p.life==="dead").map(p=>players[p.seat]);
 const cards=new Map();
 const place=(id,n,as)=>{const b=bindings.get(id),c={id,kind:"card",name:b?.sourceCardId??"unbound",suit:b?.suit??"none",number:b?.number??0,parentNode:n,classList:klass([]),classListContains:()=>false};if(as)c.viewAs="fixture-converted-delay";n.children.push(c);cards.set(id,c);};
 for(const p of g.players){const n=players[p.seat].node;p.hand.forEach(id=>place(id,n.handcards1));Object.values(p.equipment).forEach(id=>place(id,n.equips));p.delays.forEach(d=>place(d.card,n.judges,d.as));}
 return {get,players,cards,game};
}
const ref=(rev,viewer,id)=>({kind:"physical",token:createHmac("sha256",Buffer.from(secret,"hex")).update(JSON.stringify(["opensha-query-card/1",matchKey,rev,viewer,id])).digest("hex")});
const shapeDefs=(base)=>{
 const b=base??{name:"sha",type:"basic",suit:"spade",color:"black",number:7};
 const second=b.name==="sha"?"shan":"sha";
 return [
 ["name-string",b.name],["name-array",[b.name,second]],["name-object",{name:b.name}],["name-object-array",{name:[b.name,second]}],
 ["type",{type:b.type}],["type-array",{type:[b.type,"delay"]}],["suit",{suit:b.suit}],["suit-array",{suit:[b.suit,"club"]}],
 ["color",{color:b.color}],["color-array",{color:[b.color]}],["number",{number:b.number}],["number-array",{number:[b.number,13]}],
 ["intersection",{name:b.name,type:b.type,suit:b.suit,color:b.color,number:b.number}],
 ["intersection-array",{name:[b.name],type:[b.type],suit:[b.suit],color:[b.color],number:[b.number]}],
 ["contradictory-intersection",{name:b.name,type:b.type,suit:b.suit,color:b.color==="black"?"red":"black"}],
 ["empty-enum-array",{type:[]}]
 ];
};
const allOps=["player.countCards","player.getCards","player.hasCards","player.hasCard"];
function audit(m,read){
 const g=m.state;if(g.draft||g.veil)return;
 const before=api.encode(m),S=fixture(g);
 if(g.players.some(p=>p.delays.some(d=>d.as!==undefined)))stats.actualViewAsSnapshots++;
 if(g.players.some(p=>[...Object.values(p.equipment),...p.delays.map(d=>d.card)].some(id=>!bindings.has(id))))stats.actualUnboundSnapshots++;
 for(let viewer=0;viewer<g.players.length;viewer++){
  const q=createStaticCardFilterQuery(api,read,viewer,matchKey,secret,bindings,SCOPE);
  const modUnknown=createStaticCardFilterQuery(api,read,viewer,matchKey,secret,bindings,{...SCOPE,noOwnerSuitNumberModifiers:false});
  for(const p of g.players){
   const sp=S.players[p.seat];
   for(const zones of ["h","he","hej"]){
    const count=sp.countCards(zones);assert.deepEqual(q.query({op:"player.hasCards",seat:p.seat,zones}),{status:"ok",kind:"exists",value:count>0});stats.unfilteredExists++;
    assert.deepEqual(q.query({op:"player.hasCard",seat:p.seat,zones}),{status:"ok",kind:"exists",value:count>0});stats.unfilteredExists++;
    assert.deepEqual(q.query({op:"player.countCards",seat:p.seat,zones,filter:{type:"basic"}}),{status:"hold",reason:"filtered-hand-or-special-zone-held"});stats.filteredHandHolds++;
    if(p.seat!==viewer){assert.equal(q.query({op:"player.getCards",seat:p.seat,zones}).status,"hold");stats.hiddenHolds++;}
   }
   for(const zones of ["e","j","ej","jee"]){
    const candidates=sp.getCards(zones),converted=zones.includes("j")&&p.delays.some(d=>d.as!==undefined),unbound=candidates.some(c=>!bindings.has(c.id));
    const c=candidates.find(c=>bindings.has(c.id));
    const chosen=c?{name:S.get.name(c),type:S.get.type(c),suit:S.get.suit(c),color:S.get.color(c),number:S.get.number(c)}:null;
    for(const [label,filter] of shapeDefs(chosen)){
     if(converted||unbound){
      for(const op of allOps){const out=q.query({op,seat:p.seat,zones,filter});assert.equal(out.status,"hold");if(converted)stats.viewAsHolds++;else stats.unboundHolds++;}
      continue;
     }
     const expected=sp.getCards(zones,filter),count=sp.countCards(zones,filter),has=sp.hasCards(zones,filter),hasCard=sp.hasCard(filter,zones);
     assert.equal(count,expected.length);assert.equal(has,count>0);assert.equal(hasCard,has);
     assert.deepEqual(q.query({op:"player.countCards",seat:p.seat,zones,filter}),{status:"ok",kind:"count",count},"static shape="+label+" zone="+zones+" filter="+JSON.stringify(filter));
     const list=q.query({op:"player.getCards",seat:p.seat,zones,filter});assert.equal(list.status,"ok");assert.deepEqual(list.cards.map(x=>x.token).sort(),expected.map(c=>ref(g.revision,viewer,c.id).token).sort());
     assert.deepEqual(q.query({op:"player.hasCards",seat:p.seat,zones,filter}),{status:"ok",kind:"exists",value:has});
     assert.deepEqual(q.query({op:"player.hasCard",seat:p.seat,zones,filter}),{status:"ok",kind:"exists",value:hasCard});
     stats.sourceComparisons+=4;const s=stats.perShape[label]??={positive:0,negative:0,comparisons:0};s[has?"positive":"negative"]++;s.comparisons+=4;
    }
    for(const f of [{suit:"heart"},{color:"red"},{number:7}]){assert.deepEqual(modUnknown.query({op:"player.hasCards",seat:p.seat,zones,filter:f}),{status:"hold",reason:"source-owner-modifiers-unproved"});stats.modifierHolds++;}
   }
  }
  const invalid=[()=>{throw Error("source callback must not execute");},{cost:true},{number:"7"},{type:"unknown"},{name:"unknown-noname"},{type:["trick",false]},{}];
  for(const filter of invalid){assert.equal(q.query({op:"player.getCards",seat:viewer,zones:"e",filter}).status,"hold");stats.dynamicHolds++;}
  for(const zones of ["s","x","es","ejs","c"]){assert.equal(q.query({op:"player.hasCard",seat:viewer,zones,filter:"sha"}).status,"hold");stats.scopeHolds++;}
  assert.equal(q.query({op:"player.getCards",seat:viewer,zones:"e",filter:{type:"equip"},orderSensitive:true}).status,"hold");stats.scopeHolds++;
  const absent=createStaticCardFilterQuery(api,read,viewer,matchKey,secret,bindings);
  assert.equal(absent.query({op:"player.countCards",seat:viewer,zones:"e",filter:"sha"}).status,"hold");stats.scopeHolds++;
 }
 assert.equal(api.encode(m),before,"read-only filter changed native match");stats.snapshots++;
}
for(const seed of [0,1,2,3,4,5]){
 let m=api.newMatch(SC,seed),stale=null,chosenDaqiao=false,seenRev=-1,viewAsSeen=false;
 const sample=()=>{if(m.state.draft||m.state.veil||m.state.revision===seenRev)return;seenRev=m.state.revision;audit(m,()=>m);const saved=api.encode(m),cold=api.restore(SC,saved),a=createStaticCardFilterQuery(api,()=>m,0,matchKey,secret,bindings,SCOPE),b=createStaticCardFilterQuery(api,()=>cold,0,matchKey,secret,bindings,SCOPE);for(const p of m.state.players){const query={op:"player.countCards",seat:p.seat,zones:"ej",filter:{type:"equip"}};assert.deepEqual(a.query(query),b.query(query));}stats.restores++;stale=a;};
 while(m.state.prompt&&m.state.result===null&&m.state.revision<1400){
  const g=m.state,q=g.prompt,v=api.perspective(g,q.actor);
  if(!g.draft&&(g.revision%15===0||!viewAsSeen&&g.players.some(p=>p.delays.some(d=>d.as!==undefined))))sample();
  if(g.players.some(p=>p.delays.some(d=>d.as!==undefined)))viewAsSeen=true;
  let a=api.chooseBotAction(v);
  if(q.kind==="draft"&&!chosenDaqiao){const i=v.candidates.findIndex(c=>c.name==="大乔");if(i>=0){a=v.actions.find(x=>x.type==="choose"&&x.index===i);chosenDaqiao=true;}}
  if(q.kind==="play"){const converted=v.actions.find(x=>x.type==="play"&&x.as&&g.scenario.cards.find(c=>c.name===x.as)?.family==="延时");const special=v.actions.find(x=>x.type==="play"&&["装备","延时"].includes(g.scenario.cards[x.card]?.family));if(converted)a=converted;else if(special)a=special;}
  m=api.submit(m,a);api.checkState(m.state);stats.moves++;
  if(stale){assert.deepEqual(stale.query({op:"player.hasCards",seat:0,zones:"e"}),{status:"hold",reason:"stale-native-snapshot"});stale=null;stats.scopeHolds++;}
 }
 assert.notEqual(m.state.result,null);sample();stats.games++;
}
// Real source method negative controls in separate fixture: implicit owner mods and j viewAs.
const F=fixture(api.newMatch(SC,13).state),p=F.players[0];
p.getModableSkills=()=>["fixture-mod"];
const n=p.node.judges,c={kind:"card",name:"sha",suit:"heart",number:12,viewAs:"lebu",parentNode:n,classList:klass([]),classListContains:()=>false,fixtureMod:true};n.children.push(c);
assert.ok(p.hasCard("lebu","j")&&!p.hasCard("sha","j"));stats.fixtureNegatives++;
assert.ok(p.hasCards("j",{type:"basic"})&&!p.hasCards("j",{type:"delay"}));stats.fixtureNegatives++;
assert.ok(p.hasCards("j",{suit:"club",color:"black",number:2})&&!p.hasCards("j",{suit:"heart",color:"red",number:12}));stats.fixtureNegatives++;
const h=p.node.handcards1,hand={...c,parentNode:h,viewAs:undefined};h.children.push(hand);assert.ok(p.hasCard("shan","h")&&!p.hasCard("sha","h"));stats.fixtureNegatives++;
assert.ok(stats.games===6&&stats.sourceComparisons>0&&stats.hiddenHolds>0&&stats.filteredHandHolds>0&&stats.modifierHolds>0&&Object.values(stats.perShape).every(s=>s.comparisons>0));
for(const [label,s] of Object.entries(stats.perShape))if(!["empty-enum-array","contradictory-intersection"].includes(label))assert.ok(s.positive>0&&s.negative>0,label);
console.log(JSON.stringify({sourceCommit:SOURCE,nativeCommit:NATIVE,nativeTree:TREE,sourceBlobs:paths,manifestSha256:sha,boundPhysicalTuples:bindings.size,scope:"actual exact source methods on minimal DOM-shaped fixtures and actual native complete games; public e/j only for declaration filters; no full source game bootstrap",...stats,productionEligible:false,mediaReads:0}));
