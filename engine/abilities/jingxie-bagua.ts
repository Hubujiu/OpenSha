import type {Game,Player,Judge} from "../model.ts";
import type {Suit} from "../cards.ts";
import {jingxieRegistry,jingxieTraits,maJunBaguaIdentity,maJunLionIdentity,maJunVineIdentity,maJunRescueIdentity} from "./jingxie-overlay.ts";

function activeProfile(g:Game,id:number){
 if((g.scenario.id!==maJunBaguaIdentity&&g.scenario.id!==maJunLionIdentity&&g.scenario.id!==maJunVineIdentity&&g.scenario.id!==maJunRescueIdentity)||(id!==148&&id!==149)||!g.jingxie?.entries.some(e=>e.card===id))return false;
 const r=jingxieRegistry(g.scenario.cards);
 if(jingxieTraits(r,g.jingxie,id,g.revision,g.players.length)?.kind!=="bagua")throw Error("Invalid live Jingxie Bagua profile");
 return true;
}
/** Sealed physical armor used to create this internal judgment. Caller
 * checks actual item/ignore-armor/suppression before opening its menu. */
export function baguaTicket(g:Game,p:Player):{jingxieBagua?:number}{
 const id=p.equipment.armor;return id!==undefined&&activeProfile(g,id)?{jingxieBagua:id}:{};
}
/** At the actual selected judge-start boundary, source must still be the
 * installed exact armor and enabled. After this the authorized judgment
 * survives retrial/physical transfer, rather than rechecking the slot. */
export function verifyBaguaStart(g:Game,j:Judge,armor:string|undefined){
 if(j.jingxieBagua===undefined)return;
 if(j.reason!=="八卦阵"||armor!=="八卦阵"||j.attack?.ignoreArmor||g.players[j.actor]?.equipment.armor!==j.jingxieBagua||!activeProfile(g,j.jingxieBagua))throw Error("Invalid Jingxie Bagua judge receipt");
}
export function baguaSuccess(upgraded:boolean,suit:Suit){return upgraded?suit!=="♠":suit==="♥"||suit==="♦";}
export function resolveBagua(g:Game,j:Judge,suit:Suit){
 if(j.jingxieBagua!==undefined&&(j.reason!=="八卦阵"||!activeProfile(g,j.jingxieBagua)))throw Error("Invalid sealed Jingxie Bagua judgment");
 return baguaSuccess(j.jingxieBagua!==undefined,suit);
}
