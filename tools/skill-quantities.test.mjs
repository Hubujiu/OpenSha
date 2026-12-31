import test from "node:test";
import assert from "node:assert/strict";
import {skillActions} from "../content/skill-actions.ts";
import {skillOffers} from "../content/skill-offers.ts";
import {skillSets} from "../content/skill-sets.ts";
import {skillEvents} from "../content/skill-events.ts";
import {compileActions} from "../engine/skill-dsl/actions.ts";
import {compileOffers} from "../engine/skill-dsl/offers.ts";
import {compileSets} from "../engine/skill-dsl/sets.ts";
import {compileEvents} from "../engine/skill-dsl/events.ts";
import {eventDraw} from "../engine/skill-dsl/quantities.ts";
import {priceSize,setMenu} from "../engine/skill-dsl/set-book.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";

const find=(rows,id)=>rows.find(row=>row.id===id);
const clone=(rows,id)=>structuredClone(find(rows,id));
const paid={count:"paidCards"};
const normal={base:"normal",offset:0};
const amount={base:"amount",offset:0};
const draw=(n,who="owner")=>["draw",who,n];
const one=(compile,row)=>compile([row])[0];
const reject=(compile,row,pattern=/Invalid skill DSL/)=>assert.throws(()=>one(compile,row),pattern);

test("quantity sources preserve the previous instruction bytes and event block addresses",()=>{
  for(const [source,compile,legacy] of [
    [skillActions,compileActions,rows=>find(rows,200002).body[0][2]="selected"],
    [skillOffers,compileOffers,rows=>find(rows,900003).cases[0][2][2]="priceCount"],
    [skillSets,compileSets,rows=>{
      const row=find(rows,800006);row.price[1]="loss";row.seats[3]="cards";
    }],
    [skillEvents,compileEvents,rows=>{
      find(rows,300004).body[0][5][2]=["draw","owner","normal",-1];
      find(rows,300015).body[0][5][2][2]="maxHp";
    }],
  ]){
    const previous=structuredClone(source),raw=structuredClone(source);
    legacy(previous);
    assert.notDeepEqual(raw,previous);
    const result=compile(raw);
    assert.equal(JSON.stringify(result),JSON.stringify(compile(previous)));
    assert.deepEqual(raw,source);
    assert.ok(Object.isFrozen(result[0]));
  }
});

test("an exact price folds arithmetically, and a variable price stays bound until payment",()=>{
  const row=clone(skillActions,200002);
  row.body=[draw({add:[paid,{max:[1,{subtract:[6,4]}]}]})];
  for(let cards=1;cards<=31;cards++){
    row.cards.min=cards;row.cards.max=cards;
    if(cards<=30)assert.deepEqual(one(compileActions,row).body,[draw(cards+2)]);
    else reject(compileActions,row,/integer/);
  }
  row.cards.max="all";
  reject(compileActions,row,/unrepresentable quantity/);
  row.body=[draw({subtract:[paid,{min:[1,0]}]})];
  assert.deepEqual(one(compileActions,row).body,[draw("selected")]);
  row.body=[["damage","owner","owner",paid,"normal"]];
  reject(compileActions,row,/unrepresentable quantity/);
  const free=clone(skillActions,200001);
  free.body=[draw({add:[1,{subtract:[paid,paid]}]})];
  reject(compileActions,free,/unbound payment/);
  const shown=clone(skillOffers,900004);
  shown.cases[0][1]=draw(paid,"source");
  reject(compileOffers,shown,/unbound payment/);
});

test("loss is measured at selection, and the target ceiling tracks the actual selected cards",()=>{
  const row=clone(skillSets,800006);
  row.seats[2]={min:[2,1]};
  const a=one(compileSets,row);
  for(let loss=0;loss<=4;loss++){
    assert.equal(priceSize(a,loss),loss);
    const menu=cards=>setMenu(a,loss,[1,2,3],[1,2,3],{cards,targets:[]});
    if(loss===0||loss===4)assert.equal(menu([]),undefined);
    else {
      assert.equal(menu([]).pickingCards,true);
      assert.equal(menu([1,2,3].slice(0,loss)).pickingCards,false);
    }
  }
  for(const bad of [paid,{lostHp:"target"},{add:[{lostHp:"owner"},1]},2]){
    const p=structuredClone(row);p.price[1]=bad;
    reject(compileSets,p);
  }
  const noPrice=clone(skillSets,800001);noPrice.seats[3]=paid;
  reject(compileSets,noPrice,/unbound payment/);
});

