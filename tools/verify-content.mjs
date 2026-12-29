// Integration checks. Universal claims and their hypotheses are in Lean.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { command, project, authorize, certify } from "../engine/kernel.ts";
import { act, createGame, legalActions, readPack, chooseBotAction, perspective, checkState } from "../engine/index.ts";
import { definePack,actOn,askOwner,sequence } from "../engine/ruleset/pack.ts";
import { popEffect } from "../engine/atomic/stack.ts";
import { dispatch,runFrame } from "../engine/triggers.ts";
import { identity } from "../standard/identity.ts";
import { markOnce,mission,missionTable } from "./mission-scenario.mjs";
import { answerControls,answerFixture,malformedAnswers } from "./mission-answers.mjs";
import { legacyTranscript } from "./legacy-replay.mjs";

export function verifyContent(root,runner,work) {
  const sample = file=>resolve(root,"content",file);
  const path = file=>resolve(work,file);
  const source = file=>readFileSync(file,"utf8");
  const save = (file,x)=>{writeFileSync(file,JSON.stringify(x)+"\n");return file};
  const lean = (verb,file)=>execFileSync(runner,[verb,file],{encoding:"utf8",windowsHide:true});
  const rejected = (verb,x,reason,error=/OpenSha:/)=>{
    const file=save(path("rejected-rule.json"),x);
    const got=spawnSync(runner,[verb,file],{encoding:"utf8",windowsHide:true});
    assert.equal(got.status,1,reason);
    assert.match(got.stderr,error,reason);
  };
  const data=source(sample("muster.rules.json"));
  const pack=readPack(data);
  lean("check-pack",sample("muster.rules.json"));
  const bad=JSON.parse(data);
  bad.rules[0].body={act:{effect:{mark:{n:7}}}};
  assert.throws(()=>readPack(JSON.stringify(bad)));
  rejected("check-pack",bad,"forged mark");
  bad.rules[0].body={jump:{n:7}};
  rejected("check-pack",bad,"unknown instruction");
  const example=JSON.parse(source(sample("muster.run.json")));
  assert.deepEqual(example.pack,pack,"regenerate content with node content/examples.mjs");
  const execute = (request)=>JSON.parse(lean("run-pack",save(path("preview.json"),request)));
  const yes=execute(example), no=execute({...example,choices:[false]}), wait=execute({...example,choices:[]});
  assert.equal(yes.state.people[0].hp,3);
  assert.equal(no.state.people[0].hp,4);
  assert.deepEqual(wait.waiting,{owner:0,id:102});
  assert.deepEqual(yes.labels.slice(0,wait.labels.length),wait.labels);
  assert.deepEqual(no.labels.slice(0,wait.labels.length),wait.labels);
  assert.deepEqual(execute({...example,pack:{...pack,rules:[...pack.rules].reverse(),labels:[]}}),yes);

  verifyPostEffect(lean,save,path,rejected);
  verifyMissionMarks(lean,save,path,rejected);
  verifyDraftMarks(lean,save,path,rejected);
  verifyRuleAnswers(lean,save,path,rejected);
  // A real identity game, including the interrupted prefix and the answer.
  const mode={...identity(5),rulePack:data};
  let game=createGame(mode,1);
  const match={initial:project(game),moves:[]};
  const send=a=>{
    authorize(project(game),command(a));
    game=act(game,a);
    checkState(game);
    match.moves.push({action:command(a),next:project(game)});
  };
  while (game.draft || game.prompt.kind==="pick") send(legalActions(game)[0]);
  const ability=legalActions(game).find(a=>a.name==="rule#101");
  assert.ok(ability);
  send(ability);
  const invoked=match.moves.length-1;
  assert.equal(game.prompt.title,"鸣鼓");
  lean("prefix",save(path("waiting.trace.ndjson"),match));
  send(legalActions(game)[0]);
  const answered=invoked+1;
  const first=match.moves[invoked].next.journal;
  const both=[...first,...match.moves[answered].next.journal].flatMap(o=>o.step?[o.step.label]:[]);
  assert.deepEqual(both,yes.labels,"real NSH skill and Lean interpreter labels differ");
  assert.equal(game.turn.flags.includes("rule#101"),true);
  lean("prefix",save(path("muster.trace.ndjson"),match));
  const alter = (reason,fn)=>{
    // A wire trace has no shared references between revisions.
    const broken=JSON.parse(JSON.stringify(match));
    const opening=broken.moves[invoked], reply=broken.moves[answered];
    fn(opening.next.journal,reply.next.journal,reply);
    rejected("prefix",broken,reason);
  };
  alter("remove the activation entirely",(a,b)=>{a.length=0;b.length=0});
  alter("grant a skill in the opening view",a=>a[0].begin.initial.people[0].skills.push("forged"));
  alter("silence an active owner",a=>a[0].begin.initial.people[0].silenced=true);
  alter("omit an eligible key",a=>{a[1].step.label.automatic.note.opened.keys=[]});
  alter("move a suspended parent ahead of its child",(a,b)=>{b.reverse()});
  alter("wrong script command",a=>{a.find(o=>o.step?.label.automatic?.note.execute).step.label.automatic.note.execute.effect={heal:{who:"owner",n:3}}});
  alter("switch the choice (keep the answer)",(_a,_b,r)=>{r.action.choice=1});
  alter("wrong responder",(_a,b)=>{b[0].step.label.answer.key.owner=3});
  alter("give two cards for a draw of one",a=>{
    const step=a.findIndex(o=>o.step?.label.automatic?.note.execute?.effect.draw);
    const v=a[step+1].output.view;
    v.people[0].hand++;
    v.stock--;
  });
  alter("change the installed rule pack",(_a,_b,r)=>{r.next.book[0].order.priority++});
  const invocation=match.moves[invoked];
  assert.throws(()=>certify(match.moves[invoked-1].next,{...invocation.next,journal:[]},invocation.action));

  // Finish this same game to exercise the stricter end-of-game check.
  while(game.result===null && match.moves.length<3000)
    send(chooseBotAction(perspective(game,game.prompt.actor)));
  assert.notEqual(game.result,null);
  lean("verify",save(path("muster-match.trace.ndjson"),match));

  execFileSync(process.execPath,[resolve(root,"tools/content.mjs"),"table"],{cwd:root,windowsHide:true});
  const table=JSON.parse(source(path("table.journal.json")));
  lean("audit-pack",path("table.journal.json"));
  const query=table.journal.find(o=>o.query);
  assert.ok(query);
  query.query.result++;
  rejected("audit-pack",table,"changed modifier result");
  console.log("Verified content, native execution, suspended choice, full identity replay and custom table journal.");
}

