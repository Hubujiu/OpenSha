// SPDX-License-Identifier: GPL-3.0-only
// Limited read-only native identity UI projection. No native rule/choice computation.
export const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280";
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const atom=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x);
const check=(v,msg)=>{if(!v)throw Error(msg)};
const validMatch=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(x);
const validKey=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const roles=new Set(["zhu","zhong","fan","nei","commoner"]);
const phases=new Set(["phaseZhunbei","phaseJudge","phaseDraw","phaseUse","phaseDiscard","phaseJieshu"]);
const ownSeat=(seats,i)=>nat(i)&&i<seats.length;
const suitList=new Set(["spade","heart","club","diamond"]);
const chooseNames=new Set(["chooseCard","chooseButton","chooseTarget","chooseControl","chooseBool","chooseToUse","chooseToRespond"]);
function phaseOf(status,seats,isEvent){
 const p=status.currentPhase,actor=seats.indexOf(p);
 if(actor<0)return null;
 const visited=new Set();
 let e=status.event;
 while(e!=null){
  check(isEvent(e)&&!visited.has(e)&&visited.size<256,"invalid native phase ancestry");
  visited.add(e);
  if(phases.has(e.name))return e.player===p&&e.finished!==true?{name:e.name,actor}:null;
  e=e.parent;
 }
 return null;
}
function character(p,allow,visibility){
 const name=p.name1;
 if(!atom(name)||name.startsWith("unknown"))return null;
 if(allow)return name;
 return p.isUnseen(0)===false&&p.name===name&&visibility(p,name)===true?name:null;
}
function health(p){
 // Hidden-HP state is intentionally not interpreted from private hero details.
 if(p.storage?.nohp||p.isUnseen(2))return {hp:null,maxHp:null};
 if(!Number.isSafeInteger(p.hp)||!Number.isSafeInteger(p.maxHp)||p.maxHp<0)return {hp:null,maxHp:null};
 return {hp:p.hp,maxHp:p.maxHp};
}
export function createNativeProjection({match,keyHex,seats,game,get,readStatus,readRevision,eventKey,isEvent,isPlayer,isCard,publicGeneral}){
 check(validMatch(match)&&validKey(keyHex),"invalid trusted projection scope");
 check(Array.isArray(seats)&&seats.length>=2&&seats.length<=16&&new Set(seats).size===seats.length&&seats.every(isPlayer),"invalid trusted seat registry");
 check(game&&get&&["mode","owner","position","name","suit","number"].every(k=>typeof get[k]==="function")&&[readStatus,readRevision,eventKey,isEvent,isPlayer,isCard,publicGeneral].every(x=>typeof x==="function"),"missing native context");
 const registry=[...seats];
 const keyData=new Uint8Array(keyHex.match(/../g).map(x=>parseInt(x,16)));
 const keyPromise=crypto.subtle.importKey("raw",keyData,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const cardToken=async(key,domain,actor,zone,id)=>{
  const bytes=new TextEncoder().encode(JSON.stringify(["native-ui-card",match,domain,actor,zone,id]));
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,bytes));
  return "c-"+Array.from(sig,x=>x.toString(16).padStart(2,"0")).join("");
 };
 const token=async(key,domain,viewer,value)=>{
  const sig=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(JSON.stringify(["native-ui",match,domain,viewer,value]))));
  return "v-"+Array.from(sig,x=>x.toString(16).padStart(2,"0")).join("");
 };
 function capture(viewer){
  check(viewer===null||ownSeat(registry,viewer),"invalid trusted viewer");
  const revision=readRevision(),status=readStatus();
  check(nat(revision)&&get.mode()==="identity"&&status?.mode==="normal"&&!status.connectMode,"unsupported source mode or revision");
  const actual=[...game.players,...game.dead];
  check(actual.length===registry.length&&new Set(actual).size===registry.length&&registry.every(p=>actual.includes(p)),"native seat registry changed");
  const seenIds=new Map(),seenCards=new Set();
  const readCard=(p,c,zone,isPublic)=>{
   check(isCard(c)&&get.owner(c)===p&&get.position(c)===zone&&!(c.timeout&&c.destiny),"unknown physical custody or pending movement");
   check(c.isKnownBy(isPublic?null:p)===true,"native visibility not confirmed");
   const id=c.cardid;
   check(typeof id==="string"&&atom(id)&&!seenCards.has(c)&&!seenIds.has(id),"missing or duplicate physical identity");
   seenCards.add(c);seenIds.set(id,c);
   const name=get.name(c,false),suit=get.suit(c,false),number=get.number(c,false);
   check(atom(name)&&suitList.has(suit)&&nat(number)&&number>=1&&number<=13,"unsupported visible physical card face");
   const as=zone==="j"&&c.viewAs!=null?c.viewAs:null;
   check(as===null||atom(as),"unsupported judgement face");
   return {id,name,suit,number,as};
  };
  const players=registry.map((p,i)=>{
   check(isPlayer(p),"foreign native seat");
   check(!p.name2,"unsupported dual general");
   const count=p.countCards("h");
   check(nat(count)&&count<=1000,"unknown hand count");
   const equipment=p.getCards("e"),judgement=p.getCards("j");
   check(Array.isArray(equipment)&&Array.isArray(judgement)&&equipment.length<=32&&judgement.length<=32,"unsupported public zones");
   // Never getCards('h') for another viewer's hand.
   return {seat:i,alive:!p.isDead(),identity:p.identityShown===true&&roles.has(p.identity)?p.identity:null,character:character(p,false,publicGeneral),...health(p),handCount:count,equipment:equipment.map(c=>readCard(p,c,"e",true)),judgement:judgement.map(c=>readCard(p,c,"j",true))};
  });
  const phase=phaseOf(status,registry,isEvent);
  let privateData=null;
  if(viewer!==null){
   const p=registry[viewer],hand=p.getCards("h");
   check(Array.isArray(hand)&&hand.length===players[viewer].handCount,"hand count changed");
   privateData={seat:viewer,identity:roles.has(p.identity)?p.identity:null,character:character(p,true,publicGeneral),hand:hand.map(c=>readCard(p,c,"h",false)),selection:null};
   const e=status.event;
   if(e&&isEvent(e)&&e.player===p&&chooseNames.has(e.name)&&e.finished!==true){
    // Only a real captured native control menu is currently approved. Never
    // infer legal physical choices from private cards or dynamic filter code.
    if(e.name==="chooseControl"&&Array.isArray(e.controls)&&e.controls.length>0&&e.controls.length<=256&&e.controls.every(atom)&&new Set(e.controls).size===e.controls.length){
     const id=eventKey(e);check(atom(id),"missing actual choice event identity");
     privateData.selection={kind:"control",event:id,options:[...e.controls]};
    }else privateData.selection={kind:"hold"};
   }
  }
  check(readRevision()===revision&&readStatus()===status,"native revision changed during capture");
  return {revision,phase,players,privateData};
 }
 return {
  async view(viewer=null){
   // Synchronous native read; the asynchronous cryptographic output uses only detached scalars.
   const snap=capture(viewer),key=await keyPromise;
   const projectCard=async(c,domain,actor,zone)=>({token:await cardToken(key,domain,actor,zone,c.id),name:c.name,suit:c.suit,number:c.number,as:c.as});
   const players=[];
   for(const p of snap.players)players.push({...p,equipment:await Promise.all(p.equipment.map(c=>projectCard(c,"public",p.seat,"e"))),judgement:await Promise.all(p.judgement.map(c=>projectCard(c,"public",p.seat,"j")))});
   const out={match,phase:snap.phase,players};
   if(snap.privateData){
    const q=snap.privateData;
    out.private={seat:q.seat,identity:q.identity,character:q.character,hand:await Promise.all(q.hand.map(c=>projectCard(c,"owner",viewer,"h"))),stamp:await token(key,"revision",viewer,snap.revision),selection:null};
    if(q.selection?.kind==="control")out.private.selection={kind:"control",event:await token(key,"choice",viewer,[q.selection.event,snap.revision]),options:q.selection.options};
    else if(q.selection)out.private.selection={kind:"hold"};
   }
   return out;
  }
 };
}
