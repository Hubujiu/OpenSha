// SPDX-License-Identifier: GPL-3.0-only
// Audit source anchors at a fixed revision, NOT an execution of Noname.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {NONAME_SOURCE} from "./journal.mjs";
const root=resolve(process.argv[2]??"");
assert.equal(execFileSync("git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),NONAME_SOURCE);
const sources=[
 ["apps/core/noname/library/element/gameEvent.ts","c5282df24855b47bd60eaf3774230a2ffbabc640",[
  [114,"this.parent.waitNext()"],[153,"async forResult()"],[154,"await this"],[155,"return this.result"],
  [204,"childEvent.parent = event"],[218,"after: GameEvent[]"],[249,"if (this.#start)"],
  [254,"this.parent.childEvents.push(this)"],[281,"await this.waitNext()"],[308,"this.next.push(this.after.shift()!)"],
  [335,"await _status.pauseManager.waitPause()"],[348,"await next.start()"],[350,"result = next.result"],
  [519,"[_status.currentPhase, event.source, event.player"],[540,"sortBySeat(start)"],[562,"info.firstDo ? firstDo.todoList"],
  [595,"b.priority - a.priority"],[651,"doingList.push(doing)"],[654,"doingList.unshift(firstDo)"],[655,"doingList.push(lastDo)"]
 ]],
 ["apps/core/noname/library/element/GameEvent/GameEventManager.ts","e4794554f55676e28ba401bdac876f5f6b1d08dc",[
  [10,"eventStack"],[23,"instanceof GameEvent"],[34,"this.eventStack.push(event)"],[35,"this.eventStack.includes(event)"],[38,"not in eventStack"]
 ]],
 ["apps/core/noname/library/element/player.js","4351b4824b6c4b7128d1009d9c981271734c78fe",[
  [6579,"chooseCard(params)"],[6580,'createEvent("chooseCard")'],[6581,"next.player = this"],[6627,"next.selectCard = [1, 1]"],[6651,'setContent("chooseCard")'],[6653,"return next"]
 ]],
 ["apps/core/noname/library/element/content.ts","b8bbd780a0085f8d6a9ae54787bf9583e8633bc0",[
  [7805,"async (event"],[7809,"cards: event.directresult.slice(0)"],[7819,"cards: player.getCards(event.position)"],[7828,"game.pause()"],
  [7882,"event.send()"],[7884,'event.result = "ai"'],[7911,"event.resume()"],[7915,"event.result.cards"],
  [4044,"event.doingList.slice(0)"],[4052,"filterTrigger("],[4061,"n.priority == usableSkills[0].priority"],
  [4076,"chooseControl("],[4081,"await next.forResult()"],[4093,"await game.createTrigger("],[4094,'result === "cancelled"'],[4097,"todoList.splice"]
 ]],
 ["apps/core/noname/library/element/card.js","f101821002820ae957b9fd87f3297a8f2ee54713",[
  [321,"_status.connectMode"],[322,"this.cardid = get.id()"],[323,"lib.cardOL[this.cardid] = this"],[326,"this.cardid = get.id()"]
 ]]
];
for(const [path,blob,anchors] of sources){
 const b=readFileSync(resolve(root,path));
 assert.equal(createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),blob,path+" source blob drift");
 const lines=b.toString("utf8").split("\n");
 for(const [line,anchor] of anchors)assert.ok(lines[line-1]?.includes(anchor),path+":"+line+" anchor drift");
 console.log(JSON.stringify({path,blob,anchors:anchors.map(x=>x[0])}));
}
console.log("SOURCE_ANCHORS_ONLY "+JSON.stringify({source:NONAME_SOURCE,files:sources.length,anchors:sources.reduce((n,x)=>n+x[2].length,0),runtimeExecuted:false}));
