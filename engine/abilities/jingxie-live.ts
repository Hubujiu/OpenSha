import type {Game,Player,Action} from "../model.ts";
import {emptyOverlay,effective,validOverlay} from "./physical-overlay.ts";
import {jingxieChoices,planJingxie,resolveJingxie,jingxieRegistry,jingxieKey,maJunVersion,jingxieTraits,maJunShieldIdentity,maJunBaguaIdentity,maJunLionIdentity,maJunVineIdentity,maJunRescueIdentity} from "./jingxie-overlay.ts";
import {emit,pick} from "../zones.ts";
import type {Card} from "../cards.ts";
const scope=(g:Pick<Game,"scenario">)=>g.scenario.id===maJunVineIdentity||g.scenario.id===maJunRescueIdentity?"crossbow-shield-bagua-lion-vine" as const:g.scenario.id===maJunLionIdentity?"crossbow-shield-bagua-lion" as const:g.scenario.id===maJunBaguaIdentity?"crossbow-shield-bagua" as const:g.scenario.id===maJunShieldIdentity?"crossbow-shield" as const:"crossbow" as const;
export const upgradedCrossbow=(g:Pick<Game,"jingxie">,id:number|undefined)=>id!==undefined&&(id===135||id===136)&&!!g.jingxie?.entries.some(e=>e.card===id);
export function jingxieAvailable(g:Game,p:Player){return g.prompt?.actor===p.seat&&jingxieChoices(g,g.jingxie??emptyOverlay(),scope(g)).length>0;}
/** Use only after the ordinary legal-menu and kernel authorization have accepted activation. */
export function openCrossbow(previous:Game,g:Game,a:Action){
 const plan=planJingxie(previous,previous.jingxie??emptyOverlay(),a,scope(previous));
 if(!plan||g.revision!==previous.revision+1)throw Error("Invalid Jingxie activation");
 g.jingxieTicket=plan.ticket;g.stack.push({kind:"resume"});pick(g,a.actor,scope(previous)==="crossbow"?"精械 · 强化连弩":"精械 · 强化器械",[...plan.options]);
}
export function resolveCrossbow(previous:Game,g:Game,a:Action){
 const ticket=previous.jingxieTicket;
 if(!ticket)return false;
 const result=resolveJingxie(previous,previous.jingxie??emptyOverlay(),ticket,a,scope(previous));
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
 const rescueEnabled=g.scenario.id===maJunRescueIdentity,q=g.prompt;const rescueOffer:number[]=[];
 if(q?.kind==="pick"&&q.options.some(o=>o.steps.some(e=>e.kind==="jingxieDying"))){
  if(!rescueEnabled||q.options.length<2)throw Error("Invalid Jingxie dying menu");
  for(const [i,o] of q.options.entries()){
   const e=o.steps[0],last=i===q.options.length-1;
   if(o.steps.length!==1||e.kind!=="jingxieDying"||e.actor!==q.actor||e.at!==g.revision||e.card!==(last?null:o.card)||(!last&&o.card===undefined)||last&&o.card!==undefined)throw Error("Invalid sealed dying recast choice");
   if(!last)rescueOffer.push(o.card!);
  }
 }
 const vineEnabled=scope(g)==="crossbow-shield-bagua-lion-vine",lionEnabled=vineEnabled||scope(g)==="crossbow-shield-bagua-lion",baguaEnabled=lionEnabled||scope(g)==="crossbow-shield-bagua",shieldEnabled=scope(g)!=="crossbow";
 if(overlay){const r=jingxieRegistry(g.scenario.cards);if(!validOverlay(r,overlay,g.revision,g.players.length)||overlay.entries.some(e=>e.card!==135&&e.card!==136&&(!shieldEnabled||e.card!==150)&&(!baguaEnabled||e.card!==148&&e.card!==149)&&(!lionEnabled||e.card!==153)&&(!vineEnabled||e.card!==151&&e.card!==152)))throw Error("Invalid live Jingxie ledger");}
 if(ticket&&ticket.scope!==scope(g))throw Error("Invalid live Jingxie ticket");
 // Preserve the v1 projected frame and replay hashes byte-for-byte: the
 // new mode marker is present only on the new explicit trial scenario.
 return {issued:overlay?.entries.map(e=>({card:e.card,issuer:e.issuer,stamp:e.at}))??[],offer:ticket?.ids.slice()??[],...(shieldEnabled?{shieldEnabled:true as const}:{}),...(baguaEnabled?{baguaEnabled:true as const}:{}),...(lionEnabled?{lionEnabled:true as const}:{}),...(vineEnabled?{vineEnabled:true as const}:{}),...(rescueEnabled?{rescueEnabled:true as const,rescueOffer}:{})};
}
