// Bounded real Game policy search. Only actual legal menu commands are submitted;
// no state injection, reshuffle, skill grant, synthetic damage or cloned simulation.
// Exact certified candidate: repeat witnessed native category policies and assert proof, actual source and reward.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {writeFileSync,mkdirSync} from "node:fs";
import {zuodingLedger,zuodingHold} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),wanted={
 fan:["fan-spade","fan-other"],spear:["spear-both-spade"],stored:["stored-qixi-spade"],
 negative:["wusheng-red","longdan-red","guose-diamond"]};
const observations={},stats={},pairs=[],negative=[],samples={},rewardSamples={};
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const positives=["fan-spade","stored-qixi-spade"],fixed={fan:[9,12],spear:[1],stored:[1],negative:[1,2,8]};
const digest=x=>createHash("sha256").update(x).digest("hex");
const suits=(g,p,ids)=>ids.map(id=>printed(g,p,id).suit);
const own=(p,id)=>p.hand.includes(id)?"hand":p.storage.includes(id)?"stored":Object.values(p.equipment).includes(id)?"gear":"other";
function classify(g,p,a){
 if(a.type!=="play"||!a.as||a.via)return null;
 const costs=a.materials??[a.card],inks=suits(g,p,costs),name=p.general?.name,raw=g.scenario.cards[a.card];
 if(a.materials?.length===2&&a.as==="杀"&&g.scenario.cards[p.equipment.weapon]?.name==="丈八蛇矛")return inks.every(x=>x==="♠")?"spear-both-spade":"spear-other";
 if(a.materials)return null;
 if(a.as==="火杀"&&raw.name==="杀"&&g.scenario.cards[p.equipment.weapon]?.name==="朱雀羽扇")return inks[0]==="♠"?"fan-spade":"fan-other";
 if(a.as==="过河拆桥"&&name==="甘宁"&&own(p,a.card)==="stored"&&inks[0]==="♠")return "stored-qixi-spade";
 if(a.as==="杀"&&name==="关羽"&&raw.name!=="杀"&&["♥","♦"].includes(inks[0]))return "wusheng-red";
 if(a.as==="杀"&&name==="赵云"&&raw.name==="闪"&&["♥","♦"].includes(inks[0]))return "longdan-red";
 if(a.as==="乐不思蜀"&&name==="大乔"&&raw.name!=="乐不思蜀"&&inks[0]==="♦")return "guose-diamond";
 return null;
}
for(const [lane,targets] of Object.entries(wanted)){
 const stat=stats[lane]={searched:0,selected:0,terminal:0,unavailable:0,steps:0,seen:[],drafted:{},heldWeaponTurns:0,heldTreasureTurns:0,errors:[]};
 for(const seed of fixed[lane]){
  if(targets.every(k=>observations[k]))break;
  stat.searched++;let m=newMatch(mode,seed),selected=false,steps=0,pending=[],nonce=new Set();const trace={initial:project(m.state),moves:[]};
  if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){stat.unavailable++;continue;}
  while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),p=g.players[q.actor],z=g.players.find(p=>p.general?.versionKey===ver);
   const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)},idx=v.candidates.findIndex(h=>h.versionKey===ver);
   let a,kind;
   if(g.draft&&idx>=0){a=v.actions[idx];selected=true;}
   else if(g.draft){
    const pref=lane==="stored"?["甘宁"]:lane==="negative"?[...["关羽","赵云","大乔"].filter(n=>!observations[n==="关羽"?"wusheng-red":n==="赵云"?"longdan-red":"guose-diamond"])]:[];
    const i=pref.map(n=>v.candidates.findIndex(h=>h.name===n&&!g.players.some(x=>x.general?.name===n))).find(i=>i>=0);
    a=i===undefined?chooseBotAction(plain):v.actions[i];
   }else if(q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"&&pending.some(x=>positives.includes(x.kind)&&x.action.stamp===g.zhongOffer?.token&&!x.reward)){
    const row=pending.find(x=>positives.includes(x.kind)&&x.action.stamp===g.zhongOffer?.token&&!x.reward),offer=g.zhongOffer;
    assert.ok(offer&&offer.eligible.includes(row.source.targets[0]));assert.deepEqual(restore(mode,encode(m)).state,g);
    const other=perspective(g,(q.actor+1)%g.players.length);assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
    a=v.actions[offer.eligible.indexOf(row.source.targets[0])];
    for(const bad of [{...a,at:g.revision+1},{...a,index:9999}]){const r=trySubmit(m,bad);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
   }else if(q.kind==="pick"&&q.title.startsWith("木牛流马")&&lane==="stored"&&p.general?.name==="甘宁"&&!observations["stored-qixi-spade"]){
    const options=q.options,i=options.findIndex(o=>o.card!=null&&p.hand.includes(o.card)&&printed(g,p,o.card).suit==="♠"&&g.scenario.cards[o.card].name!=="过河拆桥");
    const self=options.findIndex(o=>o.target===p.seat);const finish=options.findIndex(o=>o.label==="发动木牛流马");
    a=v.actions[finish>=0?finish:self>=0?self:i>=0?i:options.length-1];
   }else if(q.kind==="play"&&z?.life==="alive"&&z.seat!==p.seat){
    if(p.equipment.weapon!==undefined&&["朱雀羽扇","丈八蛇矛"].includes(g.scenario.cards[p.equipment.weapon]?.name)){const key=p.seat+"/"+g.turn.number;if(!nonce.has(key)){stat.heldWeaponTurns++;nonce.add(key);}}
    if(p.equipment.treasure!==undefined&&p.general?.name==="甘宁"){const key="t/"+p.seat+"/"+g.turn.number;if(!nonce.has(key)){stat.heldTreasureTurns++;nonce.add(key);}}
    const actual=plain.actions.find(a=>{const k=classify(g,p,a);return targets.includes(k)&&!observations[k]&&!pending.some(x=>x.kind===k)&&a.target!=null&&g.players[a.target]?.life==="alive"&&(!(g.zhongHurt??[]).includes(z.seat)||!(g.zhongHurt??[]).includes(a.target));});
    if(actual){a=actual;kind=classify(g,p,a);}
    else if(lane==="fan"||lane==="spear"){
     const equip=lane==="fan"?"朱雀羽扇":"丈八蛇矛";
     a=plain.actions.find(a=>a.type==="play"&&!a.as&&g.scenario.cards[a.card]?.name===equip&&p.equipment.weapon!==a.card);
    }else if(lane==="stored"&&p.general?.name==="甘宁"){
     a=plain.actions.find(a=>a.type==="play"&&!a.as&&g.scenario.cards[a.card]?.name==="木牛流马"&&p.equipment.treasure!==a.card);
     if(!a&&p.hand.some(id=>printed(g,p,id).suit==="♠"&&g.scenario.cards[id].name!=="过河拆桥"))a=plain.actions.find(a=>a.type==="activate"&&a.name==="木牛流马");
    }
    a??=chooseBotAction(plain);
   }else a=chooseBotAction(plain);
   const before=project(g),action=command(a),costs=a.type==="play"?(a.materials??[a.card]):[],source=kind?{card:a.card,as:a.as,skills:p.general?.skills,actor:p.seat,hero:p.general?.name,targets:[a.target,...a.extra??[]],raw:costs.map(id=>g.scenario.cards[id]),effective:suits(g,p,costs),zones:costs.map(id=>own(p,id)),equipment:p.equipment,storage:p.storage,turn:g.turn.number,hurt:g.zhongHurt??[],owner:z.seat,revision:g.revision}:null;
   try{m=submit(m,a);checkState(m.state);}catch(e){stat.errors.push({seed,rev:g.revision,action,prompt:q,selected:a,phase:g.turn.phase,turn:g.turn.number,actor:p.general?.name,error:String(e)});console.log("NATIVE_SOURCE_REAL_ERROR "+JSON.stringify(stat.errors.at(-1)));break;}
   steps++;const n=project(m.state),pair={branch:lane+"/"+seed,before,entry:{action,next:n}};assert.equal(zuodingHold(before,n,action),0);assert.ok(zuodingLedger(before,n,action));pairs.push(pair);trace.moves.push(pair.entry);
   if(g.zhongOffer&&q.kind==="pick"){const row=pending.find(x=>positives.includes(x.kind)&&x.action.stamp===g.zhongOffer.token&&!x.reward);if(row){const reward=n.pilot.zhongJournal[0];assert.ok(reward);assert.equal(reward.target,row.source.targets[0]);assert.equal(reward.draw,1);assert.ok(n.transfers.slice(reward.start,reward.end).some(t=>t.src===0&&t.dst===3+4*reward.target&&!t.bottom));row.reward=reward;rewardSamples[row.kind]=pair;console.log("NATIVE_SOURCE_REWARD "+JSON.stringify({kind:row.kind,reward}));}}
   if(kind){
    const e=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===p.seat&&e.card===a.card&&e.as===a.as),moves=costs.map((id,i)=>n.transfers.find(t=>t.id===id&&t.dst===2&&!t.bottom&&t.src===({hand:3,gear:4,stored:6}[source.zones[i]])+4*p.seat));
    assert.ok(e&&moves.every(Boolean));assert.deepEqual(restore(mode,encode(m)).state,m.state);
    const queues=n.pilot.zhongQueued.filter(x=>x.token===a.at);
    if(positives.includes(kind)){assert.equal(queues.length,1);const z=queues[0],w=n.pilot.zhongChecked.find(x=>x.token===a.at);assert.equal(z.form,kind==="fan-spade"?"fan":"qixi");assert.equal(z.card,a.card);assert.equal(z.source,p.seat);assert.equal(z.owner,source.owner);assert.equal(z.suit,0);assert.equal(z.face,a.as);assert.deepEqual(z.targets,[a.target]);assert.ok(w&&w.offered&&w.sourceSeq===e.seq&&w.eligible.includes(a.target));}
    else assert.equal(queues.length,0);samples[kind]=pair;
    if(!pending.some(x=>x.kind===kind))pending.push({kind,seed,source,action,event:e,moves,queued:queues,actualRestore:true});
    console.log("NATIVE_SOURCE_ACTUAL "+JSON.stringify(pending.at(-1)));
   }
  }
  if(!selected){stat.unavailable++;continue;}
  stat.selected++;stat.steps+=steps;
  for(const p of m.state.players)if(p.general)stat.drafted[p.general.name]=(stat.drafted[p.general.name]??0)+1;
  assert.ok(m.state.result!==null,"fixed actual source policy must reach terminal");
  stat.terminal++;assert.deepEqual(restore(mode,encode(m)).state,m.state);
  if(replayDir){const bytes=JSON.stringify(trace)+"\n";writeFileSync(replayDir+"/"+lane+"-"+seed+".ndjson",bytes);console.log("NATIVE_FULL_TRACE "+JSON.stringify({lane,seed,steps,raw:digest(bytes),save:digest(encode(m))}));}
  for(const row of pending){if(positives.includes(row.kind))assert.ok(row.reward,"actual positive choice must finish");observations[row.kind]??={...row,steps,save:digest(encode(m)),result:m.state.result};stat.seen.push(row.kind);console.log("NATIVE_SOURCE_TERMINAL "+JSON.stringify(observations[row.kind]));}
 }
}
console.log("NATIVE_SOURCE_SUMMARY "+JSON.stringify({stats,observed:Object.keys(observations),missing:Object.values(wanted).flat().filter(k=>!observations[k]),scope:"certified host exact native standard categories; proof pending"}));

