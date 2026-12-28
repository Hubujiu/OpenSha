import {chromium} from 'playwright';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const endpoint='http://127.0.0.1:8081',seed=20261228;
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const codeRoot=process.env.CORE_SOURCE_ROOT,allowedFiles=new Set(readFileSync(process.env.CORE_SOURCE_LOCK,'utf8').trim().split('\n').map(x=>x.split(' ')[1]).filter(x=>x.startsWith('apps/core/')).map(x=>x.slice('apps/core/'.length)));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-gpu','--disable-background-networking','--disable-component-update','--disable-sync','--disable-extensions','--mute-audio']});
const placeholder='<svg xmlns="http://www.w3.org/2000/svg" width="80" height="112"><rect width="80" height="112" fill="#ded8cb"/><path d="M8 8H72V104H8Z" fill="none" stroke="#8a8174"/></svg>';
const media=/\.(?:mp3|wav|ogg|m4a|aac|flac|webm|mp4|opus)(?:\?|$)/i;
const image=/\.(?:png|jpe?g|webp|gif|svg|ico|bmp)(?:\?|$)/i;
const font=/\.(?:woff2?|ttf|otf)(?:\?|$)/i;
async function match(seed){
 const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block',permissions:[]});
 let blockedExternal=0,blockedAudio=0,placeholders=0,blockedFonts=0,readOnlyFsCalls=0,deniedFsWrites=0;
 await context.route('**/*',async route=>{
  const u=route.request().url();if(!u.startsWith(endpoint+'/')){blockedExternal++;return route.abort()}
  const url=new URL(u);if(['/checkFile','/checkDir','/getFileList','/readFile','/readFileAsText','/writeFile','/removeFile','/removeDir','/createDir'].includes(url.pathname)){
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
 await context.addInitScript(({seed})=>{let state=seed>>>0;window.__seedReceipt={seed,calls:0};Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;window.__seedReceipt.calls++;return state/4294967296};localStorage.setItem('gplv3_noname_alerted','true');localStorage.setItem('noname_0.9_directstart','true');localStorage.setItem('noname_0.9_loadtime','90000');},{seed});
 const page=await context.newPage(),errors=[],consoleErrors=[],dialogs=[],actions=[],samples=[];
 page.on('pageerror',e=>errors.push(String(e.message).slice(0,500)));
 page.on('console',msg=>{if(msg.type()==='error'&&consoleErrors.length<30)consoleErrors.push(msg.text().slice(0,500))});
 page.on('dialog',async d=>{dialogs.push({type:d.type(),text:d.message().slice(0,500)});await d.dismiss()});
 const config={mode:'identity',show_splash:'off',new_tutorial:true,version:'1.11.8',background_music:'music_off',background_audio:false,background_speak:false,volumn_background:0,volumn_audio:0,characters:['standard'],cards:['standard','extra'],extensions:[],game_speed:'vvfast',low_performance:true,animation:false,touchscreen:false,auto_skill:true,auto_confirm:true,'player_number_mode_config_identity':2,'identity_mode_mode_config_identity':'normal','double_character_mode_config_identity':false,'free_choose_mode_config_identity':false};
 let booted=false,started=false,over=false,final=null,last=null,choiceClicked=false,autoClicked=false;
 try{
  await page.goto(endpoint+'/identity-oracle-config.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.evaluate(async values=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('noname_0.9_data',4);r.onupgradeneeded=()=>{for(const n of ['video','image','audio','config','data'])if(!r.result.objectStoreNames.contains(n))n==='video'?r.result.createObjectStore(n,{keyPath:'time'}):r.result.createObjectStore(n)};r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)});await new Promise((resolve,reject)=>{const t=db.transaction('config','readwrite'),s=t.objectStore('config');for(const[k,v]of Object.entries(values))s.put(v,k);t.oncomplete=resolve;t.onerror=()=>reject(t.error)});db.close()},config);
  await page.goto(endpoint+'/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.evaluate(async()=>{try{window.__nonameProbe=await import('/noname.js')}catch(e){window.__probeImportError=String(e.stack??e)}});
  const snapshot=()=>page.evaluate(()=>{
   const c=window.__nonameProbe;if(!c)return {importError:window.__probeImportError??null,body:document.body?.innerText?.slice(0,500)};
   const {game,_status,lib,ui}=c,players=[...(game.players??[]),...(game.dead??[])];
   function seat(p){return p?.dataset?.position??p?.seatNum??null}
   function view(p){let h=null;try{if(p.node)h=p.countCards('h')}catch{}return {seat:seat(p),name:p.name??null,identity:p.identity??null,hp:p.hp??null,maxHp:p.maxHp??null,hand:h,dead:(game.dead??[]).includes(p)}}
   let history=[];try{const h=game.getGlobalHistory('everything')??[];history=h.slice(-3000).map(e=>({name:e.name??null,player:seat(e.player),source:seat(e.source),target:seat(e.target),targets:Array.isArray(e.targets)?e.targets.map(seat):[],card:e.card?.name??null,num:typeof e.num==='number'?e.num:null}))}catch{}
   const event=_status.event,active=event?.name??null;
   return {mode:lib.config?.mode??null,submode:_status.mode??null,phase:game.phaseNumber??null,active,activePlayer:seat(event?.player),auto:!!_status.auto,over:!!_status.over,players:players.map(view),history,historyCount:history.length,rng:window.__seedReceipt?.calls??0,body:document.body?.innerText?.slice(-500)??'',buttons:[...document.querySelectorAll('.button.selectable,.control')].filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().height>0).slice(0,12).map(x=>({text:x.innerText?.slice(0,80),cls:x.className,link:typeof x.link==='string'?x.link:null})),uiAuto:!!ui.auto};
  });
  const deadline=Date.now()+150000;
  while(Date.now()<deadline){
   const x=await snapshot();last=x;
   if(x.players?.length===2)booted=true;
   if(x.players?.length===2&&x.players.every(p=>!!p.name&&p.hp!==null)&&x.phase>=1)started=true;
   if(samples.length<20&&(samples.length===0||x.active!==samples.at(-1).active||x.phase!==samples.at(-1).phase)){samples.push({active:x.active,phase:x.phase,players:x.players,historyCount:x.historyCount,auto:x.auto,over:x.over,body:x.body?.slice(0,160)})}
   if(x.over){over=true;final=x;break}
   // Choose only actual selectable character button in the native chooseButton event.
   if(!choiceClicked&&x.active==='chooseButton'&&x.players?.some(p=>!p.name)){
    const clicked=await page.evaluate(()=>{const c=window.__nonameProbe,ev=c?._status?.event;if(ev?.name!=='chooseButton'||!ev.dialog?.buttons)return null;const b=ev.dialog.buttons.find(b=>b.classList?.contains('selectable')&&typeof b.link==='string');if(!b)return null;const link=b.link;b.click();return link});
    if(clicked){actions.push({kind:'nativeCharacterButtonClick',id:clicked});choiceClicked=true;}
   }
   if(choiceClicked&&!actions.some(a=>a.kind==='nativeChoiceSubmit')){const ok=await page.evaluate(()=>{const c=window.__nonameProbe,ev=c?._status?.event;if(ev?.name!=='chooseButton'||!c.ui.selected?.buttons?.length)return false;const b=c.ui.confirm?.querySelector?.('[link="ok"]')??Array.from(c.ui.confirm?.children??[]).find(n=>n.link==='ok'||n.innerText==='确定');if(b){b.click();return true}if(c.ui.confirm&&typeof c.ui.click.ok==='function'&&String(c.ui.confirm.str??'').includes('o')){c.ui.click.ok();return true}return false});if(ok)actions.push({kind:'nativeChoiceSubmit'})}
   if(booted&&!autoClicked){const toggled=await page.evaluate(()=>{const c=window.__nonameProbe,a=c?.ui?.auto;if(!a||a.classList.contains('hidden')||a.style.display==='none'||!a.getBoundingClientRect().width)return false;a.click();return true});if(toggled){autoClicked=true;actions.push({kind:'nativeAutoUIClick'})}}
   await page.waitForTimeout(500);
  }
  if(!final)final=last;
 }catch(e){errors.push(String(e.stack??e).slice(0,1500))}
 const result={seed,booted,started,over,actions,samples,final,errors,consoleErrors,dialogs,blockedExternal,blockedAudio,placeholders,blockedFonts,readOnlyFsCalls,deniedFsWrites,qualification:'actual upstream source boot & native UI/autoplay only; seeded Math.random, no external media, no state mutation by fixture except config/browser RNG; not an OpenSha equivalence or security proof'};
 await context.close();return result;
}
try{
 const first=await match(seed);console.log('IDENTITY_ATTEMPT '+JSON.stringify({...first,final:first.final?{...first.final,history:first.final.history?.slice(-25)}:null}));
 if(!first.booted||!first.started||!first.over||!first.final?.history?.some(e=>e.name==='useCard')||!first.actions.some(a=>a.kind==='nativeAutoUIClick')){
  console.log('IDENTITY_HOLD '+JSON.stringify({booted:first.booted,started:first.started,over:first.over,actualUseCard:!!first.final?.history?.some(e=>e.name==='useCard')}));process.exitCode=2;
 }else{
  const second=await match(seed);
  const canonical=x=>({players:x.final?.players,phase:x.final?.phase,over:x.over,actions:x.actions,history:x.final?.history,rng:x.final?.rng});
  const a=digest(canonical(first)),b=digest(canonical(second)),same=a===b;
  console.log('IDENTITY_REPLAY '+JSON.stringify({first:a,second:b,byteEquivalent:same,secondOver:second.over,firstEvents:first.final.historyCount,secondEvents:second.final?.historyCount,firstRng:first.final.rng,secondRng:second.final?.rng,qualification:'canonical observed event/result replay only; other nondeterminism remains if unequal'}));
  if(!second.over||!same)process.exitCode=3;
 }
}finally{await browser.close()}
