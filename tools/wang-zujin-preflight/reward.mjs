import assert from "node:assert/strict";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangRewardHostId} from "../../engine/abilities/wangjing-binding.ts";
import {checkWangReward} from "../../engine/abilities/wangjing-reward.ts";
import {newMatch,submit,restore,encode} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {hand,deck} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangRewardHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
let positive=0,negative=0,restores=0,forged=0,otherClose=0,cancel=0;
const seeds=new Set();
const choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
function cold(m){assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;}
function policy(m,harm,owner){
 const g=m.state,q=g.prompt,v=perspective(g,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined,marks=g.wangGift?.marks??[];
 if(step?.kind==="wangGift"){
  if(step.stage==="target"){
   const opts=q.options.filter(o=>o.target!==undefined),wanted=opts.find(o=>o.target===(owner+(harm?4:1))%5)??opts[0];
   return choose(m,q.options.indexOf(wanted));
  }
  const confirm=q.options.findIndex(o=>o.label==="确认交给");return choose(m,confirm>=0?confirm:0);
 }
 if(step?.kind==="wangRedirect")return choose(m,1);
 if(harm){
  if((q.kind==="evade"||q.kind==="duel"||q.kind==="counter")&&marks.some(t=>t.target===q.actor)&&g.players[q.actor].hp>1){
   const pass=legalActions(g).find(a=>a.type==="pass");if(pass)return pass;
  }
  if(q.kind==="play"&&q.actor!==owner){
   const options=legalActions(g).filter(a=>a.type==="play"&&a.target!==null&&!a.extra?.length&&marks.some(t=>t.target===a.target)&&g.players[a.target].hp>1&&["杀","决斗"].includes(a.as??g.scenario.cards[a.card].name));
   if(options.length)return options[0];
  }
 }
 return chooseBotAction(v);
}
for(let seed=0;seed<36&&(positive<2||negative<2||seeds.size<2);seed++){
 let m=newMatch(scenario,seed),owner;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);
  if(i>=0)owner=g.prompt.actor;
  m=submit(m,i>=0?choose(m,i):chooseBotAction(v));
 }
 const harm=positive>=2||seed%2===1;
 for(let n=0;n<400&&!m.state.result;n++){
   const b=m.state,step=b.prompt.kind==="pick"?b.prompt.options[0]?.steps[0]:undefined;
   if(!cancel&&step?.kind==="wangGift"&&step.stage==="target"&&!b.wangGift.marks.length){
    const declined=submit(m,choose(m,b.prompt.options.length-1));assert.equal(declined.state.wangGift.marks.length,0);
    assert.equal(declined.state.wangRewards?.length??0,0);cold(declined);
    let d=declined;const turn=d.state.turn.number;
    for(let j=0;j<100&&!d.state.result&&d.state.turn.number===turn;j++)d=submit(d,chooseBotAction(perspective(d.state,d.state.prompt.actor)));
    assert.ok(d.state.result||d.state.turn.number>turn);assert.equal(d.state.wangRewards?.length??0,0);cancel++;
   }
   const action=policy(m,harm,owner),saved=m;m=submit(m,action);const g=m.state;checkState(g);
   if(g.turn.number>b.turn.number&&b.wangGift?.marks.length&&b.wangGift.marks.every(t=>t.target!==b.turn.seat)&&!(g.wangRewards?.length??0))otherClose++;
   for(const r of g.wangRewards??[]){
    assert.equal(r.target,b.wangGift.marks.find(x=>x.target===r.target).target);
    assert.ok(r.target!==owner&&r.turn>b.wangGift.marks.find(x=>x.target===r.target).turn);
    const draw=g.transfers.slice(r.start,r.stop).filter(x=>x.src===deck&&x.dst===hand(owner)).length;
    assert.equal(draw,r.reward?2:0);
    if(r.reward){assert.ok(r.hp>=r.recorded);positive++;}
    else if(r.hp<r.recorded&&r.hp>0&&b.players[owner].life==="alive"){negative++;}
    else continue;
    assert.ok(!g.wangGift.marks.some(x=>x.target===r.target&&x.turn===b.wangGift.marks.find(x=>x.target===r.target).turn));
    cold(saved);cold(m);
    const fake=structuredClone(g);fake.wangRewards.find(x=>x.target===r.target).recorded++;assert.throws(()=>checkWangReward(b,fake,action),/Wang Jing reward witness/);forged++;
    const missing=structuredClone(g);missing.wangRewards=missing.wangRewards.filter(x=>x.target!==r.target);assert.throws(()=>checkWangReward(b,missing,action),/Wang Jing reward witness/);forged++;
    seeds.add(seed);
    console.log(JSON.stringify({seed,step:g.revision,turn:r.turn,owner,target:r.target,recorded:r.recorded,atClose:r.hp,reward:r.reward,draw,removed:true}));
   }
   if(positive>=2&&negative>=2&&seeds.size>=2)break;
 }
}
console.log(JSON.stringify({positive,negative,seeds:[...seeds],restores,forged,otherClose,cancel}));
assert.ok(positive>=2&&negative>=2&&seeds.size>=2&&otherClose>0&&cancel>0);
