// SPDX-License-Identifier: GPL-3.0-only
import {createNativeChoicePort} from "./native-choice-port.mjs";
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

 const {ui}=core;
 const {Control}=await import("./noname/library/element/control.js");
 const {Button}=await import("./noname/library/element/button.js");
 game.me=C;lib.config.seperate_control=false;lib.config.button_press=false;lib.config.auto_confirm=false;lib.config.buttoncharacter_style="simple";lib.config.skin={};lib.config.intro="";lib.characterPack={};lib.characterReplace={};
 // Synthetic DOM shell, genuine native Control.add, click.control, chooseControl, pause/resume, uncheck.
 ui.arena=node("arena");ui.control=node("control");ui.canvas=document.createElement("canvas");
 document.body.append(ui.arena,ui.control,ui.canvas);
 ui.controls=[];ui.dialogs=[];ui.selected={buttons:[],cards:[],targets:[]};ui.touchlines=[];
 _status.noupdatec=true;ui.update=()=>{}; // layout-only shell hook; chooser/check/click remain native
_status.lastdragchange=[];_status.dragline=[];
 for(const p of seats)ui.arena.append(p);
 const revision={value:0},args={match:"command-fixture",keyHex:"33".repeat(32),seats,game,ui,readStatus:()=>_status,readRevision:()=>revision.value,
 eventKey:e=>{const n=game.getAllGlobalHistory("everything").indexOf(e);return n<0?null:String(n+1)},isEvent:e=>e instanceof GameEvent,isControl:b=>b instanceof Control,isButton:b=>b instanceof Button,get};
 const port=createNativeChoicePort(args);
 const rejected=[],reject=async(label,fn)=>{try{await fn()}catch(e){rejected.push(label);return}throw Error("unexpected accepted "+label)};
 const outcomes=[],characters=[],dynamic=[];
 const root=game.createEvent("phaseUse",false);root.player=C;
 root.setContent(async()=>{
  for(const pick of [0,1]){
   const event=C.chooseControl(["accept","cancel2"]);revision.value++;
   const resultPromise=event.forResult();
   for(let i=0;i<100&&!event.choosing;i++)await new Promise(r=>setTimeout(r,5));
   check(event.choosing&&_status.event===event&&_status.paused,"native chooser not paused");
   check(event.controlbar instanceof Control,"actual controlbar missing");
   const menu=await port.offer(2);equal(menu.options,["accept","cancel2"],"actual native menu");
   equal(await port.offer(0),null,"foreign menu leak");
   const cmd={kind:"control",event:menu.event,index:pick};
   await reject("wrong-owner",()=>port.submit(0,cmd));
   await reject("invalid-index",()=>port.submit(2,{...cmd,index:8}));
   await reject("unknown-field",()=>port.submit(2,{...cmd,owner:2}));
   const other=createNativeChoicePort({...args,match:"other-match"});
   await reject("foreign-match",()=>other.submit(2,cmd));
   revision.value++;await reject("expired-revision",()=>port.submit(2,cmd));revision.value--;
   event.controlbar.classList.add("disabled");await reject("disabled",()=>port.submit(2,cmd));event.controlbar.classList.remove("disabled");
   equal(await port.offer(2),menu,"negative commands changed native menu");
   const custody=C.getCards("h").slice();
   equal(await port.submit(2,cmd),{status:"dispatched"},"typed dispatch");
   await reject("duplicate",()=>port.submit(2,cmd));
   const result=await resultPromise;
   equal([result.index,result.control],[pick,menu.options[pick]],"native result");
   check(custody.every((c,i)=>C.getCards("h")[i]===c),"control changed custody");
   equal(await port.offer(2),null,"closed menu leak");
   outcomes.push({index:result.index,control:result.control});
  }
  // Actual source character dialog/button. Synthetic character definitions; no artwork fetched.
  for(const spec of [{forced:false,index:0},{forced:false,index:null},{forced:true,index:1}]){
   _status.clicked=false;revision.value++;
   const names=seats.map(p=>p.name1);
   const dialog=ui.create.dialog([names,"character"],"hidden");
   check(dialog.buttons.every(b=>b instanceof Button),"actual native character buttons");
   const event=C.chooseButton(dialog,spec.forced,1);event.filterButton=b=>b.link!==names[1];event.closeDialog=true;
   const pending=event.forResult();
   for(let i=0;i<100&&(!_status.paused||_status.event!==event);i++)await new Promise(r=>setTimeout(r,5));
   check(_status.paused&&_status.event===event,"character chooser not paused");
   const menu=await port.offer(2);if(menu?.kind!=="character")throw Error("native character hold "+JSON.stringify({checked:event._checked,forceDirect:event.forceDirect,direct:event.direct,complexSelect:event.complexSelect,filterCard:!!event.filterCard,filterTarget:!!event.filterTarget,skill:event.skill,replaceButton:typeof event.custom?.replace?.button,replaceConfirm:typeof event.custom?.replace?.confirm,addButton:typeof event.custom?.add?.button,addConfirm:typeof event.custom?.add?.confirm,fakeforce:event.fakeforce,dragged:_status.dragged,clicked:_status.clicked,tempNoButton:_status.tempNoButton,justdragged:_status.justdragged,draggingtouchdialog:_status.draggingtouchdialog,dialogConnected:event.dialog?.isConnected,selected:[ui.selected.buttons.length,ui.selected.cards.length,ui.selected.targets.length],selectButton:event.selectButton,buttons:event.dialog?.buttons?.map(b=>({native:b instanceof Button,connected:b.isConnected,cls:b.className,args:b._args?.[1],link:b.link,replace:b._replaceButton}))}));
   equal(menu.options,[names[0],names[2]],"native filter excluded illegal button");
   equal(menu.cancel,!spec.forced,"native forced cancel availability");
   equal(await port.offer(1),null,"foreign character choice");
   const cmd={kind:"character",event:menu.event,index:spec.index};
   await reject("character-wrong-owner",()=>port.submit(1,cmd));
   await reject("character-illegal-index",()=>port.submit(2,{...cmd,index:2}));
   if(spec.forced)await reject("character-forced-cancel",()=>port.submit(2,{...cmd,index:null}));
   await port.submit(2,cmd);await reject("character-duplicate",()=>port.submit(2,cmd));
   const result=await pending;
   equal(result.bool,spec.index!==null,"actual native character confirm");
   if(spec.index!==null)equal(result.links,[menu.options[spec.index]],"actual native character result links");
   characters.push({forced:spec.forced,index:spec.index,bool:result.bool,links:result.links??[]});
  }
  // Exact original source expression inserted by the code-only CI harness.
  const {normalIdentityRange}=await import("./native-identity-range.mjs");
  lib.config.mode_config={identity:{double_character:false}};
  for(const double of [false,true]){
   _status.clicked=false;revision.value++;lib.config.mode_config.identity.double_character=double;
   const names=seats.map(p=>p.name1);
   const dialog=ui.create.dialog([names,"characterx"],"hidden");
   const event=C.chooseButton(dialog,true);event.selectButton=normalIdentityRange;event.closeDialog=true;
   const pending=event.forResult();
   for(let i=0;i<100&&(!_status.paused||_status.event!==event);i++)await new Promise(r=>setTimeout(r,5));
   check(_status.paused&&_status.event===event,"dynamic actual chooser not paused");
   const menu=await port.offer(2);equal(get.select(event.selectButton),double?[2,2]:[1,1],"actual native dynamic range");
   equal(await port.offer(0),null,"foreign dynamic range leak");
   if(double){
    equal(menu,{kind:"hold",range:[2,2]},"unverified pair held");
    await reject("dynamic-dual-command",()=>port.submit(2,{kind:"character",event:"invalid",index:0}));
    // Native direct DOM user actions merely close the fixture; not an adapter success.
    dialog.buttons[0].click();_status.clicked=false;dialog.buttons[1].click();
    check(ui.selected.buttons.length===2,"native pair not selected");
    const ok=Array.from(ui.confirm.children).find(b=>b.link==="ok");check(ok,"native pair confirm missing");ok.click();
   }else{
    check(menu?.kind==="character","dynamic single hold "+String(event.selectButton));
    equal(menu.range,[1,1],"dynamic single range");equal(menu.cancel,false,"forced dynamic cancel");
    await reject("dynamic-forced-cancel",()=>port.submit(2,{kind:"character",event:menu.event,index:null}));
    await port.submit(2,{kind:"character",event:menu.event,index:0});
   }
   const result=await pending;equal(result.links,double?[names[0],names[1]]:[names[0]],"native dynamic result");
   dynamic.push({range:double?[2,2]:[1,1],adapter:!double,links:result.links});
  }
 });
 await root.start();
 check(root.finished&&_status.eventManager.eventStack.length===0,"not completed");
 emit("NATIVE_CHOICE_PORT_OK",{outcomes,characters,dynamic,rejected,actualNativeDOMControl:true,actualPauseResume:true,syntheticShell:true,physicalMenus:"hold",fullApplicationBootstrap:false});
}catch(e){emit("NATIVE_CHOICE_PORT_FAIL",{error:String(e),stack:String(e.stack)})}
