// SPDX-License-Identifier: GPL-3.0-only
// Host-only current native UI command port. Never assign native event.result or card custody.
const check=(x,m)=>{if(!x)throw Error(m)};
const atom=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const enabled=n=>n?.isConnected&&!["hidden","disabled","removing"].some(k=>n.classList.contains(k));
export function createNativeChoicePort({match,keyHex,seats,game,ui,readStatus,readRevision,eventKey,isEvent,isControl,isButton=()=>false,get=null}){
 check(atom(match)&&/^[a-f0-9]{64}$/.test(keyHex)&&Array.isArray(seats)&&new Set(seats).size===seats.length&&seats.length>=2,"invalid host scope");
 const registry=[...seats],used=new WeakSet();
 const key=crypto.subtle.importKey("raw",Uint8Array.from(keyHex.match(/../g),x=>parseInt(x,16)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 async function token(s){
  const sig=await crypto.subtle.sign("HMAC",await key,new TextEncoder().encode(JSON.stringify(["native-command-v1",match,s.viewer,s.id,s.revision,s.kind,s.options,s.cancel??null,s.range??null])));
  return "n-"+Array.from(new Uint8Array(sig),x=>x.toString(16).padStart(2,"0")).join("");
 }
 function capture(viewer){
  check(nat(viewer)&&viewer<registry.length,"invalid authenticated viewer");
  const status=readStatus(),e=status.event,revision=readRevision();
  check(nat(revision),"invalid host revision");
  if(!isEvent(e)||e.player!==registry[viewer]||e.player!==game.me||e.finished||!status.paused||used.has(e))return null;
  if(e.name==="chooseButton")return captureCharacter(e,status,viewer,revision);
  if(e.name!=="chooseControl"||e.choosing!==true||e.controlbars||e.sortcard||e.dialogcontrol||e.arrangeSkill||e.hsskill||e.seperate||e.forceDirect||e.direct||e.custom?.replace?.confirm)return {kind:"hold"};
  const bar=e.controlbar;
  if(!isControl(bar)||bar.custom||bar.parentNode!==ui.control||!enabled(ui.control)||!enabled(bar)||bar._doubleclick||status.dragged)return {kind:"hold"};
  const props=e.controls,buttons=Array.from(bar.children);
  if(!Array.isArray(props)||!props.length||props.length>128||props.some(v=>!atom(v)||["ok","cancel","nozoom","stayleft"].includes(v))||new Set(props).size!==props.length||buttons.length!==props.length||buttons.some((b,i)=>!enabled(b)||b.link!==props[i]))return {kind:"hold"};
  const id=eventKey(e);check(atom(id),"missing native event identity");
  check(readRevision()===revision&&readStatus()===status,"native checkpoint changed");
  return {kind:"control",viewer,id,revision,event:e,bar,buttons,options:[...props]};
 }
 function captureCharacter(e,status,viewer,revision){
  if(!e._checked||e.forceDirect||e.direct||e.filterCard||e.filterTarget||e.skill||e.custom?.replace?.button||e.custom?.replace?.confirm||e.custom?.add?.button||e.custom?.add?.confirm||e.fakeforce||status.dragged||status.clicked||status.tempNoButton||status.justdragged||status.draggingtouchdialog||!e.dialog?.isConnected||!Array.isArray(e.dialog.buttons)||ui.selected.buttons.length||ui.selected.cards.length||ui.selected.targets.length)return {kind:"hold"};
  let range=[1,1];
  if(typeof e.selectButton==="function"){
   // Exact pinned native identity function only, no arbitrary user/skill callback evaluation.
   const expected="()=>((_status.brawl&&_status.brawl.doubleCharacter)||get.config(\"double_character\")?2:1)";
   if(Function.prototype.toString.call(e.selectButton).replace(/\s+/g,"")!==expected.replace(/\s+/g,"")||!get||get.mode()!=="identity"||status.mode!=="normal"||status.brawl||!e.forced)return {kind:"hold"};
   range=get.select(e.selectButton);
   const n=get.config("double_character")?2:1;
   check(Array.isArray(range)&&range.length===2&&range.every(x=>x===n),"unknown dynamic identity range");
   if(n===2)return {kind:"hold",range:[2,2]};
  }else if(!(e.selectButton===1||Array.isArray(e.selectButton)&&e.selectButton.length===2&&e.selectButton.every(n=>n===1)))return {kind:"hold"};
  const all=e.dialog.buttons;
  if(!all.length||all.length>128||all.some(b=>!isButton(b)||!enabled(b)||!e.dialog.contains(b)||!["character","characterx"].includes(b._args?.[1])||b._link!==b.link||b._replaceButton||b.classList.contains("noclick")||!atom(b.link)))return {kind:"hold"};
  const buttons=all.filter(b=>b.classList.contains("selectable")),options=buttons.map(b=>b.link);
  if(!buttons.length||new Set(options).size!==options.length)return {kind:"hold"};
  const cancelNode=confirmNode("cancel"),cancel=!e.forced&&cancelNode!==null;
  const id=eventKey(e);check(atom(id),"missing native event identity");check(readRevision()===revision&&readStatus()===status,"native checkpoint changed");
  return {kind:"character",viewer,id,revision,event:e,bar:e.dialog,buttons,options,cancel,cancelNode,range};
 }
 function confirmNode(link){const bar=ui.confirm;if(!isControl(bar)||bar.parentNode!==ui.control||!enabled(bar)||bar.custom||bar._doubleclick)return null;return Array.from(bar.children).find(b=>enabled(b)&&b.link===link)??null;}
 function identical(a,b){return b?.kind===a.kind&&JSON.stringify(a.range)===JSON.stringify(b.range)&&a.cancel===b.cancel&&a.cancelNode===b.cancelNode&&a.event===b.event&&a.bar===b.bar&&a.revision===b.revision&&a.id===b.id&&JSON.stringify(a.options)===JSON.stringify(b.options)&&a.buttons.every((v,i)=>v===b.buttons[i]);}
 return {
  async offer(viewer){
   const s=capture(viewer);if(!s||s.kind==="hold")return s;
   const event=await token(s);check(identical(s,capture(viewer)),"stale menu while signing");
   return {kind:s.kind,event,options:s.options,...(s.kind==="character"?{cancel:s.cancel,range:s.range}:{})};
  },
  async submit(viewer,command){
   check(command&&Object.keys(command).sort().join(",")==="event,index,kind"&&["control","character"].includes(command.kind)&&typeof command.event==="string"&&(nat(command.index)||command.index===null),"invalid typed command");
   const s=capture(viewer);check(s?.kind===command.kind,"no current authorized native choice");
   check(command.index===null?s.kind==="character"&&s.cancel:nat(command.index)&&command.index<s.options.length,"illegal option");
   const expected=await token(s);
   check(command.event===expected&&identical(s,capture(viewer)),"stale or foreign native choice");
   // Synchronous dispatch to the actual native Control.add listener, not result injection.
   // Consume before dispatch: a failure is not a successful action and is never retried automatically.
   used.add(s.event);
   if(s.kind==="character"){
    if(command.index===null)s.cancelNode.click();
    else{
     const selected=s.buttons[command.index];selected.click();
     if(readStatus().event===s.event&&readStatus().paused){
      check(ui.selected.buttons.length===1&&ui.selected.buttons[0]===selected,"native selection did not accept exact button");
      const ok=confirmNode("ok");check(ok,"native confirmation unavailable");ok.click();
     }
    }
   }else s.buttons[command.index].click();
   return {status:"dispatched"};
  }
 };
}
