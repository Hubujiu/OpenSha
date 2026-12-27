import type {Game,Player} from "../model.ts";
import type {Suit} from "../cards.ts";
import {jingxieRegistry,jingxieTraits,maJunShieldIdentity,maJunBaguaIdentity,maJunLionIdentity,maJunVineIdentity,maJunRescueIdentity} from "./jingxie-overlay.ts";

/** Actual effective material suits, never the upgraded display label.
 * Ordinary black multi-material semantics remain unchanged. A heart suit
 * is recognized only for a single physical material, never guessed from
 * mixed/red multi-material virtual cards. */
export function shieldSlashBlocked(armorActive:boolean,slash:boolean,suits:readonly Suit[],upgraded:boolean){
 if(!armorActive||!slash||!suits.length)return false;
 return suits.every(s=>s==="♠"||s==="♣") || upgraded&&suits.length===1&&suits[0]==="♥";
}
export function upgradedShield(g:Game,p:Player){
 const id=p.equipment.armor;
 if((g.scenario.id!==maJunShieldIdentity&&g.scenario.id!==maJunBaguaIdentity&&g.scenario.id!==maJunLionIdentity&&g.scenario.id!==maJunVineIdentity&&g.scenario.id!==maJunRescueIdentity)||id!==150||!g.jingxie?.entries.some(e=>e.card===id))return false;
 const r=jingxieRegistry(g.scenario.cards);
 if(jingxieTraits(r,g.jingxie,id,g.revision,g.players.length)?.kind!=="shield")throw Error("Invalid live Jingxie shield profile");
 return true;
}
