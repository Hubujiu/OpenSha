import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {wangHero,wangRow,wangFireHostId} from "../../engine/abilities/wangjing-binding.ts";
import {wangRedirectOffer} from "../../engine/abilities/wangjing-redirect.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {hand,table,trash} from "../../engine/movement.ts";
const base=identity(5),scenario=sealScenario({...base,id:wangFireHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...wangHero,skills:[...wangRow.skills]}]}});
const hash=s=>createHash("sha256").update(s).digest("hex"),choose=(m,i)=>legalActions(m.state).find(a=>a.type==="choose"&&a.index===i);
const cardName=(g,a)=>a.as??g.scenario.cards[a.card]?.name,seen=new Set(),wanted=["plain","linked"];
let restores=0,negative=0,unmatched=0,skipped=0,sameColorExcluded=0;
const cold=m=>{assert.deepEqual(restore(scenario,encode(m)).state,m.state);restores++;};
const cues=(g,b)=>b.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===wangHero.versionKey&&e.origin.branchId==="redirect");
function origin(m,u,play){
 let r=newMatch(scenario,m.state.seed),found;
 for(const a of restore(scenario,encode(m)).moves){
  const before=r;r=submit(r,a);
  if(before.state.sequence<play.seq&&r.state.events.some(e=>e.seq===play.seq&&e.type==="play"&&e.actor===u.actor&&e.card===u.card&&e.target===u.target)){
   assert.equal(a.type,"play");assert.equal(a.actor,u.actor);assert.equal(a.card,u.card);assert.equal(a.target,u.target);assert.ok(!a.extra?.length&&!a.materials&&!a.as);
   assert.ok(before.state.players[u.actor].hand.includes(u.card));assert.ok(before.state.players[u.target].hand.length);
   const payment=r.state.transfers.filter(x=>x.id===u.card&&x.src===hand(u.actor)&&x.dst===table);
   assert.equal(payment.length,1);found={payment:payment[0],rev:r.state.revision,stamp:a.at,owned:before.state.players[u.actor].hand};
  }
 }
 assert.ok(found);assert.deepEqual(r.state,m.state);return found;
}
function privacy(g,actor){assert.equal(g.prompt.actor,actor);for(let i=0;i<5;i++)if(i!==actor)assert.deepEqual(perspective(g,i).prompt.options,[]);}
function badChoices(m,a){for(const bad of [{...a,actor:(a.actor+1)%5},{...a,at:a.at-1},{...a,index:m.state.prompt.options.length}]){const before=encode(m);assert.equal(trySubmit(m,bad).accepted,false);assert.equal(encode(m),before);negative++;}}
function show(m,g,u,target){
 for(let i=0;i<20&&m.state.prompt.kind==="counter";i++){m=submit(m,legalActions(m.state).find(x=>x.type==="pass"));checkState(m.state);}
 const b=m.state,q=b.prompt;
 assert.ok(q.kind==="pick"&&q.title==="火攻 · 展示手牌","real show stage");privacy(b,target);
 assert.equal(q.options.length,b.players[target].hand.length);
 assert.deepEqual(q.options.map(o=>o.card).sort(),[...b.players[target].hand].sort());
 const suits=new Set(b.players[u.actor].hand.map(id=>b.scenario.cards[id].suit));
 const suit=id=>b.scenario.cards[id].suit;
 const options=q.options.map((o,i)=>({o,i})),match=options.find(x=>suits.has(suit(x.o.card))),noMatch=options.find(x=>!suits.has(suit(x.o.card)));
 function reveal(x){
  const a=choose(m,x.i),shown=submit(m,a),events=shown.state.events.filter(e=>e.seq>b.sequence&&e.type==="reveal");
  assert.deepEqual(events.map(e=>[e.actor,e.card]),[[target,x.o.card]]);
  for(let i=0;i<5;i++)assert.ok(perspective(shown.state,i).events.some(e=>e.seq===events[0].seq&&e.type==="reveal"&&e.card===x.o.card&&e.actor===target));
  assert.ok(shown.state.players[target].hand.includes(x.o.card));
  return {shown,showCard:x.o.card,showSuit:suit(x.o.card),reveal:events[0],showChoice:a,showSha:hash(encode(shown))};
 }
 if(noMatch){
  const x=reveal(noMatch);assert.ok(!x.shown.state.events.some(e=>e.seq>b.sequence&&e.type==="damage"));assert.ok(!(x.shown.state.prompt.kind==="pick"&&x.shown.state.prompt.title.startsWith("火攻 · 弃置")));
  cold(x.shown);unmatched++;
  console.log(JSON.stringify({noMatch:true,seed:g.seed,offerRev:g.revision,target,showCard:x.showCard,showSuit:x.showSuit,resultSha:x.showSha}));
 }
 if(!match)return null;
 const x=reveal(match);badChoices(m,x.showChoice);cold(m);cold(x.shown);
 const h=x.shown.state,q2=h.prompt;assert.ok(q2.kind==="pick"&&q2.title.startsWith("火攻 · 弃置"));privacy(h,u.actor);
 const matching=h.players[u.actor].hand.filter(id=>suit(id)===x.showSuit).sort(),actual=q2.options.filter(o=>o.card!==undefined).map(o=>o.card).sort();assert.deepEqual(actual,matching);
 const color=s=>["♥","♦"].includes(s)?"red":"black";
 sameColorExcluded+=h.players[u.actor].hand.filter(id=>suit(id)!==x.showSuit&&color(suit(id))===color(x.showSuit)&&!actual.includes(id)).length;
 const idx=q2.options.findIndex(o=>o.card===matching[0]),cancel=q2.options.findIndex(o=>o.label==="放弃"),pay=choose(x.shown,idx),decline=choose(x.shown,cancel);badChoices(x.shown,pay);
 const no=submit(x.shown,decline);assert.ok(!no.state.events.some(e=>e.seq>h.sequence&&e.type==="damage"));assert.ok(no.state.players[u.actor].hand.includes(matching[0]));assert.ok(!no.state.transfers.some(e=>e.id===matching[0]));cold(no);
 let yes=submit(x.shown,pay);const discarded=yes.state.transfers.filter(e=>e.id===matching[0]&&e.src===hand(u.actor)&&e.dst===trash);
 assert.equal(discarded.length,1);assert.ok(yes.state.events.some(e=>e.seq>h.sequence&&e.type==="discard"&&e.actor===u.actor&&e.card===matching[0]));
 assert.ok(!yes.state.players[u.actor].hand.includes(matching[0]));assert.notEqual(matching[0],u.card);
 let seq=h.sequence,events=[],transfers=[];
 function observe(){events.push(...yes.state.events.filter(e=>e.seq>seq));seq=yes.state.sequence;transfers.push(...yes.state.transfers);}
 observe();
 for(let i=0;i<40&&!yes.state.result;i++){
  const k=yes.state.prompt;if(["play","discard","draft"].includes(k.kind))break;
  let a;if(["rescue","evade","duel","counter","borrow","assist"].includes(k.kind))a=legalActions(yes.state).find(x=>x.type==="pass");
  else if(k.kind==="pick")a=choose(yes,k.options.findIndex(o=>o.label==="放弃"))??choose(yes,0);
  if(!a)break;
  yes=submit(yes,a);checkState(yes.state);observe();
 }
 const hits=events.filter(e=>e.type==="damage"&&e.source===u.actor&&e.nature==="fire");
 if(!hits.length||hits[0].actor!==target)return null;
 const linked=h.players.filter(p=>p.life==="alive"&&p.linked).map(p=>p.seat),other=linked.filter(i=>i!==target);
 if(linked.includes(target)&&other.length&&!hits.slice(1).some(e=>other.includes(e.actor)))return null;
 assert.ok(!transfers.some(t=>t.id===u.card&&t.src>=3),"no duplicate declared card payment");cold(yes);
 return {target,showCard:x.showCard,showSuit:x.showSuit,showSeq:x.reveal.seq,showSha:x.showSha,payCard:matching[0],paySuit:suit(matching[0]),discard:discarded[0],linked,actualHits:hits,actualPayChoice:pay,actualCancelChoice:decline,paySha:hash(encode(yes)),cancelSha:hash(encode(no)),noDamageOnDecline:true};
}
for(let seed=0;seed<160&&(seen.size<2||unmatched===0||sameColorExcluded===0);seed++){
 let m=newMatch(scenario,seed),owner;while(m.state.prompt?.kind==="draft"){const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===wangHero.versionKey);if(i>=0)owner=g.prompt.actor;m=submit(m,i>=0?choose(m,i):chooseBotAction(v));}
 for(let n=0;n<500&&!m.state.result;n++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),step=q.kind==="pick"?q.options[0]?.steps[0]:undefined,marks=g.wangGift?.marks??[];
  if(step?.kind==="wangRedirect"){
   const u=step.use,name=cardName(g,u),kind=g.players[owner].linked&&g.players.some(p=>p.seat!==owner&&p.life==="alive"&&p.linked)?"linked":"plain";
   if(name!=="火攻"||seen.has(kind)&&unmatched>0&&sameColorExcluded>0){m=submit(m,choose(m,1));continue;}
   assert.deepEqual(u.wangTargets,[u.target]);assert.ok(u.actor!==owner&&u.actor!==u.target&&u.target!==owner&&g.resolving.includes(u.card));assert.ok(g.players[owner].hand.length&&g.players[u.target].hand.length);
   assert.ok(g.wangHolds.some(x=>x.reason==="fire-source-unconfirmed"&&x.card===u.card));
   privacy(g,owner);const a=choose(m,0),d=choose(m,1);badChoices(m,a);cold(m);
   const play=g.events.filter(e=>e.type==="play"&&e.actor===u.actor&&e.card===u.card).at(-1);assert.ok(play&&play.target===u.target);const cost=origin(m,u,play);
   const empty=structuredClone(g);empty.players[owner].hand=[];assert.equal(wangRedirectOffer(empty,u),false);assert.equal(wangRedirectOffer(structuredClone(g),{...u,wangTargets:[u.target,owner]}),false);
   const yes=submit(m,a),no=submit(m,d);assert.equal(cues(g,yes.state).length,1);assert.equal(cues(g,no.state).length,0);assert.ok(yes.state.events.some(e=>e.seq>g.sequence&&e.actor===owner&&e.type==="draw"&&e.amount===1));
   const y=show(yes,g,u,owner),z=show(no,g,u,u.target);
   if(y&&z){
    seen.add(kind);console.log(JSON.stringify({seed,step:g.revision,kind,source:u.actor,owner,original:u.target,card:u.card,cost,preSha:hash(encode(m)),accepted:y,declined:z,remainingHold:"fire-source-unconfirmed"}));
    break;
   }
   skipped++;m=no;continue;
  }
  let a;
  if(step?.kind==="wangGift"){
   if(step.stage==="target"){const opts=q.options.filter(o=>o.target!==undefined),w=opts.find(o=>o.target===(owner+4)%5)??opts.at(-1);a=choose(m,q.options.indexOf(w));}
   else{const i=q.options.findIndex(o=>o.label==="确认交给");a=choose(m,i>=0?i:0);}
  }else if(q.kind==="play"){
   const options=legalActions(g);
   if(seed%2===1&&!seen.has("linked")){
    const count=g.players.filter(p=>p.life==="alive"&&p.linked).length;
    if(!g.players[owner].linked||count<2)a=options.find(x=>x.type==="play"&&cardName(g,x)==="铁索连环"&&x.target!==null&&
      (g.players[owner].linked?[x.target,...x.extra??[]].some(i=>i!==owner&&!g.players[i].linked):[x.target,...x.extra??[]].includes(owner)&&[x.target,...x.extra??[]].every(i=>!g.players[i].linked)));
   }
   if(!a&&q.actor!==owner)a=options.find(x=>x.type==="play"&&x.target!==null&&x.target!==q.actor&&!x.extra?.length&&cardName(g,x)==="火攻"&&!x.as&&!x.materials&&marks.some(z=>z.target===x.target)&&g.players[owner].hand.length);
  }
  m=submit(m,a??chooseBotAction(v));checkState(m.state);
 }
}
console.log(JSON.stringify({scope:scenario.id,seen:[...seen],skipped,restores,negative,unmatched,sameColorExcluded,sourceScope:"unknown exact mobile Fire Attack interaction; held"}));
assert.ok(wanted.every(x=>seen.has(x))&&unmatched>0&&sameColorExcluded>0);
