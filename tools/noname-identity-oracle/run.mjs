import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {checkOraclePhysicalRun,PHYSICAL_SOURCE} from './physical-checker.mjs';
const endpoint='http://127.0.0.1:8081',seed=20261228,seatCount=Number(process.env.IDENTITY_SEATS??2);assert.ok([2,5].includes(seatCount));
const digest=x=>createHash('sha256').update(JSON.stringify(x)??'[undefined]').digest('hex');
const codeRoot=process.env.CORE_SOURCE_ROOT,allowedFiles=new Set(readFileSync(process.env.CORE_SOURCE_LOCK,'utf8').trim().split('\n').map(x=>x.split(' ')[1]).filter(x=>x.startsWith('apps/core/')).map(x=>x.slice('apps/core/'.length)));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--disable-extensions','--mute-audio']});
const placeholder='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="112"><rect width="80" height="112" fill="#ded8cb"/><path d="M8 8H72V104H8Z" fill="none" stroke="#8a8174"/></svg>';
const media=/\.(?:mp3|wav|ogg|m4a|aac|flac|webm|mp4|opus)(?:\?|$)/i;
const image=/\.(?:png|jpe?g|webp|gif|svg|ico|bmp)(?:\?|$)/i;
const font=/\.(?:woff2?|ttf|otf)(?:\?|$)/i;
const browserSnapshot=()=>{
   const c=window.__nonameProbe;if(!c)return {tapeFault:!!window.__tape?.firstFault?.(),tapeInstallError:window.__tapeInstallError??null,importError:window.__probeImportError??null,body:document.body?.innerText?.slice(0,500)};
   const {game,_status,lib,ui}=c,players=[...(game.players??[]),...(game.dead??[])];
   function seat(p){return p?.dataset?.position??p?.seatNum??null}
   function view(p){let h=null;try{if(p.node)h=p.countCards('h')}catch{}return {seat:seat(p),name:p.name??null,identity:p.identity??null,hp:p.hp??null,maxHp:p.maxHp??null,hand:h,dead:(game.dead??[]).includes(p)}}
   let history=[],historyTotal=0,historyTruncated=false,historyError=null,parentUnmapped=0,unknownResultKeys={},switches=[],switchUnmapped=0,unknownDetails={},unmappedSwitchDetails=[],unsupportedResult=[];
   try{
    const h=game.getAllGlobalHistory('everything')??[];historyTotal=h.length;historyTruncated=h.length>20000;const ids=new Map(h.map((e,i)=>[e,i+1]));
    const card=x=>x?{id:x.cardid??null,name:x.name??null,suit:x.suit??null,number:x.number??null,nature:x.nature??null,viewAs:typeof x.viewAs==='string'?x.viewAs:null}:null;
    const safePrimitive=x=>['string','boolean','number'].includes(typeof x)?x:null;
    // Preserve result fields recursively as observed native semantics. Never treat an
    // unrecognized object/descriptor/limit as supported, and do not serialize DOM.
    const desc=(v,path,depth=0,ancestors=new Set())=>{
     const type=typeof v;
     if(v===null||type==='string'||type==='boolean')return v;
     if(type==='number'){if(Number.isFinite(v)&&!Object.is(v,-0))return v;if(unsupportedResult.length<2000)unsupportedResult.push({path,kind:'nonfinite-number'});else historyTruncated=true;return {kind:'unsupported-number',value:String(v)}}
     if(type==='undefined')return {kind:'undefined'};
     const hold=(kind)=>{if(unsupportedResult.length<2000)unsupportedResult.push({path,kind});else historyTruncated=true;return {kind:'unsupported',reason:kind}};
     if(type!=='object')return hold(type);
     if(depth>8)return hold('depth');
     if(ancestors.has(v))return hold('cycle');
     const next=new Set(ancestors);next.add(v);
     if(players.includes(v))return {kind:'player',seat:seat(v)};
     if(ids.has(v))return {kind:'event',ordinal:ids.get(v)};
     if(v.cardid!=null&&typeof v.name==='string')return {kind:'physical-card',card:card(v)};
     if(v instanceof Map){if(v.size>128)return hold('map-size');return {kind:'map',entries:[...v.entries()].map(([k,w],i)=>[desc(k,path+'/key/'+i,depth+1,next),desc(w,path+'/value/'+i,depth+1,next)])}}
     if(Array.isArray(v)){if(v.length>128)return hold('array-size');return {kind:'array',items:Array.from(v,(w,i)=>desc(w,path+'/'+i,depth+1,next))}}
     if(v instanceof Element){
      if(v.classList?.contains('button')&&'link' in v)return {kind:'native-button',link:desc(v.link,path+'/link',depth+1,next)};
      return hold('DOM:'+v.tagName.toLowerCase());
     }
     const proto=Object.getPrototypeOf(v);
     if(proto!==Object.prototype&&proto!==null){
      // Actual virtual-card instances are not physical cards: retain their own data
      // fields through the descriptor path, flag all other class objects.
      if(!(typeof v.name==='string'&&Array.isArray(v.cards)))return hold('class:'+String(proto?.constructor?.name??'unknown'));
     }
     const descriptors=Object.getOwnPropertyDescriptors(v),keys=Object.keys(descriptors).filter(k=>descriptors[k].enumerable).sort();
     if(keys.length>128)return hold('object-size');
     const out={};
     for(const k of keys){const d=descriptors[k];out[k]='value' in d?desc(d.value,path+'/'+k,depth+1,next):hold('accessor:'+k)}
     return {kind:proto===Object.prototype||proto===null?'plain-object':'virtual-card-candidate',fields:out};
    };
    history=h.slice(0,20000).map(e=>{
     const parent=e.parent?ids.get(e.parent)??null:null;if(e.parent&&!parent)parentUnmapped++;
     const res=e.result&&typeof e.result==='object'?e.result:null,keys=res?Object.keys(res).sort():[];
     for(const k of keys)if(!['bool','cards','targets','control','buttons','links','skill','confirm','num'].includes(k)){unknownResultKeys[k]=(unknownResultKeys[k]??0)+1;const bucket=unknownDetails[k]??={};const tag=(e.name??'?')+':'+(e.skill??'');bucket[tag]=(bucket[tag]??0)+1}
     return {ordinal:ids.get(e),parent,name:e.name??null,player:seat(e.player),source:seat(e.source),target:seat(e.target),targets:Array.isArray(e.targets)?e.targets.map(seat):[],card:card(e.card),cards:Array.isArray(e.cards)?e.cards.map(card):[],num:safePrimitive(e.num),skill:safePrimitive(e.skill),triggername:safePrimitive(e.triggername),finished:!!e.finished,result:res?{typed:desc(res,'event/'+ids.get(e)+'/result'),keys,bool:safePrimitive(res.bool),control:safePrimitive(res.control),skill:safePrimitive(res.skill),confirm:safePrimitive(res.confirm),num:safePrimitive(res.num),cards:Array.isArray(res.cards)?res.cards.map(card):[],targets:Array.isArray(res.targets)?res.targets.map(seat):[],buttonCount:Array.isArray(res.buttons)?res.buttons.length:null,linkCount:Array.isArray(res.links)?res.links.length:null}:null}
    });
    switches=(window.__nativeSwitches??[]).map(([a,b],switchIndex)=>{const root=window.__bootstrapRootWitness?.exactTransition?window.__bootstrapRoot:null;const x=a?ids.get(a)??(a===root?'initial-root':null):null,y=b?ids.get(b)??(b===root?'initial-root':null):null;if(a&&!x||b&&!y){switchUnmapped++;if(unmappedSwitchDetails.length<100)unmappedSwitchDetails.push({ordinal:switchIndex+1,active:a?{name:a.name??null,parent:a.parent?.name??null,mapped:x}:null,previous:b?{name:b.name??null,parent:b.parent?.name??null,mapped:y}:null})}return [x,y,a?.name??null,b?.name??null]});
   }catch(e){historyError=String(e.message)}
   const event=_status.event,active=event?.name??null;
   return {tapeFault:!!window.__tape?.firstFault?.(),tapeInstallError:window.__tapeInstallError??null,mode:lib.config?.mode??null,submode:_status.mode??null,phase:game.phaseNumber??null,active,activePlayer:seat(event?.player),auto:!!_status.auto,over:!!_status.over,players:players.map(view),history,historyCount:historyTotal,historyTruncated,historyError,parentUnmapped,unknownResultKeys,unknownDetails,unsupportedResult,unmappedSwitchDetails,bootstrapRootWitness:window.__bootstrapRootWitness??null,switches,switchUnmapped,observerOverflow:window.__observerOverflow??false,historyMode:'getAllGlobalHistory/everything',imchoosing:!!_status.imchoosing,choosing:!!event?.choosing,me:seat(game.me),meName:game.me?.name??null,globalId:lib.status?.globalId??null,rng:window.__seedReceipt?.calls??0,rngState:window.__seedReceipt?.state??null,terminalResult:window.__nativeTerminalResult??null,terminalPerspective:window.__nativeTerminalPerspective??null,rngOverflow:window.__seedReceipt?.overflow??false,body:document.body?.innerText?.slice(-500)??'',buttons:[...document.querySelectorAll('.button.selectable,.control')].filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().height>0).slice(0,12).map(x=>({text:x.innerText?.slice(0,80),cls:x.className,link:typeof x.link==='string'?x.link:null})),uiAuto:!!ui.auto};
  };
