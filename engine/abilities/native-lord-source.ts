import type {Game} from "../model.ts";
export type LordMenu={lord:number;turn:number;targets:number[];allies:number[]};
export type LordAsk={lord:number;target:number;turn:number;payer:number;rest:number[]};
export type LordView={menu:LordMenu[];ask:LordAsk[]};
export function lordView(g:Game):LordView{
 const q=g.prompt,empty={menu:[],ask:[]};
 if(!g.scenario.identity||g.scenario.training||g.turn.phase!=="play")return empty;
 if(q?.kind==="pick"&&q.actor===g.turn.seat&&q.title==="激将 · 选择杀的目标"){
  if(q.options.length<2||q.options.at(-1)?.steps.length!==0)return empty;
  const targets:number[]=[];let allies:number[]|undefined;
  for(const o of q.options.slice(0,-1)){
   const [log,e]=o.steps;
   if(o.steps.length!==2||log?.kind!=="logSkill"||log.actor!==q.actor||log.name!=="激将"||
     e?.kind!=="request"||e.request.kind!=="lordAttack"||e.request.actor!==q.actor||o.target!==e.request.target||
     !e.seats.length||allies&&JSON.stringify(allies)!==JSON.stringify(e.seats))return empty;
   targets.push(e.request.target);allies=e.seats;
  }
  return {menu:[{lord:q.actor,turn:g.turn.number,targets,allies:allies??[]}],ask:[]};
 }
 if(q?.kind==="assist"&&q.request.kind==="lordAttack"&&q.request.actor===g.turn.seat)
   return {menu:[],ask:[{lord:q.request.actor,target:q.request.target,turn:g.turn.number,payer:q.actor,rest:q.rest}]};
 return empty;
}

export function zhongLordView(g:Game):LordView{
 return g.players.some(p=>p.general?.versionKey==="msgs-2593-classic")?lordView(g):{menu:[],ask:[]};
}
