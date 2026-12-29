import {rankFree} from "../engine/atomic/sets.ts";
import {rankMultiple} from "../engine/intent.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";
import {catalogHero} from "../content/hero-catalog.ts";
import {catalog} from "../engine/generated.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {skillSets} from "../content/skill-sets.ts";
import {compileSets,setOperations} from "../engine/skill-dsl/sets.ts";
import {setPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {rankRelation,selectedOrder,searchNumber,setMenu,seatFits} from "../engine/skill-dsl/set-book.ts";
import {newMatch,submit} from "../engine/match.ts";
import {command,project} from "../engine/kernel.ts";
import {setMatches} from "../engine/atomic/set-check.ts";
import {simaMode,simaDecision} from "../tests/sima-pilot.ts";

test("ordered selections reject unbound seats, costs, history scopes and arbitrary operations",()=>{
  assert.deepEqual(compileSets(structuredClone(skillSets)),setPrograms);
  for(const a of setPrograms){
    assert(Object.isFrozen(a.body[0]));
    for(const name of setOperations(a))assert(atomicCapabilities.some(r=>r.operation===name),name);
  }
  for(const change of [
    a=>a[0].id=1,a=>a[0].id=a[1].id,a=>a[0].key=a[1].key,a=>a[0].versionKey="other",
    a=>a[0].callback=()=>{},a=>a[0].callback="host",a=>a[0].form="host",a=>a[0].body=[["invoke"]],
    a=>a[0].once=0,a=>a[0].seats=null,a=>a[0].seats[1]="dead",a=>a[0].seats[2]=0,
    a=>a[0].seats[3]="cards",a=>a[0].seats[4]="all",a=>a[0].body[0][2]=1.5,
    a=>a[0].body.push(["priceColor","red","loseHp",1]),a=>a[1].body.reverse(),
    a=>a[1].body[0][1]=["faceUp","faceUp"],a=>a[1].body[0][1]=["native"],
    a=>a[1].seats[1]="wounded",a=>a[1].body[1][3]="magic",a=>a[1].body[1][4]=0,
    a=>a[2].reply="evade",a=>a[2].track="play",a=>a[2].body=[],a=>a[2].body[0]=a[2].body[1],
    a=>a[2].body[1][2]=0,a=>a[2].cues[0]=a[2].cues[1],a=>a[2].cues.pop(),
    a=>a.push({...a[2],key:a[2].versionKey+"/sk-234",id:800500}),
    a=>a[3].price[2]="exact",a=>a[3].price[3]="all",a=>a[3].body[0][1]=0,
    a=>a[3].body[0][1]=14,a=>a[3].body.push(["each","draw",1]),a=>a[3].price=null,
    a=>a[4].body.reverse(),a=>a[4].body[1][1]="owned",a=>a[4].body[1][2]="self",
    a=>a[4].body[2][1]="deck",a=>a[4].actor="owner",a=>a[4].threshold=0,
    a=>a[5].cue[2]="black",a=>a[5].price[2]="all",a=>a[5].body[1][1]="any",
    a=>a[5].body[1][3]=-1,a=>a[5].seats[2]=2,a=>a[5].seats=null,
  ]){
    const data=structuredClone(skillSets);change(data);
    assert.throws(()=>compileSets(data),/Invalid skill DSL/,String(change));
  }
  for(const [i,change] of [[0,p=>p.seats[2]=1],[1,p=>p.body[1][3]="normal"],[2,p=>p.body.pop()],
    [3,p=>p.body[0][1]=7],[4,p=>p.threshold=3],[5,p=>p.body[1][1]="red"]]){
    const source=JSON.parse(catalogSource);
    const item=source.heroes.flatMap(h=>h.skills).find(s=>s.key===skillSets[i].key);
    const p=item.programs.find(x=>x.kind==="set").data;
    change(p);
    assert.doesNotThrow(()=>compileSets([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
});

test("loss-limited seats cannot precede the exact price or exceed its size",()=>{
  const a=setPrograms[5],menu=(cards,targets)=>setMenu(a,2,[7,4,9],[3,0,1],{cards,targets});
  assert.deepEqual(menu([4],[]),{pickingCards:true,ready:false,options:[7,9],count:3});
  for(const [cards,seats] of [[[4],[3]],[[4,4],[]],[[4,7,9],[]],[[4,8],[]],[[4,7],[3,3]],[[4,7],[3,0,1]]])
    assert.equal(menu(cards,seats),undefined);
  assert.deepEqual(menu([4,7],[]),{pickingCards:false,ready:false,options:[3,0,1],count:4});
  assert.deepEqual(menu([4,7],[3]),{pickingCards:false,ready:true,options:[0,1],count:4});
  assert.deepEqual(menu([4,7],[1,0]),{pickingCards:false,ready:true,options:[],count:2});
  assert.deepEqual(selectedOrder(5,3,[1,3,0,4]),[3,4,0,1]);
  assert(!seatFits("linked",false,0,true,1,3));
  assert(!seatFits("equipped",true,0,true,1,3));
  assert(seatFits("wounded",true,0,false,1,3));
  assert.equal(searchNumber([1,12],13),13);
  assert.deepEqual(rankRelation(setPrograms[2],13,13),{unlimited:true,draw:true});
  for(const n of [undefined,0,-1,1.2,14])assert.deepEqual(rankRelation(setPrograms[2],n,13),{unlimited:false,draw:false});
});

test("a genuine exchange and loss-based recovery bind every intermediate receipt",()=>{
  const stages=new Set();
  let m=newMatch(simaMode,1),checked=0;
  while(m.state.prompt&&m.state.revision<400){
    const g=m.state,s=project(g),a=simaDecision(g),w=s.pilot.group;
    m=submit(m,a);
    if(!w)continue;
    const t=project(m.state),c=command(a);
    stages.add(w.stage);
    assert(setMatches(s,t,c));
    for(let choice=0;choice<s.count;choice++)if(choice!==c.choice){
      assert(!setMatches(s,t,{...c,choice}),[c.stamp,c.choice,choice,w.stage].join("/"));
      checked++;
    }
    for(const change of [{owner:9},{id:-1},{cards:[99,99]},{targets:[1,1]}]){
      const wrong={...s,pilot:{...s.pilot,group:{...w,...change}}};
      assert(!setMatches(wrong,t,c));
    }
  }
  assert(m.state.result);
  assert(checked>=50);
  assert.deepEqual([...stages].sort(),["offer","return","select"]);
});

test("行图 remains active under non-locked suppression while 爵制 is unavailable",()=>{
  const version="msgs-4367-classic",general=catalogHero(version).general;
  for(const mode of [{pressure:true},{mountedSilence:true}]){
    const p={seat:0,hp:general.hp,general,life:"alive",...mode},q={general:version};
    assert.deepEqual(publicSkills(p),[version+"/sk-4369"]);
    const g={scenario:{identity:{},cards:catalog.map(c=>({rank:c[3]}))},result:null,atlasRank:3};
    const s={people:[q],atlasRank:3,pilot:{silenced:[0]}};
    for(const [id,row] of catalog.entries()){
      const yes=row[3]%3===0;
      assert.equal(rankFree(g,p,id),yes);
      assert.equal(rankMultiple(s,q,[id]),yes);
      assert(!rankFree(g,{...p,silenced:true},id));
    }
    assert(!rankFree(g,p,[1,2]));
    assert(!rankMultiple(s,q,[1,2]));
  }
});
