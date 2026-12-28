// Run from any working directory. Only Lean, its bundled standard library
// and a recent Node with built-in TypeScript support are required.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const formal = resolve(root,"formal");
const work = resolve(root,".nsh/verify");
mkdirSync(work,{recursive:true});
const toolchain = readFileSync(resolve(formal,"lean-toolchain"),"utf8").trim();
const version = toolchain.split(":v").at(-1);
const portable = resolve(root,".nsh/lean-"+version+"-windows/bin");
if (process.platform === "win32" && existsSync(resolve(portable,"lake.exe"))) {
  process.env.PATH = portable + delimiter + process.env.PATH;
}
const run = (program,args) => execFileSync(program,args,{cwd:formal,stdio:"inherit"});
const lake = process.platform === "win32" ? "lake.exe" : "lake";
const runner = resolve(formal,".lake/build/bin",process.platform === "win32" ? "rules.exe" : "rules");
const compiler = execFileSync(lake,["env","lean","--version"],{cwd:formal,encoding:"utf8"});
assert.ok(compiler.includes("version "+version+","),"Expected "+toolchain);
console.log(compiler.trim());
run(lake,["build"]);
run(lake,["env","lean","Audit.lean"]);
const output = resolve(work,"generated.ts"), samples = resolve(work,"samples.json");
run(runner,["generate",output]);
const destination = resolve(root,"engine/generated.ts");
const contents = path => readFileSync(path,"utf8").replaceAll("\r\n","\n");
if (process.argv.includes("--generate")) writeFileSync(destination,contents(output));
if (contents(output) !== contents(destination)) {
  throw new Error("Stale engine/generated.ts. Review the Lean changes then run node tools/verify.mjs --generate.");
}

// Load the actual app's modules only once the generated file has been checked.
const { inspectContest, verifyContests } = await import("./verify-contests.mjs");
const { rule } = await import("../engine/vm.ts");
const { project, command, certify, authorize } = await import("../engine/kernel.ts");
const { act, createGame, chooseBotAction, checkState, perspective, legalActions, restore } = await import("../engine/index.ts");
const { identity } = await import("../standard/identity.ts");
run(runner,["samples",samples]);
const vectors = JSON.parse(contents(samples));
for (const {name,args,value} of vectors) assert.equal(rule(name,...args),value,name+"("+args+")");
console.log("Matched "+vectors.length+" Lean / host VM outputs.");

const traces = resolve(work,"matches.trace.ndjson");
const {negativeReplays}=await import("./negative-replays.mjs");
const batch=negativeReplays(runner,"identity");
const matches = [];
let steps = 0, offers = 0, movements = 0;
const modes=[4,5,6,7,8].map(n=>identity(n)).concat(identity(8,true));
// Rebuild the clock, private card ledger and pending prompts from a local
// seed + command log. No JSON snapshot or untrusted scenario code is loaded.
function inspectSave(file) {
  const json = readFileSync(file,"utf8");
  if (json.length > 12_000_000) throw new Error("Save too large");
  const id = JSON.parse(json).scenario;
  const base = modes.find(s=>s.id === id);
  assert.ok(base,"Unsupported identity save");
  const packIndex = process.argv.indexOf("--pack");
  const mode = packIndex < 0 ? base : {...base,rulePack:contents(resolve(process.argv[packIndex+1]))};
  const expected = restore(mode,json);
  let s = createGame(mode,expected.state.seed);
  const reconstructed = {initial:project(s),moves:[]};
  for (const a of expected.moves) {
    s = act(s,a);
    checkState(s);
    reconstructed.moves.push({action:command(a),next:project(s)});
  }
  assert.deepEqual(expected.state,s);
  const path = resolve(work,"save.trace.ndjson");
  writeFileSync(path,JSON.stringify(reconstructed)+"\n");
  run(runner,["prefix",path]);
  if (s.result !== null) run(runner,["verify",path]);
  return s;
}
const index = process.argv.indexOf("--save");
if (index !== -1) {
  assert.ok(process.argv[index+1],"Expected --save FILE");
  const file=resolve(process.argv[index+1]);
  const text=readFileSync(file,"utf8");
  if(text.length<=12000000 && JSON.parse(text)?.scenario?.startsWith("contest-")) {
    const p=process.argv.indexOf("--pack");
    inspectContest(runner,work,file,p<0?undefined:contents(resolve(process.argv[p+1])));
    process.exit(0);
  }
  const checked=inspectSave(resolve(process.argv[index+1]));
  console.log("Verified local save. Last revision "+checked.revision+", "+(checked.result??"unfinished")+".");
  process.exit(0);
}
const sample = inspectSave(resolve(formal,"examples/last-wine.json"));
assert.ok(sample.turn.pending && !sample.turn.wine && sample.turn.drank);
const unfinished=spawnSync(runner,["verify",resolve(work,"save.trace.ndjson")],{cwd:formal,encoding:"utf8"});
assert.ok(unfinished.status !== 0 && unfinished.stderr.includes("incomplete game"),
  "Strict match verification must reject unfinished prefixes");
