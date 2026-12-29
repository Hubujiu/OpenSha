import {expect,test} from "nsh/test";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
import {newMatch,submit,encode,restore,act,legalActions,checkState} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotRoster} from "../engine/generated.ts";
import {zhouClassic} from "../engine/abilities/zhou-classic-binding.ts";
import {zhouDecision,runZhouHeadless} from "./zhou-classic-trial.ts";
import {take,equip,choose,play,respond} from "./position.ts";
function position(){let m=newMatch(pilotIdentity(5,zhouClassic),1);while(m.state.draft)m=submit(m,zhouDecision(m.state,"self"));const g=m.state;
  expect(g.players[g.turn.seat].general?.versionKey).toBe(zhouClassic);expect(g.turn.seat).toBe(0);
  g.drawPile=g.scenario.cards.map((_,id)=>id);g.discardPile=[];g.resolving=[];
  for(const p of g.players){p.hand=[];p.equipment={};p.delays=[];p.storage=[];p.fields=[];}
  return g;
}
test("Classic Zhou Cang has exact separate binding and 33 previous versions retained",async()=>{
  assertPilotRosterContract();
  for(const [i,row] of pilotRoster.slice(0,33).entries()){const cfg=pilotIdentity(5,row.name),m=newMatch(cfg,0);expect(cfg.identity!.generals.at(-1)?.versionKey).toBe(row.name);expect(encode(restore(cfg,encode(m)))).toBe(encode(m));if(i%8===7)await new Promise<void>(r=>setTimeout(r,0));}
  const cfg=pilotIdentity(5,zhouClassic),h=cfg.identity!.generals.at(-1)!;
  expect(h).toMatchObject({versionKey:zhouClassic,revision:41579,hp:4,name:"周仓",skills:[zhouClassic+"/sk-2971"]});
  expect(pilotIdentity(5,"msgs-2973-classic").identity!.generals.at(-1)?.skills).toEqual(["msgs-2973-classic/sk-4835"]);
  expect(()=>pilotIdentity(5,"周仓")).toThrow();expect(()=>pilotIdentity(4,zhouClassic)).toThrow();expect(()=>pilotIdentity(5,zhouClassic,"{}")).toThrow();
  const wrong={...h,revision:0};expect(()=>newMatch({...cfg,identity:{...cfg.identity!,generals:[...cfg.identity!.generals.slice(0,-1),wrong]}},2)).toThrow();
});
test("[sk-2971] Classic ZhongYong actual game transfers three dodges, pays follow-up Slash to recipient",async()=>{
  const r=(await runZhouHeadless(0,"gift")).summary;
  expect(r.moves).toBe(319);expect(r.offers).toBe(3);expect(r.gift).toBe(3);expect(r.follow).toBe(1);expect(r.self).toBe(0);expect(r.voice).toBe(3);
  expect(r.restoreOffer+r.restoreFollow).toBe(2);expect(r.stale).toBe(r.moves);expect(r.foreign).toBe(r.moves);
});
test("Classic ZhongYong actual separate self acquisition, no self Slash",async()=>{
  const r=(await runZhouHeadless(0,"self")).summary;
  expect(r.moves).toBe(315);expect(r.self).toBe(2);expect(r.gift+r.follow).toBe(0);expect(r.voice).toBe(2);
});
test("Classic ZhongYong declines physical Dodge, settles without false voice",async()=>{
  const r=(await runZhouHeadless(0,"decline")).summary;
  expect(r.moves).toBe(350);expect(r.decline).toBe(1);expect(r.self+r.gift+r.follow+r.voice).toBe(0);expect(r.death).toBe(1);
});
test("Classic ZhongYong gifted Dodge recipient and optional follow-up refusal",async()=>{
  const r=(await runZhouHeadless(0,"declineFollow")).summary;
  expect(r.moves).toBe(372);expect(r.gift).toBe(1);expect(r.declineFollow).toBe(1);expect(r.follow).toBe(0);expect(r.voice).toBe(1);expect(r.restoreFollow).toBe(1);
});
test("Classic ZhongYong actual virtual Bagua dodge and miss without physical dodge cannot reclaim",()=>{
  let g=position();g.players[0].hand=[take(g,"杀")];equip(g,1,"八卦阵");g.drawPile.push(take(g,"桃"));checkState(g);
  g=choose(play(g,"杀",1));expect(g.prompt?.kind!=="pick"||!g.prompt.title.startsWith("忠勇")).toBe(true);
  expect(g.events.some(e=>e.type==="skill"&&e.origin?.versionKey===zhouClassic)).toBe(false);checkState(g);
  let h=position();h.players[0].hand=[take(h,"杀")];checkState(h);h=play(h,"杀",1);
  while(h.prompt?.kind==="rescue")h=act(h,legalActions(h).at(-1)!);
  expect(h.prompt?.kind!=="pick"||!h.prompt.title.startsWith("忠勇")).toBe(true);expect(h.events.some(e=>e.type==="skill"&&e.origin?.versionKey===zhouClassic)).toBe(false);
});
test("Classic ZhongYong two physical Halberd dodges, separate receipts and original defenders excluded",()=>{
  let g=position();g.players[0].hand=[take(g,"杀")];equip(g,0,"方天画戟");g.players[1].hand=[take(g,"闪")];g.players[4].hand=[take(g,"闪")];checkState(g);
  const a=legalActions(g).find(a=>a.type==="play"&&a.target===1&&a.extra?.length===1&&a.extra.includes(4));if(!a)throw Error("no two target Slash");
  g=act(g,a);const seen:number[]=[];
  for(let i=0;i<2;i++){
    expect(g.prompt?.kind).toBe("evade");g=respond(g,"闪");const q=g.prompt;
    if(q?.kind!=="pick"||q.title!=="忠勇 · 交闪")throw Error("missing actual classic receipt");
    const s=q.options[0].steps[0];if(s.kind!=="zhouClassic")throw Error("wrong receipt");seen.push(s.receipt.defender);
    expect(q.options.some(o=>o.target===s.receipt.defender)).toBe(false);
    g=act(g,zhouDecision(g,"self"));
  }
  expect(seen.sort()).toEqual([1,4]);expect(g.players[0].hand.length).toBe(2);checkState(g);
});
