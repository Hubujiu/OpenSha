// Cross-check the host's actual decoder, agenda and query pipeline.
// Source event names and relative roles are interface facts. Each probe
// deliberately supplies an observable, synthetic operation. It does NOT
// test the source skill's filter, cost, effect, balance or AI decisions.
import assert from "node:assert/strict";
import {appendFileSync,writeFileSync,unlinkSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {agenda,canInvoke,modify,activeName} from "../engine/ruleset/core.ts";
import {definePack,readPack,actOn,sequence} from "../engine/ruleset/pack.ts";
import {source} from "./skill-interfaces.mjs";
import {ruleGates} from "../engine/generated.ts";
const gates=new Set(ruleGates);
const limits=point=>point==="@cardName"?[0,21]:point==="@nature"?[0,2]:
  point==="@maxCharge" || point?.startsWith("@ai")?[0,255]:gates.has(point)?[0,1]:point==="@suit"?[0,3]:point==="@rank"?[1,13]:
  point==="@selectTarget"?[1,3]:point==="@cardUsable"?[0,65535]:[1,65535];

const timing=new Map(Object.entries({
  phaseZhunbeiBegin:"prepare",phaseJudgeBegin:"judge",phaseDrawBegin:"draw",phaseUseBegin:"play",
  phaseDiscardBegin:"discard",phaseJieshuBegin:"end",useCard:"使用时",useCardAfter:"使用结算结束后",
  useCardToPlayer:"指定目标时",useCardToTarget:"成为目标时",useCardToPlayered:"指定目标后",
  useCardToTargeted:"成为目标后",damageBefore:"伤害前",damageEnd:"伤害后",damageSource:"伤害后",
  dying:"濒死",dieAfter:"死亡",judge:"判定牌生效前",judgeAfter:"判定牌生效后",
  enterGame:"登场",roundStart:"轮次开始时",phaseBegin:"回合开始时",phaseEnd:"回合结束时",
  phaseZhunbeiEnd:"准备阶段结束时",phaseJudgeEnd:"判定阶段结束时",phaseDrawEnd:"摸牌阶段结束时",
  phaseUseEnd:"出牌阶段结束时",phaseDiscardEnd:"弃牌阶段结束时",gainAfter:"获得牌后",loseAfter:"失去牌后",
  equipAfter:"装备后",addJudgeAfter:"置入判定区后",respond:"打出时",respondAfter:"打出后",
  recoverAfter:"回复体力后",turnOverAfter:"翻面后",linkAfter:"横置变化后",loseHpAfter:"体力流失后",
}));
const queries=new Map(Object.entries({
  globalFrom:["@distance","actor"],globalTo:["@distance","target"],
  attackFrom:["@attackDistance","actor"],attackTo:["@attackDistance","target"],
  maxCharge:["@maxCharge","actor"],canBeReplaced:["@canReplace","actor"],cardGiftable:["@canGift","actor"],
  wuxieEnabled:["@counterable","actor"],wuxieJudgeEnabled:["@counterableJudge","target"],
  cardUsableTarget:["@cardUsableTarget","actor"],
  attackRangeBase:["@reach","actor"],attackRange:["@reach","actor"],attackRangeFinal:["@reach","actor"],
  maxHandcardBase:["@handLimit","actor"],maxHandcard:["@handLimit","actor"],
  targetEnabled:["@target","target"],playerEnabled:["@target","actor"],
  inRange:["@inRange","actor"],inRangeOf:["@inRange","target"],targetInRange:["@targetInRange","actor"],
  cardUsable:["@cardUsable","actor"],selectTarget:["@selectTarget","actor"],
  cardEnabled:["@canUse","actor"],cardEnabled2:["@canPay","actor"],cardRespondable:["@canRespond","actor"],
  cardSavable:["@canSave","actor"],cardRecastable:["@canRecast","actor"],wuxieRespondable:["@canCounter","actor"],
  ignoredHandcard:["@ignoredHand","actor"],cardDiscardable:["@discardable","actor"],
  canBeGained:["@canGain","target"],canBeDiscarded:["@canDiscard","target"],
  suit:["@suit","actor"],cardnumber:["@rank","actor"],
  cardname:["@cardName","actor"],cardnature:["@nature","actor"],
  aiValue:["@aiValue","actor"],aiOrder:["@aiOrder","actor"],aiUseful:["@aiUseful","actor"],
}));
function surfaces(part){
  const results=[];
  // The host's actor is the injured seat in damage windows. The other
  // participant is the source there, and the target during card use.
  const events=new Map();
  for(const {who,event} of part.trigger??[]){
    assert.ok(["player","target","source","global"].includes(who));
    const group=events.get(event)??new Set();
    group.add(who);
    events.set(event,group);
  }
  for(const [event,who] of events){
    const role=who.has("global")?"all":who.has("player")?who.size>1?"either":"actor":"target";
    const native=timing.get(event);
    const kind=native?"timing":"injected";
    results.push({kind,label:[...who].join("+")+"."+event,point:native??"signal/ref."+event,role});
  }
  for(const e of part.enable??[])results.push(e==="phaseUse"?
    {kind:"active",label:e,point:"主动发动",role:"actor"}:
    {kind:"injected",label:"enable."+e,point:"signal/enable."+e,role:"actor"});
  for(const e of part.mod??[]){
    const q=queries.get(e);
    results.push(q?{kind:"query",label:e,point:q[0],role:q[1]}:{kind:"unsupported",label:"mod."+e});
  }
  return results;
}

const user={who:"owner"};
function subscription(id,part,granted,s,index){
  const {point,role}=s;
  const requireAll=role==="all"?[]:[{[role==="actor"?"isActor":role==="target"?"isTarget":"takesPart"]:user}];
  const once=part.usable===1&&s.kind!=="query";
  if(once)requireAll.push({unmarked:{n:index}});
  const priority=Number.isInteger(part.priority)&&Math.abs(part.priority)<=65535?part.priority:0;
  const def={id:index,title:id,bindTo:granted?"every":{skill:{name:id}},point,priority,
    later:s.kind!=="query"&&part.lastDo===true,requireAll};
  if(s.kind==="query")def.replace=gates.has(point)?{fix:{n:0}}:point==="@cardName"?{fix:{n:2}}:{add:{n:1}};
  else def.body=once?sequence(actOn({mark:{n:index}}),actOn("announce")):actOn("announce");
  return def;
}
const seat=(general,partner,alive=true)=>({alive,hp:alive?3:0,cap:4,hand:alive?2:0,general,partner,
  equipment:[],linked:false,faceDown:false,skills:[partner||general],silenced:false});
function bench(name) {
  return {people:[seat(name,""),seat("other",name),seat("other",""),seat(name,"",false)],
    anchor:1,turn:8,extra:false,marks:[],stopped:false,stock:15,processing:[],extras:[]};
}

export function probe(name,part,granted,s,index) {
  const def=subscription(name,part,granted,s,index);
  const book=readPack(definePack([def])).rules;
  const initial=bench(name),cases=[];
  const once=part.usable===1&&s.kind!=="query";
  const active=s.kind==="active",query=s.kind==="query";
  const base={point:s.point,actor:1,target:active?null:0,name:"",family:"",amount:active?index:1,card:null};
  const row=(event=base,stopped=false,blocked=[],used=[])=>{
    const v={...initial,stopped,marks:used};
    // Independent oracle written in seat order, not by calling enabled
    // or reusing the guards of the compiled definition.
    const expected=[];
    for(const owner of [1,2,3,0]){
      if(stopped||owner===3||(!granted&&owner===2)||event.point!==s.point)continue;
      if(active&&(event.actor!==owner||event.amount!==index))continue;
      const actor=owner===event.actor,target=owner===event.target;
      if(s.role==="actor"&&!actor || s.role==="target"&&!target || s.role==="either"&&!actor&&!target)continue;
      if(blocked.some(k=>k.owner===owner&&k.id===index))continue;
      if(once&&used.some(k=>k.owner===owner&&k.id===index))continue;
      expected.push({owner,id:index});
    }
    const [lo,hi]=limits(s.point);
    const value=query?(gates.has(s.point)?expected.length?0:1:s.point==="@cardName"&&expected.length?2:Math.min(hi,1+expected.length)):null;
    const context=name+" "+s.label+" "+JSON.stringify(event);
    assert.deepEqual(agenda(book,v,event,blocked,query),expected,context);
    assert.deepEqual(agenda(book,v,event,blocked,!query),[],context);
    if(query)assert.equal(modify(book,v,event,lo,hi).result,value,context);
    cases.push({event,stopped,used,blocked,expected,value});
  };
  row();
  assert.ok(cases[0].expected.length>0);
  row({...base,actor:0,target:active?null:1});
  row({...base,actor:2,target:null});
  row({...base,actor:3,target:active?null:3});
  row(base,true);
  row(base,false,query?[]:cases[0].expected,[{owner:1,id:index+1}]);
  if(once)row(base,false,[],cases[0].expected);
  if(active){
    row({...base,amount:index+1});
    assert.ok(canInvoke(book[0],1,initial,[])&&!canInvoke(book[0],0,initial,[]));
    assert.equal(canInvoke(book[0],1,initial,[activeName(index)]),false);
  }
  if(!query)row({...base,point:"signal/absent"});
  return {initial,book,cases};
}

export function checkSubscriptions(runner,path,pass){
  const result=spawnSync(runner,["subscriptions",path],{windowsHide:true,encoding:"utf8",timeout:10*60*1000});
  if(result.error)throw result.error;
  if(pass){
    assert.equal(result.status,0,result.stderr||result.stdout);
    console.log(result.stdout.trim());
  }else{
    assert.ok(result.status!==0&&(result.stderr+result.stdout).includes("subscription rejected"),"expected rejection");
  }
}
function checkMutations(runner,path,first){
  const save=(b)=>{writeFileSync(path,JSON.stringify(b)+"\n");checkSubscriptions(runner,path,false)};
  for(const change of [p=>p.expected.pop(),p=>p.stopped=true,p=>p.blocked=p.expected.slice(),
    p=>p.expected.push({owner:3,id:p.expected[0].id}),p=>p.expected.push(p.expected[0])]){
    const batch=structuredClone(first);
    change(batch.cases[0]);
    save(batch);
  }
}
export function verifyHooks(work,runner,variants){
  const path=join(work,"subscriptions.ndjson"),bad=join(work,"forged-subscription.ndjson");
  const count={timing:0,active:0,query:0,injected:0,unsupported:0},typed=new Set(),any=new Set();
  let total=0,cases=0,buffer="",first;
  const lines=["context\tskill_id\ttiming\tactive\tquery\tinjected\tunsupported\tno_direct_entry\tmissing\tdynamic\tgrants\tsurfaces"];
  writeFileSync(path,"");
  for(const [,profile] of variants){
    const {id,national,found,globals,missing,dynamic}=profile;
    const shown={timing:0,active:0,query:0,injected:0,unsupported:0};
    const bindings=[];
    let index=0;
    for(const [name,part] of found)for(const s of surfaces(part)){
      count[s.kind]++;shown[s.kind]++;
      bindings.push([name,s.label,s.kind,s.point??""].join(":"));
      if(s.kind==="unsupported")continue;
      any.add(id);
      if(s.kind!=="injected")typed.add(id);
      const b=probe(id,part,globals.has(name),s,++index);
      total++;cases+=b.cases.length;
      first??=b;
      buffer+=JSON.stringify(b)+"\n";
      if(buffer.length>256000){appendFileSync(path,buffer);buffer=""}
    }
    lines.push([national?"guozhan":"default",id,...Object.values(shown),+!bindings.length,
      [...missing].join(","),[...dynamic].join(","),[...globals].join(","),bindings.join(" | ")].join("\t"));
  }
  appendFileSync(path,buffer);
  checkSubscriptions(runner,path,true);
  checkMutations(runner,bad,first);
  // The receipts contain only local, synthetic events. Retain the compact
  // report, not a second multi-megabyte copy of the passing test fixtures.
  unlinkSync(path);unlinkSync(bad);
  const summary={contexts:variants.size,records:total,cases,modifiedRejected:5,
    distinctWithNativePort:typed.size,distinctWithAnyPort:any.size,...count};
  console.log("Checked "+cases+" hook selections. Rejected 5 modified subscription records.");
  return {summary,lines};
}

export function verifyCoreHooks(work,runner) {
  const v=new Map();
  for(const [id,part] of Object.entries({
    trace:{trigger:[{event:"damageEnd",who:"player"},{event:"damageEnd",who:"source"}],usable:1},
    global:{trigger:[{event:"phaseZhunbeiBegin",who:"global"}]},
    other:{trigger:[{event:"coinsTaken",who:"target"}]},
    invoke:{enable:["phaseUse","chooseToRespond"]},
    alter:{mod:[...queries.keys()]}
  }))v.set(id,{id,found:new Map([[id,part]]),missing:[],globals:new Set(["global"]),dynamic:[]});
  verifyHooks(work,runner,v);
}

if(import.meta.main){
  const root=resolve(process.argv[2]??".nsh/reference"),out=resolve(process.argv[3]??".nsh/ci/skill-audit");
  const {variants,report,db}=source(root);
  mkdirSync(out,{recursive:true});
  const runner=resolve("formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
  const {summary,lines}=verifyHooks(out,runner,variants);
  const totals={reference:report.reference,distinctIds:report.totals.keys,files:db.count,
    ...summary,withoutPort:report.totals.keys-summary.distinctWithAnyPort};
  writeFileSync(join(out,"ports.json"),JSON.stringify(totals,null,2)+"\n");
  writeFileSync(join(out,"ports.tsv"),"\uFEFF"+lines.join("\n")+"\n");
  console.log(totals);
}
