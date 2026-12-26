// Integration checks. Universal claims and their hypotheses are in Lean.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { command, project, authorize, certify } from "../engine/kernel.ts";
import { act, createGame, legalActions, readPack, chooseBotAction, perspective, checkState } from "../engine/index.ts";
import { identity } from "../standard/identity.ts";

export function verifyContent(root,runner,work) {
  const sample = file=>resolve(root,"content",file);
  const path = file=>resolve(work,file);
  const source = file=>readFileSync(file,"utf8");
  const save = (file,x)=>{writeFileSync(file,JSON.stringify(x)+"\n");return file};
  const lean = (verb,file)=>execFileSync(runner,[verb,file],{encoding:"utf8",windowsHide:true});
  const rejected = (verb,x,reason)=>{
    const file=save(path("rejected-rule.json"),x);
    const got=spawnSync(runner,[verb,file],{encoding:"utf8",windowsHide:true});
    assert.equal(got.status,1,reason);
    assert.match(got.stderr,/OpenSha:/,reason);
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
