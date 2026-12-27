import {chooseBotAction,newMatch,perspective,submit} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {rankedFourthPilot} from "../standard/contest.ts";
import {fifth,rankedFifth} from "../engine/abilities/h3-fifth.ts";
export const cases=fifth.flatMap(h=>[false,...(rankedFifth.some(t=>t.versionKey===h.versionKey)?[true]:[])].map(pairs=>({
  ...h,pairs,mode:pairs?rankedFourthPilot(h.versionKey):pilotIdentity(5,h.versionKey)
})));
export function decideFifth(g:Game,version:string,variant=0){
  const v=perspective(g,g.prompt!.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft && index>=0)return v.actions[index];
  const q=v.prompt;
  if(q?.kind==="pick" && /^(矫诏|殚心|清弦|绝响|残韵|忠鉴|才识|妙略|迎驾|灌沙|急御|屯田|凿险|急袭)/.test(q.title)){
    if(version==="msgs-2752-classic" && variant===81 && q.title.startsWith("才识"))return v.actions.at(-1)!;
    if(q.title.startsWith("才识") && variant%2 && q.options.length===3)return v.actions[1];
    if(q.title.startsWith("忠鉴 · 同色") && variant%2 && q.options.length>2)return v.actions[1];
    if(q.title.startsWith("殚心") && variant%2)return v.actions[1];
    if(q.title==="妙略" && variant===77){
      const n=v.events.filter(e=>e.type==="skill" && e.origin?.skillId==="sk-14287" && e.origin.branchId!=="opening").length;
      return v.actions[[0,1,4,6,5,2][n%6]];
    }
    if(q.title.startsWith("妙略"))return v.actions[variant%7];
    return v.actions[0];
  }
  if(version==="msgs-2752-classic" && variant===81 && g.revision===353)return v.actions.find(a=>a.type==="end")!;
  const skill=v.actions.find(a=>a.type==="activate" && a.name.startsWith("msgs-") && (a.name.startsWith(version+"/")));
  if(skill)return skill;
  if(version==="msgs-2889-classic"){
    const use=v.actions.find(a=>(a.type==="play" || a.type==="respond") && a.as);
    if(use)return use;
  }
  return chooseBotAction(v);
}
export function fifthAt(key:string,pairs:boolean,seed:number,stop:number,variant=0){
  const entry=cases.find(c=>c.versionKey===key && c.pairs===pairs)!;
  let m=newMatch(entry.mode,seed);
  while(m.state.revision<stop)m=submit(m,decideFifth(m.state,key,variant));
  return m;
}