async function match(seed,replayInput=null,expectedTape=null){
 const config={mode:'identity',show_splash:'off',new_tutorial:true,version:'1.11.8',background_music:'music_off',background_audio:false,background_speak:false,volumn_background:0,volumn_audio:0,characters:['standard'],cards:['standard','extra'],extensions:[],game_speed:'vvfast',low_performance:true,animation:false,touchscreen:false,auto_skill:true,auto_confirm:true,'player_number_mode_config_identity':seatCount,'identity_mode_mode_config_identity':'normal','double_character_mode_config_identity':false,'free_choose_mode_config_identity':false};
 const context=await browser.newContext({viewport:{width:1280,height:800},timezoneId:'UTC',serviceWorkers:'block',permissions:[]});
 let blockedExternal=0,blockedAudio=0,blockedDevClient=0,placeholders=0,blockedFonts=0,readOnlyFsCalls=0,deniedFsWrites=0;
 await context.route('**/*',async route=>{
  const u=route.request().url();if(!u.startsWith(endpoint+'/')){blockedExternal++;return route.abort()}
  const url=new URL(u);if(url.pathname==='/@vite/client'){blockedDevClient++;return route.abort()}if(['/checkFile','/checkDir','/getFileList','/readFile','/readFileAsText','/writeFile','/removeFile','/removeDir','/createDir'].includes(url.pathname)){
   const payload=(status,data)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   if(!['/checkFile','/checkDir','/getFileList','/readFile','/readFileAsText'].includes(url.pathname)||route.request().method()!=='GET'){deniedFsWrites++;return payload(403,{success:false,errorMsg:'read-only fixture'})}
   readOnlyFsCalls++;
   const raw=url.searchParams.get('fileName')??url.searchParams.get('dir')??'.',path=raw.replace(/^\.\//,'').replace(/\/$/,'');
   if(path.includes('..')||path.includes('\\')||path.startsWith('/')||path.includes('\0'))return payload(403,{success:false,errorMsg:'outside source lock'});
   const isFile=allowedFiles.has(path),prefix=path==='.'||path===''?'':path+'/',desc=[...allowedFiles].filter(x=>x.startsWith(prefix));
   if(url.pathname==='/checkFile'||url.pathname==='/checkDir')return payload(200,{success:true,data:isFile?'file':desc.length?'directory':null});
   if(url.pathname==='/getFileList'){const children=desc.map(x=>x.slice(prefix.length));return payload(200,{success:true,data:{folders:[...new Set(children.filter(x=>x.includes('/')).map(x=>x.split('/')[0]))].sort(),files:children.filter(x=>!x.includes('/')).sort()}})}
   if(!isFile)return payload(404,{success:false,errorMsg:'not found in code-only lock'});
   const b=readFileSync(resolve(codeRoot,path));return payload(200,{success:true,data:url.pathname==='/readFileAsText'?b.toString('utf8'):b.toString('base64')});
  }
  if(media.test(u)||route.request().resourceType()==='media'){blockedAudio++;return route.abort()}
  if(image.test(u)||route.request().resourceType()==='image'){placeholders++;return route.fulfill({status:200,contentType:'image/svg+xml',body:placeholder})}
  if(font.test(u)||route.request().resourceType()==='font'){blockedFonts++;return route.abort()}
  return route.continue();
 });
 if(typeof context.routeWebSocket==='function')await context.routeWebSocket('**/*',ws=>ws.close());
 const identity={source:'8bacf20aa4be118c50b573678a53b12bf7e34280',sourceTree:'295b698d6407be077fbb1d3b25c6d5237e4f1490',sourceLock: createHash('sha256').update(readFileSync(process.env.CORE_SOURCE_LOCK)).digest('hex'),microtaskSite:process.env.NONAME_MICROTASK_SITE??null,microtaskGeneratedSha256:process.env.NONAME_MICROTASK_GENERATED_SHA256??null,rafSites:JSON.parse(process.env.NONAME_RAF_SITES??'[]'),rafSourcePins:JSON.parse(process.env.NONAME_RAF_SOURCE_PINS??'{}'),candidate:'full-app-production-controlled-tape/6',candidateCommit:process.env.GITHUB_SHA??'local',configDigest:digest(config),mode:'identity/normal',seatCount,seed,browser:browser.version(),timezone:'UTC'};
 if(expectedTape)assert.equal(digest({identity:expectedTape.identity,entries:expectedTape.entries}),expectedTape.digest);
 const adapter=readFileSync(new URL('./browser-replay-adapter.mjs',import.meta.url),'utf8').replace(/^import \{installHost(?:Timer|Microtask|Raf)\} from .*;$/gm,'').replace(/\bexport\s+(?=async function)/g,'');
 const helper=readFileSync(new URL('./controlled-host-timer.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
 const micro=readFileSync(new URL('./controlled-host-microtask.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
 const raf=readFileSync(new URL('./controlled-host-raf.mjs',import.meta.url),'utf8').replace(/\bexport\s+(?=function)/g,'');
 const hostHelper='const installHostTimer=(()=>{'+helper+';return installHostTimer;})();\nconst installHostMicrotask=(()=>{'+micro+';return installHostMicrotask;})();\nconst installHostRaf=(()=>{'+raf+';return installHostRaf;})();\n';
 const boot=({seed,identity,expectedTape})=>{
  const rawWall=Date.now.bind(Date),rawPerf=performance.now.bind(performance);
  window.__oracleWallNow=rawWall;window.__oraclePerfNow=rawPerf;
  localStorage.setItem('gplv3_noname_alerted','true');localStorage.setItem('noname_0.9_directstart','true');localStorage.setItem('noname_0.9_loadtime','90000');
  if(location.pathname!=='/index.html')return;
  Error.stackTraceLimit=32;
  const eventIds=new WeakMap();let eventSeq=0;const ref=e=>{if(!e||typeof e!=='object')return null;if(!eventIds.has(e))eventIds.set(e,++eventSeq);return {id:eventIds.get(e),name:e.name??null,seat:e.player?.dataset?.position??null}};
  window.__oracleSourceFrames=()=>String(new Error().stack??'').split('\n').slice(2).map(l=>l.trim().replace(/https?:\/\/127\.0\.0\.1:\d+/g,'').replace(/\?[^):\s]+(?=:\d+:\d+)/g,''));
  window.__oracleStackEvidence=()=>{
   const raw=window.__oracleSourceFrames(),source=[],native=[],harness=[],unknown=[];
   for(const frame of raw){
    // Only the exact instrumentation source labels are removed from the
    // semantic source stack; they remain in a separately hashed raw sidecar.
    if(/(?:browser-replay-adapter\.mjs|controlled-host-timer\.mjs)/.test(frame)){harness.push(frame);continue}
    if(/(?:\(|\s|^)(?:\/[^():\s]+)+:\d+:\d+(?:\)|$)/.test(frame)){source.push(frame);continue}
    if(/\((?:<anonymous>|native)\)$/.test(frame)&&/^at (?:Array\.|Object\.|Function\.|Map\.|Set\.|Promise\.)/.test(frame)){native.push(frame);continue}
    if(/^at async (?:Promise\.)/.test(frame)&&/\(index \d+\)/.test(frame)){native.push(frame);continue}
    unknown.push(frame);
   }
   return {raw,source,native,harness,unknown};
  };
  window.__oracleAmbient=()=>{const m=window.__nonameProbe?._status?.eventManager;return m?{active:ref(m.getStatusEvent?.()),started:ref(m.getStartedEvent?.()),root:ref(m.rootEvent),temp:ref(m.tempEvent),stack:Array.isArray(m.eventStack)?m.eventStack.map(ref):[]}:{active:null,started:null,root:null,temp:null,stack:[]}};
  window.__oracleEventRef=ref;window.__rngRefs=[];
  let state=seed>>>0;window.__seedReceipt={seed,calls:0,state,trace:[],overflow:false};
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;const r=window.__seedReceipt;r.calls++;r.state=state;
   const e=window.__nonameProbe?._status?.event;
   if(r.trace.length<100000){window.__rngRefs.push(e??null);r.trace.push([state,e?.name??'boot',e?.player?.dataset?.position??null,{stackEvidence:window.__oracleStackEvidence(),context:window.__oracleAmbient(),announced:window.__nativeSwitches?.length??0}])}else r.overflow=true;
   return state/4294967296};
  window.__tapePromise=installReplay(identity,expectedTape,{preverified:!!expectedTape,shadowSeed:true,controlledTimers:true,allowIntervals:true,allowMicrotaskSite:identity.microtaskSite,allowRafSites:identity.rafSites,allowRafCancelSites:[],maxIntervalOccurrences:256});
  window.__tapePromise.then(x=>{window.__tape=x},e=>{window.__tapeInstallError=String(e.message)});
 };
 // One synchronous init script installs the seeded provider before recording source clocks/timers.
 await context.addInitScript({content:hostHelper+adapter+'\n;globalThis.__oracleSnapshot='+browserSnapshot.toString()+';\n('+boot.toString()+')('+JSON.stringify({seed,identity,expectedTape})+');\n//# sourceURL=browser-replay-adapter.mjs'});
 const page=await context.newPage(),errors=[],consoleErrors=[],dialogs=[],actions=[],samples=[],resourceDiagnostics=[];
 const resource=(u)=>{try{const v=new URL(u);return v.origin===endpoint?v.pathname:'external-blocked'}catch{return 'unknown-path'}};
 page.on('response',r=>{const contentType=r.headers()['content-type']??null,path=resource(r.url()),type=r.request().resourceType();if(resourceDiagnostics.length<200&&(r.status()>=400||(type==='script'&&contentType&&!/javascript|ecmascript|wasm/i.test(contentType))))resourceDiagnostics.push({path,type,status:r.status(),contentType})});
 page.on('requestfailed',r=>{if(resourceDiagnostics.length<200)resourceDiagnostics.push({path:resource(r.url()),type:r.resourceType(),failure:r.failure()?.errorText??null})});
 page.on('pageerror',e=>errors.push(String(e.message).slice(0,500)));
 page.on('console',msg=>{if(msg.type()==='error'&&consoleErrors.length<30)consoleErrors.push(msg.text().slice(0,500))});
 page.on('dialog',async d=>{dialogs.push({type:d.type(),text:d.message().slice(0,500)});await d.dismiss()});

 let booted=false,started=false,over=false,final=null,last=null,choiceClicked=false,autoClicked=false,mulliganDeclined=false,inputHold=null,autoState=null,mulliganState=null,overWait=0;
 try{
  await page.goto(endpoint+'/identity-oracle-config.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.evaluate(async values=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('noname_0.9_data',4);r.onupgradeneeded=()=>{for(const n of ['video','image','audio','config','data'])if(!r.result.objectStoreNames.contains(n))n==='video'?r.result.createObjectStore(n,{keyPath:'time'}):r.result.createObjectStore(n)};r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)});await new Promise((resolve,reject)=>{const t=db.transaction('config','readwrite'),s=t.objectStore('config');for(const[k,v]of Object.entries(values))s.put(v,k);t.oncomplete=resolve;t.onerror=()=>reject(t.error)});db.close()},config);
  await page.goto(endpoint+'/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.evaluate(async()=>{try{window.__nonameProbe=await import('/noname.js');const c=window.__nonameProbe,{lib,game,ui,_status}=c;
   const seat=p=>p?.dataset?.position??p?.seatNum??null;
   const card=x=>x?{id:x.cardid??null,name:x.name??null,suit:x.suit??null,number:x.number??null,nature:x.nature??null,viewAs:typeof x.viewAs==='string'?x.viewAs:null}:null;
   const cards=xs=>Array.from(xs??[]).map(card);
   window.__oracleState=()=>{
    const players=[...(game.players??[]),...(game.dead??[])].map(p=>({seat:seat(p),name:p.name??null,identity:p.identity??null,hp:p.hp??null,maxHp:p.maxHp??null,dead:(game.dead??[]).includes(p),zones:p.node?Object.fromEntries(['h','s','e','j','x'].map(z=>{try{return [z,cards(p.getCards(z))]}catch{return [z,null]}})):null})).sort((a,b)=>String(a.seat).localeCompare(String(b.seat)));
    const zones=Object.fromEntries(['cardPile','discardPile','ordering','special'].map(k=>[k,ui[k]?cards(ui[k].childNodes):null]));
    const d=lib.status?.date;return {players,zones,phase:game.phaseNumber??null,rng:window.__seedReceipt?.calls??0,rngState:window.__seedReceipt?.state??null,globalId:lib.status?.globalId??null,clock:{now:window.__oracleWallNow(),date:typeof d?.getTime==='function'?d.getTime():null,dateDelayed:lib.status?.dateDelayed??null,dateDelaying:lib.status?.dateDelaying??null}};
   };
   if(Array.isArray(lib.onover)&&!window.__oracleOverHook){window.__oracleOverHook=true;lib.onover.push(result=>{window.__nativeTerminalResult=typeof result==='boolean'||typeof result==='string'?result:null;window.__nativeTerminalPerspective={mode:lib.config?.mode??null,perspectiveSeat:seat(game.me?._trueMe??game.me),identity:(game.me?._trueMe??game.me)?.identity??null,resultKind:typeof result==='boolean'?'local-boolean':typeof result};window.__nativeTerminalState=window.__oracleState();window.__nativeTerminalHistoryCount=(game.getAllGlobalHistory('everything')??[]).length;window.__nativeTerminalSwitchCount=window.__nativeSwitches?.length??0;window.__nativeTerminalEventRefs=(game.getAllGlobalHistory('everything')??[]).slice();window.__nativeTerminalRngTraceCount=window.__seedReceipt?.trace?.length??0;window.__tape?.mark('native-onover',{result:window.__nativeTerminalResult,perspective:window.__nativeTerminalPerspective,event:window.__oracleEventRef?.(_status.event)??null});window.__nativeTerminalSnapshot=window.__oracleSnapshot();if(window.__tape&&typeof result==='boolean')window.__nativeTerminalTape=window.__tape.sealNativeResult(result,window.__nativeTerminalPerspective,{phase:window.__nativeTerminalSnapshot.phase,history:window.__nativeTerminalSnapshot.history,switches:window.__nativeTerminalSnapshot.switches,parentUnmapped:window.__nativeTerminalSnapshot.parentUnmapped,switchUnmapped:window.__nativeTerminalSnapshot.switchUnmapped,unknownDetails:window.__nativeTerminalSnapshot.unknownDetails,unsupported:window.__nativeTerminalSnapshot.unsupportedResult,state:Object.fromEntries(Object.entries(window.__nativeTerminalState).filter(([k])=>k!=='clock')),rngCount:window.__nativeTerminalSnapshot.rng,rngState:window.__nativeTerminalSnapshot.rngState})})}
   window.__nativeSwitches=[];window.__bootstrapRoot=null;window.__bootstrapRootWitness=null;window.__observerOverflow=false;window.__initialDealState=null;
   if(typeof lib.announce?.subscribe==='function')lib.announce.subscribe('Noname.Game.Event.Changed',values=>{
    if(!Array.isArray(values)||values.length!==2)return;
    if(window.__nativeSwitches.length<100000)window.__nativeSwitches.push(values);else window.__observerOverflow=true;
    const e=values[0];
    const manager=_status.eventManager;
    if(window.__nativeSwitches.length===1&&e&&values[1]==null&&manager?.rootEvent===e&&e.manager===manager&&e.name===''&&e.finished&&e.parent==null&&!manager.eventStack?.includes(e)&&!(game.getAllGlobalHistory('everything')??[]).includes(e)){
      window.__bootstrapRoot=e;
      window.__bootstrapRootWitness={source:'initialGameEvent()',nativeRoot:true,finished:true,unstarted:true,firstAnnouncement:1,exactTransition:false};
    }
    if(window.__nativeSwitches.length===2&&window.__bootstrapRoot&&values[1]===window.__bootstrapRoot&&manager?.rootEvent===e&&e?.name==='game'){
      window.__bootstrapRootWitness.exactTransition=true;
    }
    window.__tape?.mark('native-event-switch',{active:window.__oracleEventRef?.(e)??null,previous:window.__oracleEventRef?.(values[1])??null});
    if(!window.__initialDealState&&['phaseLoop','phase'].includes(e?.name)&&game.players?.length&&game.players.every(p=>p.name&&p.node)&&game.phaseNumber<=1){
      try{const state=window.__oracleState();window.__initialDealState={boundary:e.name,state};window.__tape?.mark('native-checkpoint',{boundary:e.name,state:Object.fromEntries(Object.entries(state).filter(([k])=>k!=='clock'))})}catch{}
    }
   });}catch(e){window.__probeImportError=String(e.stack??e)}});
  const snapshot=()=>page.evaluate(()=>window.__nativeTerminalSnapshot??window.__oracleSnapshot());
  const deadline=Date.now()+150000;
  while(Date.now()<deadline){
   const x=await snapshot();last=x;if(x.tapeFault||x.tapeInstallError){inputHold={reason:'source tape fault or install failure'};break}
   if(x.players?.length===seatCount)booted=true;
   if(x.players?.length===seatCount&&x.players.every(p=>!!p.name&&p.hp!==null)&&x.phase>=1)started=true;
   if(samples.length<20&&(samples.length===0||x.active!==samples.at(-1).active||x.phase!==samples.at(-1).phase)){samples.push({active:x.active,phase:x.phase,players:x.players,historyCount:x.historyCount,auto:x.auto,over:x.over,body:x.body?.slice(0,160)})}
   if(x.over){over=true;final=x;if(typeof x.terminalResult==='boolean'||++overWait>=8)break;await page.waitForTimeout(500);continue}
   // Strict replay actions: preserve the same source legality window and chosen native ID.
   if(!choiceClicked&&x.active==='chooseButton'&&x.players?.some(p=>!p.name)){
    const options=await page.evaluate(()=>{const c=window.__nonameProbe,ev=c?._status?.event;if(ev?.name!=='chooseButton'||!ev.dialog?.buttons)return [];return ev.dialog.buttons.filter(b=>b.classList?.contains('selectable')&&typeof b.link==='string').map(b=>b.link).sort()});
    if(options.length){
     const id=replayInput?.characterId??(options.includes('diaochan')?'diaochan':options[0]);
     if(!options.includes(id)){inputHold={reason:'replay character unavailable',expected:id,options};break}
     const before={phase:x.phase,active:x.active,activePlayer:x.activePlayer,rng:x.rng,options};
     if(replayInput?.characterBefore&&JSON.stringify(before)!==JSON.stringify(replayInput.characterBefore)){inputHold={reason:'replay character window differs',expected:replayInput.characterBefore,observed:before};break}
     const clicked=await page.evaluate(id=>{const ev=window.__nonameProbe?._status?.event,b=ev?.dialog?.buttons?.find(b=>b.classList?.contains('selectable')&&b.link===id);if(!b)return false;window.__tape?.mark('native-input',{kind:'character',id,actor:window.__oracleEventRef?.(ev)??null});b.click();return true},id);
     if(clicked){actions.push({kind:'nativeCharacterButtonClick',id,before});choiceClicked=true}
    }
   }
   if(choiceClicked&&!actions.some(a=>a.kind==='nativeChoiceSubmit')&&!x.meName){const ok=await page.evaluate(()=>{const c=window.__nonameProbe,ev=c?._status?.event;if(ev?.name!=='chooseButton'||!c.ui.selected?.buttons?.length)return false;const b=Array.from(c.ui.confirm?.children??[]).find(n=>n.link==='ok'||n.innerText==='确定');if(b){window.__tape?.mark('native-input',{kind:'choice-submit',event:window.__oracleEventRef?.(ev)??null});b.click();return true}if(c.ui.confirm&&typeof c.ui.click.ok==='function'&&String(c.ui.confirm.str??'').includes('o')){window.__tape?.mark('native-input',{kind:'choice-submit',event:window.__oracleEventRef?.(ev)??null});c.ui.click.ok();return true}return false});if(ok)actions.push({kind:'nativeChoiceSubmit'})}
   // The original gameDraw event can ask the human for a mulligan even when its actor is the lord.
   // Decline only that exact, visible native choice, not an arbitrary cancellation.
   if(choiceClicked&&!mulliganDeclined&&x.active==='gameDraw'&&x.phase===0&&x.imchoosing&&x.body.includes('是否使用手气卡？')){
     const before={phase:x.phase,active:x.active,activePlayer:x.activePlayer,me:x.me,rng:x.rng,globalId:x.globalId};
     if(replayInput?.mulliganBefore&&JSON.stringify(before)!==JSON.stringify(replayInput.mulliganBefore)){inputHold={reason:'replay mulligan window differs',expected:replayInput.mulliganBefore,observed:before};break}
     const declined=await page.evaluate(()=>{const c=window.__nonameProbe,ev=c?._status?.event;if(ev?.name!=='gameDraw'||!c._status.imchoosing||!ev.dialog?.innerText?.includes('是否使用手气卡？'))return null;const b=Array.from(c.ui.confirm?.children??[]).find(n=>n.link==='cancel'||n.innerText==='取消');if(!b||!b.getBoundingClientRect().width)return null;const state=window.__oracleState?.()??null;window.__tape?.mark('native-input',{kind:'mulligan-decline',event:window.__oracleEventRef?.(ev)??null,state:state?Object.fromEntries(Object.entries(state).filter(([k])=>k!=='clock')):null});b.click();return {state}});
     if(declined){mulliganState=declined.state;mulliganDeclined=true;actions.push({kind:'nativeMulliganDecline',before});}
   }
   // Do not toggle AI during character choice. Wait for the genuine first human-owned
   // turn prompt after all seats have been initialized, so replay input timing is explicit.
   if(choiceClicked&&x.meName&&x.players?.every(p=>!!p.name&&p.hp!==null)&&!autoClicked&&x.phase>=1&&x.activePlayer===x.me&&(x.imchoosing||x.choosing)){
    const before={phase:x.phase,active:x.active,activePlayer:x.activePlayer,rng:x.rng};
    if(replayInput?.autoBefore&&JSON.stringify(before)!==JSON.stringify(replayInput.autoBefore)){inputHold={reason:'replay auto window differs',expected:replayInput.autoBefore,observed:before};break}
    const toggled=await page.evaluate(()=>{const c=window.__nonameProbe,a=c?.ui?.auto;if(!a||a.classList.contains('hidden')||a.style.display==='none'||!a.getBoundingClientRect().width)return false;const state=window.__oracleState?.()??null;window.__tape?.mark('native-input',{kind:'auto-ui',event:window.__oracleEventRef?.(c._status.event)??null,state:state?Object.fromEntries(Object.entries(state).filter(([k])=>k!=='clock')):null});a.click();return {state}});
    if(toggled){autoState=toggled.state;autoClicked=true;actions.push({kind:'nativeAutoUIClick',before})}
   }
   await page.waitForTimeout(500);
  }
  if(!final)final=last;
 }catch(e){errors.push(String(e.stack??e).slice(0,1500))}
 const tapeResult=await page.evaluate(async()=>{const t=await window.__tapePromise?.catch(()=>null);if(!t)return {installError:window.__tapeInstallError??'tape missing'};const diagnostic=t.diagnostic();try{return {diagnostic,tape:await t.finish()}}catch(e){return {diagnostic,error:String(e.message)}}}).catch(e=>({error:String(e.message).slice(0,300)}));
 const rawStates=await page.evaluate(()=>({initial:window.__initialDealState??null,terminal:window.__nativeTerminalState??window.__oracleState?.()??null,terminalBoundary:window.__nativeTerminalState?'native-onover':'last-observed',terminalHistoryCount:window.__nativeTerminalHistoryCount??null,terminalSwitchCount:window.__nativeTerminalSwitchCount??null})).catch(()=>({initial:null,terminal:null}));const rngTrace=await page.evaluate(()=>{const c=window.__nonameProbe,h=window.__nativeTerminalEventRefs??c?.game?.getAllGlobalHistory('everything')??[],ids=new Map(h.map((e,i)=>[e,i+1]));return (window.__seedReceipt?.trace??[]).slice(0,window.__nativeTerminalRngTraceCount??undefined).map((r,i)=>{const ref=window.__rngRefs?.[i];return [...r,{nativeHistoryOrdinal:ref?(ids.get(ref)??null):null,reference:ref?(ids.has(ref)?'mapped':'unmapped'):'none'}]})}).catch(()=>[]);const physicalStates=[['mulligan',mulliganState],['initial',rawStates.initial?.state],['auto',autoState],['terminal',rawStates.terminal]].filter(([,state])=>state&&state.players?.length===seatCount);
 const physical=physicalStates.length?checkOraclePhysicalRun({source:PHYSICAL_SOURCE,match:'identity-observed-'+seed,expectedSeats:Array.from({length:seatCount},(_,i)=>String(i)),checkpoints:physicalStates.map(([point,state],ordinal)=>({ordinal,point,state,universe:null,unknown:['full-source-zone-coverage-unverified','creation-ledger-unavailable']})),intervals:[]}):{verdict:'hold',reason:'no complete enumerated seat checkpoint',productionEligible:false};
 const result={seed,seatCount,booted,started,over,actions,samples,final,inputHold,rngTrace,tapeResult,physical,states:{...rawStates,mulligan:mulliganState,auto:autoState},errors,consoleErrors,dialogs,resourceDiagnostics,blockedExternal,blockedAudio,blockedDevClient,placeholders,blockedFonts,readOnlyFsCalls,deniedFsWrites,qualification:'actual upstream source boot & native UI/autoplay only; seeded Math.random, no external media, no state mutation by fixture except config/browser RNG; not an OpenSha equivalence or security proof'};
 await context.close();return result;
}
try{
 const first=await match(seed);const stateSummary=o=>o?{digest:digest(o),players:o.players?.map(p=>({seat:p.seat,name:p.name,identity:p.identity,hp:p.hp,maxHp:p.maxHp,dead:p.dead,zoneCounts:Object.fromEntries(Object.entries(p.zones??{}).map(([k,v])=>[k,v?.length??null]))})),zoneCounts:Object.fromEntries(Object.entries(o.zones??{}).map(([k,v])=>[k,v?.length??null])),missingPhysicalIds:[...Object.values(o.zones??{}),...(o.players??[]).flatMap(p=>Object.values(p.zones??{}))].filter(Array.isArray).flat().filter(c=>c&&c.id===null).length,clock:o.clock,rng:o.rng,rngState:o.rngState,globalId:o.globalId}:null;
 const summarize=x=>({...x,tapeResult:{diagnostic:x.tapeResult?.diagnostic,installError:x.tapeResult?.installError,error:x.tapeResult?.error,tape:x.tapeResult?.tape?{digest:x.tapeResult.tape.digest,count:x.tapeResult.tape.entries.length,bytes:x.tapeResult.tape.bytes,rawStackDigest:x.tapeResult.tape.rawStackDigest??null,rawStackBytes:x.tapeResult.tape.rawStackBytes??null,rawStackCount:x.tapeResult.tape.rawStackCount??null,boundary:x.tapeResult.tape.boundary?{kind:x.tapeResult.tape.boundary.kind,localResult:x.tapeResult.tape.boundary.localResult??null,pendingCount:(x.tapeResult.tape.boundary.pending?.timers?.length??0)+(x.tapeResult.tape.boundary.pending?.microtasks?.length??0)+(x.tapeResult.tape.boundary.pending?.frames?.length??0),pendingDigest:digest(x.tapeResult.tape.boundary.pending??{}),pending:Object.fromEntries(Object.entries(x.tapeResult.tape.boundary.pending??{}).map(([api,rows])=>[api,rows.map(p=>({api:p.api,token:p.token,handle:p.handle??null,occurrence:p.occurrence??null,source:p.source?.site,callbackName:p.callbackName}))])),applicationCleanup:false,fullRuntimeAccepted:false}:null,hostTransport:x.tapeResult.tape.hostTransport??null,microtaskTransport:x.tapeResult.tape.microtaskTransport??null,rafTransport:x.tapeResult.tape.rafTransport??null,unknownStackEntryCount:x.tapeResult.tape.entries.filter(e=>e.value?.unknownFrames?.length||e.value?.source?.frames?.some(f=>f.startsWith('opaque:unknown:'))).length,unknownSourceCount:x.tapeResult.tape.entries.filter(e=>e.value?.source==='unknown-source'||e.value?.source?.site==='unknown-source').length,counts:Object.fromEntries([...new Set(x.tapeResult.tape.entries.map(e=>e.kind))].sort().map(k=>[k,x.tapeResult.tape.entries.filter(e=>e.kind===k).length]))}:null},states:{initialBoundary:x.states.initial?.boundary??null,terminalBoundary:x.states.terminalBoundary??null,terminalHistoryCount:x.states.terminalHistoryCount??null,terminalSwitchCount:x.states.terminalSwitchCount??null,initial:stateSummary(x.states.initial?.state),mulligan:stateSummary(x.states.mulligan),auto:stateSummary(x.states.auto),terminal:stateSummary(x.states.terminal)},rngTrace:undefined,rngTraceDigest:digest(x.rngTrace),final:x.final?{...x.final,fullHistoryDigest:digest(x.final.history),fullSwitchDigest:digest(x.final.switches),switches:undefined,history:x.final.history?.slice(-25).map(e=>({...e,card:e.card?{name:e.card.name}:null,cards:e.cards.map(c=>({name:c?.name??null})),result:e.result?{keys:e.result.keys,bool:e.result.bool,control:e.result.control,targets:e.result.targets,cardCount:e.result.cards.length}:null}))}:null});
 const summary= summarize(first);console.log('IDENTITY_ATTEMPT '+JSON.stringify(summary));
 if(first.blockedDevClient||!first.tapeResult?.tape||!first.booted||!first.started||!first.over||typeof first.final?.terminalResult!=='boolean'||first.final.historyTruncated||first.final.historyError||first.final.rngOverflow||first.final.observerOverflow||!first.states.initial||!first.states.auto||!first.final?.history?.some(e=>e.name==='useCard')||!first.actions.some(a=>a.kind==='nativeAutoUIClick')){
  console.log('IDENTITY_HOLD '+JSON.stringify({booted:first.booted,started:first.started,over:first.over,terminalResult:first.final?.terminalResult??null,historyTruncated:first.final?.historyTruncated??null,actualUseCard:!!first.final?.history?.some(e=>e.name==='useCard')}));process.exitCode=2;
 }else{
  const input={characterId:first.actions.find(a=>a.kind==='nativeCharacterButtonClick')?.id,characterBefore:first.actions.find(a=>a.kind==='nativeCharacterButtonClick')?.before,mulliganBefore:first.actions.find(a=>a.kind==='nativeMulliganDecline')?.before,autoBefore:first.actions.find(a=>a.kind==='nativeAutoUIClick')?.before};
  const strict=await match(seed,input,first.tapeResult.tape);console.log('IDENTITY_STRICT '+JSON.stringify(summarize(strict)));
  const second=await match(seed,input);console.log('IDENTITY_SECOND '+JSON.stringify(summarize(second)));
  const businessState=s=>s?Object.fromEntries(Object.entries(s).filter(([k])=>k!=='clock')):null;
 const semanticRng=r=>r.map(e=>{const meta=e[3]??{},stack=meta.stackEvidence??null;return [...e.slice(0,3),{context:meta.context,announced:meta.announced,sourceFrames:stack?.source??[],nativeFrames:stack?.native??[],unknownFrames:stack?.unknown??[]},e[4]??null]});
 const canonical=x=>({players:x.final?.players,phase:x.final?.phase,over:x.over,terminalResult:x.final?.terminalResult,terminalPerspective:x.final?.terminalPerspective,actions:x.actions,history:x.final?.history,switches:x.final?.switches,rngTrace:semanticRng(x.rngTrace),states:{initial:businessState(x.states.initial?.state),mulligan:businessState(x.states.mulligan),auto:businessState(x.states.auto),terminal:businessState(x.states.terminal)}});
  const a=digest(canonical(first)),b=digest(canonical(second)),same=a===b;
 function firstDiff(x,y,path=''){if(Object.is(x,y))return null;if(x&&y&&typeof x==='object'&&typeof y==='object'){for(const k of [...new Set([...Object.keys(x),...Object.keys(y)])]){const d=firstDiff(x[k],y[k],path+'/'+k);if(d)return d}return null}return {path,firstDigest:digest(x??null),secondDigest:digest(y??null)}}
 const differences={initial:firstDiff(businessState(first.states.initial?.state),businessState(second.states.initial?.state)),mulligan:firstDiff(businessState(first.states.mulligan),businessState(second.states.mulligan)),auto:firstDiff(businessState(first.states.auto),businessState(second.states.auto)),history:firstDiff(first.final?.history,second.final?.history),switches:firstDiff(first.final?.switches,second.final?.switches),terminal:firstDiff(businessState(first.states.terminal),businessState(second.states.terminal))};
  const tapeA=first.tapeResult?.tape?.entries??[],tapeB=second.tapeResult?.tape?.entries??[];const firstTapeDifference=firstDiff(tapeA,tapeB);const tapeKindDiff={};for(const kind of [...new Set([...tapeA,...tapeB].map(e=>e.kind))]){const aa=tapeA.filter(e=>e.kind===kind),bb=tapeB.filter(e=>e.kind===kind);const semantic=e=>({kind:e.kind,value:e.value});tapeKindDiff[kind]={first:aa.length,second:bb.length,difference:firstDiff(aa.map(semantic),bb.map(semantic))}}
  const firstSemanticRngDifference=firstDiff(semanticRng(first.rngTrace),semanticRng(second.rngTrace));
  const common=Math.min(first.rngTrace.length,second.rngTrace.length);let firstDifference=-1;for(let i=0;i<common;i++)if(JSON.stringify(first.rngTrace[i])!==JSON.stringify(second.rngTrace[i])){firstDifference=i;break}if(firstDifference<0&&first.rngTrace.length!==second.rngTrace.length)firstDifference=common;
  console.log('IDENTITY_REPLAY '+JSON.stringify({first:a,second:b,byteEquivalent:same,secondOver:second.over,firstEvents:first.final?.historyCount,secondEvents:second.final?.historyCount,firstRng:first.final?.rng,secondRng:second.final?.rng,firstRngDifference:firstDifference<0?null:{ordinal:firstDifference+1,first:first.rngTrace[firstDifference]??null,second:second.rngTrace[firstDifference]??null},inputHold:second.inputHold,replayInputs:input,differences,firstTapeDifference,tapeKindDiff,firstSemanticRngDifference,qualification:'canonical observed event/result replay only; other nondeterminism remains if unequal'}));
  const knownTape=x=>!!x.tapeResult?.tape&&!x.tapeResult.tape.entries.some(e=>e.value?.unknownFrames?.length||e.value?.source==='unknown-source'||e.value?.source?.site==='unknown-source'||e.value?.source?.frames?.some(f=>f.startsWith('opaque:unknown:')));
  const boundedTerminalExact=!!strict.over&&knownTape(first)&&knownTape(strict)&&first.physical?.verdict!=='reject'&&strict.physical?.verdict!=='reject'&&!first.final?.parentUnmapped&&!strict.final?.parentUnmapped&&!first.final?.historyError&&!strict.final?.historyError&&strict.tapeResult?.tape?.boundary?.kind==='native-onover'&&first.tapeResult?.tape?.boundary?.kind==='native-onover'&&strict.tapeResult.tape.digest===first.tapeResult.tape.digest&&digest(canonical(strict))===a&&!first.final?.unsupportedResult?.length&&!strict.final?.unsupportedResult?.length&&!first.final?.switchUnmapped&&!strict.final?.switchUnmapped&&!first.final?.historyTruncated&&!strict.final?.historyTruncated;
  console.log('IDENTITY_STRICT_COMPARISON '+JSON.stringify({boundedTerminalExact,applicationCleanup:false,fullRuntimeAccepted:false,over:strict.over,result:strict.final?.terminalResult??null,tapeExact:strict.tapeResult?.tape?.digest===first.tapeResult.tape.digest,businessExact:digest(canonical(strict))===a,inputHold:strict.inputHold,unknownResults:strict.final?.unsupportedResult?.length??null,unmappedSwitches:strict.final?.switchUnmapped??null,firstFault:strict.tapeResult?.error??strict.tapeResult?.installError??null}));
  if(first.tapeResult?.tape?.entries?.some(e=>e.value?.unknownFrames?.length||e.value?.source?.frames?.some(f=>f.startsWith('opaque:unknown:')))||strict.tapeResult?.tape?.entries?.some(e=>e.value?.unknownFrames?.length||e.value?.source?.frames?.some(f=>f.startsWith('opaque:unknown:')))||first.blockedDevClient||strict.blockedDevClient||second.blockedDevClient||first.physical?.verdict==='reject'||strict.physical?.verdict==='reject'||second.physical?.verdict==='reject'||first.tapeResult?.tape?.entries?.some(e=>e.value?.source==='unknown-source'||e.value?.source?.site==='unknown-source')||strict.tapeResult?.tape?.entries?.some(e=>e.value?.source==='unknown-source'||e.value?.source?.site==='unknown-source')||!strict?.over||strict?.tapeResult?.tape?.digest!==first.tapeResult?.tape?.digest||strict.final?.unsupportedResult?.length||strict.final?.switchUnmapped||strict.final?.historyTruncated||digest(canonical(strict))!==a)process.exitCode=3;
  if(!second.over||second.inputHold||second.final?.historyError||second.final?.historyTruncated||second.final?.observerOverflow||second.final?.rngOverflow||typeof second.final?.terminalResult!=='boolean'||!first.states.initial||!second.states.initial||!first.states.auto||!second.states.auto||!same)process.exitCode=3;
 }
}finally{await browser.close()}
