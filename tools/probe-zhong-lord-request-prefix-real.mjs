// Bounded real legal menu policies for source zone and distinct payer/user.
// Original no-Zuoding-hook host diagnostic only, not certification.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {def} from "../engine/zones.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),reports={},stats={};
const digest=x=>createHash("sha256").update(x).digest("hex");
for(const lane of ["lord-delegated"]){
 const needs=lane==="stored-fan"?["stored-fan-spade"]:["lord-spade","lord-nonspade","lord-decline"];
 const stat=stats[lane]={searched:0,selected:0,terminal:0,unavailable:0,steps:0,lordLiuBei:0,dragonWeapons:0,pairedEquipTurns:0,delegateMenu:0,assistWindow:0,sourceChoices:0,errors:[]}; 
 for(const seed of [6,11]){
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
    const action=command(a),before=project(g);
    try{m=submit(m,a);checkState(m.state);}catch(e){stat.errors.push({seed,rev:g.revision,action,error:String(e)});console.log("DELEGATED_SOURCE_ERROR "+JSON.stringify(stat.errors.at(-1)));break;}
    steps++;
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
   if(m.state.result===null)continue;
   stat.terminal++;assert.deepEqual(restore(mode,encode(m)).state,m.state);
   for(const p of pending){reports[p.kind]??={...p,steps,save:digest(encode(m)),result:m.state.result};console.log("DELEGATED_SOURCE_TERMINAL "+JSON.stringify(reports[p.kind]));}
 }
}
console.log("DELEGATED_SOURCE_SUMMARY "+JSON.stringify({stats,observed:Object.keys(reports),missing:["stored-fan-spade","lord-spade","lord-nonspade","lord-decline"].filter(k=>!reports[k]),scope:"original legal host only; unobserved remains hold"}));
