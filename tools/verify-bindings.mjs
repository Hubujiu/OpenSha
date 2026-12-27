// Exercise every declared *name*, including passive entries with no
// timing hook. No external program, ability body, or asset is run here.
import assert from "node:assert/strict";
import {appendFileSync,mkdirSync,unlinkSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {inventory} from "./skill-audit.mjs";
import {checkSubscriptions} from "./probe-hooks.mjs";
import {agenda,snapshot} from "../engine/ruleset/core.ts";
import {actOn,definePack,readPack} from "../engine/ruleset/pack.ts";

const sample=[
  {pack:"example",owner:"a",skills:["共鸣","a_b","other"]},
  {pack:"example",owner:"b",skills:["共鸣"]},
  {pack:"example",owner:"c",skills:[]},
];
function actor(name,skills,extra={}) {
  return {life:"alive",general:{name,skills},hp:2,maxHp:3,hand:[],equipment:{},linked:false,faceDown:false,...extra};
}
function *exercise({owner,skills}){
  const names=skills.length?skills:["absent"];
  const book=readPack(definePack(names.map((name,i)=>({
    id:i+1,title:name,point:"登场",bindTo:{skill:{name}},
    requireAll:[{hasSkill:{who:"target",name}}],body:actOn("announce"),
  })))).rules;
  const ids=skills.map((_,i)=>i+1);
  const event={actor:0,target:0,point:"登场",name:"",family:"",amount:1,card:null};
  const players=[
    actor(owner,skills),actor("recipient",[]),actor("repeated",skills.concat(skills)),
    actor("hidden",skills,{concealed:true}),actor("deceased",skills,{life:"dead",hp:0}),
    actor("suppressed",skills,{silenced:true}),actor(owner,[]),actor("partial",skills.slice(0,1)),
  ];
  const table={players,turn:{seat:1,number:3,extra:false},result:null,ruleMarks:[],
    drawPile:[],discardPile:[],resolving:[],extraTurns:[]};
  for(const transfer of [false,true]){
    if(transfer) {
      players[0]=actor(owner,[]);
      players[1]=actor("recipient",skills);
      players[3].concealed=false;
      players[5].silenced=false;
      players[7]=actor("replacement",[]);
    }
    const initial=snapshot(table);
    const full=transfer?1:0,ordered=transfer?[1,2,3,5]:[2,7,0],cases=[];
    const add=(target,eligible,stopped=false,blocked=[])=>{
      const e={...event,target};
      const expected=stopped?[]:ordered.flatMap(owner=>
        eligible.filter(id=>owner!==7||id===1).map(id=>({owner,id})))
        .filter(k=>!blocked.some(b=>k.owner===b.owner && k.id===b.id));
      const v={...initial,stopped};
      assert.deepEqual(agenda(book,v,e,blocked),expected,owner);
      assert.deepEqual(agenda(book,v,e,blocked,true),[],owner);
      cases.push({event:e,stopped,used:[],blocked,value:null,expected});
    };
    add(full,ids);
    add(full,ids,true);
    add(full,ids,false,[{owner:2,id:1}]);
    add(1-full,[]);
    add(3,transfer?ids:[]);
    add(4,[]);
    add(5,transfer?ids:[]);
    add(6,[]);
    add(7,transfer?[]:ids.slice(0,1));
    add(null,[]);
    yield {book,initial,cases};
  }
}

export function verifyBindings(work,runner,rows=sample) {
  const path=join(work,"ownership.ndjson"),neg=join(work,"ownership-bad.ndjson");
  let first,buffer="",count=0;
  const detail=["pack\tentry\tskills\tbindings\tcases"];
  writeFileSync(path,"");
  for(const row of rows) {
    let cases=0;
    for(const batch of exercise(row)){
      cases+=batch.cases.length;
      buffer+=JSON.stringify(batch)+"\n";
      if(buffer.length>256000){appendFileSync(path,buffer);buffer=""}
      if(row.skills.length)first??=batch;
    }
    count+=cases;
    detail.push([row.pack,row.owner,row.skills.join(","),row.skills.length,cases].join("\t"));
  }
  appendFileSync(path,buffer);
  checkSubscriptions(runner,path,true);
  const mutations=[
    b=>b.initial.people[0].skills=[],
    b=>b.initial.people[0].silenced=true,
    b=>b.initial.people[0].alive=false,
    b=>b.initial.people[1].skills=b.initial.people[0].skills,
    b=>b.cases[0].event.target=6,
    b=>b.cases[0].expected.push({owner:4,id:1}),
    b=>b.cases[0].expected.push(b.cases[0].expected[0]),
  ];
  for(const change of mutations) {
    const b=structuredClone(first);
    change(b);
    writeFileSync(neg,JSON.stringify(b)+"\n");
    checkSubscriptions(runner,neg,false);
  }
  unlinkSync(path);unlinkSync(neg);
  console.log("Checked "+count+" skill binding cases. Rejected "+mutations.length+" altered records.");
  return {detail,cases:count,rejected:mutations.length};
}
if(import.meta.main){
  const root=resolve(process.argv[2]??".nsh/reference"),work=resolve(process.argv[3]??".nsh/ci/skill-audit");
  mkdirSync(work,{recursive:true});
  const {assigned,report}=inventory(root);
  const runner=resolve("formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
  const {detail,cases,rejected}=verifyBindings(work,runner,assigned);
  const {entries,keys,bindings}=report.totals;
  const results={reference:report.reference,entries,keys,bindings,cases,rejected};
  writeFileSync(join(work,"ownership.tsv"),"\uFEFF"+detail.join("\n")+"\n");
  writeFileSync(join(work,"ownership.json"),JSON.stringify(results,null,2)+"\n");
  console.log(results);
}
