// Bounded real legal menu policies for source zone and distinct payer/user.
// Exact witnessed stored Fan Game policy, now under actual identity certification.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {def} from "../engine/zones.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),reports={},stats={};
import {writeFileSync,mkdirSync} from "node:fs";
import {zuodingLedger,zuodingHold} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
const proofPairs=[],negative=[];let sourcePair,rewardPair;
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=x=>createHash("sha256").update(x).digest("hex");
for(const lane of ["stored-fan"]){
 const needs=lane==="stored-fan"?["stored-fan-spade"]:["lord-spade","lord-nonspade","lord-decline"];
 const stat=stats[lane]={searched:0,selected:0,terminal:0,unavailable:0,steps:0,lordLiuBei:0,dragonWeapons:0,pairedEquipTurns:0,delegateMenu:0,assistWindow:0,sourceChoices:0,errors:[]}; 
 for(const seed of [94]){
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
    }else if(q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"&&pending.some(x=>x.action.stamp===g.zhongOffer?.token&&!x.reward)){
      const row=pending.find(x=>x.action.stamp===g.zhongOffer?.token&&!x.reward),offer=g.zhongOffer;assert.ok(offer.eligible.includes(row.source.target));assert.deepEqual(restore(mode,encode(m)).state,g);const other=perspective(g,(q.actor+1)%g.players.length);assert.equal(other.actions.length,0);assert.equal(other.prompt.options.length,0);a=v.actions[offer.eligible.indexOf(row.source.target)];for(const bad of [{...a,at:g.revision+1},{...a,index:9999}]){const r=trySubmit(m,bad);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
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
      a=i>=0?v.actions[i]:v.actions.at(-1);
    }else if(lane==="lord-delegated"&&q.kind==="assist"&&q.request.kind==="lordAttack"&&z?.life==="alive"&&z.seat!==q.request.actor&&g.turn.phase==="play"&&g.turn.seat===q.request.actor){
      stat.assistWindow++;const need=(k)=>!reports[k]&&!pending.some(x=>x.kind===k),legal=plain.actions.filter(a=>a.type==="respond"&&!a.as&&!a.materials&&p.hand.includes(a.card)&&g.scenario.cards[a.card]?.name==="杀");
      const usable=!(g.zhongHurt??[]).includes(z.seat)||!(g.zhongHurt??[]).includes(q.request.target);
      if(legal.length&&usable)stat.sourceChoices++;
      const sp=usable&&need("lord-spade")?legal.find(a=>printed(g,p,a.card).suit==="♠"):undefined,other=usable&&need("lord-nonspade")?legal.find(a=>printed(g,p,a.card).suit!=="♠"):undefined;
      if(sp||other){a=sp??other;kind=sp?"lord-spade":"lord-nonspade";source={owner:z.seat,lord:q.request.actor,recipient:q.request.target,payer:p.seat,payerHero:p.general?.name,card:a.card,payerHand:p.hand,userHand:g.players[q.request.actor].hand,effective:printed(g,p,a.card).suit,raw:g.scenario.cards[a.card],turn:g.turn.number,stamp:g.revision,request:q.request};}
      else if(usable&&need("lord-decline")&&legal.length&&q.rest.length===0){a=plain.actions.find(a=>a.type==="pass");kind="lord-decline";source={owner:z.seat,lord:q.request.actor,recipient:q.request.target,payer:p.seat,payerHero:p.general?.name,payerHand:p.hand,legal:legal.map(x=>x.card),rest:q.rest,turn:g.turn.number,stamp:g.revision,request:q.request};}
      else a=chooseBotAction(plain);
    }else a=chooseBotAction(plain);
    const before=project(g),action=command(a);
    try{m=submit(m,a);checkState(m.state);}catch(e){stat.errors.push({seed,rev:g.revision,action,error:String(e)});console.log("DELEGATED_SOURCE_ERROR "+JSON.stringify(stat.errors.at(-1)));break;}
    steps++;const after=project(m.state),pair={branch:"stored-fan/94",before,entry:{action,next:after}};assert.equal(zuodingHold(before,after,action),0);assert.ok(zuodingLedger(before,after,action));proofPairs.push(pair);trace.moves.push(pair.entry);
    if(q.kind==="pick"&&g.zhongOffer){const row=pending.find(x=>x.action.stamp===g.zhongOffer.token&&!x.reward);if(row){const j=after.pilot.zhongJournal[0];assert.ok(j);assert.equal(j.target,row.source.target);assert.equal(j.draw,1);assert.ok(after.transfers.slice(j.start,j.end).some(m=>m.src===0&&m.dst===3+4*j.target&&!m.bottom));row.reward=j;rewardPair=pair;console.log("STORED_FAN_REWARD "+JSON.stringify(j));}}
    if(kind){
      const n=project(m.state),newEvents=m.state.events.filter(x=>x.seq>g.sequence),queued=n.pilot.zhongQueued.filter(x=>x.token===action.stamp);
      if(kind==="stored-fan-spade"){assert.ok(n.transfers.some(t=>t.id===source.card&&t.src===6+4*source.actor&&t.dst===2));assert.ok(!m.state.players[source.actor].storage.includes(source.card));assert.ok(newEvents.some(e=>e.type==="play"&&e.actor===source.actor&&e.card===source.card&&e.as==="火杀"&&e.target===source.target));assert.equal(queued.length,1);const q=queued[0],checked=n.pilot.zhongChecked.find(w=>w.token===action.stamp);assert.equal(action.stamp,173);assert.equal(source.card,4);assert.equal(source.actor,2);assert.equal(q.form,"fan");assert.equal(q.source,source.actor);assert.equal(q.face,"火杀");assert.equal(q.card,source.card);assert.equal(q.suit,0);assert.ok(checked?.offered&&checked.eligible.includes(source.target));sourcePair=pair;}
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
   assert.ok(m.state.result!==null,"fixed actual stored Fan policy must finish");
   stat.terminal++;assert.deepEqual(restore(mode,encode(m)).state,m.state);if(replayDir){const bytes=JSON.stringify(trace)+"\n";writeFileSync(replayDir+"/stored-fan-94.ndjson",bytes);console.log("STORED_FAN_FULL_TRACE "+JSON.stringify({steps,raw:digest(bytes),save:digest(encode(m))}));}
   for(const p of pending){assert.ok(p.reward);reports[p.kind]??={...p,steps,save:digest(encode(m)),result:m.state.result};console.log("DELEGATED_SOURCE_TERMINAL "+JSON.stringify(reports[p.kind]));}
 }
}
console.log("DELEGATED_SOURCE_SUMMARY "+JSON.stringify({stats,observed:Object.keys(reports),missing:["stored-fan-spade"].filter(k=>!reports[k]),scope:"actual candidate fixed stored physical Fan only; other source classes not changed"}));

assert.ok(sourcePair&&rewardPair&&reports["stored-fan-spade"]);
const owner=sourcePair.entry.action.actor,id=sourcePair.entry.action.costs[0];
const each=(p,f)=>{for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])for(const z of p.entry.next.pilot[k])f(z);};
function reject(label,pair,change,hold=null){const bad=structuredClone(pair);change(bad);assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);if(hold!==null)assert.equal(zuodingHold(bad.before,bad.entry.next,bad.entry.action),hold,label);assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action));negative.push({label,pair:bad,hold});}
reject("stored-fan-no-wooden-ox",sourcePair,p=>p.before.people[owner].equipment=p.before.people[owner].equipment.filter(x=>x!==161),7);
reject("stored-fan-no-weapon",sourcePair,p=>p.before.people[owner].equipment=p.before.people[owner].equipment.filter(x=>x!==145),7);
reject("stored-fan-no-storage",sourcePair,p=>p.before.people[owner].storage=p.before.people[owner].storage.filter(x=>x!==id),7);
reject("stored-fan-wrong-pay-zone",sourcePair,p=>p.entry.next.transfers.find(t=>t.id===id).src=3+4*owner);
reject("stored-fan-wrong-owner",sourcePair,p=>each(p,z=>z.source=(owner+1)%5));
reject("stored-fan-wrong-suit",sourcePair,p=>each(p,z=>z.suit=2));
reject("stored-fan-wrong-form",sourcePair,p=>each(p,z=>z.form="qixi"));
reject("stored-fan-wrong-card",sourcePair,p=>each(p,z=>z.card=5));
reject("stored-fan-missing-opportunity",sourcePair,p=>{for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])p.entry.next.pilot[k]=[];});
reject("stored-fan-reward-wrong-source",rewardPair,p=>p.entry.next.pilot.zhongJournal[0].card=5);
const wire=[sourcePair.entry.next,rewardPair.entry.next],missing=[];
for(const [i,frame] of wire.entries())for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer","zhongJournal"])if(frame.pilot[k].length)for(const name of ["face","form","suit"]){const bad=structuredClone(frame);delete bad.pilot[k][0][name];missing.push({label:i+"/"+k+"/"+name,frame:bad});}
writeFileSync(process.argv[2]??"stored-fan-wire.json",JSON.stringify({cases:proofPairs,negative,wire,missing}));
console.log("STORED_FAN_PROOF "+JSON.stringify({actual:proofPairs.length,negative:negative.map(x=>x.label),wire:wire.length,missing:missing.length}));