test("a paid branch may combine its exact cost with a live event amount only in scope",()=>{
  const row=clone(skillEvents,300005);
  const charge=["pay","owner","batch"];
  const reward=draw({add:[paid,{subtract:[amount,1]}]});
  row.body=[["choose","owner","",["price","hand",2,1],"放弃",[charge,reward],[]]];
  assert.deepEqual(one(compileEvents,row).blocks[1],[charge,["draw","owner","amount",1]]);
  for(const mutate of [
    a=>a[5].reverse(),a=>a[6].push(reward),
    a=>a[5].push(draw(normal)),a=>a[5].push(draw({count:"costs"})),
    a=>a[5].push(["choose","owner","",["button","摸牌",1],"放弃",[reward],[]]),
  ]){
    const p=structuredClone(row);mutate(p.body[0]);reject(compileEvents,p,/unbound (payment|event)/);
  }
});

test("draw expressions lower to one live base with a bounded signed offset",()=>{
  const row=clone(skillEvents,300004);
  for(let n=-17;n<=17;n++){
    const expr=n<0?{subtract:[normal,-n]}:{add:[normal,n]};
    row.body[0][5][2]=draw(expr);
    if(Math.abs(n)>16)reject(compileEvents,row,/integer/);
    else assert.deepEqual(one(compileEvents,row).blocks[1][2],["draw","owner","normal",n]);
  }
  for(const bad of [amount,paid,{add:[normal,normal]},{subtract:[2,normal]},{min:[normal,1]},
    {base:"normal",offset:2,hidden:true},{base:"normal",offset:1.1},{base:"normal",offset:17},
    {add:[]},{add:[1,2,3]},{add:[-1,3]},{divide:[2,1]},{add:[1,2],min:[0,1]}]){
    row.body[0][5][2]=draw(bad);reject(compileEvents,row);
  }
  const deep=n=>n?{add:[0,deep(n-1)]}:normal;
  const wide=n=>n?{add:[wide(n-1),wide(n-1)]}:1;
  row.body[0][5][2]=draw(deep(6));one(compileEvents,row);
  row.body[0][5][2]=draw(wide(4));one(compileEvents,row);
  for(const bad of [deep(7),wide(5)]){
    row.body[0][5][2]=draw(bad);reject(compileEvents,row,/quantity budget/);
  }
  let called=false;
  row.body[0][5][2]=draw({get count(){called=true;return "paidCards";}});
  reject(compileEvents,row);assert.equal(called,false);
});

test("all pairs of draw offsets agree with arithmetic evaluated before the final zero floor",()=>{
  const evaluate=(expr,base,expected)=>{
    const [n,k]=eventDraw(expr,"replaceDraw");
    assert.equal(Math.max(0,(n==="normal"?base:n)+k),Math.max(0,expected));
  };
  for(let i=-16;i<=16;i++)for(let j=-16;j<=16;j++){
    const a={base:"normal",offset:i},b={base:"normal",offset:j};
    const base=(i+16)%5;
    evaluate({min:[a,b]},base,Math.min(base+i,base+j));
    evaluate({max:[a,b]},base,Math.max(base+i,base+j));
    if(i>=j)evaluate({subtract:[a,b]},base,(base+i)-(base+j));
    else assert.throws(()=>eventDraw({subtract:[a,b]},"replaceDraw"),/integer/);
  }
});

test("live hand checks carry the selected subject through a nested draw",()=>{
  const row=clone(skillEvents,300015);
  const stat={stat:"maxHp",who:"recipient"};
  const body=row.body[0][5];
  assert.deepEqual(one(compileEvents,row).blocks[1][2].slice(0,3),["ifHandBelow","recipient","maxHp"]);
  body[2]=["drawTo","recipient",stat,{max:[3,{subtract:[8,3]}]}];
  assert.deepEqual(one(compileEvents,row).blocks[1][2],["drawTo","recipient","maxHp",5]);
  for(const bad of [{...stat,who:"owner"},{...stat,stat:"hand"},{add:[stat,1]},paid]){
    body[2][2]=bad;reject(compileEvents,row);
  }
  body[2][2]=stat;row.body[0][3]=["button","确定",1];
  reject(compileEvents,row);
});

test("equivalent numeric syntax cannot silently replace an admitted source",()=>{
  const data=JSON.parse(catalogSource);
  const p=data.heroes.flatMap(h=>h.skills).flatMap(s=>s.programs).find(x=>x.data.id===200002).data;
  p.body[0][2]={add:[paid,0]};
  assert.deepEqual(one(compileActions,p).body,[draw("selected")]);
  assert.throws(()=>admitCatalog(JSON.stringify(data)),/altered version/);
});
