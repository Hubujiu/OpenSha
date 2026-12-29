import {accountOwner} from "./training.ts";
import type { Game,Player } from "../model.ts";
import type { Seat } from "../cards.ts";

// 0 absorb damage, 1 skip a draw, 2 pay life, 3 redeem that payment,
// 4 transfer, 5 cancel a pending transfer when a participant dies.
export type FruitChange={kind:0|1|2|3|4|5;actor:Seat;target:Seat};

export function noteFruit(g:Game,p:Player,kind:FruitChange["kind"],target=p.seat){
  (g.tokens??=[]).push({kind,actor:p.seat,target});
}

export function pendingFruit(g:Game) {
  for(const e of g.stack)if(e.kind==="provision" && e.name==="授橘")return e.target;
  return null;
}

export function validTokens(g:Game,t:Game) {
  const issuer=g.players.find(p=>accountOwner(g,p,"tokenSupply") && !p.silenced && p.life!=="dead");
  let pending=pendingFruit(g);
  const counts=g.players.map(p=>p.oranges??0);
  let credits=issuer?t.changes[issuer.seat].filter(d=>d.kind===1 && d.amount===1).length:0;
  for(const {kind,actor,target} of t.tokens??[]) {
    if(!g.players[actor] || !g.players[target])return false;
    if(kind===0){
      if(!issuer || target!==actor || !counts[actor])return false;
      counts[actor]--;
      continue;
    }
    if(kind===3 || kind===5){
      if(actor===target || pending!==target || !accountOwner(g,g.players[actor],"tokenSupply"))return false;
      pending=null;
      if(kind===3)counts[target]++;
      else if(t.players[actor].life!=="dead" && t.players[target].life!=="dead")return false;
      continue;
    }
    if(issuer?.seat!==actor || g.players[target].life==="dead")return false;
    if(kind===1){
      if(target!==actor || counts[actor])return false;
      counts[actor]=1;
    }else if(kind===2){
      if(actor===target || pending!==null || !credits)return false;
      credits--;
      pending=target;
    }else if(kind===4){
      if(actor===target || !counts[actor])return false;
      counts[actor]--;
      counts[target]++;
    }else return false;
  }
  return pending===pendingFruit(t) && counts.every((v,i)=>v===(t.players[i].oranges??0));
}
