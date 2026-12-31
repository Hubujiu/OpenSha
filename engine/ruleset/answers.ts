import type {Command,Frame} from "../kernel.ts";
import type {Game} from "../model.ts";
import {sameData} from "../same-data.ts";
import type {Key,Program} from "./language.ts";

// A live prompt carries both continuations. Deserialized frames retain only
// the key, and the Lean interpreter reconstructs the exact suspended program.
function asks(program:Program,yes?:Program,no?:Program):boolean{
  if(program==="skip"||"act" in program)return false;
  if("seq" in program)return asks(program.seq.first,yes,no)||asks(program.seq.rest,yes,no);
  if("ask" in program&&(yes===undefined||
    sameData(program.ask.yes,yes)&&sameData(program.ask.no,no)))return true;
  const branches="ask" in program?program.ask:program.branch;
  return asks(branches.yes,yes,no)||asks(branches.no,yes,no);
}

export function ruleAnswerKey(k:Key,seats:number){
  return !!k&&typeof k==="object"&&!Array.isArray(k)&&Object.keys(k).length===2&&
    Object.hasOwn(k,"owner")&&Object.hasOwn(k,"id")&&
    Number.isSafeInteger(k.owner)&&k.owner>=0&&k.owner<seats&&
    Number.isSafeInteger(k.id)&&k.id>0&&k.id<=2147483647;
}

// undefined denotes an ordinary host prompt. null denotes a malformed bus
// prompt and must be rejected before either branch can be submitted.
export function pendingRuleAnswer(g:Game):Key|null|undefined{
  const q=g.prompt;
  if(q?.kind!=="pick"||!q.options.some(o=>o.steps.some(e=>e.kind==="bus")))return;
  if(q.options.length!==2||q.options.some(o=>o.steps.length!==1))return null;
  const a=q.options[0].steps[0],b=q.options[1].steps[0];
  if(a.kind!=="bus"||a.frame.op!=="answer"||a.frame.yes!==true||
     b.kind!=="bus"||b.frame.op!=="answer"||b.frame.yes!==false)return null;
  const k=a.frame.key;
  if(!ruleAnswerKey(k,g.players.length)||k.owner!==q.actor||!a.frame.body||!b.frame.body||
     !sameData(k,b.frame.key)||!sameData(a.frame.event,b.frame.event))return null;
  const r=g.rules.rules.find(r=>r.id===k.id);
  if(!r||r.replace!==null||r.point!==a.frame.event.point||!asks(r.body,a.frame.body,b.frame.body))return null;
  for(let i=g.stack.length-1;i>=0;i--){
    const e=g.stack[i];
    if(e.kind==="bus"&&e.frame.op==="return")return sameData(e.frame.key,k)?{...k}:null;
  }
  return null;
}

export function answerPrompt(s:Frame,k:Key){
  return s.result===0&&s.prompt===2&&s.count===2&&s.actor===k.owner&&
    s.book.some(r=>r.id===k.id&&r.replace===null&&asks(r.body));
}

export function answerMatches(s:Frame,t:Frame,c:Command){
  const head=t.journal[0];
  if(t.journal.some((o,i)=>i>0&&o!=="finish"&&"step" in o&&"answer" in o.step.label))return false;
  if(!head||head==="finish"||!("step" in head)||!("answer" in head.step.label))return s.ruleAnswer===undefined;
  const first=head.step.label.answer;
  if(!first)return false;
  // Older projections have no key. They still bind the observed first
  // reply to the submitting seat and choice. Replay checks the full cursor.
  const k=s.ruleAnswer??first.key;
  return ruleAnswerKey(k,s.people.length)&&answerPrompt(s,k)&&c.kind===0&&
    c.stamp===s.revision&&c.actor===k.owner&&(c.choice===0||c.choice===1)&&
    sameData(head,{step:{label:{answer:{key:k,yes:c.choice===0}}}});
}
