// SPDX-License-Identifier: GPL-3.0-only
// Real source event and DOM confirm; synthetic outer seats and click inputs only.
const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(m+": "+JSON.stringify(a)+" != "+JSON.stringify(b))};
const check=(x,m)=>{if(!x)throw Error(m)};
const emit=(k,x)=>{const p=document.createElement("pre");p.id="result";p.textContent=k+" "+JSON.stringify(x);document.body.replaceChildren(p)};
window.addEventListener("error",e=>emit("NONAME_BOOL_SOURCE_FAIL",{error:e.message,stack:String(e.error?.stack??"")}));
window.addEventListener("unhandledrejection",e=>emit("NONAME_BOOL_SOURCE_FAIL",{error:String(e.reason),stack:String(e.reason?.stack??"")}));
try{
 const core=await import("./noname.js");
 const {Player}=await import("./noname/library/element/player.js");
 const {GameEvent}=await import("./noname/library/element/gameEvent.ts");
 const {Content}=await import("./noname/library/element/content.ts");
 const {Control}=await import("./noname/library/element/control.js");
 await import("./noname/init/polyfill.ts");
 const {lib}=core;lib.config={...lib.config,mode:"identity",ignore_error:false,debug:false,dev:false,touchscreen:false,autoskilllist:[],seperate_control:false,button_press:false,auto_confirm:false};
 core.setStatus();core.setGame();
 const {game,ui,_status}=core;lib.hookmap={};lib.hook={globalskill:{}};_status.gameDrawed=true;
 const node=name=>{const d=document.createElement("div");d.className=name;return d};
 const players=["A","B","C"].map((id,i)=>{const p=new Player();p.buildProperty();p.playerid=id;p.dataset.position=String(i);p.side=true;p.node={identity:node("identity"),handcards1:node("handcards"),handcards2:node("handcards"),equips:node("equips"),judges:node("judges"),expansions:node("expansions")};return p});
 game.players=players;game.dead=[];players.forEach((p,i)=>p.nextSeat=players[(i+1)%players.length]);game.me=players[1];
 ui.arena=node("arena");ui.control=node("control");ui.canvas=document.createElement("canvas");document.body.append(ui.arena,ui.control,ui.canvas);
 ui.controls=[];ui.dialogs=[];ui.selected={buttons:[],cards:[],targets:[]};ui.touchlines=[];_status.noupdatec=true;ui.update=()=>{};_status.lastdragchange=[];_status.dragline=[];
 players.forEach(p=>ui.arena.append(p));
 check(lib.element.GameEvent===GameEvent&&lib.element.Player===Player&&lib.element.content===Content,"original source identities");
 const root=game.createEvent("boolRoot",false);root.player=players[0];const out=[];
 root.setContent(async()=>{
  for(const bool of [true,false]){
   _status.clicked=false;
   const e=players[1].chooseBool("明确选择");
   check(e instanceof GameEvent&&e.name==="chooseBool"&&e.player===players[1]&&e.parent===root,"original event owner/parent");
   const pending=e.forResult();
   for(let i=0;i<100&&(!_status.paused||_status.event!==e);i++)await new Promise(r=>setTimeout(r,5));
   check(e.choosing===true&&_status.paused&&_status.event===e,"actual source pause");
   check(ui.confirm instanceof Control,"actual source confirmation control");
   const b=Array.from(ui.confirm.children).find(n=>n.link===(bool?"ok":"cancel"));
   check(b?.isConnected,"actual native choice button");
   b.click();
   const result=await pending;
   eq(result.bool,bool,"actual source result");
   check(e.finished&&e.choosing===false,"actual source finished");
   out.push({bool:result.bool,owner:1,parent:e.getParent().name,actualNativeConfirmation:true});
  }
 });
 await root.start();
 check(root.finished&&_status.eventManager.eventStack.length===0,"parent continuation and native stack");
 emit("NONAME_BOOL_SOURCE_OK",{out,actualSource:true,nativeDOM:true,fullApplicationBootstrap:false,syntheticOuterSeatsAndClickInput:true});
}catch(e){emit("NONAME_BOOL_SOURCE_FAIL",{error:String(e),stack:String(e.stack)})}
