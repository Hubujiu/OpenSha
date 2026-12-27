// Private replay witness only. Never send the menus or sealed cards to a view.
export function caiFrame(g,t){
  const q=g.prompt;
  const first=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
  const stage=first?.kind==="cai"?first.stage:"";
  const options=stage==="pay" || stage==="commit"?q.options:[];
  const declared=stage==="commit"?options.slice(0,-1).map(o=>o.steps[0].action):[];
  const events=t.events.filter(e=>e.seq>g.sequence);
  const i=events.findIndex(e=>e.type==="skill" && e.origin?.versionKey==="msgs-3807-classic");
  const cue=i<0?undefined:events[i];
  const branch=cue?.origin.branchId??"";
  const play=["first","second","peach"].includes(branch)?events[i+1]:undefined;
  if(cue && (cue.origin.sourceId!=="printed" ||
     cue.origin.skillId!==(stage==="commit"?"sk-3809":"sk-3808")))throw Error("Invalid Cai origin");
  if(play && play.type!=="play")throw Error("Missing Cai play");
  const targets=a=>[a.target,...a.extra??[]].filter(x=>x!=null);
  return {stage,branch,actor:cue?.actor??null,
    patient:stage==="choose"?g.stack.at(-1)?.target??null:g.cai?.pending?.patient??null,
    cards:stage==="pay"?options.map(o=>o.card):declared.map(a=>a.card),
    faces:declared.map(a=>a.as),targets:declared.map(targets),
    played:play?{actor:play.actor,card:play.card,face:play.as,targets:targets(play)}:null};
}
