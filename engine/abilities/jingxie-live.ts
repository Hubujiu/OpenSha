import type {Game,Player,Action} from "../model.ts";
import {emptyOverlay,effective,validOverlay} from "./physical-overlay.ts";
import {jingxieChoices,planJingxie,resolveJingxie,jingxieRegistry,jingxieKey,maJunVersion,jingxieTraits} from "./jingxie-overlay.ts";
import {emit,pick} from "../zones.ts";
import type {Card} from "../cards.ts";
export const upgradedCrossbow=(g:Pick<Game,"jingxie">,id:number|undefined)=>id!==undefined&&(id===135||id===136)&&!!g.jingxie?.entries.some(e=>e.card===id);
export function jingxieAvailable(g:Game,p:Player){return g.prompt?.actor===p.seat&&jingxieChoices(g,g.jingxie??emptyOverlay(),"crossbow").length>0;}
/** Use only after the ordinary legal-menu and kernel authorization have accepted activation. */
export function openCrossbow(previous:Game,g:Game,a:Action){
 const plan=planJingxie(previous,previous.jingxie??emptyOverlay(),a,"crossbow");
 if(!plan||g.revision!==previous.revision+1)throw Error("Invalid Jingxie activation");
 g.jingxieTicket=plan.ticket;g.stack.push({kind:"resume"});pick(g,a.actor,"精械 · 强化连弩",[...plan.options]);
}
export function resolveCrossbow(previous:Game,g:Game,a:Action){
 const ticket=previous.jingxieTicket;
 if(!ticket)return false;
 const result=resolveJingxie(previous,previous.jingxie??emptyOverlay(),ticket,a,"crossbow");
 if(!result||g.revision!==previous.revision+1)throw Error("Invalid Jingxie response");
 delete g.jingxieTicket;
 if(result.kind==="upgrade"){
  g.jingxie=result.overlay;emit(g,{type:"reveal",actor:result.reveal.actor,card:result.reveal.card});
  emit(g,{type:"skill",actor:a.actor,name:"精械",origin:{versionKey:maJunVersion,skillId:"sk-2458",sourceId:"printed",branchId:"upgrade"}});
 }
 return true;
}
export function liveCrossbowCard(g:Pick<Game,"scenario"|"jingxie"|"revision"|"players">,id:number):Card{
 const base=g.scenario.cards[id];if(!upgradedCrossbow(g,id))return base;
 const r=jingxieRegistry(g.scenario.cards),s=g.jingxie!;
 if(jingxieTraits(r,s,id,g.revision,g.players.length)?.kind!=="crossbow")throw Error("Invalid live Jingxie profile");
 return effective(r,s,id,g.revision,g.players.length).card;
}
export {jingxieKey};

export function projectCrossbow(g:Game){
 const overlay=g.jingxie,ticket=g.jingxieTicket;
 if(overlay){const r=jingxieRegistry(g.scenario.cards);if(!validOverlay(r,overlay,g.revision,g.players.length)||overlay.entries.some(e=>e.card!==135&&e.card!==136))throw Error("Invalid live crossbow ledger");}
 if(ticket&&ticket.scope!=="crossbow")throw Error("Invalid live crossbow ticket");
 return {issued:overlay?.entries.map(e=>({card:e.card,issuer:e.issuer,stamp:e.at}))??[],offer:ticket?.ids.slice()??[]};
}
