import assert from "node:assert/strict";
import {test} from "node:test";
import {skillStocks} from "../content/skill-stocks.ts";
import {compileStocks,stockOperations,enough,extraLimit,needsUse,keepStock,otherGroups,limitMark} from "../engine/skill-dsl/stocks.ts";
import {stockPrograms} from "../engine/skill-dsl/installed.ts";
import {searchTrace} from "../engine/atomic/stock-check.ts";
import {stockActions,payGather} from "../engine/atomic/stocks.ts";
import {catalogSource,admitCatalog} from "../engine/skill-dsl/catalog.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {catalog} from "../engine/generated.ts";
import {checkOpening,project} from "../engine/kernel.ts";
import {hand,table,deck} from "../engine/movement.ts";
import {randomIndex} from "../engine/zones.ts";
import {newMatch,submit,perspective,chooseBotAction} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";

const [exchange,gather]=stockPrograms;
test("closed pile programs preserve group order and are checked again on admission",()=>{
  const input=structuredClone(skillStocks),compiled=compileStocks(input);
  assert.deepEqual(compiled,stockPrograms);
  input[1].take[2].reverse();
  assert.equal(compiled[1].take[2][0],"basic");
  assert(Object.isFrozen(compiled[1].take[2]));
  for(const a of compiled){
    assert(Object.isFrozen(a)&&Object.isFrozen(a.pay)&&Object.isFrozen(a.take));
    for(const op of stockOperations(a))assert(atomicCapabilities.some(d=>d.operation===op),op);
    const payload=JSON.parse(catalogSource);
    const skill=payload.heroes.flatMap(h=>h.skills).find(row=>row.key===a.key);
    const b=skill.programs.find(d=>d.kind==="stock").data;
    if(b.stockRule==="exchange")b.bonus[2]=2;else b.take[2].reverse();
    assert.doesNotThrow(()=>compileStocks([b]));
    assert.throws(()=>admitCatalog(JSON.stringify(payload)),/altered version/);
  }
  for(const patch of [x=>x[0].pay.pop(),x=>x[0].take[1]="random",x=>x[0].take[2]="wild",
    x=>x[0].bonus[2]=0,x=>x[0].bonus[2]=1.1,x=>x[0].bonus[2]=10,x=>x[0].limit="phase",
    x=>x[1].pay[1]="equipment",x=>x[1].take[2][0]="trick",x=>x[1].take[2].pop(),
    x=>x[1].repeat[1]=3,x=>x[1].repeat[0]="lost",x=>x[1].repeat[2]=x[1].take[3],
    x=>x[1].id=2600000,x=>x[1].id=x[0].id,x=>x[1].key=x[0].key,x=>x[1].key="msgs-97-classic/sk-6",
    x=>x.push({...x[1],id:2500044,key:x[1].key+"9"}),x=>x[0].callback="run",x=>x[1].exec=()=>{}]){
    const bad=structuredClone(input);
    patch(bad);
    assert.throws(()=>compileStocks(bad));
  }
});

test("category, amount, payment and repeat conditions are independent",()=>{
  const [e,g]=compileStocks([
    {...exchange,take:["random","equal","trick","replace"],bonus:["distinctNames","turnLimit",2]},
    {...gather,take:["random","otherGroups",["equipment","trick","basic"],"pick"],repeat:["allUsed",1,"again"]}]);
  assert(enough(e,false,2,[1,2]));
  assert(!enough(e,false,2,[0,3,2]));
  assert(!enough(e,true,2,[1,2]));
  assert(!enough(e,false,0,[1,2]));
  assert.equal(extraLimit(e,["杀","火杀","杀"]),4);
  assert.deepEqual(otherGroups(g,2),[3,0]);
  assert.deepEqual(otherGroups(g,1),[3,0]);
  assert.deepEqual(otherGroups(g,0),[3,1]);
  assert.deepEqual(needsUse(g,false,[42,9]),[]);
  assert.deepEqual(needsUse(gather,true,[42,9]),[]);
  assert.deepEqual(keepStock(needsUse(gather,false,[42,9]),[1,42,2]),[9]);
  assert.equal(limitMark(e),"pileLimit/"+e.id);
});

test("the selected physical card and the complete lift/restore sequence agree with the game RNG",()=>{
  const ids=catalog.flatMap((row,i)=>row[1]===0?[i]:[]).slice(0,9);
  const pile=[...ids].reverse();
  for(const seed of [0,1,101,0xffffffff]){
    const ctx={rng:seed},i=randomIndex(ctx,ids.length),id=pile[i],rest=pile.slice(i+1);
    const trace=searchTrace(2,pile,seed,[3,0,1]);
    assert.equal(trace.rng,ctx.rng);
    assert.deepEqual(trace.pile,pile.filter(n=>n!==id));
    assert.deepEqual(trace.got,[id]);
    const move=(id,src,dst)=>({id,src,dst,bottom:false});
    assert.deepEqual(trace.moves,[...rest.toReversed().map(n=>move(n,deck,table)),move(id,deck,table),
      ...rest.map(n=>move(n,table,deck)),move(id,table,hand(2))]);
    assert.deepEqual(searchTrace(2,pile,seed,[3,1]),{pile,got:[],rng:seed,moves:[]});
  }
});

test("forged opening, price, event, stale prompt and program cannot select hidden pile material",()=>{
  let m=newMatch(pilotIdentity(5,gather.versionKey),1);
  const init=project(m.state);
  init.pilot.stockWindow.spent=[exchange.id];
  assert.throws(()=>checkOpening(init),/initial pile/);
  while(m.state.prompt&&m.state.revision<100){
    const s=m.state,v=perspective(s,s.prompt.actor),q=s.prompt;
    const i=v.candidates.findIndex(h=>h.versionKey===gather.versionKey);
    if(project(s).pilot.stockWindow.program){
      const other=perspective(s,(q.actor+1)%5);
      assert(!Object.hasOwn(other.turn,"stockReceipt"));
      assert(!Object.hasOwn(other.turn,"rng"));
      assert.deepEqual(other.actions,[]);
      assert(!payGather(s,q.actor,s.sequence-1,q.options[0].card));
      for(const change of [{actor:100},{seq:s.sequence-1},{program:exchange.id},{card:1000}]){
        const bad=structuredClone(s);
        Object.assign(bad.prompt.options[0].steps[0],change);
        assert.throws(()=>project(bad));
      }
      m=submit(m,v.actions[0]);
      const t=m.state;
      assert(t.stockReceipt&&t.stockReceipt.got.length);
      assert(!stockActions(t,t.players[q.actor]).includes(gather.key));
      const bad=structuredClone(t);
      bad.stockReceipt.seq--;
      assert.throws(()=>project(bad),/receipt/);
      return;
    }
    m=submit(m,s.draft&&i>=0?v.actions[i]:v.actions.find(a=>a.type==="activate"&&a.name===gather.key)??chooseBotAction(v));
  }
  assert.fail("No pile payment prompt");
});
