import {paidForm,conversionFor,tagged} from "../engine/skill-dsl/progress-book.ts";
// Focused conversion checks. No claim of a drafted match or independent review.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createGame} from "../engine/game.ts";
import {laboratory} from "../standard/lab.ts";
import {trialGeneral} from "../tests/h108-reference.ts";
import {bindC,saveC,yizanChoices,yizan,awaken} from "../tests/h108c-reference.ts";
import {emit} from "../engine/zones.ts";
import {command} from "../engine/kernel.ts";
import {beginUse} from "../engine/conversions.ts";
const version="msgs-2468-classic",samples=[];
function setup(hand){
  const g=createGame(laboratory(["张飞","赵云","吕布","马超"]),41);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  for(const p of g.players)p.hand=[];
  g.players[0].hand=hand.map(name=>{
    const i=g.drawPile.findIndex(id=>g.scenario.cards[id].name===name);
    assert.ok(i>=0);
    return g.drawPile.splice(i,1)[0];
  });
  g.players[0].general=trialGeneral(version);
  assert.ok(bindC(g,0,version,"payment-probe"));
  return g;
}
function pay(g,ids,face){
  const owner=0,owned=g.players[0].hand.slice(),awake=g.h108c.awake;
  const a=yizanChoices(g,owner,ids).find(x=>x.as===face);
  assert.ok(a,face);
  const action=command(a),issued=beginUse([],action),raw=saveC(g);
  const program=conversionFor(version);
  assert.equal(tagged(action.choice),program);
  assert(paidForm(program,awake,owned,action.costs,id=>g.scenario.cards[id].family==="基本"));
  assert.equal(yizan(g,owner,raw,{...a,via:undefined}),false);
  assert.equal(saveC(g),raw);
  assert.ok(yizan(g,owner,raw,a));
  assert.ok(ids.every(i=>!g.players[owner].hand.includes(i)));
  samples.push({owner,awake,owned,action,issued});
}
for(const face of ["酒","桃","杀","火杀","雷杀","闪"]){
  const g=setup(["闪","决斗"]);
  if(face==="桃")g.players[0].hp--;
  if(face==="闪"){
    const card=g.drawPile.splice(g.drawPile.findIndex(i=>g.scenario.cards[i].name==="杀"),1)[0];
    g.resolving.push(card);
    const hit={source:1,card,damage:1,nature:"normal"};
    g.prompt={kind:"evade",actor:0,...hit,attack:{kind:"attack",...hit,target:0,needed:1}};
  }
  pay(g,g.players[0].hand.slice(),face);
}
const g=setup(["杀","闪","杀","闪","杀","闪","桃"]);
for(let i=0;i<3;i++){
  g.turn.phase="play";g.prompt={kind:"duel",actor:0,source:1};
  pay(g,g.players[0].hand.slice(0,2),"杀");
  g.prompt=null;g.turn.phase="prepare";emit(g,{type:"phase",actor:0,phase:"prepare"});
  assert.equal(awaken(g,0),i===2);
}
g.turn.phase="play";g.prompt={kind:"duel",actor:0,source:1};
pay(g,g.players[0].hand.slice(),"杀");
mkdirSync(".nsh/verify",{recursive:true});
function check(label,edit){
  const rows=structuredClone(samples),path=".nsh/verify/h108-"+label+".json";
  if(edit)edit(rows[0]);
  writeFileSync(path,JSON.stringify(rows));
  const r=spawnSync(process.platform==="win32"?"lake.exe":"lake",["env","lean","--run","H108Payment.lean","../"+path],{cwd:"formal",encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,edit?1:0,r.stdout+r.stderr);
  if(edit)assert.match(r.stderr+r.stdout,/invalid tagged payment/);
  console.log(label,r.stdout.trim());
}
check("valid");
check("spear",s=>s.action.choice=0);
check("duplicate",s=>s.action.costs[1]=s.action.costs[0]);
check("extra-wine",s=>s.issued[1].kind=4);
check("awake",s=>s.awake=true);
check("wrong-owner",s=>s.owner=1);
