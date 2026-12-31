import type {Key, Library, Observation, Program} from "./language.ts";

// The decoder has already checked every leaf's owner. Keep the exact ID
// comparison here too, since replay frames can arrive independently.
export function writesMark(body:Program,id:number):boolean {
  if(body==="skip")return false;
  if("act" in body){
    const op=body.act.effect;
    return typeof op==="object"&&"mark" in op&&op.mark.n===id;
  }
  if("seq" in body)return writesMark(body.seq.first,id)||writesMark(body.seq.rest,id);
  const pair="branch" in body?body.branch:body.ask;
  return writesMark(pair.yes,id)||writesMark(pair.no,id);
}

export function registeredMark(book:Library,id:number){
  const rule=book.find(row=>row.id===id);
  return rule?.replace===null&&writesMark(rule.body,id);
}

export function matchMarks(book:Library,marks:readonly Key[]):Key[]{
  return marks.filter(key=>book.find(row=>row.id===key.id)?.markScope==="match");
}

function same(a:Key,b:Key){return a.owner===b.owner&&a.id===b.id;}

// Replay persistent writes in order. A single external command can advance
// multiple turns. Check intermediate public views too, since a transient
// milestone would otherwise allow a branch to consume a nonexistent award.
export function matchMarkTrace(book:Library,seats:number,before:readonly Key[],
  journal:readonly Observation[],after:readonly Key[]){
  const expected=matchMarks(book,before);
  const agrees=(marks:readonly Key[])=>{
    const actual=matchMarks(book,marks);
    return actual.length===expected.length&&expected.every((key,i)=>same(key,actual[i]));
  };
  for(const obs of journal){
    if(obs==="finish")continue;
    if("step" in obs){
      const label=obs.step.label;
      if(!("automatic" in label)||!("execute" in label.automatic.note))continue;
      const {key,effect}=label.automatic.note.execute;
      if(typeof effect!=="object"||!("mark" in effect))continue;
      const row=book.find(r=>r.id===key.id);
      if(row?.replace!==null||key.id!==effect.mark.n||!writesMark(row.body,key.id)||
         !Number.isSafeInteger(key.owner)||key.owner<0||key.owner>=seats)return false;
      if(row.markScope==="match"&&!expected.some(k=>same(k,key)))expected.unshift(key);
    }else{
      const view="begin" in obs?obs.begin.initial:"query" in obs?obs.query.view:obs.output.view;
      if(!agrees(view.marks))return false;
    }
  }
  return agrees(after);
}
