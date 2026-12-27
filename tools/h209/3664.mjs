import * as yang from "./abilities/msgs-3664.ts";
export function init(g,i){return {...yang.startYang(i),hit:0}}
export function play(g,i,s,say){
  if(g.prompt?.kind!=="play" || g.turn.seat!==i)return;
  const target=yang.compareTargets(g,s)[0];
  if(target==null)return;
  const cue=yang.hannan(g,s,yang.yang.hannan,g.revision,target);
  if(!cue)return;
  say(cue,"扞难");
  // Fixed private policy for each seat. No choice reads the rival's card.
  yang.answer(g,s,g.revision,i,yang.compareMenu(g,s,i)[0]);
  const effects=yang.answer(g,s,g.revision,target,yang.compareMenu(g,s,target)[0]);
  if(!effects)throw Error("Unsettled 扞难");
  g.prompt=null;
  g.stack.push({kind:"resume"},...effects.reverse());
}
export function step(g,i,s,say,e){
  if(e.kind!=="afterDamage" || e.reaction || e.actor!==i)return;
  const hit={seq:++s.hit,target:i,source:e.source,amount:e.amount};
  const donor=yang.donors(g,s,yang.yang.jiebing,hit)[0];
  if(donor==null)return;
  const result=yang.jiebing(g,s,yang.yang.jiebing,hit,donor);
  if(!result)return;
  say(result.address,"借兵");
  g.stack.push(...result.steps.reverse());
}