function verifyRuleAnswers(lean,save,path,rejected){
  const {trace}=answerFixture(),paused=trace.moves.at(-2).next;
  lean("prefix",save(path("rule-prompt.ndjson"),{...trace,moves:trace.moves.slice(0,-1)}));
  lean("prefix",save(path("rule-answers.ndjson"),trace));
  const old=structuredClone(trace);
  for(const m of old.moves)delete m.next.ruleAnswer;
  lean("prefix",save(path("rule-answers-old.ndjson"),old));
  lean("prefix",save(path("rule-answers-archive.ndjson"),legacyTranscript(trace)));
  const missing=malformedAnswers(paused);
  const complete=[paused,old.moves.at(-2).next,trace.initial];
  const wire=lean("frame-fields",save(path("answer-fields.json"),{complete,missing}));
  assert.equal(wire.trim(),"checked 3 frames and rejected "+missing.length+" missing fields");
  for(const {row,label} of answerControls(trace)){
    rejected("prefix",row,label,/extension journal does not match/);
    if(label==="both legitimate answers in one submission"){
      for(const m of row.moves)delete m.next.ruleAnswer;
      rejected("prefix",row,"merged legacy replies",/extension journal does not match/);
    }
  }
}

function verifyDraftMarks(lean,save,path,rejected){
  const id=502,rulePack=definePack([{id,title:"记录",point:"prepare",bindTo:"actor",
    markScope:"match",body:actOn({mark:{n:id}})}]);
  let g=createGame({...identity(5),rulePack},0);
  const trace={initial:project(g),moves:[]};
  while(g.prompt.kind==="draft"){
    const a=legalActions(g)[0];
    g=act(g,a);
    trace.moves.push({action:command(a),next:project(g)});
    if(trace.moves.length!==1)continue;

    // Generate a balanced call with the real dispatcher. Its operations are
    // valid in isolation, but there is no preparation phase during the draft.
    const early=structuredClone(g);
    dispatch(early,{point:"prepare",actor:early.first});
    while(early.stack.length)runFrame(early,popEffect(early).frame);
    const next=project(early),action=command(a);
    assert.deepEqual(next.ruleMarks,[{owner:g.first,id}]);
    lean("audit-pack",save(path("early-prepare.journal.json"),{
      pack:early.rules,seats:g.players.length,cards:g.scenario.cards.length,journal:next.journal,
    }));
    assert.throws(()=>certify(trace.initial,next,action),/draft/);
    rejected("prefix",{initial:trace.initial,moves:[{action,next}]},
      "a balanced call cannot run before drafting ends",/rejected after revision 0/);
  }
  assert.ok(g.ruleMarks.some(m=>m.owner===g.first&&m.id===id));
  lean("prefix",save(path("draft-mark.ndjson"),trace));
}

