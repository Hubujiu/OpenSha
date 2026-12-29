import assert from "node:assert/strict";
import test from "node:test";
import {act,legalActions} from "../engine/index.ts";
import {certify,checkFrame,project} from "../engine/kernel.ts";
import {completeEvidence} from "../engine/replay-schema.ts";
import {answerControls,answerFixture,malformedAnswers} from "./mission-answers.mjs";
import {legacyTranscript} from "./legacy-replay.mjs";

const {waiting,trace}=answerFixture();

test("only two ordered arms of the same active question can issue a key",()=>{
  const answer=(g,i)=>g.prompt.options[i].steps[0].frame;
  for(const edit of [
    g=>g.prompt.options.pop(),g=>g.prompt.options.reverse(),
    g=>g.prompt.options.push(g.prompt.options[1]),
    g=>g.prompt.options[0].steps.push(g.prompt.options[1].steps[0]),
    g=>answer(g,0).key={owner:g.first,id:503},
    g=>answer(g,1).key={owner:(g.first+1)%5,id:502},
    g=>answer(g,1).yes=true,
    g=>answer(g,1).event={...answer(g,1).event,point:"end"},
    g=>answer(g,0).body="skip",
    g=>g.stack=g.stack.filter(e=>e.kind!=="bus"||e.frame.op!=="return"),
  ]){
    const g=structuredClone(waiting);
    edit(g);
    assert.throws(()=>project(g),/rule answer options/);
  }
  const decline=act(waiting,legalActions(waiting)[1]);
  assert.equal(decline.prompt.kind,"play");
  assert.equal(decline.journal[0].step.label.answer.yes,false);
});

test("answer keys are sparse, canonical and checked against the live prompt",()=>{
  const paused=trace.moves.at(-2).next,closed=trace.moves.at(-1).next;
  for(const {frame,label} of malformedAnswers(paused)){
    assert.equal(completeEvidence(frame),false,label);
    assert.throws(()=>checkFrame(frame),/unsupported replay evidence/,label);
  }
  for(const ruleAnswer of [{owner:1,id:502},{owner:0,id:9999},{owner:0,id:5}])
    assert.throws(()=>checkFrame({...paused,ruleAnswer}),/rule answer prompt/);
  assert.throws(()=>checkFrame({...closed,ruleAnswer:paused.ruleAnswer}),/rule answer prompt/);
  assert.equal(legacyTranscript(trace).moves.some(m=>Object.hasOwn(m.next,"ruleAnswer")),false);
});

test("each submitted choice accounts for exactly one leading answer",()=>{
  const certifyEnd=row=>{
    const {action,next}=row.moves.at(-1);
    certify(row.moves.at(-2).next,next,action);
  };
  certifyEnd(trace);
  const old=structuredClone(trace);
  for(const m of old.moves)delete m.next.ruleAnswer;
  certifyEnd(old);
  for(const {row,label} of answerControls(trace))
    assert.throws(()=>certifyEnd(row),/rule answer/,label);
});
