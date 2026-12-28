// Bounded real legal menu policies for source zone and distinct payer/user.
// Original no-Zuoding-hook host diagnostic only, not certification.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify,checkOpening} from "../engine/kernel.ts";
import {zhongLordView as lordView} from "../engine/abilities/native-lord-source.ts";
import {lordPairOK,lordChainOK,lordLedger} from "../engine/abilities/native-lord-check.ts";
import {writeFileSync,mkdirSync} from "node:fs";
import {zuodingHold,zuodingLedger} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {def} from "../engine/zones.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),reports={},stats={};
const chains={nonspade:[],spade:[],reject:[],nextPayer:[],menuDecline:[],immediate:[]},negative=[],coreNegative=[],canonical=[];let seed11Count=0,directPair,jizhiTargetPair,jizhiOriginalPair;const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=x=>createHash("sha256").update(x).digest("hex");
for(const lane of ["lord-delegated"]){
 const needs=lane==="stored-fan"?["stored-fan-spade"]:["lord-spade","lord-nonspade","lord-decline"];
 const stat=stats[lane]={searched:0,selected:0,terminal:0,unavailable:0,steps:0,lordLiuBei:0,dragonWeapons:0,pairedEquipTurns:0,delegateMenu:0,assistWindow:0,sourceChoices:0,errors:[]}; 
 for(const seed of [6,11,11]){
   const menuDecline=seed===11&&++seed11Count===2;if(menuDecline)for(const k of Object.keys(reports))delete reports[k];
   if(needs.every(k=>reports[k]))break;stat.searched++;
   let m=newMatch(mode,seed),selected=false,steps=0,pending=[],nonce=new Set();const trace={initial:project(m.state),moves:[]};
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
      a=menuDecline&&g.revision===6?v.actions.at(-1):i>=0?v.actions[i]:v.actions.at(-1);
    }else if(lane==="lord-delegated"&&q.kind==="assist"&&q.request.kind==="lordAttack"&&z?.life==="alive"&&z.seat!==q.request.actor&&g.turn.phase==="play"&&g.turn.seat===q.request.actor){
      stat.assistWindow++;const need=(k)=>!reports[k]&&!pending.some(x=>x.kind===k),legal=plain.actions.filter(a=>a.type==="respond"&&!a.as&&!a.materials&&p.hand.includes(a.card)&&g.scenario.cards[a.card]?.name==="杀");
      const usable=!(g.zhongHurt??[]).includes(z.seat)||!(g.zhongHurt??[]).includes(q.request.target);
      if(legal.length&&usable)stat.sourceChoices++;
      const sp=usable&&need("lord-spade")?legal.find(a=>printed(g,p,a.card).suit==="♠"):undefined,other=usable&&need("lord-nonspade")?legal.find(a=>printed(g,p,a.card).suit!=="♠"):undefined;
      if(sp||other){a=sp??other;kind=sp?"lord-spade":"lord-nonspade";source={owner:z.seat,lord:q.request.actor,recipient:q.request.target,payer:p.seat,payerHero:p.general?.name,card:a.card,payerHand:p.hand,userHand:g.players[q.request.actor].hand,effective:printed(g,p,a.card).suit,raw:g.scenario.cards[a.card],turn:g.turn.number,stamp:g.revision,request:q.request};}
      else if(usable&&need("lord-decline")&&legal.length&&q.rest.length===0){a=plain.actions.find(a=>a.type==="pass");kind="lord-decline";source={owner:z.seat,lord:q.request.actor,recipient:q.request.target,payer:p.seat,payerHero:p.general?.name,payerHand:p.hand,legal:legal.map(x=>x.card),rest:q.rest,turn:g.turn.number,stamp:g.revision,request:q.request};}
      else a=chooseBotAction(plain);
    }else a=chooseBotAction(plain);
    const action=command(a),before=project(g);
    try{m=submit(m,a);checkState(m.state);}catch(e){stat.errors.push({seed,rev:g.revision,action,error:String(e)});console.log("DELEGATED_SOURCE_ERROR "+JSON.stringify(stat.errors.at(-1)));break;}
    steps++;const projected=project(m.state);assert.equal(zuodingHold(before,projected,action),0);assert.ok(lordLedger(before,projected,action)&&zuodingLedger(before,projected,action));trace.moves.push({action,next:projected});if(!directPair&&projected.pilot.zhongQueued.some(z=>z.form==="printed"))directPair={before,entry:{action,next:projected}};
    if(seed===6&&g.revision===31){assert.deepEqual(action.costs,[93]);assert.deepEqual(action.targets,[1]);assert.ok(projected.transfers.some(t=>t.id===93&&t.src===11&&t.dst===2));assert.equal(projected.pilot.zhongSources[0].token,31);jizhiOriginalPair={before,entry:{action,next:projected}};}
    if(seed===6&&g.revision===32){assert.equal(q.title,"集智");assert.equal(action.choice,0);assert.equal(projected.pilot.zhongChecked[0].token,31);assert.equal(projected.pilot.zhongChecked[0].sourceSeq,61);assert.deepEqual(projected.pilot.zhongChecked[0].targets,[1]);assert.deepEqual(projected.transfers,[{id:47,src:0,dst:11,bottom:false}]);jizhiTargetPair={before,entry:{action,next:projected}};console.log("JIZHI_TARGETED_CERTIFIED "+JSON.stringify({source:projected.pilot.zhongChecked[0],moves:projected.transfers}));}
    const intervals=menuDecline?[["menuDecline",5,["activate","menu-decline"]],["immediate",68,["activate","choose","nonspade-immediate"]]]:seed===6?[["nonspade",5,["activate","choose","nonspade"]]]:[["spade",5,["activate","choose","spade","reward"]],["reject",44,["activate","choose","pass-more","pass-last"]],["nextPayer",70,["activate","choose","pass-more","spade","reward"]]];
    for(const [key,start,stages] of intervals)if(g.revision>=start&&g.revision<start+stages.length){
      const stage=stages[g.revision-start],after=projected,events=after.pilot.lordEvents;
      const pair={stage,before,after,command:action,bv:lordView(g),av:lordView(m.state),events};
      if(!lordPairOK(pair)){console.error("LORD_LOCAL_REJECT "+JSON.stringify({key,stage,command:action,bv:pair.bv,av:pair.av,events,transfers:after.transfers,queue:after.pilot.zhongQueued,checked:after.pilot.zhongChecked,journal:after.pilot.zhongJournal,afterPrompt:after.prompt,afterActor:after.actor,afterTurn:after.turn,afterPhase:after.phase}));throw Error("local actual request proof rejected "+key+"/"+stage);}
      chains[key].push(pair);console.log("LORD_LOCAL_STAGE "+JSON.stringify({key,stage,bv:pair.bv,av:pair.av,command:action,events}));
    }
    if(lane==="lord-delegated"&&((q.kind==="play"&&a.type==="activate"&&a.name==="激将")||(q.kind==="pick"&&q.title==="激将 · 选择杀的目标")||(q.kind==="assist"&&q.request.kind==="lordAttack")||(q.kind==="pick"&&g.zhongOffer&&pending.some(x=>x.kind==="lord-spade"&&x.action.stamp===g.zhongOffer.token)))){
      const n=project(m.state),record={seed,rev:g.revision,command:action,prompt:q,source:{owner:g.turn.seat,turn:g.turn.number,phase:g.turn.phase,people:before.people.map((x,i)=>({seat:i,general:x.general,life:x.life,role:x.role,hand:x.hand,equipment:x.equipment})),callAllowed:before.callAllowed,slashReply:before.slashReply,aidedTarget:before.aidedTarget,demand:before.demand,usage:before.usage,book:before.book.map(r=>r.point)},next:{prompt:m.state.prompt,transfers:n.transfers,callAllowed:n.callAllowed,slashReply:n.slashReply,aidedTarget:n.aidedTarget,demand:n.demand,queue:n.pilot.zhongQueued,checked:n.pilot.zhongChecked,journal:n.pilot.zhongJournal,events:m.state.events.filter(e=>e.seq>g.sequence)}};console.log("LORD_REQUEST_ACTUAL "+JSON.stringify(record));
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
   assert.ok(m.state.result!==null,"fixed native Lord real game must finish");
   stat.terminal++;assert.deepEqual(restore(mode,encode(m)).state,m.state);if(replayDir){const name=menuDecline?"menu-decline":seed===6?"nonspade":"request",bytes=JSON.stringify(trace)+"\n";writeFileSync(replayDir+"/lord-"+name+".ndjson",bytes);canonical.push({name,seed,steps,raw:digest(bytes),save:digest(encode(m))});console.log("LORD_MAIN_FULL_TRACE "+JSON.stringify(canonical.at(-1)));const expected={nonspade:[205,"3e0f15da205e9bc5c55b9efd46204bb8e945687dff4a8fcbe1b87ab213061173"],request:[194,"9c616bf8388d7cece3b0e749cf1670990c7d1e3fa04d6a43c04e8c4ffca452f5"],"menu-decline":[144,"ad1bd955f1c10a0b7955496466418f456730e123934ee0b4b144dc024a661566"]}[name];assert.deepEqual([steps,canonical.at(-1).save],expected,"original full terminal save "+name);}
   for(const p of pending){reports[p.kind]??={...p,steps,save:digest(encode(m)),result:m.state.result};console.log("DELEGATED_SOURCE_TERMINAL "+JSON.stringify(reports[p.kind]));}
 }
}
console.log("DELEGATED_SOURCE_SUMMARY "+JSON.stringify({stats,observed:Object.keys(reports),missing:["stored-fan-spade","lord-spade","lord-nonspade","lord-decline"].filter(k=>!reports[k]),scope:"original legal host only; unobserved remains hold"}));

