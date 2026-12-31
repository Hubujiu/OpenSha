import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {act,chooseBotAction,createGame,perspective,legalActions} from "../engine/index.ts";
import {laboratory} from "../standard/lab.ts";
import {bench} from "./lab.ts";
import {pass} from "./position.ts";

test("An empty stock does not make the bot use the same draw or recast card forever",()=>{
  for(const card of ["无中生有","铁索连环"]){
    let g=bench(["张飞","吕布"],[[card,card]]);
    g.players[1].hand=g.drawPile.splice(0);
    const first=g.players[0].hand[0];
    for(let i=0;i<2;i++){
      const action=chooseBotAction(perspective(g,0));
      expect(action.type).toBe(card==="铁索连环"?"recast":"play");
      g=act(g,action);
      while(g.prompt?.kind==="counter")g=pass(g);
    }
    expect(g.players[0].hand).toContain(first);
    expect(g.players[0].hand).toHaveLength(card==="铁索连环"?2:1);
    const view=perspective(g,0);
    expect(legalActions(g).some(a=>(a.type==="recast" || a.type==="play") && a.card===first)).toBe(true);
    const next=chooseBotAction(view);
    if(card==="铁索连环")expect(next.type==="recast").toBe(false);
    else expect(next.type).toBe("end");
  }
});

test("Seed 2467 clears the shield versus stockpiling stalemate without disabling legal plays",async()=>{
  let g=createGame(laboratory(["陈到","陆绩","夏侯惇","甘夫人"],{captain:0}),2467);
  let stored=0;
  while(g.result===null && g.revision<1200){
    const v=perspective(g,g.prompt!.actor);
    stored=Math.max(stored,v.storage.length);
    g=act(g,chooseBotAction(v));
    if(g.revision%32===0)await yieldBetweenActions();
  }
  expect(g.result===null).toBe(false);
  expect(stored<=4).toBe(true);
});

test("Seed 500 can finish a defensive endgame with two repeatable healing abilities",async()=>{
  let g=createGame(laboratory(["刘备","周瑜","孟获","甘夫人","华佗"],{captain:0}),500);
  while(g.result===null && g.revision<1800){
    g=act(g,chooseBotAction(perspective(g,g.prompt!.actor)));
    if(g.revision%32===0)await yieldBetweenActions();
  }
  expect(g.result===null).toBe(false);
});

test("Seed 2283 can replace an early weapon through a long recovery duel",async()=>{
  let g=createGame(laboratory(["张昭张纮","孟获","许褚","许攸","贾诩","孙坚"],{captain:0}),2283);
  while(g.result===null && g.revision<1800){
    g=act(g,chooseBotAction(perspective(g,g.prompt!.actor)));
    if(g.revision%32===0)await yieldBetweenActions();
  }
  expect(g.result===null).toBe(false);
});
