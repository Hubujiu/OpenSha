// Bounded real legal menu policies for source zone and distinct payer/user.
// Original no-Zuoding-hook host diagnostic only, not certification.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {lordView} from "../engine/abilities/native-lord-source.ts";
import {lordPairOK,lordChainOK} from "../engine/abilities/native-lord-check.ts";
import {writeFileSync} from "node:fs";
const chains={cancel:[],immediate:[]},negative=[];let terminal=null;
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {def} from "../engine/zones.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),reports={},stats={};
const digest=x=>createHash("sha256").update(x).digest("hex");
for(const lane of ["lord-delegated"]){
 const needs=lane==="stored-fan"?["stored-fan-spade"]:["lord-spade","lord-nonspade","lord-decline"];
 const stat=stats[lane]={searched:0,selected:0,terminal:0,unavailable:0,steps:0,lordLiuBei:0,dragonWeapons:0,pairedEquipTurns:0,delegateMenu:0,assistWindow:0,sourceChoices:0,errors:[]}; 
 for(const seed of [11]){
   if(needs.every(k=>reports[k]))break;stat.searched++;
   let m=newMatch(mode,seed),selected=false,steps=0,pending=[],nonce=new Set();
   if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){stat.unavailable++;continue;}
   while(m.state.prompt&&steps<5000){
    const g=m.state,q=g.prompt,v=perspective(g,q.actor),p=g.players[q.actor],z=g.players.find(x=>x.general?.versionKey===ver);
    const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)},idx=v.candidates.findIndex(h=>h.versionKey===ver);
    let a,kind,source;
    if(g.draft&&idx>=0){a=v.actions[idx];selected=true;}
    else if(g.draft){
      const pref=lane==="lord-delegated"?(p.role==="主公"?["刘备"]:["赵云","关羽","张飞","黄月英","马超","诸葛亮"]):[];
      const i=pref.map(n=>v.candidates.findIndex(h=>h.name===n&&!g.players.some(x=>x.general?.name===n))).find(i=>i>=0);
      a=i===undefined?chooseBotAction(plain):v.actions[i];
    }else if(lane==="stored-fan"&&q.kind==="pick"&&q.title.startsWith("木牛流马")&&g.scenario.cards[p.equipment.weapon]?.name==="朱雀羽扇"){
      const opts=q.options,i=opts.findIndex(o=>o.card!=null&&p.hand.includes(o.card)&&g.scenario.cards[o.card]?.name==="杀"&&printed(g,p,o.card).suit==="♠"),self=opts.findIndex(o=>o.target===p.seat),finish=opts.findIndex(o=>o.label==="发动木牛流马");
      a=v.actions[finish>=0?finish:self>=0?self:i>=0?i:opts.length-1];
    }else if(lane==="stored-fan"&&q.kind==="play"&&z?.life==="alive"&&z.seat!==p.seat){
      const fan=g.scenario.cards[p.equipment.weapon]?.name==="朱雀羽扇",ox=g.scenario.cards[p.equipment.treasure]?.name==="木牛流马";
      if(fan&&ox&&!nonce.has(p.seat+"/"+g.turn.number)){stat.pairedEquipTurns++;nonce.add(p.seat+"/"+g.turn.number);}
      const act=plain.actions.find(a=>a.type==="play"&&a.as==="火杀"&&!a.materials&&p.storage.includes(a.card)&&g.scenario.cards[a.card].name==="杀"&&printed(g,p,a.card).suit==="♠"&&a.target!=null&&(!(g.zhongHurt??[]).includes(z.seat)||!(g.zhongHurt??[]).includes(a.target)));
      if(act&&!pending.some(x=>x.kind==="stored-fan-spade")){a=act;kind="stored-fan-spade";source={owner:z.seat,actor:p.seat,card:a.card,target:a.target,weapon:p.equipment.weapon,treasure:p.equipment.treasure,storage:p.storage,hand:p.hand,effective:printed(g,p,a.card).suit,raw:g.scenario.cards[a.card],turn:g.turn.number,stamp:g.revision};}
      else if(!fan)a=plain.actions.find(a=>a.type==="play"&&!a.as&&g.scenario.cards[a.card]?.name==="朱雀羽扇");
      if(!a&&!ox)a=plain.actions.find(a=>a.type==="play"&&!a.as&&g.scenario.cards[a.card]?.name==="木牛流马");
      if(!a&&fan&&ox&&p.hand.some(id=>g.scenario.cards[id].name==="杀"&&printed(g,p,id).suit==="♠"))a=plain.actions.find(a=>a.type==="activate"&&a.name==="木牛流马");
      a??=chooseBotAction({...plain,actions:plain.actions.filter(a=>a.type!=="play"||a.as||!(fan&&g.scenario.cards[a.card]?.effect?.kind==="equipment"&&g.scenario.cards[a.card]?.effect?.slot==="weapon")&&!(ox&&g.scenario.cards[a.card]?.effect?.kind==="equipment"&&g.scenario.cards[a.card]?.effect?.slot==="treasure"))});
    }else if(lane==="lord-delegated"&&q.kind==="play"&&p.role==="主公"&&p.general?.name==="刘备"&&z?.life==="alive"&&z.seat!==p.seat){
      const key="lord/"+p.seat+"/"+g.turn.number;const request=!nonce.has(key)?plain.actions.find(a=>a.type==="activate"&&a.name==="激将"):undefined;if(request){a=request;nonce.add(key);}else a=chooseBotAction({...plain,actions:plain.actions.filter(a=>a.type!=="activate"||a.name!=="激将")});
    }else if(lane==="lord-delegated"&&q.kind==="pick"&&q.title==="激将 · 选择杀的目标"){
      stat.delegateMenu++;const i=q.options.findIndex(o=>o.target!=null&&z?.life==="alive"&&(!(g.zhongHurt??[]).includes(z.seat)||!(g.zhongHurt??[]).includes(o.target)));
      a=g.revision===6?v.actions.at(-1):i>=0?v.actions[i]:v.actions.at(-1);
    }else if(lane==="lord-delegated"&&q.kind==="assist"&&q.request.kind==="lordAttack"&&z?.life==="alive"&&z.seat!==q.request.actor&&g.turn.phase==="play"&&g.turn.seat===q.request.actor){
      stat.assistWindow++;const need=(k)=>!reports[k]&&!pending.some(x=>x.kind===k),legal=plain.actions.filter(a=>a.type==="respond"&&!a.as&&!a.materials&&p.hand.includes(a.card)&&g.scenario.cards[a.card]?.name==="杀");
      const usable=!(g.zhongHurt??[]).includes(z.seat)||!(g.zhongHurt??[]).includes(q.request.target);
      if(legal.length&&usable)stat.sourceChoices++;
      const sp=usable&&need("lord-spade")?legal.find(a=>printed(g,p,a.card).suit==="♠"):undefined,other=usable&&need("lord-nonspade")?legal.find(a=>printed(g,p,a.card).suit!=="♠"):undefined;
      if(sp||other){a=sp??other;kind=sp?"lord-spade":"lord-nonspade";source={owner:z.seat,lord:q.request.actor,recipient:q.request.target,payer:p.seat,payerHero:p.general?.name,card:a.card,payerHand:p.hand,userHand:g.players[q.request.actor].hand,effective:printed(g,p,a.card).suit,raw:g.scenario.cards[a.card],turn:g.turn.number,stamp:g.revision,request:q.request};}
      else if(usable&&need("lord-decline")&&legal.length&&q.rest.length===0){a=plain.actions.find(a=>a.type==="pass");kind="lord-decline";source={owner:z.seat,lord:q.request.actor,recipient:q.request.target,payer:p.seat,payerHero:p.general?.name,payerHand:p.hand,legal:legal.map(x=>x.card),rest:q.rest,turn:g.turn.number,stamp:g.revision,request:q.request};}
      else a=chooseBotAction(plain);
    }else a=chooseBotAction(plain);
    const action=command(a);
    try{m=submit(m,a);checkState(m.state);}catch(e){stat.errors.push({seed,rev:g.revision,action,error:String(e)});console.log("DELEGATED_SOURCE_ERROR "+JSON.stringify(stat.errors.at(-1)));break;}
    steps++;
    if(seed===11&&([5,6,68,69,70].includes(g.revision))){
      const stage=({5:"activate",6:"menu-decline",68:"activate",69:"choose",70:"nonspade-immediate"})[g.revision];
      const before=project(g),after=project(m.state),events=m.state.events.filter(e=>e.seq>g.sequence).map(e=>({
        type:e.type,actor:e.actor,target:e.type==="play"?e.target??null:null,card:e.type==="play"||e.type==="respond"?e.card:0,
        name:e.type==="skill"?e.name:"",as:e.type==="play"||e.type==="respond"?e.as??"":"",seq:e.seq,turn:e.turn,
        source:e.type==="damage"?e.source??null:null,amount:e.type==="damage"?e.amount:null,nature:e.type==="damage"?e.nature:null}));
      const pair={stage,before,after,command:action,bv:lordView(g),av:lordView(m.state),events};
      console.log("LORD_IMMEDIATE_ACTUAL "+JSON.stringify({stage,revision:g.revision,command:action,bv:pair.bv,av:pair.av,events,pre:before.people.map(x=>({hp:x.hp,life:x.life,cap:x.cap,hand:x.hand})),post:after.people.map(x=>({hp:x.hp,life:x.life,cap:x.cap,hand:x.hand,changes:x.changes})),damage:after.pilot.zhongDamage,transfers:after.transfers,usage:[before.usage,after.usage],queue:after.pilot.zhongQueued,checked:after.pilot.zhongChecked,offer:after.pilot.zhongOffer,consumed:after.pilot.zhongConsumed,demand:after.demand,slashReply:after.slashReply,afterPrompt:after.prompt,afterActor:after.actor}));
      assert.ok(lordPairOK(pair),"actual "+stage+" rejected");
      chains[g.revision<10?"cancel":"immediate"].push(pair);
      assert.deepEqual(restore(mode,encode(m)).state,m.state);
    }
    if(seed===11&&g.revision===6){
      const n=project(m.state),q2=m.state.prompt,events=m.state.events.filter(e=>e.seq>g.sequence);
      assert.equal(q.title,"激将 · 选择杀的目标");assert.equal(a.index,q.options.length-1);assert.equal(n.transfers.length,0);assert.equal(events.length,0);assert.equal(n.pilot.zhongQueued.length,0);assert.equal(q2.kind,"play");assert.equal(q2.actor,q.actor);assert.deepEqual(restore(mode,encode(m)).state,m.state);
      console.log("LORD_MENU_DECLINE_ACTUAL "+JSON.stringify({seed,rev:g.revision,menu:q,action:command(a),before:project(g).people[q.actor].hand,after:n.people[q.actor].hand,transfers:n.transfers,events,queue:n.pilot.zhongQueued,next:q2,turn:n.turn,phase:n.phase}));
    }
    if(kind){
      const n=project(m.state),newEvents=m.state.events.filter(x=>x.seq>g.sequence),queued=n.pilot.zhongQueued.filter(x=>x.token===action.stamp);
      if(kind==="stored-fan-spade"){assert.ok(n.transfers.some(t=>t.id===source.card&&t.src===6+4*source.actor&&t.dst===2));assert.ok(!m.state.players[source.actor].storage.includes(source.card));assert.ok(newEvents.some(e=>e.type==="play"&&e.actor===source.actor&&e.card===source.card&&e.as==="火杀"&&e.target===source.target));assert.equal(queued.length,0);}
      else if(kind==="lord-decline"){assert.ok(!n.transfers.some(t=>source.legal.includes(t.id)&&t.src===3+4*source.payer&&t.dst===2));assert.ok(!queued.length&&!newEvents.some(e=>e.type==="play"&&e.actor===source.lord));}
      else {
       assert.notEqual(source.lord,source.payer);assert.ok(!source.userHand.includes(source.card));
       const respond=newEvents.find(e=>e.type==="respond"&&e.actor===source.payer&&e.card===source.card),play=newEvents.find(e=>e.type==="play"&&e.actor===source.lord&&e.card===source.card&&e.target===source.recipient);
       assert.ok(respond&&play&&respond.seq<play.seq&&n.transfers.some(t=>t.id===source.card&&t.src===3+4*source.payer&&t.dst===2));
       assert.equal(queued.length,kind==="lord-spade"?1:0);
      }
      assert.deepEqual(restore(mode,encode(m)).state,m.state);const row={kind,seed,source,action,moves:n.transfers,newEvents,queued,restored:true};pending.push(row);console.log("DELEGATED_SOURCE_ACTUAL "+JSON.stringify(row));
    }
   }
   if(!selected){stat.unavailable++;continue;}stat.selected++;stat.steps+=steps;
   if(m.state.players.some(x=>x.role==="主公"&&x.general?.name==="刘备"))stat.lordLiuBei++;
   if(m.state.result===null)continue;
   stat.terminal++;assert.deepEqual(restore(mode,encode(m)).state,m.state);terminal={steps,save:digest(encode(m)),result:m.state.result};assert.deepEqual(terminal,{steps:144,save:"ad1bd955f1c10a0b7955496466418f456730e123934ee0b4b144dc024a661566",result:"反贼"});console.log("LORD_MENU_DECLINE_TERMINAL "+JSON.stringify({steps,save:digest(encode(m)),result:m.state.result}));
   for(const p of pending){reports[p.kind]??={...p,steps,save:digest(encode(m)),result:m.state.result};console.log("DELEGATED_SOURCE_TERMINAL "+JSON.stringify(reports[p.kind]));}
 }
}
console.log("DELEGATED_SOURCE_SUMMARY "+JSON.stringify({stats,observed:Object.keys(reports),missing:["stored-fan-spade","lord-spade","lord-nonspade","lord-decline"].filter(k=>!reports[k]),scope:"original legal host only; unobserved remains hold"}));

