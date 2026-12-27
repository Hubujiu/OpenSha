import type {Game,Option,Use,Attack} from "../model.ts";
import {ballot,owner,publish,loyalty} from "./pilot-contract.ts";
import {publicName} from "../rules.ts";
import type {Loyalty,Ban,Choice,Receipt} from "./h2/zhongyong.ts";
import {zhongyong,nextSlash} from "./h2/zhongyong.ts";

type Capture=Receipt & {virtual:boolean;invalid:number[]};
export type LoyaltyState={window:Loyalty;ban:Ban;pending:Capture[]};
export type LoyaltyEffect={kind:"collectSlash";card:number}|{kind:"loyalty";choice?:Choice};

export function startLoyalty(g:Game,actor:number){
  const turn=g.turn.number;
  g.loyalty={window:{actor,versionKey:loyalty.versionKey,turn,openingRevision:g.revision},
    ban:{actor,turn,cards:g.loyalty?.ban.turn===turn?g.loyalty.ban.cards.slice():[]},pending:[]};
}
export function openSlash(g:Game,u:Use){
  const state=g.loyalty;
  if(!state || !owner(g,g.players[u.actor],loyalty) || g.turn.phase!=="play")return;
  nextSlash(g,state.window,u);
  state.pending.push({revision:g.revision,seq:g.sequence+1,slash:u,targets:[],responses:[],virtual:false,invalid:[]});
  g.stack.push({kind:"collectSlash",card:u.card});
}
function current(g:Game,actor:number,card:number){
  const top=g.loyalty?.pending.at(-1);
  return top && top.slash.actor===actor && top.slash.card===card?top:undefined;
}
export function recordTarget(g:Game,u:Use){
  const r=current(g,u.actor,u.card);
  if(r && u.target!=null && !r.targets.includes(u.target))r.targets.push(u.target);
}
export function recordDefense(g:Game,a:Attack,dodge?:Use){
  const r=current(g,a.source,a.card);
  if(!r || !r.targets.includes(a.target))return;
  if(dodge)r.responses.push({actor:a.target,dodge});
  else r.virtual=true;
}

const costs=(u:Use)=>u.materials??[u.card];
export function receiptCards(g:Game){
  const top=g.loyalty?.pending.at(-1);
  return {slash:top?costs(top.slash).filter(i=>g.resolving.includes(i)):[],
    dodges:top?top.responses.flatMap(d=>costs(d.dodge)).filter(i=>!top.invalid.includes(i)&&g.discardPile.includes(i)):[],
    aims:top?.targets??[]};
}
export function resolveLoyalty(g:Game,e:LoyaltyEffect){
  const state=g.loyalty,r=state?.pending.at(-1);
  if(!state || !r)throw Error("Missing slash receipt");
  const actor=r.slash.actor;
  if(e.kind==="collectSlash"){
    if(r.slash.card!==e.card)throw Error("Wrong slash receipt");
    const {slash,dodges}=receiptCards(g);
    const options:Option[]=[];
    if(!r.responses.length && !r.virtual && slash.length){
      options.push({label:"获得杀",priority:1,steps:[{kind:"loyalty",choice:{kind:"keep"}}]});
    }else if(dodges.length){
      options.push({label:"获得闪",priority:1,steps:[{kind:"loyalty",choice:{kind:"take"}}]});
      for(const p of g.players)if(p.seat!==actor && p.life==="alive" && !r.targets.includes(p.seat)){
        if(slash.length)options.push({label:"获得闪，赠杀给"+publicName(p),target:p.seat,
          steps:[{kind:"loyalty",choice:{kind:"take",giveTo:p.seat}}]});
        options.push({label:"赠闪给"+publicName(p),target:p.seat,
          steps:[{kind:"loyalty",choice:{kind:"pass",to:p.seat}}]});
      }
    }
    if(!options.length || !owner(g,g.players[actor],loyalty)){state.pending.pop();return}
    ballot(g,loyalty,actor,"选择去向",[...options,{label:"放弃",steps:[{kind:"loyalty"}]}]);
    return;
  }
  state.pending.pop();
  if(!e.choice)return;
  // Nested follow-up attacks close in reverse order. The pending stack
  // consumes each receipt once, independent of the order it was opened.
  const window={...state.window,last:undefined};
  const receipt={...r,revision:g.revision,responses:r.responses.map(d=>({...d,
    dodge:{...d.dodge,materials:costs(d.dodge).filter(id=>!r.invalid.includes(id))}}))};
  const branch=zhongyong(g,window,state.ban,receipt,e.choice);
  if(!branch)throw Error("Unavailable loyalty material");
  state.window=window;
  publish(g,actor,loyalty,branch);
}
