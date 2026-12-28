// SPDX-License-Identifier: GPL-3.0-only
import {canonical,fingerprint} from './ir-lower.mjs';
const eq=(a,b)=>canonical(a)===canonical(b),fail=x=>{throw Error('Native lifecycle: '+x)},check=(v,x)=>{if(!v)fail(x)};
const exact=(v,keys)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(' ')===keys.split(' ').sort().join(' ');
/** Static evidence graph only. Group, global and subSkill edges retain their
 * distinct kinds; they are not permission to execute/activate a child. */
export function sourceGraph(manifest,trustedDigest){
 check(manifest.upstream==='8bacf20aa4be118c50b573678a53b12bf7e34280'&&fingerprint(manifest)===trustedDigest&&/^[a-f0-9]{64}$/.test(manifest.closureRegistrySha256),'source graph binding');
 check(Array.isArray(manifest.nodes)&&Array.isArray(manifest.edges),'graph shape');
 const ns=new Map(),qs=new Map();
 for(const n of manifest.nodes){
  check(exact(n,'qualified path line propertySha256 blob key')&&/^[a-zA-Z0-9_]+\/[a-zA-Z0-9_]+$/.test(n.qualified)&&Number.isSafeInteger(n.line)&&n.line>0&&/^[a-f0-9]{64}$/.test(n.propertySha256)&&/^[a-f0-9]{40}$/.test(n.blob)&&n.key===n.qualified+'@'+n.path+':'+n.line+':'+n.propertySha256&&!ns.has(n.key)&&!qs.has(n.qualified),'duplicate or malformed source node');
  ns.set(n.key,structuredClone(n));qs.set(n.qualified,n.key);
 }
 const edges=[];
 for(const e of manifest.edges){
  check(exact(e,'from kind to')&&ns.has(e.from)&&ns.has(e.to)&&['group','global','subSkill','call:addTempSkill','call:addSkills'].includes(e.kind),'unresolved source edge');
  check(!edges.some(x=>eq(x,e)),'duplicate source edge');edges.push(structuredClone(e));
 }
 return Object.freeze({
  node(qualified,key){check(qs.has(qualified)&&qs.get(qualified)===key,'exact qualified source identity required');return structuredClone(ns.get(key));},
  key(qualified){check(qs.has(qualified),'unknown qualified skill');return qs.get(qualified);},
  edges(qualified){check(qs.has(qualified),'unknown source skill');return structuredClone(edges.filter(e=>e.from===qs.get(qualified)));},
 });
}
const taken=g=>g.players.flatMap(p=>p.seized?[p.seized]:[]);
const pending=g=>g.stack.flatMap(e=>e.kind==='seizure'&&'grant' in e?[e.grant]:[]);
const events=(g,t)=>t.events.filter(e=>e.seq>g.sequence);
const choice=(g,a)=>g.prompt?.kind==='pick'&&a.type==='choose'?g.prompt.options[a.index]:null;
const loanWindow=g=>g.prompt?.kind==='pick'?g.prompt.options.find(o=>o.steps[0]?.kind==='seizure'&&o.steps[0].window?.cause==='夺锐')?.steps[0].window:null;
function expired(g,t,loan){
 const {owner,target}=loan;
 if(t.result!==null)return 'match-end';
 if(t.players[owner].life==='dead')return 'owner-death';
 if(t.players[target].life==='dead')return 'target-death';
 if(t.players[owner].silenced)return 'owner-silenced';
 if(g.turn.seat===target&&t.turn.number>g.turn.number)return 'target-turn-end';
 if(t.ticks.filter(x=>x.kind<=1).slice(0,-1).some(x=>x.value===target))return 'target-closed-in-native-ticks';
 return null;
}
const sameLoan=(a,b)=>!!a&&!!b&&a.owner===b.owner&&a.target===b.target&&a.skill===b.skill;
function loanIdentity(g,gx,graph,loan){
 check(g.scenario.seats[loan.owner]?.general?.name==='张辽·神'&&g.scenario.seats[loan.target]?.general?.name==='貂蝉'&&loan.skill==='闭月','unmapped native loan identity; no caption-only fallback');
 check(gx.players[loan.target].general?.skills.includes(loan.skill),'native original printed owner');
 return {grantSource:graph.key('extra/drlt_duorui'),borrowedSource:graph.key('standard/biyue')};
}
const receiptId=(id,kind,revision,details)=>fingerprint({match:id,kind,revision,details});
/** Observer/command port for actual pre-existing certified native lab
 * transitions. Does not write a Game, add a new rule, or run upstream JS. */
