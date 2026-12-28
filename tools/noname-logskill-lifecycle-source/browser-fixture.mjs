// SPDX-License-Identifier: GPL-3.0-only
// Actual original source physical card movement under synthetic local identity state.
// No gameplay rule, scheduler, ownership, card movement, or card knowledge method is replaced.
const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' actual='+JSON.stringify(a)+' expected='+JSON.stringify(b))};
const check=(x,m)=>{if(!x)throw Error(m)};
const emit=(kind,data)=>{const p=document.createElement('pre');p.id='result';p.textContent=kind+' '+JSON.stringify(data);document.body.replaceChildren(p)};
const evidence={cases:[],triggerObservations:[],presentation:[],scope:'original nhguizhu skill object, reference global dying/usable/frequent/logTarget/draw; synthetic outer seats and rescue/phase boundary policy; actual native event and DOM input; no whole App',fullApplicationBootstrap:false};
try{
 const core=await import('./noname.js');
 const {Player}=await import('./noname/library/element/player.js');
 const {Card}=await import('./noname/library/element/card.js');
 const {GameEvent,GameEventManager}=await import('./noname/library/element/gameEvent.ts');
 const {Content}=await import('./noname/library/element/content.ts');
 const {Control}=await import('./noname/library/element/control.js');
 const {skill:originalSkill,source:sourcePin}=await import('./nhguizhu-reference.mjs');
 evidence.source=sourcePin;
 await import('./noname/init/polyfill.ts');
 const {lib}=core;
 lib.config={...lib.config,mode:'identity',debug:false,dev:false,ignore_error:false,touchscreen:false,autoskilllist:['nhguizhu'],seperate_control:false,button_press:false,auto_confirm:false,show_phase_prompt:false,background_audio:false,background_speak:false,animation:false,low_performance:true,sync_speed:false,show_log:'off',sort_card:()=>2,reverse_sort:false,game_speed:'vvfast',layout:'default',intro:''};
 core.setStatus();core.setGame();
 const {game,get,_status,ui}=core;
 check(lib.element.Player===Player&&lib.element.Card===Card&&lib.element.GameEvent===GameEvent&&lib.element.content===Content,'actual native source classes/content');
 check(_status.eventManager instanceof GameEventManager,'actual native event manager');
 game.layout='default';game.roundNumber=1;game.phaseNumber=0;_status.mode='normal';_status.gameDrawed=true;
 lib.skill.global=[];lib.hookmap={};lib.hook={globalskill:{}};
 function node(name){const n=document.createElement('div');n.className=name;return n;}
 for(const key of ['cardPile','discardPile','special','ordering','sidebar','arenalog','historybar','arena']){
  ui[key]=node(key);ui[key].id=key;document.body.append(ui[key]);
 }
 // Explicit display-only seam. Source game.updateRoundNumber still updates pileTop
 // and broadcasts its original local callback; no physical movement/state is replaced.
 for(const key of ['updatehl','updatej','updateRoundNumber']){
  ui[key]=(...args)=>{evidence.presentation.push({name:key,argc:args.length})};
 }
 function seat(id,position){
  const p=new Player(ui.arena);p.buildNode();p.buildProperty();p.playerid=id;p.dataset.position=String(position);p.name=p.name1='fixture_'+id;p.hp=4;p.maxHp=4;p.hujia=0;p.side=true;p.identity=position===0?'zhu':'fan';
  lib.character[p.name]=['male','wei',4,[],[]];lib.translate[p.name]=p.name;
  document.body.append(p.node.handcards1,p.node.handcards2);
  return p;
 }
 const A=seat('A',0),B=seat('B',1),C=seat('C',2),seats=[A,B,C];
 game.players=seats.slice();game.dead=[];game.me=A;game.playerMap={A,B,C};seats.forEach((p,i)=>p.nextSeat=seats[(i+1)%seats.length]);_status.currentPhase=A;
 const labels=new Map(),all=[];
 function card(id,parent){
  const c=new Card();c.buildNode();c.buildProperty();c.cardid=get.id();c.name='fixture_card_'+id;c.suit='spade';c.number=1+all.length%13;
  lib.card[c.name]={type:'basic',enable:true};lib.translate[c.name]=id;
  parent.append(c);labels.set(c,id);all.push(c);return c;
 }
 const ah=card('A0',A.node.handcards1),bh=card('B0',B.node.handcards1),ch=card('C0',C.node.handcards1);
 const d=Array.from({length:14},(_,i)=>card('D'+(i+1),ui.cardPile));
 check(new Set(all.map(c=>c.cardid)).size===all.length,'unique actual source card IDs');
 check(all.every(c=>c instanceof Card),'actual DOM Card instances');
 const ids=cards=>Array.isArray(cards)?cards.map(c=>labels.get(c)??'foreign'):null;
 const zone=()=>({
  pile:ids([...ui.cardPile.children]),discard:ids([...ui.discardPile.children]),special:ids([...ui.special.children]),ordering:ids([...ui.ordering.children]),
  players:Object.fromEntries(seats.map(p=>[p.playerid,{h:ids(p.getCards('h')),s:ids(p.getCards('s')),e:ids(p.getCards('e')),j:ids(p.getCards('j')),x:ids(p.getCards('x')),gainStat:p.getStat().gain??0,gainHistory:p.getHistory('gain').length,loseHistory:p.getHistory('lose').length}])),
  detached:all.filter(c=>!c.parentNode||c.parentNode instanceof DocumentFragment).map(c=>labels.get(c)),
 });
 function stable(){
  const lists=[...['cardPile','discardPile','special','ordering'].map(k=>[...ui[k].children]),...seats.flatMap(p=>['handcards1','handcards2','equips','judges','expansions'].map(k=>[...p.node[k].children]))];
  const observed=lists.flat().filter(c=>c instanceof Card);
  check(new Set(observed).size===observed.length&&observed.length===all.length&&all.every(c=>observed.includes(c)),'physical universe mismatch at stable checkpoint');
  const z=zone();check(z.detached.length===0,'unexpected detached physical card at stable checkpoint');
  return z;
 }
 const nativeHistory=()=>game.getAllGlobalHistory('everything').map(e=>({name:e.name,player:e.player?.playerid??null,source:e.source?.playerid??null,parent:e.parent?.name??null,trigger:e.triggername??null,type:e.type??null,cards:ids(e.cards),visible:e.visible===true,finished:!!e.finished,cancelled:!!e._cancelled}));
 const movement=()=>game.getAllGlobalHistory('cardMove').map(e=>({name:e.name,player:e.player?.playerid??null,parent:e.parent?.name??null,cards:ids(e.cards),hs:ids(e.hs),type:e.type??null,destination:e.position===ui.discardPile?'discard':e.position===ui.special?'special':e.position===ui.cardPile?'pile':e.position===ui.ordering?'ordering':null,visible:e.visible===true}));
 const known=c=>({owner:get.owner(c)?.playerid??null,position:get.position(c,true)??null,viewers:seats.map(p=>c.isKnownBy(p)===true),removing:c.classList.contains('removing')});
 ui.control=node('control');ui.canvas=document.createElement('canvas');document.body.append(ui.control,ui.canvas);ui.controls=[];ui.dialogs=[];ui.selected={buttons:[],cards:[],targets:[]};ui.touchlines=[];_status.noupdatec=true;ui.update=()=>{};_status.lastdragchange=[];_status.dragline=[];
 const names=['drawBefore','drawBegin','drawAfter','drawCancelled','gainBefore','gainBegin','gainAfter','loseBefore','loseAfter','discardBefore','discard','discardAfter'];
 for(const n of names){
  const id='fixture_probe_'+n;A.skills.push(id);lib.translate[id]=id;lib.translate[id+'_info']='Synthetic read-only native trigger observation';
  lib.skill[id]={trigger:{global:n},forced:true,popup:false,silent:true,content:async(event,trigger,player)=>{
   evidence.triggerObservations.push({trigger:n,event:event.name,parent:event.parent?.name??null,sourceEvent:trigger?.name??null,actor:trigger?.player?.playerid??null,zones:zone()});
   if(n==='drawBegin'&&trigger?.fixtureCancel===true)trigger.cancel();
  }};
  lib.hookmap[n]=true;lib.hook['A_global_'+n]=[id];
 }

 // Only rendering/voice entry points are disabled; native logSkill and history stay original.
 for(const p of seats)for(const key of ['$draw','$damagepop','trySkillAnimate','line'])p[key]=(...args)=>{evidence.presentation.push({name:key,actor:p.playerid,argc:args.length})};
 game.trySkillAudio=()=>{evidence.presentation.push({name:'trySkillAudio',disabled:true})};
 game.logv=()=>{evidence.presentation.push({name:'logv',disabled:true})};
 const install=(id,n,info)=>{A.skills.push(id);lib.skill[id]=info;lib.hookmap[n]=true;(lib.hook['A_global_'+n]??=[]).push(id);lib.translate[id]=id;lib.translate[id+'_info']='reference fixture'};
 install('nhguizhu','dying',originalSkill);
 const usage=()=>A.getStat('triggerSkill').nhguizhu??0;
 const logs=()=>A.getHistory('useSkill').filter(x=>x.skill==='nhguizhu').map(x=>({skill:x.skill,targets:x.targets?.map(y=>y.playerid),owner:A.playerid,sourceSkill:x.sourceSkill,type:x.type}));

 const lifecycle=[], identities=new WeakMap(), firstSeen=new WeakSet();let nextIdentity=0;
 function id(e){if(e==null)return null;if(!identities.has(e))identities.set(e,++nextIdentity);return identities.get(e)}
 function ref(e){return e?{id:id(e),name:e.name,actor:e.player?.playerid??null,skill:e.skill??null,sourceSkill:e.sourceSkill??null,targets:Array.isArray(e.targets)?e.targets.map(p=>p.playerid):null,parent:id(e.parent),parentName:e.parent?.name??null,logEvent:id(e.log_event)}:null}
 const record=(kind,payload)=>lifecycle.push({ordinal:lifecycle.length+1,kind,usage:usage(),logs:logs(),...payload});
 const relevantEvent=e=>e&&(['nhguizhu','draw','gain'].includes(e.name)||(e.name==='trigger'&&e.skill==='nhguizhu')||(['logSkillBegin','logSkill'].includes(e.name)&&e.skill==='nhguizhu')));
 function listener(values){
  const active=values[0]??null,previous=values[1]??null;
  if(!active||!relevantEvent(active))return;
  const first=!firstSeen.has(active);firstSeen.add(active);
  record(first?'native-first-active':'native-resume',{event:ref(active),previous:ref(previous)});
 }
 lib.announce.subscribe('Noname.Game.Event.Changed',listener);
 // Only new hook is a fixture-specific read-only native log callback, not a substitute for Player.logSkill.
 const hook='fixture_observe_log_skill';
 lib.skill[hook]={hookTrigger:{log(owner,name,targets){
  if(name!=='nhguizhu')return;
  const active=_status.event;
  record('sync-hook-log',{owner:owner.playerid,skill:name,targets:targets.map(p=>p.playerid),active:ref(active),
   queuedNext:active.next.map(ref),queuedAfter:active.after.map(ref)});
 }}};
 A._hookTrigger=[hook];
 const phaseObservations=[],reentrant=[];
 install('fixture_dying_rescue','dying',{trigger:{global:'dying'},forced:true,popup:false,silent:true,priority:-999,content:async(event,trigger,player)=>{
   const target=trigger.player;check(target.hp===0&&target.isDying(),'actual dying state before synthetic rescue policy');
   reentrant.push({target:target.playerid,usage:usage(),isDying:target.isDying(),reentrantBlocked:target.dying()===undefined});
   await target.recover(1);
 }});
 // Real phase lifecycle resets all players' usage before phaseBeforeStart. Stop later phase work deliberately.
 _status.roundStart=C;lib.onround=[];
 install('fixture_before_phase','phaseBefore',{trigger:{global:'phaseBefore'},forced:true,popup:false,silent:true,content:async(event,trigger)=>{phaseObservations.push({name:'phaseBefore',active:trigger.player.playerid,usage:usage(),stats:seats.map(p=>p.stat.length)})}});
 install('fixture_after_phase_reset','phaseBeforeStart',{trigger:{global:'phaseBeforeStart'},forced:true,popup:false,silent:true,content:async(event,trigger)=>{phaseObservations.push({name:'phaseBeforeStart',active:trigger.player.playerid,usage:usage(),stats:seats.map(p=>p.stat.length)});trigger.cancel()}});
 const root=game.createEvent('fixtureRoot',false);root.player=A;root.source=A;
 const snapshot=()=>({zone:stable(),usage:usage(),logs:logs(),hp:seats.map(p=>p.hp),dying:_status.dying.map(p=>p.playerid),statLengths:seats.map(p=>p.stat.length),turn:game.phaseNumber});
 root.setContent(async()=>{
  const noDying=B.dying();check(noDying===undefined,'healthy target has no native dying event');
  evidence.cases.push({case:'healthy no event',before:snapshot(),after:snapshot()});
  async function dying(target,answer,expectedUsage,expectedGain){
   const before=snapshot();target.hp=0;target.update(); // synthetic incoming lethal-state setup, not actual damage.
   _status.clicked=false;
   const e=target.dying();check(e instanceof GameEvent&&e.player===target,'actual source dying event owner');
   const pending=e.forResult();let chooser=null;
   for(let i=0;i<140&&!e.finished;i++){if(_status.paused&&_status.event?.name==='chooseBool'){chooser=_status.event;break}await new Promise(r=>setTimeout(r,5))}
   if(answer===null){check(!chooser,'used skill offered again');await pending}
   else{
    check(chooser instanceof GameEvent&&chooser.player===A&&chooser.frequentSkill==='nhguizhu'&&chooser.choosing===true,'native optional choice owner and frequent marker');
    check(usage()===before.usage&&logs().length===before.logs.length,'usage and log before acceptance');
    check(ui.confirm instanceof Control,'native confirmation control');
    const button=[...ui.confirm.children].find(n=>n.link===(answer?'ok':'cancel'));check(button?.isConnected,'actual source button');button.click();await pending;
   }
   const after=snapshot();
   check(after.usage===expectedUsage,'native accepted-only usage');check(after.zone.players.A.h.length-before.zone.players.A.h.length===expectedGain,'native actual draw physical count');
   check(target.hp===1&&!target.isDying()&&e.finished,'actual recovery and dying exit');
   check(reentrant.at(-1)?.reentrantBlocked===true,'same target recursive dying blocked');
   if(expectedGain){check(after.logs.length===before.logs.length+1,'native logSkill history');eq(after.logs.at(-1).targets,[target.playerid],'logTarget is original dying player');eq(after.zone.pile,before.zone.pile.slice(2),'original top cards removed')}
   else{eq(after.logs,before.logs,'no useSkill log without accepted skill');eq(after.zone.pile,before.zone.pile,'no draw without acceptance')}
   evidence.cases.push({case:'dying-'+target.playerid+'-'+String(answer),before,after,choice:answer,chooser:chooser?.player?.playerid??null,frequent:chooser?.frequentSkill??null,actualSource:true});
  }
  await dying(B,false,0,0);
  await dying(C,true,1,2);
  await dying(B,null,1,0);
  await dying(C,null,1,0);
  const pre=snapshot(),phase=B.phase();await phase;const after=snapshot();
  check(pre.usage===1&&after.usage===0,'real native phase reset all-seat usage');
  eq(after.statLengths,pre.statLengths.map(x=>x+1),'all players actual new stat frame');
  eq(phaseObservations.map(x=>[x.name,x.usage]),[['phaseBefore',1],['phaseBeforeStart',0]],'phaseBefore observes prior usage, phaseBeforeStart sees reset');
  evidence.cases.push({case:'actual phase reset before synthetic stop',before:pre,after,phaseObservations});
  await dying(B,true,1,2);
  await dying(C,null,1,0);
  evidence.final=snapshot();
 });
 await root.start();check(root.finished&&_status.eventManager.eventStack.length===0,'native scheduler exited');

 lib.announce.unsubscribe('Noname.Game.Event.Changed',listener);
 evidence.lifecycle=lifecycle;
 const hooks=lifecycle.filter(x=>x.kind==='sync-hook-log');
 eq(hooks.map(x=>[x.owner,x.targets,x.usage,x.logs.length]),[['A',['C'],0,1],['A',['B'],0,1]],'native synchronous hook sees history appended before usage increment');
 const activation=[];
 for(const h of hooks){
  check(h.active.name==='trigger'&&h.active.skill==='nhguizhu','sync hook native trigger scope');
  const begin=h.queuedNext.find(x=>x?.name==='logSkillBegin'&&x.skill==='nhguizhu'),after=h.queuedAfter.find(x=>x?.name==='logSkill'&&x.skill==='nhguizhu');
  check(begin&&after,'native immediate/deferred log events queued in actual source trigger');
  const entries=lifecycle.filter(x=>x.kind==='native-first-active');
  const bi=entries.find(x=>x.event.id===begin.id),ai=entries.find(x=>x.event.id===after.id),body=entries.find(x=>x.event.name==='nhguizhu'&&x.event.parent===h.active.id);
  check(bi&&ai&&body,'both actual log lifecycle events and actual skill body observed');
  const draw=entries.find(x=>x.event.name==='draw'&&x.event.parent===body.event.id);
  check(draw,'actual draw child of exact skill body');
  check(h.ordinal<bi.ordinal&&bi.ordinal<body.ordinal&&body.ordinal<draw.ordinal&&draw.ordinal<ai.ordinal,'actual source log hook / immediate begin / content / draw / deferred log order');
  for(const x of [bi,ai,body,draw])check(x.usage===1,'usage consumed before lifecycle/body');
  eq(bi.event.targets,h.targets,'actual native begin targets');eq(ai.event.targets,h.targets,'actual native deferred targets');
  eq([bi.event.actor,ai.event.actor,body.event.actor,draw.event.actor],['A','A','A','A'],'source owner actor');
  eq([bi.event.sourceSkill,ai.event.sourceSkill],['nhguizhu','nhguizhu'],'sourceSkill actual native log identity');
  activation.push({owner:h.owner,targets:h.targets,trigger:h.active.id,hookOrdinal:h.ordinal,begin:bi,body,draw,deferred:ai});
 }
 evidence.lifecycleActivations=activation;check(hooks.length===2,'decline and used windows must not invoke log hooks');
 evidence.history=nativeHistory();evidence.moves=movement();evidence.reentrant=reentrant;evidence.phaseObservations=phaseObservations;evidence.physicalUniverse={count:all.length,distinctIds:new Set(all.map(c=>c.cardid)).size};evidence.fullApplicationBootstrap=false;evidence.realNativeClasses=true;
 emit('NATIVE_PHYSICAL_TRANSFER_OK',evidence);
}catch(e){evidence.error=String(e);evidence.stack=String(e.stack);emit('NATIVE_PHYSICAL_TRANSFER_HOLD',evidence)}
