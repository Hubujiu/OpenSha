import type {Game,Player} from "../model.ts";
import {suppressedArmor} from "./loadout.ts";
import {jingxieRegistry,jingxieTraits,maJunVineIdentity} from "./jingxie-overlay.ts";

/** Publisher specifies preventing entry, not forcing an already linked
 * wearer to unlink. Exact upgraded physical armor only; ordinary Vine
 * card effects are still handled by validateTarget and damage. */
export function blocksVineLink(g:Game,p:Player){
 const id=p.equipment.armor;
 if(g.scenario.id!==maJunVineIdentity||p.linked||p.life!=="alive"||suppressedArmor(g,p)||(id!==151&&id!==152)||!g.jingxie?.entries.some(e=>e.card===id))return false;
 const r=jingxieRegistry(g.scenario.cards);
 if(jingxieTraits(r,g.jingxie,id,g.revision,g.players.length)?.kind!=="vine")throw Error("Invalid live Jingxie Vine profile");
 return true;
}
