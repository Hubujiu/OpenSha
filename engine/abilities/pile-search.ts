import type {Game} from "../model.ts";
import {deck,move,table,receive} from "../movement.ts";
import {randomIndex,remove} from "../zones.ts";

// Search only the current draw pile. Unlike a normal draw this does not
// recycle the discard pile, even on a miss.
export function gainMatching(g:Game,actor:number,matches:(id:number)=>boolean){
  const pool=g.drawPile.filter(matches);
  if(!pool.length)return;
  const id=pool[randomIndex(g,pool.length)];
  // Account for the search in the private pile ledger. Restore every
  // skipped card in reverse order, without publishing a reveal or draw.
  const skipped=g.drawPile.splice(g.drawPile.indexOf(id)+1);
  for(let i=skipped.length-1;i>=0;i--)move(g,skipped[i],deck,table);
  remove(g.drawPile,id);
  move(g,id,deck,table);
  for(const card of skipped){
    move(g,card,table,deck);
    g.drawPile.push(card);
  }
  receive(g,g.players[actor],id,table);
  return id;
}