writeFileSync(traces,"");
const scenarios = modes.flatMap(mode=> [0,1,393].map(seed=>({mode,seed})));
scenarios.push({mode:modes[0], seed:95, mixed:true}); // last wine interrupted by 连营
const {definePack,actOn,asFace}=await import("../engine/ruleset/pack.ts");
// Exercise modified reach, the mandatory countdown and a single marker
// per owner in the kernel, including its independent Lean implementation.
const variable=definePack([
  {id:610,point:"@handLimit",title:"急行",bindTo:"actor",replace:{add:{n:-2}}},
  {id:611,point:"@reach",title:"远射",bindTo:"actor",replace:{add:{n:1}}},
  {id:612,point:"成为目标时",title:"轮值",bindTo:"every",requireAll:[
    {takesPart:{who:"owner"}},{unmarked:{n:612}}],body:actOn({mark:{n:612}})}
]);
scenarios.push({mode:{...modes[3],rulePack:variable},seed:3});
const bonded=definePack([
  {id:671,point:"prepare",title:"同舟",bindTo:{skill:{name:"仁德"}},
    requireAll:[{isActor:{who:"owner"}},{hasSkill:{who:"actor",name:"激将"}}],
    body:actOn({mark:{n:671}})},
  {id:672,point:"@reach",title:"远交",bindTo:{skill:{name:"仁德"}},
    requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:1}}},
]);
scenarios.push({mode:{...modes[2],rulePack:bonded},seed:7});
// The caller cannot expand its own card quota, reach or selection count.
const fixed=(id,point,n,name)=>({id,point,title:"试规",bindTo:"actor",replace:{fix:{n}},
  requireAll:name?[{isCard:{name}}]:[]});
const restricted=definePack([
  fixed(971,"@cardUsable",1),fixed(972,"@attackDistance",1),
  {...fixed(973,"@cardUsableTarget",1),bindTo:{seat:{index:1}},requireAll:[{isTarget:{who:"owner"}}]},
  fixed(974,"@canReplace",0),fixed(975,"@counterableJudge",0),fixed(976,"@counterable",0),
  fixed(977,"@canGift",0),fixed(978,"@selectTarget",2),
]);
scenarios.push({mode:{...modes[2],rulePack:restricted},seed:0});
const discardRules=definePack([fixed(797,"@handLimit",1),fixed(798,"@ignoredHand",1,"闪"),
  fixed(799,"@discardable",0,"桃")]);
