import assert from "node:assert/strict";
import {identity} from "../standard/identity.ts";
import {act,actOn,askOwner,createGame,definePack,legalActions,sequence} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";

// Two consecutive questions for the same owner and key are distinct
// decisions. No physical operation separates the two suspensions.
export function answerFixture(){
  const id=502,body=sequence(actOn({mark:{n:id}}),askOwner(askOwner(actOn("announce"))));
  const rulePack=definePack([
    {id,title:"记录",point:"prepare",bindTo:"actor",body,markScope:"match"},
    {id:503,title:"记录二",point:"end",bindTo:"actor",body:askOwner(actOn("announce"))},
  ]);
  let g=createGame({...identity(5),rulePack},0);
  const trace={initial:project(g),moves:[]};
  function send(){
    const a=legalActions(g)[0];
    g=act(g,a);
    trace.moves.push({action:command(a),next:project(g)});
  }
  while(g.prompt.kind==="draft")send();
  const waiting=g;
  for(let i=0;i<2;i++){
    assert.equal(g.prompt.kind,"pick");
    assert.deepEqual(project(g).ruleAnswer,{owner:g.first,id});
    send();
  }
  assert.equal(g.prompt.kind,"play");
  assert.equal(Object.hasOwn(project(g),"ruleAnswer"),false);
  return {waiting,trace};
}

export function answerControls(trace){
  const invalid=[];
  function add(label,edit){
    // The wire has no reference sharing between the waiting key and a reply.
    const row=JSON.parse(JSON.stringify(trace));
    const first=row.moves.at(-2),second=row.moves.at(-1);
    edit(first,second,second.next.journal,second.next.journal[0].step.label.answer,row.moves);
    invalid.push({label,row});
  }
  add("missing answer",(_,__,j)=>j.shift());
  add("empty answer segment",(_,__,j)=>j.length=0);
  add("duplicate answer",(_,__,j)=>j.unshift(j[0]));
  add("answer after a primitive",(_,__,j)=>j.unshift(j.splice(1,1)[0]));
  add("wrong rule",(_,__,j,a)=>a.key.id=503);
  add("wrong owner",(_,__,j,a)=>a.key.owner=(a.key.owner+1)%5);
  add("wrong choice",(_,__,j,a)=>a.yes=false);
  add("changed prompt key",first=>first.next.ruleAnswer.id=503);
  add("both legitimate answers in one submission",(first,second,j,a,moves)=>{
    second.next.journal.unshift(...first.next.journal);
    second.next.revision=first.next.revision;
    first.next=second.next;
    moves.pop();
  });
  return invalid;
}

export function malformedAnswers(frame){
  const {owner,id}=frame.ruleAnswer;
  return [null,false,{},[owner,id],{id},{owner},{id,owner,extra:1},
    {id:0,owner},{id:2147483648,owner},{id,owner:-1},{id,owner:frame.people.length}].map(
      (ruleAnswer,i)=>({label:"malformed rule answer "+i,frame:{...frame,ruleAnswer}}));
}
