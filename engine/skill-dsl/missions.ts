import type {Guard,Window} from "../ruleset/language.ts";
import type {Mission,Predicate,SourceProgram,SourceRule} from "./language.ts";
import {compilerLimits as limits} from "./language.ts";
import {integer,invalid,list,object,plainData,text} from "./data.ts";

const mark=(id:number):SourceProgram=>({act:{effect:{mark:{n:id}}}});
const marked=(id:number):Guard=>({marked:{n:id}});
const unmarked=(id:number):Guard=>({unmarked:{n:id}});

// Each mark is written by its own rule. The skill binding fixes its owner.
// A terminal writes before the reward, including before a nested reaction,
// so the other terminal and any pending milestones recheck a closed mission.
export function expandMission(key:string,source:unknown):SourceRule[]{
  plainData(source,limits.sourceNodes);
  const data=object(source,"failure order precedence steps success");
  if(data.order!=="any"&&data.order!=="sequence")invalid("mission order");
  if(data.precedence!=="success"&&data.precedence!=="failure")invalid("mission precedence");
  const ids=new Set<number>();
  function item(input:unknown,terminal:boolean){
    const row=object(input,terminal?"body id point when":"id point when");
    const id=integer(row.id,1,2147483647);
    if(ids.has(id))invalid("duplicate mission id");
    ids.add(id);
    const point=text(row.point,87);
    // Player activations use a separate payment and menu contract.
    if(point==="主动发动"||point.startsWith("@"))invalid("mission timing");
    return {id,point:point as Window,when:row.when as Predicate,body:row.body as SourceProgram};
  }
  const steps=list(data.steps,limits.milestones).map(x=>item(x,false));
  if(!steps.length)invalid("empty mission");
  const success=item(data.success,true),failure=item(data.failure,true);
  const open=[unmarked(success.id),unmarked(failure.id)];
  function rule(row:ReturnType<typeof item>,priority:number,guards:Guard[],
    test:Predicate,yes:SourceProgram):SourceRule{
    return {id:row.id,point:row.point,bindTo:{skill:{name:key}},order:{layer:0,priority,later:false},
      markScope:"match",requireAll:[...open,...guards],replace:null,
      body:{branch:{test,yes,no:"skip"}}};
  }
  // Eligibility at window opening freezes which sequential step can run.
  // Terminal tests instead see all writes made earlier in this same window.
  // Distinct priorities preserve declaration order when multiple milestones
  // are eligible together. Rule IDs are stable identities, never ordinals.
  const progress=steps.map((row,i)=>rule(row,steps.length-1-i,[
    unmarked(row.id),...(i>0&&data.order==="sequence"?[marked(steps[i-1].id)]:[]),
  ],row.when,mark(row.id)));
  function end(row:ReturnType<typeof item>,outcome:Mission["precedence"]){
    const test:Predicate=outcome==="failure"?row.when:
      {all:{items:[...steps.map(step=>marked(step.id)),row.when]}};
    return rule(row,data.precedence===outcome?-1:-2,[],test,
      {seq:{first:mark(row.id),rest:row.body}});
  }
  return [...progress,end(success,"success"),end(failure,"failure")];
}