scenarios.push({mode:{...modes[2],rulePack:discardRules},seed:71});
const cardPolicy=definePack([
  fixed(801,"@cardUsable",2),fixed(802,"@selectTarget",2),fixed(803,"@inRange",1),
  fixed(804,"@canPay",0,"铁索连环"),fixed(805,"@canUse",0,"酒"),
  fixed(806,"@canRespond",0,"闪"),fixed(807,"@canSave",0,"酒"),fixed(808,"@canCounter",0),
  fixed(809,"@targetInRange",1,"顺手牵羊"),fixed(810,"@suit",1,"过河拆桥"),fixed(811,"@rank",8,"闪电"),
  {...fixed(812,"@cardName",0,"闪"),replace:asFace("杀")},fixed(813,"@nature",1,"杀"),
]);
for(const seed of [17,29])scenarios.push({mode:{...modes[3],rulePack:cardPolicy},seed});
for (const {mode,seed,mixed} of scenarios) {
  let rng = seed;
  let state = createGame(mode,seed);
  const trace = {initial:project(state),moves:[]};
  checkState(state);
  while (state.prompt && trace.moves.length < 5000) {
    const frame = project(state);
    for (const offer of legalActions(state)) {
      authorize(frame,command(offer));
      offers++;
    }
    const view = perspective(state,state.prompt.actor);
    rng = (Math.imul(22695477,rng)+1) >>> 0;
    const a = mixed && (rng & 3) === 0 ? view.actions[Math.floor(rng / 2**32 * view.actions.length)] :
      chooseBotAction(view);
    state = act(state,a);
    checkState(state);
    trace.moves.push({action:command(a),next:project(state)});
    movements += state.transfers.length;
  }
  assert.ok(state.result,"incomplete "+mode.id+" seed "+seed);
  appendFileSync(traces,JSON.stringify(trace)+"\n");
  steps += trace.moves.length;
  if (mixed) assert.ok(trace.moves.some(e=>e.next.usage.pending),"missing interrupted wine regression");
  if(mode.rulePack===restricted)assert.ok(trace.moves.some(e=>e.next.usage.attacks>=2));
  if(mode.rulePack===cardPolicy){
    assert.ok(trace.moves.some(e=>e.action.name==="杀" && e.action.costs.length===1),"Exercise the named alias");
    assert.ok(trace.moves.some(e=>e.next.usage.attacks===2),"Unexercised raised quota");
    assert.ok(trace.moves.some(e=>e.action.kind===2 && e.action.targets.length===2 && e.next.modes[0]===2),
      "Unexercised multi-target attack");
  }
  if(mode.rulePack===bonded)assert.ok(trace.moves.some(e=>e.next.ruleMarks.some(k=>k.id===671)));
  if(mode.rulePack===variable){
    assert.ok(trace.moves.some(e=>e.next.ruleMarks.some(k=>k.id===612)));
    assert.ok(trace.moves.some(e=>e.next.prompt===4 && e.next.count>0));
  }
  matches.push(trace);
}
run(runner,["verify",traces]);

// Mutate one fact in a real match. Both checkers must reject the trace at
// the corrupted boundary, even if all following entries are unchanged.
const attacks = {
  "duplicate card": e => { e.next.draw[0]=e.next.draw[1]; },
  "max hp": e => { e.next.people[0].hp=99; },
  "unexplained hp loss": e => { e.next.people[0].hp-=1; },
  "unapplied damage": e => { e.next.people[0].changes.push({kind:0,amount:1}); },
  "second ordinary slash": e => {e.next.modes=[1,1];e.next.usage.attacks=2;},
  "second drink": e => {e.next.modes=[0,0];e.next.usage.wine=e.next.usage.drank=true;},
  "unexplained wine bonus": e => {e.next.bonuses=1;},
  "forgotten attack": e => {e.next.modes=[1];},
  "slash in weapon slot": e => {e.next.people[0].equipment=[e.next.draw.shift()];e.next.people[0].slots=["weapon"];},
  "slash as lightning": e => {e.next.people[0].delays=[e.next.draw.shift()];e.next.people[0].delayKinds=[2];},
  "false treasure": e => {e.next.people[0].treasure=true;},
  "made-up base HP": e => {e.next.people[e.action.actor].base=6;},
  "other draft choice": e => {e.action.choice=(e.action.choice+1)%3;},
  "changed draft pool": e => {e.next.pool[(e.action.actor+1)%4].reverse();},
  "wrong next player": e => {e.next.actor=(e.next.actor+1)%4;},
  "wrong seat": e => { e.action.actor=(e.action.actor+1)%4; },
  "stale revision": e => { e.action.stamp+=1; },
  "invalid choice": e => { e.action.choice=100; },
  "skipped revision": e => { e.next.revision+=1; },
  "role change": e => { e.next.people[0].role=(e.next.people[0].role+1)%4; },
  "false victory": e => { e.next.result=3; },
  "closed while running": e => { e.next.prompt=0; },
  "dead with cards": e => { e.next.people[0].life=2; },
};
function reject(name, matchesCase, mutate, check = "any") {
  for (const trace of matches) {
    const i = trace.moves.findIndex((e,j) => matchesCase(e,j ? trace.moves[j-1].next : trace.initial));
    if (i === -1) continue;
    const copy = structuredClone(trace);
    const entry = copy.moves[i];
    const before = i ? copy.moves[i-1].next : copy.initial;
    mutate(entry,before);
    const action = () => authorize(before,entry.action);
    const transition = () => certify(before,entry.next,entry.action);
    if (check === "transition") assert.doesNotThrow(action, name+" invalid test action");
    assert.throws(check === "action" ? action : () => {action();transition();},
      undefined, name+" accepted in host");
    batch.add(name,copy,i);
    return;
  }
  throw new Error("No fixture for " + name);
}
for (const [name,mutate] of Object.entries(attacks)) reject(name,()=>true,mutate);
const { catalog } = await import("../engine/generated.ts");
const hand = s=>s.people[s.actor].hand;
const tag = (s,k) => hand(s).find(i=>catalog[i][6]===k);
const play = (s,id,targets) => ({actor:s.actor,stamp:s.revision,kind:2,choice:0,costs:[id],targets,name:""});
const inPlay = (_,s)=>s.prompt===3;
const charging = (e,s)=>inPlay(e,s) && e.next.modes[0]===1;
const policyPlay=(e,s)=>inPlay(e,s) && s.book.some(r=>r.id===801);
reject("piggyback target on a granted extra attack",(e,s)=>s.usage.attacks>=1 && s.book.some(r=>r.id===973) &&
  e.action.kind===2 && e.action.targets.length===1 && e.action.targets[0]===1 &&
  e.next.modes[0]===2 && s.people.some((p,i)=>i!==1&&i!==s.actor&&p.life===0&&p.hand.length),
  (e,s)=>e.action.targets.push(s.people.findIndex((p,i)=>i!==1&&i!==s.actor&&p.life===0&&p.hand.length)),"action");
