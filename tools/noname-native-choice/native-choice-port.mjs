// SPDX-License-Identifier: GPL-3.0-only
// Host-only current native UI command port. Never assign native event.result or card custody.
const check=(x,m)=>{if(!x)throw Error(m)};
const atom=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x);
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const enabled=n=>n?.isConnected&&!["hidden","disabled","removing"].some(k=>n.classList.contains(k));
export function createNativeChoicePort({match,keyHex,seats,game,ui,readStatus,readRevision,eventKey,isEvent,isControl}){
 check(atom(match)&&/^[a-f0-9]{64}$/.test(keyHex)&&Array.isArray(seats)&&new Set(seats).size===seats.length&&seats.length>=2,"invalid host scope");
 const registry=[...seats],used=new WeakSet();
 const key=crypto.subtle.importKey("raw",Uint8Array.from(keyHex.match(/../g),x=>parseInt(x,16)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 async function token(s){
  const sig=await crypto.subtle.sign("HMAC",await key,new TextEncoder().encode(JSON.stringify(["native-command-v1",match,s.viewer,s.id,s.revision,s.options])));
  return "n-"+Array.from(new Uint8Array(sig),x=>x.toString(16).padStart(2,"0")).join("");
 }
 function capture(viewer){
  check(nat(viewer)&&viewer<registry.length,"invalid authenticated viewer");
  const status=readStatus(),e=status.event,revision=readRevision();
  check(nat(revision),"invalid host revision");
  if(!isEvent(e)||e.player!==registry[viewer]||e.player!==game.me||e.finished||!status.paused||used.has(e))return null;
  if(e.name!=="chooseControl"||e.choosing!==true||e.controlbars||e.sortcard||e.dialogcontrol||e.arrangeSkill||e.hsskill||e.seperate||e.forceDirect||e.direct||e.custom?.replace?.confirm)return {kind:"hold"};
  const bar=e.controlbar;
  if(!isControl(bar)||bar.custom||bar.parentNode!==ui.control||!enabled(ui.control)||!enabled(bar)||bar._doubleclick||status.dragged)return {kind:"hold"};
  const props=e.controls,buttons=Array.from(bar.children);
  if(!Array.isArray(props)||!props.length||props.length>128||props.some(v=>!atom(v)||["ok","cancel","nozoom","stayleft"].includes(v))||new Set(props).size!==props.length||buttons.length!==props.length||buttons.some((b,i)=>!enabled(b)||b.link!==props[i]))return {kind:"hold"};
  const id=eventKey(e);check(atom(id),"missing native event identity");
  check(readRevision()===revision&&readStatus()===status,"native checkpoint changed");
  return {kind:"control",viewer,id,revision,event:e,bar,buttons,options:[...props]};
 }
 function identical(a,b){return b?.kind==="control"&&a.event===b.event&&a.bar===b.bar&&a.revision===b.revision&&a.id===b.id&&JSON.stringify(a.options)===JSON.stringify(b.options)&&a.buttons.every((v,i)=>v===b.buttons[i]);}
 return {
  async offer(viewer){
   const s=capture(viewer);if(!s||s.kind==="hold")return s;
   const event=await token(s);check(identical(s,capture(viewer)),"stale menu while signing");
   return {kind:"control",event,options:s.options};
  },
  async submit(viewer,command){
   check(command&&Object.keys(command).sort().join(",")==="event,index,kind"&&command.kind==="control"&&typeof command.event==="string"&&nat(command.index),"invalid typed command");
   const s=capture(viewer);check(s?.kind==="control","no current authorized native control");
   check(command.index<s.options.length,"illegal option");
   const expected=await token(s);
   check(command.event===expected&&identical(s,capture(viewer)),"stale or foreign native choice");
   // Synchronous dispatch to the actual native Control.add listener, not result injection.
   // Consume before dispatch: a failure is not a successful action and is never retried automatically.
   used.add(s.event);s.buttons[command.index].click();
   return {status:"dispatched"};
  }
 };
}
