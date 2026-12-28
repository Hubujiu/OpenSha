import type {Game} from "../engine/model.ts";
import {perspective,legalActions,chooseBotAction} from "../engine/index.ts";
export function decide(g:Game,key:string,policy:number){
  const q=g.prompt!,v=perspective(g,q.actor),a=legalActions(g);
  if(q.kind==="draft"){
    const i=v.candidates.findIndex(h=>h.versionKey===key);
    if(i>=0)return a[i];
  }
  const activation=a.find(a=>a.type==="activate"&&a.name.startsWith(key+"/"));
  if(activation && !(key==="msgs-1065-classic" && g.players[q.actor].hp<2))return activation;
  if(activation?.type==="activate" && g.players[q.actor].hp<2)return chooseBotAction({...v,actions:v.actions.filter(x=>x!==activation&&!(x.type==="activate" && x.name===activation.name)),advice:undefined});
  if(q.kind==="pick"){
    if(q.title.startsWith("强袭")){
      const target=q.options.findIndex(o=>o.target!==undefined&&(policy===0?o.card!==undefined:o.card===undefined));
      if(target>=0)return a[target];
      const cost=q.options.findIndex(o=>o.target!==undefined&&o.card!==undefined);
      return a[cost>=0?cost:0];
    }
    if(q.title.startsWith("驱虎 · 拼点")) {
      const sorted=q.options.map((o,i)=>({i,rank:v.scenario.cards[o.card!].rank})).sort((x,y)=>y.rank-x.rank);
      return a[(g.players[q.actor].general?.versionKey===key)===!!policy?sorted[0].i:sorted.at(-1)!.i];
    }
    if(q.title.startsWith("驱虎"))return a[0];
    if(q.title.startsWith("节命")){
      if(policy===3){
        const exact=q.options.findIndex(o=>o.target!==undefined && v.players[o.target].handSize+2===v.players[o.target].maxHp);
        if(exact>=0)return a[exact];
      }
      const best=q.options.findIndex(o=>o.target!==undefined&&v.players[o.target].handSize+2<g.players[o.target].maxHp);
      return a[best<0?0:best];
    }
    if(q.title.startsWith("天妒")||q.title.startsWith("遗计"))return a[0];
  }
  return chooseBotAction(v);
}