for(const [key,pairs] of Object.entries(chains))assert.ok(lordChainOK(pairs),key);
function reject(label,pair,change){const bad=structuredClone(pair);change(bad);assert.equal(lordPairOK(bad),false,label);Object.assign(bad.before.pilot,{lordMenu:bad.bv.menu,lordAsk:bad.bv.ask});Object.assign(bad.after.pilot,{lordMenu:bad.av.menu,lordAsk:bad.av.ask,lordEvents:bad.events});assert.throws(()=>certify(bad.before,bad.after,bad.command),undefined,label);negative.push({label,pair:bad});}
const [,choose,spade,reward]=chains.spade,[activate]=chains.spade,[,,passMore,passLast]=chains.reject,[,,,nextPayer]=chains.nextPayer;const non=chains.nonspade[2];
reject("wrong-menu-lord",activate,p=>p.av.menu[0].lord=0);
reject("wrong-menu-target",activate,p=>p.av.menu[0].targets[0]=3);
reject("wrong-menu-order",activate,p=>p.av.menu[0].targets.reverse());
reject("wrong-allies-order",activate,p=>p.av.menu[0].allies.reverse());
reject("omitted-menu",activate,p=>p.av.menu=[]);
reject("wrong-choice",choose,p=>p.command.choice=1);
reject("wrong-target-request",choose,p=>p.av.ask[0].target=2);
reject("wrong-first-payer",choose,p=>p.av.ask[0].payer=0);
reject("omitted-rest",choose,p=>p.av.ask[0].rest=[]);
reject("missing-skill-event",choose,p=>p.events=[]);
reject("wrong-request-lord",choose,p=>p.av.ask[0].lord=0);
reject("pass-skips-next-payer",passMore,p=>p.av.ask=[]);
reject("pass-replaced-next-payer",passMore,p=>p.av.ask[0].payer=3);
reject("pass-fake-payment",passMore,p=>p.after.transfers.push({id:6,src:11,dst:2,bottom:false}));
reject("pass-last-fake-queue",passLast,p=>p.after.pilot.zhongQueued=structuredClone(spade.after.pilot.zhongQueued));
reject("pass-last-fake-public-use",passLast,p=>p.events=structuredClone(spade.events));
reject("reply-wrong-payer",spade,p=>p.bv.ask[0].payer=0);
reject("reply-wrong-physical-owner",spade,p=>p.before.people[2].hand=p.before.people[2].hand.filter(x=>x!==4));
reject("reply-paid-from-lord",spade,p=>p.after.transfers[0].src=7);
reject("reply-wrong-used-source",spade,p=>p.after.pilot.zhongQueued[0].source=2);
reject("reply-fake-event-order",spade,p=>p.events.reverse());
reject("reply-wrong-public-actor",spade,p=>p.events[1].actor=2);
reject("reply-missing-source",spade,p=>p.after.pilot.zhongQueued=[]);
reject("nonspade-false-trigger",non,p=>p.after.pilot.zhongQueued=structuredClone(spade.after.pilot.zhongQueued));
reject("second-payer-wrong-zone",nextPayer,p=>p.after.transfers[0].src=11);
reject("reward-wrong-target",reward,p=>p.after.pilot.zhongJournal[0].target=3);
reject("menu-decline-as-selected",chains.menuDecline[1],p=>p.command.choice=0);
reject("menu-decline-fake-payment",chains.menuDecline[1],p=>p.after.transfers.push({id:4,src:11,dst:2,bottom:false}));
reject("menu-decline-fake-skill",chains.menuDecline[1],p=>p.events=structuredClone(choose.events));
reject("omitted-request-window",choose,p=>p.av.ask=[]);
reject("reply-wrong-payer-field",spade,p=>p.after.pilot.zhongQueued[0].payer=spade.bv.ask[0].lord);
const [immActivate,immChoose,hit]=chains.immediate;assert.equal(hit.before.revision,70);assert.deepEqual(hit.bv.ask,[{lord:1,target:0,turn:11,payer:2,rest:[0]}]);assert.deepEqual(hit.command.costs,[24]);assert.equal(hit.before.people[0].hp,2);assert.equal(hit.after.people[0].hp,1);assert.equal(hit.before.usage.attacks,0);assert.equal(hit.after.usage.attacks,1);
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
reject("hit-forged-spade-source",hit,p=>p.after.pilot.zhongQueued=[{owner:4,source:1,payer:2,card:24,targets:[0],token:70,turn:11,face:"杀",form:"printed",suit:0}]);
reject("hit-unsettled-table",hit,p=>p.after.resolving.push(24));
reject("hit-missing-trash",hit,p=>p.after.discard=p.after.discard.filter(id=>id!==24));
reject("hit-missing-attack-budget",hit,p=>p.after.usage.attacks=p.before.usage.attacks);
reject("hit-double-attack-budget",hit,p=>p.after.usage.attacks=p.before.usage.attacks+2);
reject("hit-forged-wine",hit,p=>p.before.usage.wine=true);
reject("hit-gap-in-public-sequence",hit,p=>p.events[2].seq++);
reject("hit-prior-request-published-wrong-user",hit,p=>p.before.pilot.lordEvents[0].actor=2);
reject("hit-prior-request-broken-sequence",hit,p=>p.before.pilot.lordEvents[0].seq++);
const p=structuredClone(directPair);for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])for(const z of p.entry.next.pilot[k])z.payer=(z.source+1)%5;assert.throws(()=>certify(p.before,p.entry.next,p.entry.action));coreNegative.push({label:"direct-physical-payer-mismatch",pair:p});
assert.ok(jizhiOriginalPair&&jizhiTargetPair);
function rejectCore(label,pair,change){const bad=structuredClone(pair);change(bad);assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action));coreNegative.push({label,pair:bad});}
rejectCore("jizhi-targeted-wrong-event-target",jizhiTargetPair,p=>{p.before.journal[0].begin.event.target=3;p.before.journal[1].step.label.automatic.note.opened.event.target=3;p.entry.next.journal[6].step.label.automatic.note.closed.event.target=3;});
rejectCore("jizhi-targeted-wrong-source-target",jizhiTargetPair,p=>{p.before.pilot.zhongSources[0].targets=[3];for(const field of ["zhongConsumed","zhongChecked","zhongOffer"])for(const z of p.entry.next.pilot[field])z.targets=[3];});
rejectCore("jizhi-targeted-source-payment-identity",jizhiOriginalPair,p=>p.entry.next.transfers[0].src=12);
const cross=structuredClone(chains.nextPayer);cross[3].bv.ask[0].payer=2;assert.equal(lordChainOK(cross),false);
const crossOrder=structuredClone(chains.immediate);crossOrder[1].events[0].seq++;assert.equal(lordChainOK(crossOrder),false);
const wire=[activate.after,choose.after,spade.after,reward.after,passLast.after,chains.menuDecline[1].after,hit.after],missing=[];
for(const [i,frame] of wire.entries())for(const field of ["lordMenu","lordAsk","lordEvents"]){const bad=structuredClone(frame);delete bad.pilot[field];missing.push({label:i+"/"+field,frame:bad});}
for(const [frame,field,keys] of [[activate.after,"lordMenu",["lord","turn","targets","allies"]],[choose.after,"lordAsk",["lord","target","turn","payer","rest"]],[spade.after,"lordEvents",["type","actor","card","name","as","seq","turn","source","amount","nature"]]])for(const key of keys){const bad=structuredClone(frame);delete bad.pilot[field][0][key];missing.push({label:field+"/"+key,frame:bad});}
for(const [frame,field] of [[spade.after,"zhongQueued"],[spade.after,"zhongConsumed"],[spade.after,"zhongChecked"],[spade.after,"zhongOffer"],[reward.after,"zhongJournal"]]){const bad=structuredClone(frame);delete bad.pilot[field][0].payer;missing.push({label:field+"/payer",frame:bad});}
for(const key of ["source","amount","nature"]){const bad=structuredClone(hit.after);delete bad.pilot.lordEvents[2][key];missing.push({label:"damage/"+key,frame:bad});}
const opening=project(newMatch(mode,11).state);checkOpening(opening);for(const [frame,field] of [[activate.after,"lordMenu"],[choose.after,"lordAsk"],[spade.after,"lordEvents"]]){const bad=structuredClone(opening);bad.pilot[field]=structuredClone(frame.pilot[field]);assert.throws(()=>checkOpening(bad));}
writeFileSync(process.argv[2]??"lord-main-wire.json",JSON.stringify({chains:Object.entries(chains).map(([name,pairs])=>({name,pairs})),negative,coreNegative,cross,crossOrder,wire,missing,canonical}));
console.log("LORD_LOCAL_PROOF "+JSON.stringify({chains:Object.entries(chains).map(([name,pairs])=>({name,stages:pairs.map(p=>p.stage)})),actual:Object.values(chains).reduce((n,ps)=>n+ps.length,0),negative:negative.map(n=>n.label),crossRejected:true,crossOrderRejected:true,coreNegative:coreNegative.length,openingRejected:3,wire:wire.length,missing:missing.length,canonical,scope:"actual scoped Lord request core; no whole hero registration"}));
