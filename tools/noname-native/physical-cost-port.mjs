// SPDX-License-Identifier: GPL-3.0-only
import {canonical,fingerprint} from './ir-lower.mjs';
const same=(a,b)=>canonical(a)===canonical(b);
const deny=x=>{throw Error('Physical cost port: '+x)};
const check=(x,m)=>{if(!x)deny(m)};
const exact=(v,k)=>v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).sort().join(' ')===k.split(' ').sort().join(' ');
const unique=x=>new Set(x).size===x.length;
const digest=x=>fingerprint(x);
const req=['discardSelected','draw','eventDispatch','expr:and','expr:eventAddedSkill','expr:hasCards','query:selectedCardCount','resumeAndPrivacy','selectDiscardCards','skillOwnership','sourceAIChoicePolicy','sourceDecisionPolicy','sourceSelectionReservationAndPayment'];
/** Validate exactly the source mechanics subset; not its trigger authorization. */
export function validatePhysicalCostIR(source,trusted){
 check(exact(source,'upstream sourceBlob compilerSha sourceIRDigest ir')&&source.upstream==='8bacf20aa4be118c50b573678a53b12bf7e34280'&&/^[a-f0-9]{40}$/.test(source.sourceBlob)&&/^[a-f0-9]{64}$/.test(source.compilerSha)&&source.sourceIRDigest===digest(source.ir),'source binding');
 check(exact(trusted,'upstream sourceBlob compilerSha sourceIRDigest')&&['upstream','sourceBlob','compilerSha','sourceIRDigest'].every(k=>trusted[k]===source[k]),'trusted source manifest mismatch');
 const ir=source.ir;
 check(exact(ir,'schema skill sourceSha256 trigger activation mode transport guard cost effect requirements metadata staticMetadata productionEligible')&&ir.schema==='opensha.skill-ir/2'&&ir.productionEligible===false&&/^[0-9a-f]{64}$/.test(ir.sourceSha256),'schema');
 check(ir.mode==='identity'&&ir.transport==='offline'&&ir.activation==='optionalCost'&&same(ir.trigger,{actor:'player',event:'changeSkillsAfter'})&&same(ir.guard,{op:'and',args:[{op:'eventAddedSkill',skill:ir.skill},{op:'hasCards',who:'owner',zone:'he'}]}),'source trigger scope held');
 check(same(ir.requirements,req)&&same(ir.metadata,{preHiddenOtherModesUnsupported:false,audioNotImported:true,aiNotTranslated:true}),'source capability list');
 check(Array.isArray(ir.staticMetadata)&&ir.staticMetadata.length===1&&exact(ir.staticMetadata[0],'field sha256')&&ir.staticMetadata[0].field==='audio'&&/^[a-f0-9]{64}$/.test(ir.staticMetadata[0].sha256),'static metadata');
 check(Array.isArray(ir.cost)&&ir.cost.length===1,'single cost');
 const c=ir.cost[0];check(exact(c,'op who zone min max optional discardable bind selection metadata promptSha256'),'cost fields');
 const {metadata,promptSha256,...mechanics}=c;
 check(same(mechanics,{op:'selectDiscardCards',who:'owner',zone:'he',min:1,max:2,optional:true,discardable:true,bind:'costResult',selection:'selectedCards'}),'cost shape');
 check(Array.isArray(metadata)&&metadata.length===2&&metadata.every(m=>exact(m,'key astSha256')&&/^[a-f0-9]{64}$/.test(m.astSha256))&&same(metadata.map(m=>m.key),['prompt','ai'])&&/^[a-f0-9]{64}$/.test(promptSha256),'cost metadata');
 check(same(ir.effect,[{op:'discardSelected',who:'owner',selection:'costResult'},{op:'draw',who:'owner',count:{ref:'selectedCardCount'},nodelay:false}]),'pay then draw exact selected result');
 return {min:c.min,max:c.max,zone:c.zone,sourceIRDigest:source.sourceIRDigest,triggerHeld:true,productionEligible:false,sourceMetadata:structuredClone({staticMetadata:ir.staticMetadata,costMetadata:metadata,promptSha256})};
}
const custody=(g,owner,id)=>{
 const p=g.players[owner];
 check(Number.isSafeInteger(id)&&g.scenario.cards[id]&&p?.life==='alive','invalid physical card/owner');
 const hand=p.hand.includes(id),gear=Object.values(p.equipment).includes(id);
 check(hand!==gear,'physical card not exclusively owned in allowed zone');
 return {id:'c'+id,owner,zone:hand?'hand':'equipment'};
};
const physical=g=>({hands:g.players.map(p=>p.hand),gear:g.players.map(p=>p.equipment),draw:g.drawPile,discard:g.discardPile,resolving:g.resolving,storage:g.players.map(p=>p.storage),delays:g.players.map(p=>p.delays)});
const noMovement=(a,b)=>same(physical(a.state),physical(b.state))&&b.state.transfers.length===0;
const legal=(api,m,a)=>api.legalActions(m.state).some(x=>same(x,a));
function scope(m,owner,turn){
 const g=m.state,p=g.players[owner];
 check(g.scenario.identity&&g.scenario.id==='identity-1-5-1'&&g.scenario.seats.length===5&&!g.scenario.training&&!g.scenario.contest&&!g.scenario.rulePack&&p?.life==='alive'&&!g.players.some(x=>x.general?.versionKey),'ordinary classic identity only');
 check(g.turn.seat===owner&&g.turn.number===turn&&g.turn.phase==='play'&&g.result===null,'native owner/turn/phase changed');
 check(!g.rules.rules.some(r=>['@discardable','@canDiscard','@canPay','@ignoredHand'].includes(r.point))&&!g.turn.flags.some(f=>f.startsWith('andong/')||f.includes('/sk-4086/')),'unmapped discard policy');
}
function readMenu(api,m,owner,turn,skill,selected,contract){
 scope(m,owner,turn);
 const g=m.state,q=g.prompt;
 check(q?.kind==='pick'&&q.actor===owner&&unique(selected)&&selected.length<=contract.max,'native private menu');
 const chosen=selected.map(id=>custody(g,owner,id));
 const rows=[];
 for(const [i,o] of q.options.entries()){
  const action={actor:owner,at:g.revision,type:'choose',index:i};
  check(legal(api,m,action),'native menu not authorized');
  if(o.steps.length===0){
   rows.push({action,kind:'cancel',ids:[],bridge:{accepted:false,cards:[],targets:[],control:null}});continue;
  }
  const s=o.steps[0];
  if(o.steps.length===1&&s.kind==='selectSkill'){
   check(s.actor===owner&&s.name===skill&&same(s.targets,[])&&same(s.cards,[...selected,o.card])&&!selected.includes(o.card),'native selection shape');
   const card=custody(g,owner,o.card);
   if(selected.length<contract.max)rows.push({action,kind:'select',ids:[...selected,o.card],bridge:{accepted:true,cards:[...chosen,card],targets:[],control:'select'}});
   continue;
  }
  const [log,flag,pay,draw]=o.steps;
  check(o.steps.length===4&&same(log,{kind:'logSkill',actor:owner,name:skill})&&same(flag,{kind:'flag',name:skill})&&same(pay,{kind:'payment',actor:owner,title:skill,count:selected.length,equipment:true,cards:selected,after:[]})&&same(draw,{kind:'draw',actor:owner,count:selected.length})&&selected.length>=contract.min,'native commit/reward shape');
  rows.push({action,kind:'finish',ids:[...selected],bridge:{accepted:true,cards:chosen,targets:[],control:'finish'}});
 }
 check(rows.filter(x=>x.kind==='cancel').length===1&&rows.filter(x=>x.kind==='finish').length===Number(selected.length>=contract.min)&&rows.length>1&&rows.length<=256,'native bounded menu');
 return rows;
}
const REHYDRATE=Symbol('trusted cost port restore');
const optionResult=o=>({bool:o.bridge.accepted,cards:o.bridge.cards.map(x=>x.id),targets:o.bridge.targets,control:o.bridge.control});
/** Trusted host-only adapter around actual engine commands. Player-facing
 * input is only the opaque event/stamp/option with actor transport-bound. */
