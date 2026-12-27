import {createHash} from "node:crypto";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {jingxieRescueTrial} from "../standard/jingxie-rescue-pilot.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
const mode=jingxieRescueTrial(),isArmor=id=>id>=148&&id<=153,hash=x=>createHash("sha256").update(x).digest("hex");
const ma=g=>g.players.find(p=>p.general?.versionKey===maJunVersion);
const isMenu=q=>q?.kind==="pick"&&q.title==="精械 · 濒死重铸";
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
function select(g,strategy){
 const q=g.prompt,a=legalActions(g),v=perspective(g,q.actor),p=g.players[q.actor],m=ma(g);
 if(q.kind==="draft"){const i=v.candidates.findIndex(x=>x.versionKey===maJunVersion);if(i>=0)return a[i];}
 if(isMenu(q)){
  if(strategy==="cancel")return a.at(-1);
  const zone=strategy==="gear"?q.options.findIndex(o=>o.card===p.equipment.armor&&o.card!==undefined):q.options.findIndex(o=>p.hand.includes(o.card));
  return a[zone<0?0:zone];
 }
 if(g.jingxieTicket){
  const i=g.jingxieTicket.ids.findIndex(isArmor);return a[i<0?0:i];
 }
 if(m&&q.kind==="rescue"&&q.target===m.seat){const pass=a.find(x=>x.type==="pass");if(pass)return pass;}
 if(m&&q.actor===m.seat&&(q.kind==="evade"||q.kind==="duel")){
  const pass=a.find(x=>x.type==="pass");if(pass)return pass;
 }
 if(m&&q.actor===m.seat&&q.kind==="discard"&&strategy!=="gear"){
  const other=a.find(x=>x.type==="discard"&&!isArmor(x.card));if(other)return other;
 }
 if(q.kind==="play"&&m){
  if(q.actor===m.seat){
   if([...p.hand,...Object.values(p.equipment)].some(id=>isArmor(id)&&!g.jingxie?.entries.some(e=>e.card===id))){
    const activate=a.find(x=>x.type==="activate"&&x.name===jingxieKey);if(activate)return activate;
   }
   if(strategy==="gear"&&!isArmor(p.equipment.armor)){
    const wear=a.find(x=>x.type==="play"&&isArmor(x.card));if(wear)return wear;
   }
   const choice=chooseBotAction(v);
   if(strategy!=="gear"&&choice.type==="play"&&isArmor(choice.card))return a.find(x=>x.type==="end")??choice;
   return choice;
  }
  if(m.life==="alive"){
   const attacks=a.filter(x=>x.type==="play"&&x.target===m.seat&&(["杀","火杀","雷杀"].includes(x.as??g.scenario.cards[x.card].name)));
   const elemental=attacks.find(x=>["火杀","雷杀"].includes(x.as??g.scenario.cards[x.card].name));
   if(elemental||attacks.length)return elemental??attacks[0];
  }
 }
 return chooseBotAction(v);
}
function trial(seed,strategy){
 let m=newMatch(mode,seed),restores=0,stale=0,invalid=0,windows=0,noArmorDying=0;
 const events=[],trace={initial:project(m.state),moves:[]};
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,a=select(g,strategy),p=ma(g),menu=isMenu(q);
  if(menu){
   windows++;const owner=g.players[q.actor];
   check(owner.general?.versionKey===maJunVersion&&owner.life==="dying"&&owner.hp<=0,"not actual dying owner");
   const ids=q.options.slice(0,-1).map(o=>o.card);
   const actual=[148,149,150,151,152,153].filter(id=>owner.hand.includes(id)||owner.equipment.armor===id);
   check(JSON.stringify(ids)===JSON.stringify(actual),"menu lacks exact own armor");
   check(q.options.at(-1).card===undefined,"cancel missing");
   const r=restore(mode,encode(m));check(JSON.stringify(project(r.state))===JSON.stringify(project(g)),"cold dying choice restore");m=r;restores++;
   check(!trySubmit(m,{type:"choose",actor:q.actor,at:g.revision,index:q.options.length}).accepted,"invalid dying index accepted");invalid++;
  }
  try{m=submit(m,a);checkState(m.state);}catch(err){console.log("rescue-failure "+JSON.stringify({seed,strategy,at:g.revision,menu,kind:q.kind,choice:a.type==="choose"?a.index:null,error:String(err)}));throw err;}
  const n=m.state,after=ma(n),emitted=n.events.filter(x=>x.seq>g.sequence);
  if(menu){
   const card=q.options[a.index].card,owner=q.actor;
   const recasts=emitted.filter(e=>e.type==="recast"&&e.actor===owner),heals=emitted.filter(e=>e.type==="heal"&&e.actor===owner),draws=emitted.filter(e=>e.type==="draw"&&e.actor===owner),skills=emitted.filter(e=>e.type==="skill"&&e.actor===owner&&e.origin?.branchId==="dying-recast");
   const prior=g.players[owner],next=n.players[owner],zone=card===undefined?"cancel":prior.hand.includes(card)?"hand":"gear",upgraded=card!==undefined&&!!g.jingxie?.entries.some(e=>e.card===card);
   const record={at:g.revision,owner,zone,card:card??null,upgraded,beforeHP:prior.hp,afterHP:next.hp,afterLife:next.life,heals:heals.map(e=>e.amount),draws:draws.map(e=>e.amount),recast:recasts.map(e=>e.card),skills:skills.length,transfers:n.transfers.filter(x=>x.id===card||x.dst===3+4*owner),next:n.prompt?.kind??null};
   check(!trySubmit(m,a).accepted,"stale dying choice accepted");stale++;
   if(card!==undefined){check(recasts.length===1&&recasts[0].card===card&&skills.length===1,"wrong actual recast receipt");check(draws.some(e=>e.amount===1),"recast did not draw");check(next.life!=="dead"&&next.hp>=1,"recast did not recover to one");}
   else check(!recasts.length&&!skills.length,"cancel recast receipt");
   events.push(record);
  }
  if(p&&after&&emitted.some(e=>e.type==="dying"&&e.actor===p.seat)&&!isMenu(n.prompt)&&!after.hand.some(isArmor)&&!isArmor(after.equipment.armor))noArmorDying++;
  trace.moves.push({action:command(a),next:project(n)});
 }
 const save=encode(m),raw=JSON.stringify(trace)+"\n";
 if(m.state.result)check(encode(restore(mode,save))===save,"terminal cold restore");
 return {seed,strategy,steps:trace.moves.length,winner:m.state.result,windows,restores,stale,invalid,noArmorDying,events,traceSHA:hash(raw),saveSHA:hash(save)};
}
const start=Date.now(),results=[],covered=new Set();let scanned=0,eligible=0;
for(let seed=1;seed<=512;seed++){
 scanned++;
 let m=newMatch(mode,seed);
 if(!m.state.draft?.pool.some(pool=>pool.some(h=>h.versionKey===maJunVersion)))continue;
 while(m.state.prompt?.kind==="draft")m=submit(m,select(m.state,"hand"));
 const p=ma(m.state);if(!p?.hand.some(isArmor)&&!isArmor(p?.equipment.armor))continue;
 eligible++;
 for(const strategy of ["hand","gear","cancel"]){
  if(covered.has(strategy)&&covered.has("negative-hp")&&covered.has("no-armor"))continue;
  const r=trial(seed,strategy);results.push(r);console.log("rescue-probe "+JSON.stringify(r));
  if(r.winner){if(r.events.some(x=>x.zone===strategy))covered.add(strategy);if(r.events.some(x=>x.zone!=="cancel"&&x.beforeHP<0&&x.afterHP>=1))covered.add("negative-hp");if(r.noArmorDying)covered.add("no-armor");}
 }
 if(covered.size===5||eligible>=20)break;
}
console.log("rescue-summary "+JSON.stringify({elapsedMs:Date.now()-start,scanned,eligible,covered:[...covered],results}));
