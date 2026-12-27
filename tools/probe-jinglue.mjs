import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {jinglueTrial} from "../standard/jinglue-pilot.ts";
import {jinglueVersion,jinglueKey} from "../engine/abilities/jinglue.ts";
const mode=jinglueTrial(),hash=x=>createHash("sha256").update(x).digest("hex"),check=(ok,msg)=>{if(!ok)throw Error(msg);};
const name=(g,id)=>g.scenario.cards[id]?.name,face=(g,a)=>a.as??name(g,a.card),slash=x=>["杀","火杀","雷杀"].includes(x);
const holder=g=>g.jinglueMark&&g.players[g.jinglueMark.holder];
const wanted=(g,id,strategy)=>{const c=name(g,id);return strategy==="response"?slash(c):strategy==="dodge"?c==="闪":strategy==="counter"?c==="无懈可击":strategy==="use"?g.scenario.cards[id].effect.kind==="equipment"||slash(c)||["无中生有","过河拆桥","顺手牵羊"].includes(c):true;};
function select(g,strategy,selfTrial=false){
 const q=g.prompt,a=legalActions(g),v=perspective(g,q.actor),p=g.players[q.actor],m=g.jinglueMark,h=holder(g);
 if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===jinglueVersion);if(i>=0)return a[i];}
 if(q.kind==="pick"&&q.title==="景略 · 选择角色"){
  if(selfTrial){const i=q.options.findIndex(o=>o.target===q.actor);if(i>=0)return a[i];}
  const i=q.options.findIndex(o=>o.target!==undefined&&g.players[o.target].hand.some(id=>wanted(g,id,strategy)));return a[i<0?0:i];
 }
 if(q.kind==="pick"&&q.title==="景略 · 观看手牌"){
  const i=q.options.findIndex(o=>o.card!==undefined&&wanted(g,o.card,strategy));return a[i<0?0:i];
 }
 if(m&&q.kind==="pick"&&strategy==="transfer"&&q.title==="顺手牵羊"){
  const i=q.options.findIndex(o=>o.card===m.card);if(i>=0)return a[i];
 }
 if(m&&!["end","transfer","discard"].includes(strategy)&&q.actor===m.holder&&["evade","duel","counter","rescue","borrow"].includes(q.kind)){
  const reply=a.find(x=>x.type==="respond"&&(x.card===m.card||x.materials?.includes(m.card)));if(reply)return reply;
 }
 if(m&&q.kind==="discard"&&q.actor===m.holder){
  if(strategy==="discard"){const x=a.find(x=>x.type==="discard"&&x.card===m.card);if(x)return x;}
  if(strategy==="end"){const x=a.find(x=>x.type==="discard"&&x.card!==m.card);if(x)return x;}
 }
 if(q.kind==="play"){
  const mark=a.find(x=>x.type==="activate"&&x.name===jinglueKey);if(mark)return mark;
  if(m){
   if(selfTrial&&m.owner===m.holder&&q.actor===m.owner&&strategy!=="use")return a.find(x=>x.type==="end")??chooseBotAction(v);
   if(q.actor===m.holder&&strategy==="use"){
    const x=a.find(x=>x.type==="play"&&(x.card===m.card||x.materials?.includes(m.card)));if(x)return x;
   }
   if(q.actor!==m.holder){
    if(strategy==="transfer"||strategy==="discard"){
     const x=a.find(x=>x.type==="play"&&x.target===m.holder&&face(g,x)===(strategy==="transfer"?"顺手牵羊":"过河拆桥"));if(x)return x;
    }
    if(strategy==="response"||strategy==="dodge"||strategy==="counter"){
     const x=a.find(x=>x.type==="play"&&(strategy==="response"?face(g,x)==="南蛮入侵"||face(g,x)==="决斗"&&x.target===m.holder:strategy==="dodge"?slash(face(g,x))&&x.target===m.holder:face(g,x)==="过河拆桥"&&x.target===m.holder));if(x)return x;
    }
   }
   const bot=chooseBotAction(v);
   if(q.actor===m.holder&&strategy!=="use"&&bot.type==="play"&&(bot.card===m.card||bot.materials?.includes(m.card)))return a.find(x=>x.type==="end")??bot;
   return bot;
  }
 }
 return chooseBotAction(v);
}
export function run(seed,strategy,includeTrace=false,selfTrial=false){
 const trial=selfTrial?jinglueTrial(true):mode;
 let m=newMatch(trial,seed),selected=false,restores=0,stale=0,invalid=0,privacy=0,records=[],trace={initial:project(m.state),moves:[]};
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,a=select(g,strategy,selfTrial),mark=g.jinglueMark,menu=q.kind==="pick"&&q.title==="景略 · 观看手牌";
  selected ||= g.players.some(p=>p.general?.versionKey===jinglueVersion);
  if(menu){
   const viewer=(q.actor+1)%5,privateView=perspective(g,viewer);check(privateView.prompt?.kind==="pick"&&privateView.prompt.options.length===0&&privateView.actions.length===0,"private hand selection leaked");
   privacy++;const r=restore(trial,encode(m));check(JSON.stringify(project(r.state))===JSON.stringify(project(g)),"cold mark menu reset");m=r;restores++;
   check(!trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,"invalid mark index accepted");invalid++;
  }
  try{m=submit(m,a);checkState(m.state);}catch(err){console.log("jinglue-error "+JSON.stringify({seed,strategy,at:g.revision,prompt:q.kind,name:a.type==="activate"?a.name:null,error:String(err)}));throw err;}
  const n=m.state,next=n.jinglueMark,ev=n.events.filter(e=>e.seq>g.sequence);
  if(!mark&&next){
   check(menu&&a.type==="choose"&&next.card===q.options[a.index].card&&next.at===n.revision&&next.owner===q.actor,"mark wrong actual card");
   check(!trySubmit(m,a).accepted,"stale mark choice accepted");stale++;
   records.push({kind:"mark",at:g.revision,owner:next.owner,holder:next.holder,card:next.card,name:name(g,next.card)});
  }
  if(mark&&!next){
   const skill=ev.find(e=>e.type==="skill"&&e.origin?.versionKey===jinglueVersion&&e.origin.skillId==="sk-2245"),branch=skill?.origin?.branchId??"clear";
   const moves=n.transfers.filter(x=>x.id===mark.card);
   const record={kind:branch,at:g.revision,owner:mark.owner,holder:mark.holder,card:mark.card,name:name(g,mark.card),prompt:q.kind,action:a.type,source:q.kind==="evade"?(q.attack.as??name(g,q.attack.card)):q.kind==="duel"?(q.invasion?"南蛮入侵":"决斗"):null,moves,next:n.prompt?.kind??null,...(selfTrial?{beforeCount:q.kind==="discard"?q.count:null,afterCount:n.prompt?.kind==="discard"?n.prompt.count:null,beforeTurn:g.turn.seat,afterTurn:n.turn.seat}: {})};
   if(branch==="discard"||branch==="end")check(n.players[mark.owner].hand.includes(mark.card),"physical marked recovery missing");
   if(branch==="nullify")check(!n.players[mark.owner].hand.includes(mark.card),"used card wrongly reclaimed");
   records.push(record);
  }
  trace.moves.push({action:command(a),next:project(n)});
 }
 const save=encode(m),raw=JSON.stringify(trace)+"\n";
 if(m.state.result)check(encode(restore(trial,save))===save,"terminal save drift");
 return {seed,strategy,steps:trace.moves.length,winner:m.state.result,selected,restores,stale,invalid,privacy,records,traceSHA:hash(raw),saveSHA:hash(save),...(includeTrace?{trace,save}:{})};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