export class NativePhysicalCost {
 #api;#J;#journal;#match;#owner;#turn;#skill;#selected=[];#contract;#rows=[];#event;#stage='selecting';#pending;
 constructor(api,J,source,trusted,match,activation,matchId,secret){
  if(api===REHYDRATE)return;
  this.#api=api;this.#J=J;this.#contract=validatePhysicalCostIR(source,trusted);
  check(activation?.type==='activate'&&legal(api,match,activation),'not an actual legal activation');
  this.#owner=activation.actor;this.#turn=match.state.turn.number;this.#skill=activation.name;
  scope(match,this.#owner,this.#turn);
  const next=api.submit(match,activation);check(noMovement(match,next),'activation paid before selection');
  this.#match=next;this.#journal=new J(matchId,next.state.players.length,secret);this.#open();
 }
 #prepareMenu(j,m,selected){
  const rows=readMenu(this.#api,m,this.#owner,this.#turn,this.#skill,selected,this.#contract);
  const match=j.trustedSnapshot().match;
  const event=j.open({match,revision:j.revision,parent:null,owner:this.#owner,name:'selectDiscardCards'});
  j.offer({match,revision:j.revision,event,options:rows.map(x=>x.bridge)});
  return {rows,event};
 }
 #open(){const menu=this.#prepareMenu(this.#journal,this.#match,this.#selected);this.#rows=menu.rows;this.#event=menu.event;}
 get match(){return this.#match;} // trusted host-side only
 get stage(){return this.#stage;}
 view(viewer){return this.#journal.view(viewer);}
 submit(actor,request){
  check(this.#stage==='selecting'&&actor===this.#owner,'selection not current owner');
  const row=this.#rows.find((_,i)=>request.option==='o'+i);check(row,'unknown native menu option');
  const j=this.#J.restore(this.#journal.trustedSnapshot()),match=request.match;
  j.submit(actor,request);
  const confirm=()=>j.confirm({match,revision:j.revision,event:this.#event,actor,result:optionResult(row)});
  // For the final cost selection, confirm the selected physical result
  // while the native legal payment stays pending and has not executed.
  if(row.kind==='finish'){
   const actual=readMenu(this.#api,this.#match,this.#owner,this.#turn,this.#skill,this.#selected,this.#contract).find(r=>r.kind==='finish');
   check(same(actual,row),'actual native payment continuation changed');
   confirm();this.#journal=j;this.#pending={row:structuredClone(row),nativeSave:this.#api.encode(this.#match),nativeState:digest(this.#match.state),event:this.#event};this.#stage='reserved';return {stage:this.#stage};
  }
  const next=this.#api.submit(this.#match,row.action);
  check(noMovement(this.#match,next),'selection/cancellation mutated physical cards');
  confirm();j.close({match,revision:j.revision,event:this.#event});
  const menu=row.kind==='select'?this.#prepareMenu(j,next,row.ids):undefined;
  // Publish neither game nor journal if any next-menu validation fails.
  this.#journal=j;this.#match=next;this.#selected=[...row.ids];
  if(row.kind==='cancel'){this.#stage='cancelled';return {stage:this.#stage};}
  this.#rows=menu.rows;this.#event=menu.event;return {stage:this.#stage};
 }
 /** Host reattaches the actual cold-restored native Match. Never accept card
  * IDs, payer, reward, or revision from a player. Payment is single-use. */
 commitPayment({matchId,match:current}){
  check(this.#stage==='reserved'&&this.#pending&&matchId===this.#journal.trustedSnapshot().match&&this.#api.encode(current)===this.#pending.nativeSave,'stale/foreign native payment');
  check(digest(current.state)===this.#pending.nativeState,'forged current native state');
  const replay=this.#api.restore(this.#match.state.scenario,this.#pending.nativeSave);
  check(digest(replay.state)===this.#pending.nativeState,'authoritative native replay differs');
  const row=readMenu(this.#api,replay,this.#owner,this.#turn,this.#skill,this.#selected,this.#contract).find(x=>x.kind==='finish');
  check(same(row,this.#pending.row),'changed actual native payment/ownership');
  const j=this.#J.restore(this.#journal.trustedSnapshot()),match=j.trustedSnapshot().match;
  check(same(j.view(this.#owner).privateChoice.result,optionResult(row)),'restored result mismatch');
  const next=this.#api.submit(replay,row.action);this.#api.checkState(next.state);
  const expected=row.bridge.cards.map(c=>({id:Number(c.id.slice(1)),src:(c.zone==='hand'?3:4)+4*this.#owner,dst:1,bottom:false}));
  const actual=next.state.transfers.filter(x=>expected.some(y=>y.id===x.id&&x.dst===1));
  check(same(actual,expected),'actual physical payment differs');
  const ev=next.state.events.filter(e=>e.seq>current.state.sequence);
  check(same(ev.filter(e=>e.type==='discard'&&e.actor===this.#owner).map(e=>e.card),row.ids)&&ev.some(e=>e.type==='draw'&&e.actor===this.#owner&&e.amount===row.ids.length),'actual discard and reward differ');
  j.close({match,revision:j.revision,event:this.#pending.event});this.#journal=j;this.#match=next;this.#stage='paid';this.#pending=undefined;
  return next;
 }
 /** Trusted host-only checkpoint: private card choices and bridge secret
  * must never be sent to clients. Both ledgers are replayed before resuming. */
 checkpoint(){
  check(this.#stage==='selecting'||this.#stage==='reserved','no live selection checkpoint');
  return {schema:'opensha/native-physical-cost/0',sourceIRDigest:this.#contract.sourceIRDigest,owner:this.#owner,turn:this.#turn,skill:this.#skill,selected:this.#selected.slice(),stage:this.#stage,event:this.#event,
   nativeSave:this.#api.encode(this.#match),nativeState:digest(this.#match.state),journal:this.#journal.trustedSnapshot()};
 }
 static restore(api,J,source,trusted,scenario,c){
  check(exact(c,'schema sourceIRDigest owner turn skill selected stage event nativeSave nativeState journal')&&c.schema==='opensha/native-physical-cost/0'&&['selecting','reserved'].includes(c.stage)&&Array.isArray(c.selected),'checkpoint shape');
  const p=new NativePhysicalCost(REHYDRATE);
  p.#api=api;p.#J=J;p.#contract=validatePhysicalCostIR(source,trusted);
  check(c.sourceIRDigest===p.#contract.sourceIRDigest,'checkpoint source differs');
  p.#match=api.restore(scenario,c.nativeSave);
  check(digest(p.#match.state)===c.nativeState,'checkpoint native replay differs');
  p.#journal=J.restore(c.journal);p.#owner=c.owner;p.#turn=c.turn;p.#skill=c.skill;p.#selected=[...c.selected];p.#stage=c.stage;p.#event=c.event;
  p.#rows=readMenu(api,p.#match,p.#owner,p.#turn,p.#skill,p.#selected,p.#contract);
  const view=p.#journal.view(p.#owner).privateChoice;
  check(view?.event===p.#event,'checkpoint private event differs');
  if(c.stage==='selecting'){
   check(view.status==='offered'&&same(view.options,p.#rows.map((x,i)=>({id:'o'+i,...x.bridge}))),'checkpoint native menu differs');
  }else{
   const row=p.#rows.find(x=>x.kind==='finish');
   check(row&&view.status==='confirmed'&&same(view.result,optionResult(row)),'checkpoint reserved cost differs');
   p.#pending={row:structuredClone(row),nativeSave:c.nativeSave,nativeState:c.nativeState,event:p.#event};
  }
  return p;
 }
 /** Compare restored transport and game state at decision boundaries. This
  * is not a persisted native promise, and raw journal never leaves host. */
 restoreEvidence(scenario){
  const restored=this.#api.restore(scenario,this.#api.encode(this.#match));
  const restoredJournal=this.#J.restore(this.#journal.trustedSnapshot());
  check(same(this.#journal.view(this.#owner),restoredJournal.view(this.#owner)),'transport replay differs');
  if(this.#stage==='selecting'||this.#stage==='reserved')check(same(readMenu(this.#api,restored,this.#owner,this.#turn,this.#skill,this.#selected,this.#contract),this.#rows),'native menu replay differs');
  return restored;
 }
}
