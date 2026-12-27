import type {Game} from "../model.ts";
import {jingxieRegistry,jingxieTraits,maJunLionIdentity,maJunVineIdentity,maJunRescueIdentity} from "./jingxie-overlay.ts";

/** Exact physical ♣A; the existing Silver Lion damage cap is unchanged.
 * Only a valid issued overlay in the explicit v4 trial grants additional loss draws.
 * Caller must establish actual armor-slot departure and unsuppressed armor. */
export function upgradedLion(g:Game,id:number){
 if(g.scenario.id!==maJunLionIdentity&&g.scenario.id!==maJunVineIdentity&&g.scenario.id!==maJunRescueIdentity||id!==153||!g.jingxie?.entries.some(e=>e.card===id))return false;
 const r=jingxieRegistry(g.scenario.cards);
 if(jingxieTraits(r,g.jingxie,id,g.revision,g.players.length)?.kind!=="lion")throw Error("Invalid live Jingxie Lion profile");
 return true;
}