const started=Date.now(),results=[],covered=new Set(),strategies=["use","discard","end","response","dodge","transfer","counter"];let tries=0;
for(let seed=0;seed<40;seed++){
 const initial=newMatch(mode,seed);
 if(!initial.state.draft?.pool.some(xs=>xs.some(x=>x.versionKey===jinglueVersion)))continue;
 for(const strategy of strategies){
  const r=run(seed,strategy);results.push(r);tries++;console.log("jinglue-trial "+JSON.stringify(r));
  if(r.winner)for(const e of r.records){covered.add(e.kind);if(e.prompt==="duel"&&e.kind==="discard")covered.add("play-response-recover");if(e.prompt==="evade"&&e.kind==="nullify"&&slash(e.source))covered.add("slash-dodge-nullify");if(e.prompt==="counter"&&e.kind==="nullify")covered.add("counter-nullify");if(e.kind==="clear"&&e.moves.some(m=>m.dst>=3&&m.dst!==3+4*e.holder))covered.add("transfer-clear");}
  if(tries>=32)break;
 }
 if(tries>=32||["mark","nullify","discard","end","play-response-recover","slash-dodge-nullify","counter-nullify","transfer-clear"].every(k=>covered.has(k)))break;
}
console.log("jinglue-summary "+JSON.stringify({elapsedMs:Date.now()-started,tries,covered:[...covered],results}));
}
