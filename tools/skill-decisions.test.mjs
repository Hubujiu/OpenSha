import assert from "node:assert/strict";
import {test} from "node:test";
import {skillDecisions} from "../content/skill-decisions.ts";
import {retainedSkills} from "../content/skill-kinds.ts";
import {heroCatalog} from "../content/hero-catalog.ts";
import {compileDecisions,decisionOperations} from "../engine/skill-dsl/decisions.ts";
import {decisionPrograms} from "../engine/skill-dsl/installed.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {matrixFor,matrixAction,faceFor,faceAt,announced,decideCell,branch,paymentCount,
  sources,deferDraw,consumeDraw} from "../engine/skill-dsl/decision-book.ts";
import {convertFace,matrixReady,settleCell,skipClaim,sourceChoices} from "../engine/atomic/decisions.ts";
import {decisionMatches} from "../engine/atomic/decision-check.ts";
import {has,publicSkills} from "../engine/abilities/loadout.ts";
import {authorize,project,command,certify} from "../engine/kernel.ts";
import {visible} from "../engine/intent.ts";
import {submit,trySubmit,restore,encode,perspective,legalActions} from "../engine/index.ts";
import {zhangNi,rongAt,rongDecision,rongMode} from "../tests/rong-pilot.ts";

const a=matrixFor(zhangNi),f=faceFor(zhangNi);
test("sealed matrices and filters require a closed rectangular program, typed costs and unique branches",()=>{
  assert.deepEqual(compileDecisions(structuredClone(skillDecisions)),decisionPrograms);
  assert.equal(matrixAction(a.key),a);
  for(const p of decisionPrograms){
    assert(Object.isFrozen(p)&&Object.isFrozen(p.cells?.[1][0]??p.replace));
    for(const op of decisionOperations(p))assert(atomicCapabilities.some(r=>r.operation===op),op);
    const source=JSON.parse(catalogSource);
    const sk=source.heroes.flatMap(h=>h.skills).find(s=>s.key===p.key);
    const data=sk.programs.find(p=>p.kind==="decision").data;
    if(data.cells)data.cells.reverse();
    else data.when[1]++;
    assert.doesNotThrow(()=>compileDecisions([data]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  for(const mutate of [
    p=>p.pop()&&p.push(p[0]),([m])=>m.id--,([m])=>m.versionKey+="-other",([m])=>m.key="do",
    ([m])=>m.title="",([m])=>m.at="end",([m])=>m.limit="match",([m])=>m.select[0]="open",
    ([m])=>m.target[0]="owner",([m])=>m.answers.reverse().fill("same"),([m])=>m.orders.pop(),
    ([m])=>m.cells[0].pop(),([m])=>m.cells[1][0][3]=0,([m])=>m.cells[0][0][2]="other",
    ([m])=>m.cells[0][0][5]=1.3,([m])=>m.cells[1][0][6]="strike",([m])=>m.cells[0][1][1]="all",
    ([m])=>m.cells[0][1][3]=0,([m])=>m.cells[1][1][3]="skip",([m])=>m.cells[1][1][2]=11,
    ([m])=>m.cells[1][1].push("native"),([m])=>m.run=()=>1,([m])=>m.handler="native",
    ([,b])=>b.when[1]=0,([,b])=>b.replace[1]="未知",([,b])=>b.replace[0]="杀",
    ([,b])=>b.announce=["singlePrinted"],([,b])=>b.announce.push("桃"),([,b])=>b.announce.push("杀"),
    ([,b])=>b.cue=" invoke ",([,b])=>b.at="play",([,b])=>b.decision="invoke"
  ]){
    const fresh=structuredClone(skillDecisions);mutate(fresh);
    assert.throws(()=>compileDecisions(fresh),/Invalid skill DSL/,String(mutate));
  }
  const other=structuredClone(a);
  other.cells.reverse();other.orders.push("第三项");
  other.cells.push([["give","other",4,"orSkipNextDraw","due","late"],["damage","other","anonymous",2,"draw",3,"hit"]]);
  const [b]=compileDecisions([other]);
  assert.equal(decideCell(b,0,0)[1],"owner");
  assert.equal(branch(decideCell(b,2,0),3),"late");
  assert.equal(paymentCount(decideCell(b,2,0),4),4);
  for(const i of [-1,3,0.5,NaN,Infinity])assert.equal(decideCell(b,i,0),undefined);
});
test("sealed answers reveal neither order nor target hand. Replays retain the choice and source",()=>{
  const m=rongAt(1,7),g=m.state;
  const cancel=submit(m,legalActions(g).at(-1));
  assert.deepEqual(g.events,cancel.state.events);
  assert.equal(matrixReady(cancel.state,cancel.state.players[0]),a);
  const orders=[0,1].map(i=>submit(m,rongDecision(g,i)));
  for(const viewer of [1,2,3,4])assert.deepEqual(perspective(orders[0].state,viewer),perspective(orders[1].state,viewer));
  for(const [i,order] of orders.entries()){
    const reply=rongDecision(order.state);
    assert(!trySubmit(order,{...reply,actor:0}).accepted);
    const before=project(order.state),act=command(reply);
    const after=submit(restore(rongMode,encode(order)),reply).state,next=project(after);
    assert.equal(matrixReady(after,after.players[0]),undefined);
    assert.deepEqual(next.pilot.issued,i?[0,0,1,0,1]:[1,1,1,0,1]);
    certify(before,next,act);
    for(const idx of next.pilot.issued.keys()){
      const changed=structuredClone(next);changed.pilot.issued[idx]++;
      assert(!decisionMatches(before,changed,act));
    }
    assert(!decisionMatches(before,next,{...act,choice:1}));
  }
  const take=rongAt(1,9,2),s=take.state;
  assert.deepEqual(sourceChoices(s.players[1]),[0]);
  assert.deepEqual(sources(24,[0,3],[8]),[0,1,4,9]);
  const choice=rongDecision(s,2);
  const done=submit(take,choice);
  assert.deepEqual(restore(rongMode,encode(done)).state,done.state);
  assert.deepEqual(perspective(done.state,1).prompt.options,[]);
  const prefix=legalActions(done.state);
  for(const action of prefix){
    const once=submit(done,action),picked=project(once.state).pilot.decision;
    assert.equal(picked.cards.length,1);
    assert(!picked.choices.includes(picked.cards[0]));
    for(const second of legalActions(once.state)){
      const finish=submit(once,second),pair=[picked.cards[0],picked.choices[second.index]];
      assert(pair.every(id=>finish.state.players[1].hand.includes(id)));
      assert(!project(finish.state).pilot.decision);
    }
  }
});
test("settlement is single-use. Duplicate draw debts expire only at that seat's draw window",()=>{
  const g=structuredClone(rongAt(1,7).state);
  const w={versionKey:zhangNi,actor:0,turn:g.turn.number,openingRevision:g.revision};
  for(const [target,row,column,code] of [[0,0,1,0],[1,-1,1],[1,1,2],[1,1,1,0],[1,0,1,65535],[1,0,null]]){
    const before=structuredClone(g);
    assert.equal(settleCell(g,w,[],g.revision,target,row,column,code),undefined);
    assert.deepEqual(g,before);assert(!w.spent);
  }
  assert(!settleCell(g,w,[],g.revision+1,1,0,0));
  const claims=[2,3];
  assert.equal(settleCell(g,w,claims,g.revision,1,1,1).branch,"tribute");
  assert(!settleCell(g,w,claims,g.revision,1,1,1));
  deferDraw(claims,2);deferDraw(claims,0);deferDraw(claims,0);
  assert.deepEqual(claims,[2,3,0]);
  assert(!consumeDraw(claims,4));assert(consumeDraw(claims,3));
  const state={drawClaims:claims};
  assert(skipClaim(state,0));assert(!skipClaim(state,0));
  assert.deepEqual(state.drawClaims,[2]);assert.deepEqual(state.consumedDraws,[0]);
  assert.deepEqual(claims,[2,0]);
});
test("every retained skill survives non-locked suppression and still respects concealment and full muting",()=>{
  const expected=new Set(retainedSkills.map(([key])=>key));
  for(const {general} of heroCatalog){
    const shown=general.skills.filter(k=>expected.has(k));
    const p={general,hp:general.hp,mountedSilence:true};
    assert.deepEqual(visible({pilot:{silenced:[0]}},{general:general.versionKey??general.name},0),shown);
    for(const mode of [{pressure:true},{mountedSilence:true}]){
      const owner={general,hp:general.hp,...mode};
      assert.deepEqual(publicSkills(owner),shown,general.name);
      for(const key of general.skills)assert.equal(has(owner,key),expected.has(key),key);
    }
    for(const key of shown)for(const hidden of [{concealed:true},{silenced:true},{withheld:key}]){
      assert(!has({...p,...hidden},key));assert(!publicSkills({...p,...hidden}).includes(key));
    }
  }
});
test("a compulsory face change needs one physical dodge at exactly one HP",()=>{
  for(const [seed,step,order] of [[2,99,1],[40,137,0]]){
    const g=structuredClone(rongAt(seed,step,order).state),act=rongDecision(g,order),p=g.players[act.actor];
    p.mountedSilence=true;
    assert.equal(convertFace(p,"闪"),"杀");
    assert.equal(convertFace({...p,withheld:f.key},"闪"),"闪");
    assert(!has(p,a.key));assert(has(p,f.key));
    authorize(project(g),command(act));
    assert.throws(()=>authorize(project(g),command({...act,as:undefined})));
    for(const hp of [0,1,2,4])for(const raw of ["闪","雷杀","桃"]){
      assert.equal(faceAt(f,hp,raw),hp===1&&raw==="闪"?"杀":raw);
      for(const used of ["杀","火杀","雷杀","决斗"])for(const virtual of [false,true])
        assert.equal(announced(f,hp,raw,used,virtual),!virtual&&hp===1&&raw==="闪"&&["杀","火杀"].includes(used));
    }
  }
});

test("the awakening survives mounted suppression while the acquired action stays hidden",()=>{
  const {versionKey,general}=heroCatalog.find(r=>r.versionKey==="msgs-263-classic");
  const awake=versionKey+"/sk-265",action=versionKey+"/sk-273";
  for(const silence of [false,true]){
    const owner={general,hp:3,spent:[awake],mountedSilence:silence};
    const expected=silence?[awake]:[...general.skills,action];
    assert.deepEqual(visible({pilot:{silenced:silence?[0]:[]}},{general:versionKey,awakened:true},0),expected);
    assert.deepEqual(publicSkills(owner),expected);
    assert(has(owner,awake));assert.equal(has(owner,action),!silence);
    assert(!has({...owner,spent:[]},action));
  }
});
