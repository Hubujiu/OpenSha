// SPDX-License-Identifier: GPL-3.0-only
// Actual original source physical card movement under synthetic local identity state.
// No gameplay rule, scheduler, ownership, card movement, or card knowledge method is replaced.
const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+' actual='+JSON.stringify(a)+' expected='+JSON.stringify(b))};
const check=(x,m)=>{if(!x)throw Error(m)};
const emit=(kind,data)=>{const p=document.createElement('pre');p.id='result';p.textContent=kind+' '+JSON.stringify(data);document.body.replaceChildren(p)};
const evidence={cases:[],triggerObservations:[],presentation:[],scope:'isolated native source physical cards, actual event loop and source content; synthetic board and explicitly bounded display adapter; no whole App',fullApplicationBootstrap:false};
try{
 const core=await import('./noname.js');
 const {Player}=await import('./noname/library/element/player.js');
 const {Card}=await import('./noname/library/element/card.js');
 const {GameEvent,GameEventManager}=await import('./noname/library/element/gameEvent.ts');
 const {Content}=await import('./noname/library/element/content.ts');
 await import('./noname/init/polyfill.ts');
 const {lib}=core;
 lib.config={...lib.config,mode:'identity',debug:false,dev:false,ignore_error:false,touchscreen:false,autoskilllist:[],background_audio:false,background_speak:false,animation:false,low_performance:true,sync_speed:false,show_log:'off',sort_card:()=>2,reverse_sort:false,game_speed:'vvfast',layout:'default',intro:''};
 core.setStatus();core.setGame();
 const {game,get,_status,ui}=core;
 check(lib.element.Player===Player&&lib.element.Card===Card&&lib.element.GameEvent===GameEvent&&lib.element.content===Content,'actual native source classes/content');
 check(_status.eventManager instanceof GameEventManager,'actual native event manager');
 game.layout='default';game.roundNumber=1;_status.mode='normal';_status.gameDrawed=true;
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
 const d=Array.from({length:8},(_,i)=>card('D'+(i+1),ui.cardPile));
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
 const names=['drawBefore','drawBegin','drawAfter','drawCancelled','gainBefore','gainBegin','gainAfter','loseBefore','loseAfter','discardBefore','discard','discardAfter'];
 for(const n of names){
  const id='fixture_probe_'+n;A.skills.push(id);lib.translate[id]=id;lib.translate[id+'_info']='Synthetic read-only native trigger observation';
  lib.skill[id]={trigger:{global:n},forced:true,popup:false,silent:true,content:async(event,trigger,player)=>{
   evidence.triggerObservations.push({trigger:n,event:event.name,parent:event.parent?.name??null,sourceEvent:trigger?.name??null,actor:trigger?.player?.playerid??null,zones:zone()});
   if(n==='drawBegin'&&trigger?.fixtureCancel===true)trigger.cancel();
  }};
  lib.hookmap[n]=true;lib.hook['A_global_'+n]=[id];
 }
 const root=game.createEvent('fixtureRoot',false);root.player=A;root.source=A;
 root.setContent(async()=>{
  let before=stable();
  const originalBefore=d.map(c=>c.original??null),top=get.cards(2,true);eq(ids(top),['D1','D2'],'top physical putBack order');check(top[0]===d[0]&&top[1]===d[1],'top putBack original object references');eq(zone().pile,before.pile,'top putBack same pile');
  const tail=get.bottomCards(2,true);eq(ids(tail),['D8','D7'],'bottom physical putBack order');check(tail[0]===d[7]&&tail[1]===d[6],'bottom putBack original object references');eq(zone().pile,before.pile,'bottom putBack same pile');
  eq(ids(get.cards(0)),[],'zero raw pile draw');stable();
  evidence.cases.push({case:'get.cards/bottomCards putBack',before,after:stable(),actualIdentityReturn:true,originalMetadataBefore:originalBefore,originalMetadataAfter:d.map(c=>c.original??null)});
  before=stable();const defaultDraw=A.draw();check(defaultDraw instanceof GameEvent,'native draw event');eq(defaultDraw.num,1,'default draw count');check(defaultDraw.source===A,'default source parent actor');eq(zone(),before,'draw declaration not yet moved');
  defaultDraw.set('animate',false).set('log',false);
  const result=await defaultDraw.forResult();check(result.bool===true&&result.cards[0]===d[0]&&result.cards.length===1,'actual native default draw result');
  let after=stable();eq(after.pile,before.pile.slice(1),'draw top source physical removal');check(get.owner(d[0])===A&&get.position(d[0])==='h','same entity moved to owner');
  evidence.cases.push({case:'draw default amount with explicit no-animation fixture',before,after,result:{bool:result.bool,cards:ids(result.cards)},known:known(d[0])});
  before=stable();const countBefore=nativeHistory().length;
  const zero=A.draw(0);const negative=A.draw(-1);eq(root.next.includes(zero),false,'zero native event dequeued');eq(root.next.includes(negative),false,'negative native event dequeued');await zero.forResult();await negative.forResult();
  eq(nativeHistory().length,countBefore,'nonpositive event not executed');eq(stable(),before,'nonpositive draw no move');
  evidence.cases.push({case:'draw zero and negative native no-op',before,after:stable(),historyUnchanged:true});
  before=stable();const bottom=B.draw({num:2,bottom:true,animate:false,log:false});const br=await bottom.forResult();
  check(br.bool===true&&br.cards[0]===d[7]&&br.cards[1]===d[6],'bottom actual source result identity');
  after=stable();eq(after.pile,before.pile.slice(0,-2),'bottom removed exact order');check(get.owner(d[7])===B&&get.owner(d[6])===B,'bottom to correct hand');
  evidence.cases.push({case:'draw bottom 2',before,after,result:{bool:br.bool,cards:ids(br.cards)},known:known(d[7])});
  before=stable();const canceled=A.draw({num:1,animate:false,log:false});canceled.fixtureCancel=true;await canceled.forResult();check(canceled._cancelled===true,'native draw cancellation observed');
  eq(stable(),before,'cancelled draw no physical or gain state change');evidence.cases.push({case:'actual drawBegin cancellation',before,after:stable(),cancelled:true});
  before=stable();const gain=A.gain({cards:[bh],source:B,animate:false,visible:false,log:false});await gain;
  after=stable();check(get.owner(bh)===A&&get.position(bh)==='h'&&!B.getCards('h').includes(bh),'actual gain nested lose owner transfer');
  check(known(bh).viewers[0]&&known(bh).viewers[1]&&!known(bh).viewers[2],'actual nonpublic gain knowledge');
  evidence.cases.push({case:'gain from other hand',before,after,cards:ids(gain.cards),relatedLose:gain.relatedLose?.name??null,known:known(bh)});
  before=stable();const same=A.gain({cards:[d[0]],animate:false,log:false});await same;after=stable();
  eq(after.players.A.h,before.players.A.h,'gain same hand entity must not duplicate');
  evidence.cases.push({case:'gain same owned hand entity',before,after,gainEventCards:ids(same.cards),physicalNoDuplicate:true});
  before=stable();const vis=B.gain({cards:[ah],source:A,animate:false,visible:true,log:false});await vis;after=stable();check(get.owner(ah)===B&&vis.visible===true&&vis.relatedLose?.visible===true,'visible gain source and nested lose flags');
  const vk=known(ah);eq(vk.viewers,[true,true,false],'source clears hand loss knowledge then adds previous owner; visible event does not imply persistent all-viewer knowledge');
  evidence.cases.push({case:'visible gain across owner',before,after,known:vk,eventVisible:vis.visible,relatedLoseVisible:vis.relatedLose?.visible,persistentPublicKnowledge:false});
  before=stable();const drop=B.discard({cards:[ah],discarder:A,animate:false,delay:false});check(drop.notBySelf===true,'native discarder provenance');await drop;after=stable();check(ui.discardPile.contains(ah)&&get.position(ah,true)==='d','discard moves same entity to actual pile');
  evidence.cases.push({case:'discard with different discarder',before,after,discarder:drop.discarder?.playerid??null,relatedLose:drop.done?.name??null,known:known(ah)});
  before=stable();const wrong=A.lose([ch]);check(!root.next.includes(wrong),'wrong owner lose filtered before execution');await wrong;eq(stable(),before,'wrong owner lose no effect');
  evidence.cases.push({case:'wrong owner lose source filter',before,after:stable(),dequeued:true});
  before=stable();const dup=A.lose([d[0],d[0]]);await dup;after=stable();check(ui.discardPile.contains(d[0]),'duplicate request physical object still single');
  evidence.cases.push({case:'duplicate same entity lose source observation',before,after,reportedCards:ids(dup.cards),reportedHandCards:ids(dup.hs),physicalNoDuplicate:true});
  evidence.final=stable();
 });
 await root.start();check(root.finished&&_status.eventManager.eventStack.length===0,'native event stack completed');
 evidence.history=nativeHistory();evidence.moves=movement();evidence.physicalUniverse={count:all.length,distinctIds:new Set(all.map(c=>c.cardid)).size,labels:all.map(c=>labels.get(c)),stableFinal:true};evidence.realNativeClasses=true;
 const relevant=evidence.triggerObservations.map(x=>x.trigger);
 check(relevant.includes('drawBegin')&&relevant.includes('gainAfter')&&relevant.includes('loseAfter')&&relevant.includes('discard'),'actual native trigger observations missing');
 emit('NATIVE_PHYSICAL_TRANSFER_OK',evidence);
}catch(e){evidence.error=String(e);evidence.stack=String(e.stack);emit('NATIVE_PHYSICAL_TRANSFER_HOLD',evidence)}
