// SPDX-License-Identifier: GPL-3.0-only
// Actual native classes/source getters; synthetic code-only seats, cards and phase content.
import {createNativeProjection} from "./native-state-projection.mjs";
const equal=(a,b,msg)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(msg+" actual="+JSON.stringify(a)+" expected="+JSON.stringify(b))};
const check=(x,msg)=>{if(!x)throw Error(msg)};
const emit=(kind,data)=>{const pre=document.createElement("pre");pre.id="result";pre.textContent=kind+" "+JSON.stringify(data);document.body.replaceChildren(pre)};
try{
 const core=await import("./noname.js");
 const {Player}=await import("./noname/library/element/player.js");
 const {Card}=await import("./noname/library/element/card.js");
 const {GameEvent}=await import("./noname/library/element/gameEvent.ts");
 const identity=(await import("./mode/identity.js")).default;
 await import("./noname/init/polyfill.ts");
 const {lib}=core;lib.config={...lib.config,mode:"identity",ignore_error:false,debug:false,dev:false,touchscreen:false,autoskilllist:[]};
 core.setStatus();core.setGame();const {game,get,_status}=core;_status.mode="normal";_status.gameDrawed=true;
 lib.hookmap={};lib.hook={globalskill:{}};
 check(lib.element.Player===Player&&lib.element.Card===Card&&lib.element.GameEvent===GameEvent,"native source module identity");
 const node=(name)=>{const d=document.createElement("div");d.className=name;return d;};
 function player(id,seat,role,visibleName){
  const p=new Player();p.buildProperty();p.playerid=id;p.dataset.position=String(seat);
  p.node={identity:node("identity"),handcards1:node("handcards"),handcards2:node("handcards"),equips:node("equips"),judges:node("judges"),expansions:node("expansions")};
  p.node.identity.append(document.createElement("span"));
  p.name1="fixture_general_"+id;p.name=visibleName?p.name1:"unknown";p.identity=role;p.hp=3+Number(seat===0);p.maxHp=4;p.side=true;
  lib.character[p.name1]=["male","wei",4,[],[]];lib.translate[p.name1]=p.name1;
  if(!visibleName){p.classList.add("unseen");p.storage.nohp=true;}
  p.identityShown=seat===0;
  if(!p.identityShown)p.node.identity.classList.add("guessing");
  check(p instanceof Player&&p instanceof HTMLDivElement,"actual native DOM player");
  return p;
 }
 const A=player("A",0,"zhu",true),B=player("B",1,"fan",false),C=player("C",2,"nei",true);
 const seats=[A,B,C];game.players=seats.slice();game.dead=[];game.me=A;seats.forEach((p,i)=>p.nextSeat=seats[(i+1)%3]);_status.currentPhase=C;
 for(const p of seats)p.setIdentity(p.identityShown?p.identity:"cai");
 function card(owner,zone,name,suit,number){
  const c=new Card();c.buildProperty();c.name=name;c.suit=suit;c.number=number;c.cardid=get.id();
  const n=zone==="h"?owner.node.handcards1:zone==="e"?owner.node.equips:owner.node.judges;
  n.append(c);check(c instanceof Card&&get.owner(c)===owner&&get.position(c)===zone,"native physical fixture custody");
  return c;
 }
 const a1=card(A,"h","a_private_1","spade",7),a2=card(A,"h","a_private_2","heart",6);
 const b1=card(B,"h","b_private_known","club",2),b2=card(B,"h","b_private_hidden","diamond",8);
 const c1=card(C,"h","c_private_1","heart",4),c2=card(C,"h","c_private_2","spade",9);
 b1.addKnower("everyone");check(b1.isKnownBy(A),"actual native known-hand fixture");
 const special=card(C,"h","c_special_hidden","club",5);special.classList.add("glows");equal(get.position(special),"s","actual special zone");
 const ae=card(A,"e","public_equip_A","club",10),bj=card(B,"j","public_judge_material","heart",11);bj.viewAs="public_delay_B";
 const ce=card(C,"e","public_equip_C","diamond",12);
 check(ae.isKnownBy(null)&&bj.isKnownBy(null)&&ce.isKnownBy(null),"actual native public equipment/judge knowledge");
 equal(seats.map(p=>p.countCards("h")),[2,2,2],"actual ordinary hand count");
 const revision={value:0},keyHex="22".repeat(32);
 const publicWitness=new Set([A]); // only explicit trusted fixture public disclosure, not inferred from a name
 const base={match:"projection-fixture",keyHex,seats,game,get,readStatus:()=>_status,readRevision:()=>revision.value,
  eventKey:e=>{const i=game.getAllGlobalHistory("everything").indexOf(e);return i>=0?String(i+1):null;},
  isEvent:e=>e instanceof GameEvent,isPlayer:p=>p instanceof Player,isCard:c=>c instanceof Card,
  publicGeneral:(p,name)=>publicWitness.has(p)&&p.name===name};
 const projection=createNativeProjection(base);
 // Trusted test-only local fingerprint: no whole game and no private data delivered.
 function fingerprint(){
  return JSON.stringify({revision:revision.value,phase:_status.currentPhase?.playerid??null,current:_status.event?.name??null,
   seats:seats.map(p=>({id:p.playerid,hp:p.hp,maxHp:p.maxHp,role:p.identity,shown:p.identityShown,name:p.name,name1:p.name1,unseen:p.isUnseen(0),
    zones:["h","s","e","j"].map(z=>p.getCards(z).map(c=>[c.cardid,c.name,get.position(c),get.owner(c)?.playerid??null]))})),
   history:game.getAllGlobalHistory("everything").map(e=>[e.name,e.player?.playerid??null,e.finished])});
 }
 const negative=[],reject=async(label,fn)=>{let bad=false;try{await fn()}catch(e){bad=true;negative.push({label,error:String(e)})}check(bad,"unexpected accepted "+label);};
 const root=game.createEvent("phaseUse",false);root.player=C;
 let finalReceipt;
 root.setContent(async ()=>{
  const fingerprintBefore=fingerprint(),views=await Promise.all([null,0,1,2].map(v=>projection.view(v)));
  equal(fingerprint(),fingerprintBefore,"read-only initial views changed native state");
  const pub=views[0],publicPart=v=>{const {private:q,...p}=v;return p;};
  for(const v of views.slice(1))equal(publicPart(v),pub,"different viewer public state");
  equal(pub.phase,{name:"phaseUse",actor:2},"actual current phase ancestry");
  equal(pub.players.map(p=>p.identity),["zhu",null,null],"hidden identity leak");
  equal(pub.players.map(p=>p.character),["fixture_general_A",null,null],"unproved/hidden general leak");
  equal(pub.players.map(p=>[p.hp,p.maxHp]),[[4,4],[null,null],[3,4]],"hidden HP exposure");
  equal(pub.players.map(p=>p.handCount),[2,2,2],"ordinary count");
  equal(pub.players[1].judgement.map(c=>[c.name,c.as]),[["public_judge_material","public_delay_B"]],"actual judgement face");
  equal(pub.players[0].equipment.map(c=>c.name),["public_equip_A"],"public equipment face");
  equal(views.slice(1).map(v=>v.private.hand.map(c=>c.name)),[["a_private_1","a_private_2"],["b_private_known","b_private_hidden"],["c_private_1","c_private_2"]],"owner-only real hand");
  check(!JSON.stringify(views[1]).includes("b_private_known")&&!JSON.stringify(views[1]).includes("b_private_hidden"),"known opponent hand leaked");
  check(!JSON.stringify(pub).includes("private")&&!JSON.stringify(pub).includes("c_special_hidden"),"private/special public leak");
  for(const v of views)for(const c of [a1,a2,b1,b2,c1,c2,special,ae,bj,ce])check(!JSON.stringify(v).includes(c.cardid),"raw native card identity exposed");
  equal(await projection.view(0),views[1],"same checkpoint changed");
  equal(await createNativeProjection(base).view(0),views[1],"re-created projection checkpoint changed");
  const other=await createNativeProjection({...base,match:"another-match"}).view(0);
  check(other.private.hand[0].token!==views[1].private.hand[0].token&&other.players[0].equipment[0].token!==pub.players[0].equipment[0].token,"cross-match link");
  const forgedGeneral=await createNativeProjection({...base,publicGeneral:()=>true}).view();
  equal(forgedGeneral.players[1].character,null,"unseen native general leaked despite witness");
  await reject("wrong-viewer",()=>projection.view(3));
  await reject("changed-revision",()=>{let n=0;return createNativeProjection({...base,readRevision:()=>n++}).view(0)});
  _status.mode="purple";await reject("unsupported-mode",()=>projection.view());_status.mode="normal";
  B.name2="unsupported_dual";await reject("dual-general",()=>projection.view());delete B.name2;
  game.players.pop();await reject("seat-registry-changed",()=>projection.view());game.players.push(C);
  const duplicate=card(A,"h","duplicate_card","club",1);duplicate.cardid=a1.cardid;
  await reject("duplicate-private-physical-id",()=>projection.view(0));duplicate.remove();
  ae.suit="unsure";await reject("unknown-public-face",()=>projection.view());ae.suit="club";
  ae.timeout=1;ae.destiny=A.node.handcards1;await reject("pending-public-custody",()=>projection.view());delete ae.timeout;delete ae.destiny;
  _status.currentPhase=A;equal((await projection.view()).phase,null,"mismatched native phase guessed");_status.currentPhase=C;
  equal(fingerprint(),fingerprintBefore,"negative input cleanup did not restore actual source");
  // Source mode's actual reveal function, not a projected role guess.
  revision.value++;identity.game.showIdentity();
  const revealed=await projection.view();
  equal(revealed.players.map(p=>p.identity),["zhu","fan","nei"],"actual source identity reveal");
  check(seats.every(p=>p.identityShown===true&&!p.node.identity.classList.contains("guessing")),"native reveal marker missing");
  equal(revealed.players.map(p=>p.character),pub.players.map(p=>p.character),"role reveal guessed general");
  // Capture at native event change; capture() reads synchronously before token signing.
  async function captureChoice(event){
   let captured=null,captureError=null;
   const listener=([now])=>{
    if(now!==event||captured)return;
    try{
     const snapshot=fingerprint();
     captured=Promise.all([null,0,1,2].map(v=>projection.view(v)));
     equal(fingerprint(),snapshot,"active native capture mutated source");
    }catch(e){captureError=e;}
   };
   lib.announce.subscribe("Noname.Game.Event.Changed",listener);
   revision.value++;
   let result;
   try{result=await event.forResult();}finally{lib.announce.unsubscribe("Noname.Game.Event.Changed",listener);}
   if(captureError)throw captureError;
   check(captured,"native choice start unobserved");
   const active=await captured;revision.value++;
   return {result,active};
  }
  const beforeCancel=await projection.view(2);
  const control=C.chooseControl(["accept","cancel2"]);control.choice=1;
  const cancelled=await captureChoice(control);
  equal([cancelled.result.index,cancelled.result.control],[1,"cancel2"],"actual native control cancellation input");
  equal(cancelled.active[1].private.selection,null,"foreign A selection");
  equal(cancelled.active[2].private.selection,null,"foreign B selection");
  equal(cancelled.active[3].private.selection.options,["accept","cancel2"],"actual control owner menu");
  check(!JSON.stringify(cancelled.active[0]).includes("cancel2"),"public choice leaked");
  const afterCancel=await projection.view(2);
  equal(afterCancel.private.selection,null,"stale cancelled private selection");
  equal(publicPart(afterCancel),publicPart(beforeCancel),"cancel changed public state");
  equal(afterCancel.private.hand,beforeCancel.private.hand,"cancel moved physical hand");
  equal(await createNativeProjection(base).view(2),afterCancel,"checkpoint re-projection after actual cancel");
  // A real native chooseCard direct-result fixture is not a dynamic legal-menu witness.
  const direct=C.chooseCard(1,"h");direct.directresult=[c1];
  const cardChoice=await captureChoice(direct);
  check(cardChoice.result.bool===true&&cardChoice.result.cards.length===1&&cardChoice.result.cards[0]===c1,"actual native physical result identity");
  equal(cardChoice.active[3].private.selection,{kind:"hold"},"unproved physical menu was guessed");
  equal(cardChoice.active[1].private.selection,null,"foreign physical choice leak");
  equal((await projection.view(2)).private.hand,afterCancel.private.hand,"direct choice incorrectly paid card");
  const final=await projection.view(2);equal(await createNativeProjection(base).view(2),final,"same restored projection");
  finalReceipt={initialPublic:pub,initialPrivate:views.slice(1).map(v=>v.private),revealedPublic:revealed,activeControl:cancelled.active[3].private.selection,afterCancel:afterCancel.private.selection,unknownPhysicalMenu:cardChoice.active[3].private.selection,negative,
   actualNativePublicCards:3,actualNativePrivateHands:[2,2,2],actualNativeIdentityReveal:3,knownOpponentHandExcluded:true,privateProjectionRestored:true,sameMatchStable:true,distinctMatchTokens:true,actualNativeControlCancel:true,actualNativeDirectCardResultWithoutPayment:true,actualReadOnly:true,syntheticCardsAndSeatConfiguration:true,fullApplicationBootstrap:false};
 });
 await root.start();check(root.finished&&_status.eventManager.eventStack.length===0&&finalReceipt,"native phase fixture did not complete");
 emit("NATIVE_UI_PROJECTION_OK",finalReceipt);
}catch(e){emit("NATIVE_UI_PROJECTION_FAIL",{error:String(e),stack:String(e.stack)});}
