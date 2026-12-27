/** Optional card priorities use only the selected player's public view.
 * No raw game, live marks, unannounced choices or stack frames enter here.
 * A neutral weight of 128 leaves the deterministic baseline untouched. */
import { publicSkills,muted } from "../abilities/loadout.ts";
import type { Perspective } from "../view.ts";
import type { Library, View } from "./language.ts";
import { listens } from "./core.ts";
import { decide } from "./permissions.ts";

export function cardAdvice(v:Perspective,book:Library) {
  if(!v.actions.length || !(listens(book,"@aiValue") || listens(book,"@aiUseful") || listens(book,"@aiOrder")))return;
  const cards=v.scenario.cards,actor=v.viewer;
  const publicView:View={
    anchor:v.turn.seat,turn:v.turn.number,extra:v.turn.extra,stopped:v.result!==null,
    stock:v.remaining+v.discarded,marks:[],extras:[],processing:[],
    people:v.players.map(p=>({
      alive:p.life!=="dead",hp:p.hp,cap:p.maxHp,hand:p.handSize,general:p.general?.name??"",
      partner:p.partner?.name??"",equipment:Object.values(p.equipment).map(id=>cards[id].name),
      linked:p.linked,faceDown:p.faceDown,skills:publicSkills(p),silenced:muted(p),
    })),
  };
  return v.actions.map(a=>{
    if(!("card" in a))return 0;
    const x=("as" in a && a.as?cards.find(c=>c.name===a.as):undefined)??cards[a.card];
    const target=a.type==="play"?a.target:null;
    const weight=(point:"@aiValue"|"@aiUseful"|"@aiOrder")=>!listens(book,point)?0:
      decide(book,publicView,point,actor,target,x,128,0,255)-128;
    if(a.type==="discard")return -weight("@aiValue");
    return weight(a.type==="respond"?"@aiUseful":"@aiOrder");
  });
}