export class NativeLifecycle {
 #api;#skills;#scenario;#seed;#match;#id;#digest;#graph;#state;
 constructor(api,skills,scenario,seed,id,manifest,trustedDigest){
  check(scenario.id==='skill-bench-1'&&scenario.training&&!scenario.identity&&!scenario.contest&&scenario.seats.length===3,'native lab scope only');
  check(typeof id==='string'&&/^[a-z0-9-]+$/.test(id),'match domain');
  this.#api=api;this.#skills=skills;this.#scenario=scenario;this.#seed=seed;this.#id=id;this.#digest=trustedDigest;this.#graph=sourceGraph(manifest,trustedDigest);
  this.#match=api.newMatch(scenario,seed);this.#state={pending:null,active:null,awakened:[],records:[]};
 }
 get match(){return this.#match;} // trusted host only
 receipts(){return structuredClone(this.#state.records);}
 active(){return structuredClone(this.#state.active);}
 step(action){
  const g=this.#match.state;
  check(this.#api.legalActions(g).some(a=>eq(a,action)),'not an actual current native command');
  const oldLoan=taken(g);check(oldLoan.length<=1,'multiple native loans unsupported');
  const oldPending=pending(g);check(oldPending.length<=1,'multiple native grants unsupported');
  const selected=choice(g,action),w=loanWindow(g),stage=structuredClone(this.#state);
  const add=(kind,detail,t)=>{const id=receiptId(this.#id,kind,t.revision,detail);check(!stage.records.some(r=>r.id===id),'duplicate lifecycle receipt');stage.records.push({id,kind,revision:t.revision,turn:t.turn.number,...detail});return id;};
  const next=this.#api.submit(this.#match,action),t=next.state;this.#api.checkState(t);
  const loans=taken(t),deferred=pending(t),ev=events(g,t);check(loans.length<=1&&deferred.length<=1,'multiple native grant effects unsupported');
  if(w&&selected?.steps.length===0){
   check(!loans.length&&!deferred.length&&!stage.active&&!stage.pending,'cancel issued ownership');
   add('cancel',{owner:w.owner,target:w.target,source:this.#graph.key('extra/drlt_duorui'),requestRevision:g.revision},t);
  }
  if(w&&selected?.steps[0]?.choice){
   const c=selected.steps[0],loan={owner:w.owner,target:w.target,skill:c.choice.skill};
   check(action.actor===w.owner&&c.window?.cause==='夺锐'&&!stage.active&&!stage.pending&&!oldLoan.length&&!oldPending.length&&this.#skills.has(g.players[w.owner],'夺锐')&&this.#skills.has(g.players[w.target],loan.skill),'invalid native loan choice');
   const source=loanIdentity(g,g,this.#graph,loan),slot=c.choice.slot;
   const physical=slot?g.players[w.owner].equipment[slot]:undefined;
   if(physical!==undefined)check(t.transfers.some(x=>x.id===physical&&x.src===4+4*w.owner&&x.dst===1),'native loan physical price not paid');
   check(ev.some(e=>e.type==='skill'&&e.actor===w.owner&&e.name==='夺锐'),'native grant announcement missing');
   stage.pending={...loan,...source,requestRevision:g.revision,requestTurn:g.turn.number,slot,physical:physical??null};
  }
  if(!oldLoan.length&&loans.length){
   const loan=loans[0];check(stage.pending&&sameLoan(stage.pending,loan)&&!stage.active&&!deferred.length,'unbound native grant');
   check(t.players[loan.target].withheld===loan.skill&&this.#skills.has(t.players[loan.owner],loan.skill)&&!this.#skills.has(t.players[loan.target],loan.skill),'actual ownership/suppression mismatch');
   const detail={...stage.pending,term:{native:'target-turn-end/death/owner-silence/match-end',source:'target phaseAfter/dieAfter; source scheduling held'}};
   const id=add('grant',detail,t);stage.active={id,...detail};stage.pending=null;
  }
  if(oldLoan.length&&loans.length)check(stage.active&&sameLoan(oldLoan[0],loans[0])&&sameLoan(stage.active,loans[0])&&t.players[loans[0].target].withheld===loans[0].skill,'changed live ownership');
  if(oldLoan.length&&!loans.length){
   const loan=oldLoan[0],reason=expired(g,t,loan);
   check(stage.active&&sameLoan(stage.active,loan)&&reason&&t.players[loan.target].withheld===undefined&&!t.players[loan.owner].seized,'unjustified native removal');
   if(reason==='target-turn-end'&&t.players[loan.target].life==='alive')check(this.#skills.has(t.players[loan.target],loan.skill)&&!this.#skills.has(t.players[loan.owner],loan.skill),'expired grant did not return actual skills');
   add('remove',{grantId:stage.active.id,owner:loan.owner,target:loan.target,grantSource:stage.active.grantSource,borrowedSource:stage.active.borrowedSource,reason},t);stage.active=null;
  }
  if(deferred.length)check(stage.pending&&sameLoan(stage.pending,deferred[0])&&!stage.active&&!loans.length,'unbound deferred grant');
  if(stage.pending&&!deferred.length&&!loans.length){
   const reason=expired(g,t,stage.pending);
   check(reason,'lost unresolved native grant');add('pending-cancel',{...stage.pending,reason},t);stage.pending=null;
  }
  for(const p of t.players){
   const before=g.players[p.seat],was=before.spent?.includes('魂姿')??false,now=p.spent?.includes('魂姿')??false;
   check(!was||now,'awakening history was lost');
   check((p.spent??[]).filter(x=>x==='魂姿').length<=1,'duplicate native awakening');
   if(!was&&now){
    check(p.general?.name==='孙策'&&before.hp===1&&before.maxHp===p.maxHp+1&&!stage.awakened.includes(p.seat)&&ev.some(e=>e.type==='skill'&&e.actor===p.seat&&e.name==='魂姿'),'unbound native awakening');
    check(!this.#skills.has(before,'英姿')&&!this.#skills.has(before,'英魂')&&this.#skills.has(p,'英姿')&&this.#skills.has(p,'英魂'),'derived native skill ownership');
    const node=this.#graph.key('shenhua/hunzi');
    add('awaken',{owner:p.seat,nativeSource:'魂姿',source:node,nativeGrants:['native-training/英姿','native-training/英魂'],
     sourceDerivations:[this.#graph.key('refresh/reyingzi'),this.#graph.key('shenhua/gzyinghun')],sourceGrantMapping:'held-distinct-internal-ids',maxHpBefore:before.maxHp,maxHpAfter:p.maxHp},t);
    stage.awakened.push(p.seat);
   }
  }
  this.#state=stage;this.#match=next;return next;
 }
 checkpoint(){return {schema:'opensha/native-lifecycle/0',match:this.#id,seed:this.#seed,sourceDigest:this.#digest,nativeSave:this.#api.encode(this.#match),nativeHash:fingerprint(this.#match.state),ledger:structuredClone(this.#state)};}
 static restore(api,skills,scenario,manifest,trustedDigest,c){
  check(exact(c,'schema match seed sourceDigest nativeSave nativeHash ledger')&&c.schema==='opensha/native-lifecycle/0'&&c.sourceDigest===trustedDigest,'checkpoint fields/source');
  const host=new NativeLifecycle(api,skills,scenario,c.seed,c.match,manifest,trustedDigest),native=api.restore(scenario,c.nativeSave);
  // Native restore and independently re-observed accepted commands must agree.
  for(const a of native.moves)host.step(a);
  check(eq(host.checkpoint(),c),'replayed native ownership/evidence differs');
  return host;
 }
}