for(const [name,pairs] of Object.entries(chains))assert.ok(lordChainOK(pairs),name);
assert.ok(terminal);
const [act,choose,hit]=chains.immediate,[ca,cc]=chains.cancel;
assert.equal(hit.before.revision,70);assert.equal(hit.before.turn,11);assert.deepEqual(hit.bv.ask,[{lord:1,target:0,turn:11,payer:2,rest:[0]}]);assert.deepEqual(hit.command.costs,[24]);
function reject(label,pair,mutate){const p=structuredClone(pair);mutate(p);assert.equal(lordPairOK(p),false,label);negative.push({label,pair:p});}
reject("cancel-forged-skill",cc,p=>p.events.push(...choose.events));
reject("cancel-fake-payment",cc,p=>p.after.transfers.push(...hit.after.transfers));
reject("cancel-chooses-target",cc,p=>p.command.choice=0);
reject("hit-wrong-payer",hit,p=>p.bv.ask[0].payer=0);
reject("hit-wrong-command-actor",hit,p=>p.command.actor=1);
reject("hit-wrong-user",hit,p=>p.events[1].actor=2);
reject("hit-wrong-respond-actor",hit,p=>p.events[0].actor=1);
reject("hit-wrong-target",hit,p=>p.events[1].target=2);
reject("hit-missing-owner",hit,p=>p.before.people[2].hand=p.before.people[2].hand.filter(id=>id!==24));
reject("hit-pay-from-lord",hit,p=>p.after.transfers[0].src=7);
reject("hit-missing-settlement",hit,p=>p.after.transfers.pop());
reject("hit-wrong-settlement",hit,p=>p.after.transfers[1].dst=7);
reject("hit-reversed-payment",hit,p=>p.after.transfers.reverse());
reject("hit-wrong-public-order",hit,p=>p.events.reverse());
reject("hit-damage-before-use",hit,p=>p.events[2].seq=p.events[1].seq-1);
reject("hit-wrong-source",hit,p=>p.events[2].source=2);
reject("hit-wrong-damage-target",hit,p=>p.events[2].actor=1);
reject("hit-wrong-damage-amount",hit,p=>p.events[2].amount=2);
reject("hit-omitted-damage",hit,p=>p.events.pop());
reject("hit-forged-health",hit,p=>p.after.people[0].hp++);
reject("hit-missing-health-change",hit,p=>p.after.people[0].changes=[]);
reject("hit-missing-ledger",hit,p=>p.after.pilot.zhongDamage=[]);
reject("hit-forged-spade-source",hit,p=>p.after.pilot.zhongQueued=[{owner:4,source:1,card:24,targets:[0],token:70,turn:11,face:"杀",form:"printed",suit:0}]);
reject("hit-unsettled-table",hit,p=>p.after.resolving.push(24));
reject("hit-missing-trash",hit,p=>p.after.discard=p.after.discard.filter(id=>id!==24));
reject("hit-missing-attack-budget",hit,p=>p.after.usage.attacks=p.before.usage.attacks);
reject("hit-double-attack-budget",hit,p=>p.after.usage.attacks=p.before.usage.attacks+2);
reject("hit-forged-wine",hit,p=>p.before.usage.wine=true);
reject("hit-gap-in-public-sequence",hit,p=>p.events[2].seq++);
const cross=structuredClone(chains.immediate);cross[2].bv.ask[0].rest=[];assert.equal(lordChainOK(cross),false);
const crossOrder=structuredClone(chains.immediate);crossOrder[1].events[0].seq++;assert.ok(lordPairOK(crossOrder[1]));assert.equal(lordChainOK(crossOrder),false);
writeFileSync(process.argv[2]??"lord-immediate-wire.json",JSON.stringify({chains:Object.entries(chains).map(([name,pairs])=>({name,pairs})),negative,cross,crossOrder,terminal}));
console.log("LORD_IMMEDIATE_PROOF "+JSON.stringify({actual:5,negative:negative.map(n=>n.label),crossRejected:true,crossOrderRejected:true,terminal,scope:"actual original independent Game only; narrow nonspade immediate physical settlement, unregistered"}));