assert.ok(Object.values(wanted).flat().every(k=>observations[k]&&samples[k]),"all seven actual source categories required");
const each=(p,f)=>{for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])for(const z of p.entry.next.pilot[k])f(z);};
function reject(label,pair,change,hold=null){
 const bad=structuredClone(pair);change(bad);assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);if(hold!==null)assert.equal(zuodingHold(bad.before,bad.entry.next,bad.entry.action),hold,label);assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action));negative.push({label,pair:bad,hold});
}
const fan=samples["fan-spade"],stored=samples["stored-qixi-spade"],f=fan.entry.action.actor,st=stored.entry.action.actor,fc=fan.entry.action.costs[0],sc=stored.entry.action.costs[0];
reject("fan-without-weapon",fan,p=>p.before.people[f].equipment=p.before.people[f].equipment.filter(id=>id!==145),7);
reject("fan-wrong-owner",fan,p=>each(p,z=>z.source=(f+1)%5));
reject("fan-wrong-face",fan,p=>each(p,z=>z.face="杀"));
reject("fan-wrong-material",fan,p=>each(p,z=>z.card=130));
reject("fan-wrong-zone",fan,p=>p.entry.next.transfers.find(t=>t.id===fc).src=6+4*f);
reject("fan-unconfirmed-storage",fan,p=>{const person=p.before.people[f];person.hand=person.hand.filter(x=>x!==fc);person.storage.push(fc);},7);
reject("fan-effective-suit-rewrite",fan,p=>p.before.book.push({id:999999,point:"@suit",bindTo:"every",order:{layer:3,priority:65535,later:false},requireAll:[],replace:{set:{n:2}},body:"skip"}),6);
reject("fan-omit",fan,p=>{for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])p.entry.next.pilot[k]=[];});
reject("fan-wrong-reward",rewardSamples["fan-spade"],p=>p.entry.next.pilot.zhongJournal[0].form="qixi");
reject("stored-qixi-no-treasure",stored,p=>p.before.people[st].equipment=p.before.people[st].equipment.filter(id=>id!==161),7);
reject("stored-qixi-no-storage",stored,p=>p.before.people[st].storage=p.before.people[st].storage.filter(id=>id!==sc),7);
reject("stored-qixi-wrong-owner",stored,p=>each(p,z=>z.source=(st+1)%5));
reject("stored-qixi-wrong-material",stored,p=>each(p,z=>z.card=130));
reject("stored-qixi-wrong-face",stored,p=>each(p,z=>z.face="顺手牵羊"));
reject("stored-qixi-wrong-zone",stored,p=>p.entry.next.transfers.find(t=>t.id===sc).src=3+4*st);
reject("stored-qixi-effective-suit-rewrite",stored,p=>p.before.book.push({id:999999,point:"@suit",bindTo:"every",order:{layer:3,priority:65535,later:false},requireAll:[],replace:{set:{n:2}},body:"skip"}),6);
reject("stored-qixi-omit",stored,p=>{for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])p.entry.next.pilot[k]=[];});
reject("stored-qixi-reward-wrong-source",rewardSamples["stored-qixi-spade"],p=>p.entry.next.pilot.zhongJournal[0].card=130);
for(const kind of ["fan-other","spear-both-spade","wusheng-red","longdan-red","guose-diamond"])reject(kind+"-forged-source",samples[kind],p=>{const c=p.entry.action,z=structuredClone(fan.entry.next.pilot.zhongQueued[0]);Object.assign(z,{source:c.actor,card:c.costs[0],token:c.stamp,face:c.name,targets:c.targets,turn:p.before.turn});p.entry.next.pilot.zhongQueued=[z];});
const wire=[fan.entry.next,rewardSamples["fan-spade"].entry.next,stored.entry.next,rewardSamples["stored-qixi-spade"].entry.next],missing=[];
for(const [i,frame] of wire.entries())for(const field of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer","zhongJournal"])if(frame.pilot[field].length)for(const name of ["face","form","suit"]){const bad=structuredClone(frame);delete bad.pilot[field][0][name];missing.push({label:i+"/"+field+"/"+name,frame:bad});}
writeFileSync(process.argv[2]??"native-wire.json",JSON.stringify({cases:pairs,negative,wire,missing}));console.log("NATIVE_SOURCE_PROOF "+JSON.stringify({actual:pairs.length,negative:negative.map(x=>x.label),wire:wire.length,missing:missing.length}));
