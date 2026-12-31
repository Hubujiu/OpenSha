import assert from "node:assert/strict";
import test from "node:test";
import {laboratory} from "../standard/lab.ts";
import {createGame,act} from "../engine/game.ts";
import {legalActions} from "../engine/rules.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {expectedResult,requireResult} from "../engine/atomic/projection.ts";
import {runFrame} from "../engine/triggers.ts";
import {checkState} from "../engine/invariants.ts";
import {deck,processCard} from "../engine/movement.ts";
import {takeTop} from "../engine/zones.ts";

const table=laboratory(["张飞","赵云"]);
const key={owner:0,id:9},who="owner";
const event={point:"判定牌生效后",actor:1,target:0,amount:1,name:"",family:"",card:null};
const expected=(v,op,e=event)=>expectedResult(v,e,key,op);
const error=/Primitive public state differs from its transfer contract/;

test("public projection grants only the actual stock, one current card and unspent marks",()=>{
  const before=snapshot(createGame(table,7)),v={...before,stock:1,processing:[8,0,16]};
  const draw=expected(v,{draw:{who,n:4}});
  assert.equal(draw.stock,0);
  assert.equal(draw.people[0].hand,v.people[0].hand+1);
  assert.deepEqual(draw.people[1],v.people[1]);
  assert.deepEqual(expected(draw,{draw:{who,n:1}}),draw);
  const claim={takeJudgement:{who}},e={...event,card:0};
  const t=expected(v,claim,e);
  assert.deepEqual(t.processing,[8,16]);
  assert.equal(t.people[0].hand,v.people[0].hand+1);
  assert.equal(expected(t,claim,e),t);
  assert.equal(expected(v,claim,{...e,point:"出牌阶段"}),v);
  assert.equal(expected(v,claim),v);
  const marked=expected(v,{mark:{n:key.id}});
  assert.deepEqual(marked.marks,[key,...v.marks]);
  assert.equal(expected(marked,{mark:{n:key.id}}),marked);
  const extra={...v,extra:true};
  assert.equal(expected(extra,{extraTurn:{who}}),extra);
  assert.deepEqual(v.processing,[8,0,16]);
  assert.deepEqual(before,snapshot(createGame(table,7)));
});

test("ordinary debits and capped recovery have exact frames, lethal windows defer",()=>{
  const v=snapshot(createGame(table,7)),p=v.people[0];
  assert.equal(expected(v,{signal:{name:"notice"}}),null);
  assert.equal(expected(v,{damage:{who,n:1,element:"fire"}}),null);
  assert.equal(expected(v,{loseHp:{who,n:p.hp}}),null);
  assert.equal(expected(v,{loseMaxHp:{who,n:p.cap}}),null);
  const hit=expected(v,{loseHp:{who,n:p.hp-1}});
  assert.equal(hit.people[0].hp,1);
  assert.deepEqual(expected(hit,{heal:{who,n:99}}),v);
  const capped=expected(v,{loseMaxHp:{who,n:1}});
  assert.equal(capped.people[0].hp,p.cap-1);
  assert.equal(capped.people[0].cap,p.cap-1);
  for(const who of ["target",{seat:{index:99}}])
    assert.equal(expected(v,{draw:{who,n:1}},{...event,target:null}),v);
  const dying=structuredClone(v);dying.people[0].hp=0;
  assert.equal(expected(dying,{damage:{who,n:1,element:"normal"}}),dying);
  dying.people[0].alive=false;
  assert.equal(expected(dying,{heal:{who,n:1}}),dying);
  for(const mutate of [t=>t.people[1].hand++,t=>t.people[0].hp++,t=>t.extras.push(0),
    t=>t.marks.push(key),t=>t.processing.push(0),t=>t.stock--,t=>t.turn++,
    t=>t.people[0].equipment.push("伪造"),t=>t.people.pop()]){
    const bad=structuredClone(capped);
    mutate(bad);assert.throws(()=>requireResult(capped,bad),error);
  }
});

// Isolate the precise gap between a compiled act and the next host step.
// The pause is injected by the test, then resumed through the real fork.
function suspended(effect,prepare=()=>{}){
  const g=createGame(table,7),e={...event};
  prepare(g,e);
  g.stack.push({kind:"resume"});
  const predicted=expected(snapshot(g),effect,e);
  runFrame(g,{op:"eval",event:e,key,body:{act:{effect}}});
  const frame=g.stack.at(-2).frame;
  assert.equal(frame.op,"output");
  assert.deepEqual(frame.expected,predicted);
  g.prompt={kind:"pick",title:"核对",actor:0,options:[{label:"继续",steps:[]}]};
  return {g,a:legalActions(g)[0],predicted};
}

test("the game checks each immediate commit before callbacks and preserves suspended forks",()=>{
  const reserve=(g,e)=>{
    e.card=takeTop(g);
    processCard(g,e.card,deck);
  };
  for(const [body,alter,prepare] of [
    [{draw:{who,n:2}},a=>a.count--],
    [{heal:{who,n:1}},a=>a.actor=1,g=>g.players[0].hp--],
    [{loseHp:{who,n:1}},a=>a.target=1],
    [{loseMaxHp:{who,n:1}},a=>a.amount++],
    [{extraTurn:{who}},a=>a.target=1],
    [{takeJudgement:{who}},a=>a.actor=1,reserve],
  ]){
    const {g,a,predicted}=suspended(body,prepare),original=structuredClone(g);
    const t=act(g,a);
    checkState(t);
    assert.deepEqual(t.journal[0].output.view,predicted);
    assert.deepEqual(g,original);
    assert.deepEqual(act(g,a),t);
    const bad=structuredClone(g);
    alter(bad.stack.at(-1));
    const frozen=structuredClone(bad);
    assert.throws(()=>act(bad,a),error);
    assert.deepEqual(bad,frozen);
    bad.stack.pop();
    assert.throws(()=>act(bad,a),/Missing primitive settlement/);
  }
});
