import assert from "node:assert/strict";
import test from "node:test";
import {checkFrame,checkOpening,project} from "../engine/kernel.ts";
import {legalActions,newMatch,submit} from "../engine/index.ts";
import {registeredMark} from "../engine/ruleset/marks.ts";
import {definePack} from "../engine/ruleset/pack.ts";
import {identity} from "../standard/identity.ts";

const writer=id=>({id,title:"记录",point:"prepare",bindTo:"actor",body:{act:{effect:{mark:{n:id}}}}});
const rulePack=definePack([writer(501),{...writer(502),markScope:"match"}]);
const mode={...identity(5),rulePack};
const opening=()=>project(newMatch(mode,0).state);

test("identity draft starts without turn or match marks, even for registered writers",()=>{
  const s=opening();
  checkOpening(s);
  for(const id of [501,502]){
    assert.ok(registeredMark(s.book,id));
    assert.throws(()=>checkOpening({...s,ruleMarks:[{owner:s.first,id}]}),/initial rule/);
  }
});

test("identity draft cannot import a rule journal from before the first move",()=>{
  const s=opening();
  const key={owner:s.first,id:502},effect={mark:{n:key.id}};
  const step={step:{label:{automatic:{note:{execute:{key,effect}}}}}};
  for(const journal of [["finish"],[step],{}])
    assert.throws(()=>checkOpening({...s,journal}),/initial rule evidence during draft/);
  const missing={...s};
  delete missing.journal;
  for(const frame of [missing,{...s,journal:undefined},{...s,journal:null}])
    assert.throws(()=>checkOpening(frame),/missing or unsupported replay evidence/);
  checkOpening(s);
});

test("the draft stays empty until the last seat chooses and preparation can run",()=>{
  let m=newMatch(mode,0);
  for(let i=1;i<=mode.seats.length;i++){
    m=submit(m,legalActions(m.state)[0]);
    const s=project(m.state);
    checkFrame(s);
    if(i<mode.seats.length){
      assert.equal(s.prompt,1);
      assert.throws(()=>checkFrame({...s,ruleMarks:[{owner:s.first,id:502}]}),/draft/);
      assert.throws(()=>checkFrame({...s,journal:["finish"]}),/draft/);
    }else{
      assert.notEqual(s.prompt,1);
      assert.ok(s.journal.length>0);
      assert.deepEqual(s.ruleMarks,[{owner:s.first,id:502},{owner:s.first,id:501}]);
    }
  }
});
