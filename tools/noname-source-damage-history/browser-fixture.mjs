// SPDX-License-Identifier: GPL-3.0-only
// Actual original source physical card movement under synthetic local identity state.
// No gameplay rule, scheduler, ownership, card movement, or card knowledge method is replaced.
const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' actual='+JSON.stringify(a)+' expected='+JSON.stringify(b))};
const check=(x,m)=>{if(!x)throw Error(m)};
const emit=(kind,data)=>{const p=document.createElement('pre');p.id='result';p.textContent=kind+' '+JSON.stringify(data);document.body.replaceChildren(p)};
const evidence={cases:[],triggerObservations:[],presentation:[],scope:'original reshengxi skill object, reference global dying/usable/frequent/logTarget/draw; synthetic outer seats and rescue/phase boundary policy; actual native event and DOM input; no whole App',fullApplicationBootstrap:false};
try{
 const core=await import('./noname.js');
 const {Player}=await import('./noname/library/element/player.js');
 const {Card}=await import('./noname/library/element/card.js');
 const {GameEvent,GameEventManager}=await import('./noname/library/element/gameEvent.ts');
 const {Content}=await import('./noname/library/element/content.ts');
 const {Control}=await import('./noname/library/element/control.js');
 const {skill:originalSkill,source:sourcePin}=await import('./reshengxi-reference.mjs');
 evidence.source=sourcePin;
 await import('./noname/init/polyfill.ts');
 const {lib}=core;
 lib.config={...lib.config,mode:'identity',debug:false,dev:false,ignore_error:false,touchscreen:false,autoskilllist:['reshengxi'],seperate_control:false,button_press:false,auto_confirm:false,show_phase_prompt:false,background_audio:false,background_speak:false,animation:false,low_performance:true,sync_speed:false,show_log:'off',sort_card:()=>2,reverse_sort:false,game_speed:'vvfast',layout:'default',intro:'',border_style:'off'};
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
  const p=new Player(ui.arena);p.buildNode();p.buildProperty();p.playerid=id;p.dataset.position=String(position);p.name=p.name1='fixture_'+id;p.hp=20;p.maxHp=20;p.hujia=0;p.side=true;p.identity=position===0?'zhu':'fan';
  lib.character[p.name]=['male','wei',20,[],[]];lib.translate[p.name]=p.name;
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

 for(const p of seats)for(const key of ['$draw','$damagepop','$damage','trySkillAnimate','line'])p[key]=(...args)=>{evidence.presentation.push({name:key,actor:p.playerid,argc:args.length})};
 game.trySkillAudio=()=>{evidence.presentation.push({name:'trySkillAudio',disabled:true})};
 game.logv=()=>{evidence.presentation.push({name:'logv',disabled:true})};
 const events=new WeakMap();let eventSeq=0;const eid=e=>{if(!e)return null;if(!events.has(e))events.set(e,++eventSeq);return events.get(e)};
 const describe=e=>({event:eid(e),actor:e.player?.playerid??null,source:e.source?.playerid??null,name:e.name,num:e.num??null,unreal:e.unreal===true,notrigger:e.notrigger===true,parent:e.parent?.name??null});
 const query=(p,key)=>p.getHistory(key).map(describe);
 const snap=()=>({turn:game.phaseNumber,players:Object.fromEntries(seats.map(p=>[p.playerid,{hp:p.hp,hujia:p.hujia,sources:query(p,'sourceDamage'),victim:query(p,'damage'),allSources:p.getAllHistory('sourceDamage').map(describe),historyFrames:p.actionHistory.length,statDamage:p.getStat().damage??0,statDamaged:p.getStat().damaged??0,filter:originalSkill.filter(null,p),hand:ids(p.getCards('h'))}])),pile:ids([...ui.cardPile.children])});
 const install=(id,n,info,relation='global')=>{A.skills.push(id);lib.skill[id]=info;lib.hookmap[n]=true;(lib.hook['A_'+relation+'_'+n]??=[]).push(id);lib.translate[id]=id;lib.translate[id+'_info']='fixture source'};
 install('reshengxi','phaseJieshuBegin',originalSkill,'player');
 const obs=[];
 for(const name of ['damageBefore','damageBegin1','damageBegin2','damageBegin3','damageBegin4','damage','damageSource','damageZero','damageCancelled','changeHp','damageEnd','damageAfter','phaseBefore','phaseBeforeStart']){
  install('fixture_observe_'+name,name,{trigger:{global:name},forced:true,popup:false,silent:true,priority:999,content:async(event,trigger)=>{
    obs.push({ordinal:obs.length+1,trigger:name,event:describe(trigger),state:snap()});
    if(name==='damageBegin1'&&trigger.fixtureCancel===true)trigger.cancel();
    if(name==='damageBegin2'&&trigger.fixtureZero===true)trigger.num=0;
    if(name==='phaseBeforeStart')trigger.cancel(); // actual phase reset only, no full turn.
  }});
 }
 // Synthetic preselected rescue policy, actual native dying/recover only.
 install('fixture_rescue','dying',{trigger:{global:'dying'},forced:true,popup:false,silent:true,priority:-999,content:async(event,trigger)=>await trigger.player.recover(1)});
 _status.roundStart=C;lib.onround=[];
 const root=game.createEvent('fixtureRoot',false);root.player=A;root.source=A;
 function verifyAdded(before,after,actor,source,e,expected){
  for(const p of seats){const k=p.playerid,old=before.players[k],now=after.players[k];
   eq(now.sources.length-old.sources.length,expected&&source===k?1:0,'exact sourceDamage count delta '+k);
   eq(now.victim.length-old.victim.length,expected&&actor===k?1:0,'exact victim history count delta '+k);
   eq(now.filter,now.sources.length===0,'original filter current sourceDamage length '+k);
  }
  if(expected){check(e.player.getHistory('damage').at(-1)===e,'victim history exact source event object');if(e.source)check(e.source.getHistory('sourceDamage').at(-1)===e,'source history exact same event object')}
 }
 async function damage(label,target,params,source,expected,hpDelta,settings={}){
  const before=snap(),e=target.damage(params);
  check(e instanceof GameEvent&&e.name==='damage','actual damage event');
  Object.assign(e,settings);
  check((e.source?.playerid??null)===source,'native source resolution '+label);
  await e;const after=snap();
  verifyAdded(before,after,target.playerid,source,e,expected);
  eq(after.players[target.playerid].hp-before.players[target.playerid].hp,hpDelta,'actual HP delta '+label);
  evidence.cases.push({case:label,before,after,event:describe(e),expectedSourceHistory:expected,physicalStateStable:stable().detached.length===0});
 }
 async function endPhase(required){
  const before=snap(),e=A.phaseJieshu();_status.clicked=false;const pending=e.forResult();let chooser=null;
  for(let i=0;i<140&&!e.finished;i++){if(_status.paused&&_status.event?.name==='chooseBool'){chooser=_status.event;break}await new Promise(r=>setTimeout(r,5))}
  if(required){check(chooser?.player===A&&chooser.frequentSkill==='reshengxi'&&ui.confirm instanceof Control,'actual original optional phaseJieshuBegin skill');const b=[...ui.confirm.children].find(n=>n.link==='ok');check(b?.isConnected,'native confirm');b.click()}else check(!chooser,'guard must not offer');
  await pending;const after=snap();eq(after.players.A.hand.length-before.players.A.hand.length,required?2:0,'original skill actual draw');
  evidence.cases.push({case:'actual end-phase '+(required?'accept':'guard rejects'),before,after,actualChooser:!!chooser});
 }
 root.setContent(async()=>{
  check(originalSkill.filter(root,A)===true,'empty actual current history permits filter');
  await damage('B damages A: victim only for owner A',A,{num:1,source:B,animate:false},'B',true,-1);
  const lo=snap(),loss=A.loseHp(1);await loss;const la=snap();verifyAdded(lo,la,'A',null,loss,false);eq(la.players.A.hp-lo.players.A.hp,-1,'actual loseHp changes HP not damage history');evidence.cases.push({case:'loseHp no sourceDamage',before:lo,after:la,event:describe(loss)});
  await damage('source-less damage',B,{num:1,nosource:true,animate:false},null,true,-1);
  await damage('explicit zero',B,{num:0,source:A,animate:false},'A',false,0);
  await damage('cancel Before commit',B,{num:1,source:A,animate:false},'A',false,0,{fixtureCancel:true});
  await damage('modified to zero before commit',B,{num:1,source:A,animate:false},'A',false,0,{fixtureZero:true});
  check(originalSkill.filter(root,A)===true,'victim/loss/zero/cancel does not block');
  await endPhase(true);
  await damage('inherited parent actor A',B,{num:1,animate:false},'A',true,-1);
  await damage('repeated same A source',C,{num:1,source:A,animate:false},'A',true,-1);
  await damage('self damage',A,{num:1,source:A,animate:false},'A',true,-1);
  root.customSource=C;await damage('parent customSource C overrides actor',B,{num:1,animate:false},'C',true,-1);delete root.customSource;
  B.hujia=1;B.update();await damage('shield absorbed positive source event',B,{num:1,source:A,animate:false},'A',true,0);
  await damage('unreal source positive event without HP movement',B,{num:1,source:A,animate:false,unreal:true},'A',true,0);
  await damage('notrigger positive source event',B,{num:1,source:A,animate:false,notrigger:true},'A',true,-1);
  C.hp=1;C.update();await damage('lethal with actual rescue',C,{num:1,source:A,animate:false},'A',true,0);
  await endPhase(false);
  const pre=snap();await B.phase();const post=snap();
  for(const p of seats){const k=p.playerid;eq(post.players[k].sources.length,0,'phase current-source frame reset');eq(post.players[k].allSources.length,pre.players[k].allSources.length,'old source history preserved');eq(post.players[k].historyFrames,pre.players[k].historyFrames+1,'original all-player history frame');check(post.players[k].filter,'new current frame allows filter')}
  evidence.cases.push({case:'actual phaseBefore/reset boundary',before:pre,after:post});
  await endPhase(true);
  evidence.final=snap();
 });
 await root.start();check(root.finished&&_status.eventManager.eventStack.length===0,'native scheduler exited');
 evidence.triggerObservations=obs;evidence.actualHistory=game.getAllGlobalHistory('everything').map(describe);
 evidence.physicalUniverse={count:all.length,distinctIds:new Set(all.map(c=>c.cardid)).size};
 emit('NATIVE_PHYSICAL_TRANSFER_OK',evidence);
}catch(e){evidence.error=String(e);evidence.stack=String(e.stack);emit('NATIVE_PHYSICAL_TRANSFER_HOLD',evidence)}
