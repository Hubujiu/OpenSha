import type { Game,Player } from "../model.ts";
import type { Seat } from "../cards.ts";
import { has } from "./loadout.ts";
import { detach,pick } from "../zones.ts";
import { receive } from "../movement.ts";
import { announce,omit,others,targetOption } from "./jobs.ts";

export type Camp={owner:Seat;holder:Seat};
export type CampEvent={owner:Seat;holder:Seat;kind:0|1|2|3;start:number};
export type CampJob={kind:"camp";actor:Seat;target?:Seat;collect?:boolean};

function log(g:Game,c:Camp,kind:CampEvent["kind"]) {
  (g.camps??=[]).push({...c,kind,start:g.transfers.length});
}

export function enterCamp(g:Game,p:Player){
  if(!g.camp && has(p,"劫营")){
    g.camp={owner:p.seat,holder:p.seat};
    log(g,g.camp,0);
    announce(g,p.seat,"劫营");
  }
}

export function releaseCamp(g:Game,p:Player){
  if(g.camp && (g.camp.owner===p.seat || g.camp.holder===p.seat && p.life==="dead")){
    log(g,g.camp,3);
    delete g.camp;
  }
}

export function camp(g:Game,e:CampJob) {
  const c=g.camp,p=g.players[e.actor];
  if(!c || c.holder!==e.actor || p.life!=="alive")return;
  const owner=g.players[c.owner];
  if(e.collect){
    if(owner===p)return;
    // The entitlement is consumed even with no cards. This is a gain
    // from the entire hand, never a voluntary gift or public reveal.
    log(g,c,2);
    delete g.camp;
    announce(g,c.owner,"劫营");
    const cards=p.hand.slice();
    for(const id of cards)receive(g,owner,id,detach(g,p,id,id===cards[0]));
    return;
  }
  if(owner!==p || !has(p,"劫营"))return;
  if(e.target==null){
    const opts=others(g,p).map(t=>targetOption(t,[{...e,target:t.seat}],t.team===p.team?-1:t.hand.length+1));
    if(opts.length)pick(g,p.seat,"劫营 · 移交营",[...opts,omit]);
  }else{
    g.camp={owner:c.owner,holder:e.target};
    log(g,g.camp,1);
    announce(g,e.actor,"劫营");
  }
}