function verifyMissionMarks(lean,save,path,rejected){
  let g=createGame(missionTable(mission,[markOnce(40)]),123);
  const opening=[...g.journal],journal=[...opening];
  const send=a=>{
    g=act(g,a);
    checkState(g);
    journal.push(...g.journal);
  };
  for(let turn=1;turn<=2;turn++)send(legalActions(g).find(a=>a.type==="end"));
  assert.equal(g.prompt.kind,"pick");
  send(legalActions(g)[0]);
  assert.equal(g.prompt.kind,"play");
  assert.deepEqual(g.ruleMarks.map(k=>[k.owner,k.id]),[[0,40],[0,33],[0,32],[1,31],[0,31]]);
  const bundle={pack:g.rules,seats:g.players.length,cards:g.scenario.cards.length,journal};
  lean("check-pack",save(path("mission.rules.json"),bundle.pack));
  lean("audit-pack",save(path("mission.journal.json"),bundle));

  // Each splice keeps whole, balanced calls and genuine public views. Only
  // the persistent marks across the cut reveal the missing or repeated turn.
  const invalid=/OpenSha: invalid rule journal/;
  rejected("audit-pack",{...bundle,journal:journal.slice(opening.length)},
    "persistent mark without its first write",invalid);
  rejected("audit-pack",{...bundle,journal:[...journal,...opening]},
    "replaying the opening silently clears both owners' progress",invalid);
}

function verifyPostEffect(lean,save,path,rejected){
  const hit=(point,id)=>({id,title:point,point,bindTo:"actor",body:actOn("announce")});
  const take=n=>actOn({draw:{who:"owner",n}});
  const pack=definePack([
    {...hit("主动发动",730),body:sequence(actOn({mark:{n:730}}),actOn({loseHp:{who:"owner",n:1}}),
      actOn({heal:{who:"owner",n:2}}),take(2))},
    {...hit("获得牌后",731),requireAll:[{marked:{n:730}}],body:askOwner(take(1))},
    hit("回复体力后",732),hit("体力流失后",733),
  ]);
  let g=createGame({...identity(5),rulePack:pack},1);
  const trace={initial:project(g),moves:[]};
  function step(a){
    g=act(g,a);checkState(g);
    trace.moves.push({action:command(a),next:project(g)});
  }
  while(g.prompt?.kind==="draft" || g.prompt?.kind==="pick")step(legalActions(g)[0]);
  step(legalActions(g).find(a=>a.name==="rule#730"));
  assert.equal(g.prompt.title,"获得牌后");
  lean("prefix",save(path("nested-wait.ndjson"),trace));
  step(legalActions(g)[0]);
  lean("prefix",save(path("nested-resume.ndjson"),trace));
  const breakTrace=(reason,fn)=>{
    const bad=JSON.parse(JSON.stringify(trace));
    const first=bad.moves.at(-2).next.journal,second=bad.moves.at(-1).next.journal;
    const i=first.findIndex(o=>o.begin?.event.point==="获得牌后");
    assert.ok(i>0);
    fn(first[i].begin,second,first,i);
    rejected("prefix",bad,reason);
  };
  breakTrace("extra cards before the reaction",x=>x.initial.people[x.event.actor].hand++);
  breakTrace("redirect a reaction",x=>{x.event.actor=(x.event.actor+1)%5});
  breakTrace("false amount",x=>x.event.amount++);
  breakTrace("resume without the actual child view",(_,xs)=>{xs.filter(o=>o.output).at(-1).output.view.stock++});
  breakTrace("duplicate post-effect window",(_,xs,ys,i)=>{ys.splice(i,0,ys[i])});
}
