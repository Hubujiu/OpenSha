import * as mode from './mode.mjs';
import * as use from './use.mjs';
import * as events from './events.mjs';
import * as cards from './cards.mjs';
const registry={use,mode,other:mode,card:cards,entity:cards,privacy:cards,outside:cards,event:events,order:events,dispatch:events};
export const changes={...mode.changes,...use.changes,...cards.changes,...events.changes};
export function classify(r,reason){
 return [...new Set(registry[r.gap].classify(reason))];
}