reject("forbidden forced discard",(e,s)=>s.prompt===4 && s.book.some(r=>r.id===797) &&
    hand(s).some(id=>["闪","桃"].includes(catalog[id][0])),
  (e,s)=>{e.action.costs=[hand(s).find(id=>["闪","桃"].includes(catalog[id][0]))];},"action");
reject("blocked physical recast",(e,s)=>policyPlay(e,s) && tag(s,9)!=null,
  (e,s)=>{e.action={...play(s,tag(s,9),[]),kind:3};},"action");
reject("forbidden active face",(e,s)=>policyPlay(e,s) && !s.usage.drank && tag(s,3)!=null,
  (e,s)=>{e.action=play(s,tag(s,3),[]);},"action");
reject("third active attack",(e,s)=>policyPlay(e,s) && s.usage.attacks===2 && tag(s,1)!=null &&
    s.people.some((p,i)=>i!==s.actor && !p.life && p.hand.length),
  (e,s)=>{e.action=play(s,tag(s,1),[s.people.findIndex((p,i)=>i!==s.actor && !p.life && p.hand.length)]);},"action");
reject("third selected target",(e,s)=>policyPlay(e,s) && s.usage.attacks<2 && tag(s,1)!=null &&
    s.people.filter((p,i)=>i!==s.actor && !p.life && p.hand.length).length>=3,
  (e,s)=>{e.action=play(s,tag(s,1),s.people.flatMap((p,i)=>i!==s.actor && !p.life && p.hand.length?[i]:[]).slice(0,3));},"action");
