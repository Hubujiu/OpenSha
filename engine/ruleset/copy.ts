import type { Binding,Guard,Program,Rule } from "./language.ts";

/** Clone a family of subscriptions onto a second bearer. Rebase both
 * readers and writers of once-only marks into the same private namespace.
 * The result still passes through ordinary pack validation. */
export function copySubscriptions(rules:readonly Rule[],offset:number,holder:Binding,
    skills:Readonly<Record<number,string>>):Rule[] {
  const rebase=(n:number)=>{
    if(!Object.hasOwn(skills,n))throw Error("Unmapped marker "+n);
    return n+offset;
  };
  function guard(g:Guard):Guard {
    if(typeof g==="string")return g;
    if("marked" in g)return {marked:{n:rebase(g.marked.n)}};
    if("unmarked" in g)return {unmarked:{n:rebase(g.unmarked.n)}};
    return g;
  }
  function program(op:Program):Program {
    if(op==="skip")return op;
    if("seq" in op)return {seq:{first:program(op.seq.first),rest:program(op.seq.rest)}};
    if("branch" in op)return {branch:{test:guard(op.branch.test),yes:program(op.branch.yes),no:program(op.branch.no)}};
    if("ask" in op)return {ask:{yes:program(op.ask.yes),no:program(op.ask.no)}};
    const effect=op.act.effect;
    if(typeof effect==="object" && "mark" in effect)return {act:{effect:{mark:{n:rebase(effect.mark.n)}}}};
    return op;
  }
  return rules.filter(r=>Object.hasOwn(skills,r.id)).map(r=>({
    ...r,id:rebase(r.id),body:program(r.body),bindTo:holder,
    requireAll:[...r.requireAll.map(guard),{hasSkill:{who:"owner",name:skills[r.id]}}],
  }));
}
