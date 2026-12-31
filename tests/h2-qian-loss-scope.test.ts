import {expect,test} from "nsh/test";
import {newMatch,submit,restoreAsync,encode,perspective,chooseBotAction} from "../engine/index.ts";
import {yieldBetweenActions} from "./yield.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {detach,emit} from "../engine/zones.ts";
import {discard} from "../engine/movement.ts";
import {endChoices} from "../engine/atomic/records.ts";
import type {Game} from "../engine/model.ts";
const version="msgs-12848-classic",mode=pilotIdentity(5,version);
async function fixture(){
 let m=newMatch(mode,0);
 for(let i=0;i<500&&m.state.prompt;i++){
  const g=m.state,p=g.players[g.turn.seat];
  if(!g.draft&&p.general?.versionKey===version&&g.turn.phase==="play"&&p.hand.length){
   const saved=(await restoreAsync(mode,encode(m))).state;
   // Deliberately constructed local guard fixture, not a canonical replay.
   saved.prompt=null; saved.transfers=[]; delete saved.recordJournal?.losses;
   delete saved.recordJournal?.asked; delete saved.recordJournal?.done;
   return saved;
  }
  const q=g.prompt!,v=perspective(g,q.actor),draft=v.candidates.findIndex(h=>h.versionKey===version);
  const a=g.draft&&draft>=0?v.actions[draft]:chooseBotAction({...v,actions:v.actions.filter(a=>!(a.type==="activate"&&a.name===version+"/sk-12853"))});
  m=submit(m,a);
  if(m.state.revision%16===0)await yieldBetweenActions();
 }
 throw Error("No legal own-turn hand prefix for loss fixture");
}
function actualLoss(g:Game){const p=g.players.find(x=>x.general?.versionKey===version)!;const card=p.hand[0];discard(g,card,detach(g,p,card));emit(g,{type:"discard",actor:p.seat,card});return p;}
const prompt=(g:Game)=>g.prompt;
test("镇抚 source guard records own-turn physical discard during constructed dying fixture but end offer requires alive",async()=>{
 const g=await fixture(),p=g.players[g.turn.seat];p.life="dying";p.hp=0;
 actualLoss(g);expect(g.recordJournal?.losses?.length).toBe(1);
 expect(g.recordJournal?.losses?.[0]).toMatchObject({owner:p.seat,actor:p.seat,turn:g.turn.number,kind:"discard"});
 g.turn.phase="end";endChoices(g,p);expect(prompt(g)).toBe(null);
 p.life="alive";p.hp=1;endChoices(g,p);
 expect(prompt(g)).toMatchObject({title:"镇抚 · 选择获得护甲角色",actor:p.seat});
});
test("镇抚 event without physical transfer and off-turn physical discard are not credited",async()=>{
 const g=await fixture(),p=g.players[g.turn.seat];emit(g,{type:"discard",actor:p.seat,card:p.hand[0]});
 expect(g.recordJournal?.losses).toBe(undefined);
 g.turn.seat=(p.seat+1)%g.players.length;actualLoss(g);
 expect(g.recordJournal?.losses).toBe(undefined);
});