const deal = (e,s)=>s.prompt===1 && e.next.prompt!==1;
reject("skipped prepare",deal,e=>{e.next.ticks.splice(1,1);},"transition");
reject("duplicated phase",deal,e=>{e.next.ticks.splice(1,0,{kind:2,value:0});},"transition");
reject("false first player",deal,e=>{e.next.ticks[0].value=(e.next.owner+1)%4;},"transition");
reject("jumped round",charging,e=>{e.next.round++;},"transition");
reject("invented extra turn",charging,e=>{e.next.extras.push(1);},"transition");
const counter = e=>e.next.demand===3;
const rescue = e=>e.next.demand===4;
reject("forged counter parity",counter,e=>{
  const w=e.next.windows[0];w.cancelled=!w.cancelled;
},"transition");
reject("repeat a priority seat",counter,e=>{e.next.windows[0].seats.push(e.next.actor);},"transition");
reject("claimed counter without a card",counter,e=>{
  const w=e.next.windows[0];w.chain.push(e.next.draw[0]);w.cancelled=!w.cancelled;
},"transition");
reject("lost rescue window",rescue,e=>{e.next.windows=[];},"transition");
reject("wrong patient",rescue,e=>{e.next.windows[0].subject=(e.next.patient+1)%e.next.people.length;},"transition");
reject("unexplained chain",charging,e=>{e.next.people[0].status.linked=!e.next.people[0].status.linked;},"transition");
reject("unexplained flip",charging,e=>{e.next.people[0].status.faceDown=true;},"transition");
reject("extra shield",charging,e=>{e.next.people[0].status.shield++;},"transition");
reject("chain released by physical damage",charging,e=>{e.next.people[0].edits.push({kind:1,value:0});},"transition");
reject("silent deck reorder",charging,e=>{
  const d=e.next.draw;
  [d[0],d[1]]=[d[1],d[0]];
},"transition");
reject("taken from deck bottom",deal,e=>{
  const d=e.next.initialOrder;
  [d[0],d[d.length-1]]=[d[d.length-1],d[0]];
},"transition");
reject("bottom on a normal transfer",charging,e=>{e.next.transfers[0].bottom=true;},"transition");
reject("swapped hands",deal,({next:n})=>{
  const [a,b]=n.people;
  [a.hand[0],b.hand[0]]=[b.hand[0],a.hand[0]];
},"transition");
reject("missed deal",deal,({next:n})=>n.transfers.splice(0,1),"transition");
reject("wrong deal order",deal,({next:n})=>{
  [n.transfers[0],n.transfers[4]]=[n.transfers[4],n.transfers[0]];
},"transition");
reject("wrong source",charging,({next:n})=>{n.transfers[0].src=1;},"transition");
reject("repeated move",charging,({next:n})=>{n.transfers.unshift({...n.transfers[0]});},"transition");
reject("free slash",charging,(e,s)=>{e.next.modes=[];e.next.usage=s.usage;e.next.bonuses=0;},"transition");
reject("forged unlimited",charging,e=>{e.next.modes=[2];},"transition");
reject("fake slash distance",(_,s)=>s.prompt===3 && tag(s,1)!=null &&
  s.people.length>=6 && !s.people[s.actor].slots.includes("weapon") && !s.usage.attacks &&
  s.people.every(p=>p.life===0) && s.people[s.actor].general!=="马超" && !s.people[s.actor].slots.includes("offensive"),
  (e,s)=>{e.action=play(s,tag(s,1),[(s.actor+3)%s.people.length]);},"action");
reject("slash self",charging,(e,s)=>{e.action.targets=[s.actor];},"action");
reject("repeated target",charging,e=>{e.action.targets.push(e.action.targets[0]);},"action");
reject("fake skill",inPlay,e=>{e.action.kind=1;e.action.name="虚构技能";e.action.targets=[];e.action.costs=[];},"action");
reject("forged conversion",charging,e=>{e.action.name="虚构卡牌";},"action");
reject("active dodge",(_,s)=>s.prompt===3 && tag(s,14)!=null,(e,s)=>{e.action=play(s,tag(s,14),[]);},"action");
reject("heal at full health",(_,s)=>s.prompt===3 && tag(s,2)!=null && s.people[s.actor].hp===s.people[s.actor].cap,
  (e,s)=>{e.action=play(s,tag(s,2),[]);},"action");
reject("incorrect reply",(_,s)=>s.prompt===5 && s.demand===1 && tag(s,1)!=null,
  (e,s)=>{e.action={...play(s,tag(s,1),[]),kind:6};},"action");
reject("replay same card twice",charging,e=>{e.action.costs.push(e.action.costs[0]);},"action");
reject("charge interrupted wine immediately",(e)=>e.next.usage.pending,e=>{
  e.next.usage.wine=true;
},"transition");
// These candidate states still conserve every card. The illegal part is
// their response to an end-play, 克己 or mandatory discard decision.
function freezeAtNextRevision(e,s) {
  e.next = {...structuredClone(s),revision:s.revision+1,transfers:[],ticks:[],deaths:[],initialOrder:[],modes:[],bonuses:0};
  for (const p of e.next.people) { p.changes=[]; p.edits=[]; }
}
reject("ended play reopened",(e,s)=>e.action.kind===4 && s.people[s.actor].hand.length<=s.people[s.actor].hp,
  freezeAtNextRevision,"transition");
reject("refused mandatory discard",(e,s)=>e.action.kind===4 && e.next.prompt===4 && e.next.turn===s.turn,
  freezeAtNextRevision,"transition");
reject("repeated discard debt",(_,s)=>s.prompt===4 && s.count>1,
  (e,s)=>{ e.next.count=s.count; },"transition");
reject("discard order silently changed",(_,s)=>s.prompt===4 && s.count>1 && hand(s).length>=3,
  e=>{hand(e.next).reverse();},"transition");
reject("last discard returns to play",(_,s)=>s.prompt===4 && s.count===1,
  freezeAtNextRevision,"transition");
reject("decline 克己 then skip",(e,s)=>s.keji && e.action.choice===0,
  e=>{e.action.choice=1;},"transition");
