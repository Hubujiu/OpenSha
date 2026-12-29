import {expect,test} from "nsh/test";
import {chooseBotAction,legalActions,newMatch,perspective,submit} from "../engine/index.ts";
import type {Match} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {chunDecision} from "./h4b-chun-policy.ts";
import {chunRange} from "../engine/abilities/h4b-chun-binding.ts";

const fresh=(m:Match,n:Match)=>n.state.events.filter(e=>e.seq>m.state.sequence);
const pick=(m:Match,i=0)=>submit(m,legalActions(m.state).at(i)!);

test("[sk-2476] 缮甲弃锦囊不弃基本牌，只开放一次虚拟杀",()=>{
  const versionKey="msgs-2475-classic";
  let m=newMatch(pilotIdentity(5,versionKey),1);
  for(let i=0;i<30&&m.state.prompt;i++){
    const q=m.state.prompt;
    if(q.kind==="pick"&&q.title==="缮甲 · 使用一张杀"){
      const g=m.state,paid=g.events.filter(e=>e.type==="discard"&&e.actor===q.actor);
      const kinds=paid.flatMap(e=>e.type==="discard"&&e.card!==null?[g.scenario.cards[e.card].family]:[]);
      expect(kinds).toHaveLength(3);
      expect(kinds.includes("基本")).toBe(false);
      expect(kinds.some(x=>x==="锦囊"||x==="延时")).toBe(true);
      expect(g.turn.flags.includes(chunRange)).toBe(false);
      expect(g.events.at(-1)).toMatchObject({type:"skill",actor:q.actor,
        origin:{versionKey,skillId:"sk-2476",sourceId:"printed",branchId:"slash"}});
      const yes=pick(m),no=pick(m,-1);
      expect(yes.state.turn.attacks).toBe(g.turn.attacks);
      expect(fresh(m,yes).some(e=>e.type==="play"&&e.actor===q.actor&&e.as==="杀")).toBe(true);
      expect(fresh(m,no).some(e=>e.type==="play")).toBe(false);
      return;
    }
    m=submit(m,chunDecision(m.state,"slash",true));
  }
  throw Error("Missing slash-only offer");
});

test("[sk-13702] 谋刚烈先伤，来源存活且手牌相等再弃牌",()=>{
  const versionKey="msgs-13676-classic",origin={versionKey,skillId:"sk-13702",sourceId:"printed"};
  let m=newMatch(pilotIdentity(5,versionKey),9);
  for(let i=0;i<30&&m.state.prompt;i++){
    const g=m.state,q=g.prompt!,v=perspective(g,q.actor);
    if(q.kind==="pick"&&q.title==="刚烈"){
      const hit=pick(m,q.options.findIndex(o=>o.label==="造成一点伤害"));
      expect(fresh(m,hit)).toMatchObject([
        {type:"skill",actor:q.actor,origin:{...origin,branchId:"damage"}},
        {type:"damage",actor:3,source:q.actor,amount:1},
        {type:"skill",actor:q.actor,origin:{...origin,branchId:"equal-discard"}},
      ]);
      expect(hit.state.players[3].hand.length).toBe(hit.state.players[q.actor].hand.length);
      expect(hit.state.prompt).toMatchObject({kind:"pick",title:"刚烈 · 弃置"});
      const discarded=fresh(hit,pick(hit));
      expect(discarded[0]).toMatchObject({type:"skill",origin:{...origin,branchId:"discard"}});
      expect(discarded[1]).toMatchObject({type:"discard"});
      expect(discarded.some(e=>e.type==="damage")).toBe(false);
      return;
    }
    const n=g.draft?v.candidates.findIndex(c=>c.versionKey===versionKey):-1;
    m=submit(m,n>=0?v.actions[n]:g.qingBatch?.pending?v.actions[0]:chooseBotAction(v));
  }
  throw Error("Missing Ganglie offer");
});

test("[sk-12853] 势吓拼点胜利后，放弃出闪仍防止该来源的伤害",()=>{
  const versionKey="msgs-12848-classic";
  let m=newMatch(pilotIdentity(5,versionKey),2),won=false;
  for(let i=0;i<30&&m.state.prompt;i++){
    const g=m.state,q=g.prompt!,v=perspective(g,q.actor),a=v.actions;
    const n=g.draft?v.candidates.findIndex(c=>c.versionKey===versionKey):-1;
    let next=n>=0?a[n]:a.find(x=>x.type==="activate"&&x.name===versionKey+"/sk-12853");
    if(q.kind==="pick"&&q.title==="势吓 · 选择拼点角色"){
      next=a[q.options.findIndex(o=>o.target===(q.actor+1)%5)];
    }
    if(q.kind==="pick"&&q.title==="势吓 · 选择拼点手牌"){
      const ranks=q.options.map(o=>g.scenario.cards[o.card!].rank);
      next=a[ranks.indexOf(q.actor===g.qianCompare!.owner?Math.max(...ranks):Math.min(...ranks))];
    }
    const ward=g.qianWards?.[0];
    if(ward&&g.qianOutcome){
      expect(g.qianOutcome).toMatchObject({winner:ward.owner,loser:ward.source});
      won=true;
    }
    if(ward&&q.kind==="play"&&ward.source===q.actor)
      next=a.find(x=>x.type==="play"&&x.target===ward.owner&&g.scenario.cards[x.card].name.includes("杀"));
    if(ward&&q.kind==="evade"&&ward.owner===q.actor){
      expect(won).toBe(true);
      expect(g.turn.number>ward.opened).toBe(true);
      expect(a[0].type).toBe("respond");
      const pass=submit(m,a.find(x=>x.type==="pass")!);
      expect(pass.state.players[ward.owner].hp).toBe(g.players[ward.owner].hp);
      expect(pass.state.qianPrevented).toEqual([{owner:ward.owner,source:ward.source,turn:g.turn.number,amount:1}]);
      expect(fresh(m,pass)).toMatchObject([{type:"skill",actor:q.actor,
        origin:{versionKey,skillId:"sk-12853",sourceId:"printed",branchId:"prevent"}}]);
      expect(pick(m).state.qianPrevented?.length??0).toBe(0);
      return;
    }
    m=submit(m,next??chooseBotAction(v));
  }
  throw Error("Missing attack by the losing peer");
});