reject("attack then offer 克己",e=>e.next.keji,
  e=>{e.next.flags.push("usedAttack");},"transition");
reject("erase slash flag",(e,s)=>charging(e,s) && e.next.turn===s.turn && e.next.flags.includes("usedAttack"),
  e=>{e.next.flags=e.next.flags.filter(name=>name!=="usedAttack");},"transition");
const decisive = e=>e.next.result!==0;
const death = e=>e.next.deaths.at(-1);
const rewarded = e=>!decisive(e) && death(e)?.credit!=null &&
  e.next.people[death(e).victim].role===2 && death(e).stop-death(e).start===3;
const penalized = e=>!decisive(e) && death(e)?.credit===e.next.first &&
  e.next.people[death(e).victim].role===1 && death(e).stop>death(e).start;
reject("continued after a decisive death",e=>decisive(e) && e.next.phase<5,e=>{
  e.next.ticks.push({kind:2,value:++e.next.phase});
},"transition");
reject("unrecorded decisive death",decisive,e=>{e.next.deaths.pop();},"transition");
reject("late payout",e=>decisive(e) && death(e).stop<e.next.transfers.length,
  e=>{death(e).stop++;},"transition");
reject("reward with no source",rewarded,e=>{death(e).credit=null;},"transition");
reject("victim claimed own reward",rewarded,e=>{death(e).credit=death(e).victim;},"transition");
reject("two of three reward cards",rewarded,e=>{death(e).stop--;},"transition");
reject("incomplete lord penalty",penalized,e=>{death(e).stop--;},"transition");
reject("penalty attributed to another seat",penalized,e=>{death(e).credit=null;},"transition");
const rejections=batch.finish();
console.log("Both checkers rejected "+rejections+" modified traces. Checked "+steps+" decisions, "+
  offers+" offered commands and "+movements+" physical transfers.");

const {verifyConversions}=await import("./verify-conversions.mjs");
verifyConversions(work,runner);
const { verifyContent } = await import("./verify-content.mjs");
verifyContent(root,runner,work);
const {verifyCoreHooks}=await import("./probe-hooks.mjs");
verifyCoreHooks(work,runner);
const {verifyBindings}=await import("./verify-bindings.mjs");
verifyBindings(work,runner);
verifyContests(runner,work);
const {verifyTrials}=await import("./verify-trials.mjs");
verifyTrials(runner,work);
const {verifySelections}=await import("./verify-selections.mjs");
verifySelections(runner,work);
execFileSync(process.execPath,["tools/verify-hero-pilot.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["tools/verify-atlas.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["tools/verify-rong.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["tools/verify-loyalty.mjs"],{cwd:root,stdio:"inherit"});
for(const driver of ["windows","guo","h207","h3","h3-third","h109","yizan","sun","deng","gifts","h4","kuai","voice-life","h110-cohort","caoang","zhou-classic","h4b-mou-cao","h4b-ren","h4b-zhen","h4b-chun","h4b-hao","h4b-hao-high","h4b-xia","h4a-pair","h4a-man","h4b-cao-xiu","lou","h4b-han"])
  execFileSync(process.execPath,["tools/verify-"+driver+".mjs"],{cwd:root,stdio:"inherit"});

execFileSync(process.execPath,["--experimental-strip-types","tools/verify-qingjian-closing.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["--experimental-strip-types","tools/verify-discard-budget.mjs"],{cwd:root,stdio:"inherit"});

execFileSync(process.execPath,["--experimental-strip-types","tools/verify-jinglue.mjs"],{cwd:root,stdio:"inherit"});

execFileSync(process.execPath,["--experimental-strip-types","tools/verify-jinglue-self.mjs"],{cwd:root,stdio:"inherit"});

execFileSync(process.execPath,["--experimental-strip-types","tools/verify-seat-ring.mjs"],{cwd:root,stdio:"inherit"});

execFileSync(process.execPath,["--experimental-strip-types","tools/verify-baiyi-nonlord.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["--experimental-strip-types","tools/verify-yongdi-hujia.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["--experimental-strip-types","tools/verify-jianshu-native.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["--experimental-strip-types","tools/verify-zhenlue-native.mjs"],{cwd:root,stdio:"inherit"});
execFileSync(process.execPath,["--experimental-strip-types","tools/verify-sp-jiaxu-combined.mjs"],{cwd:root,stdio:"inherit"});
