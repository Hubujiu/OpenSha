// A stock identity game reproduces the physical transfer problem. No
// stock player receives a pilot skill. The probe is discarded after use.
import {execFileSync} from "node:child_process";
import {writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {newMatch,submit,chooseBotAction,perspective} from "../engine/index.ts";
import {identity} from "../standard/identity.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {zhongyong} from "../engine/abilities/h2/zhongyong.ts";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const mode=identity(5);
const step=m=>submit(m,chooseBotAction(perspective(m.state,m.state.prompt.actor)));
let m=newMatch(mode,0);
const initial=project(m.state),before=[];
function entry(){
  m=step(m);
  return {action:command(m.moves.at(-1)),next:project(m.state)};
}
while(m.state.revision<6)before.push(entry());
const slash=entry(),prompt=m.state.prompt,dodge=entry();
assert.equal(prompt.kind,"evade");
assert.deepEqual([slash.action.costs,dodge.action.costs],[[21],[58]]);
const actor=prompt.source,turn=m.state.turn.number;
const scratch=structuredClone(m.state);
const receipt={seq:scratch.sequence,revision:scratch.revision,
  slash:{actor,card:prompt.card,target:prompt.actor},targets:[prompt.actor],
  responses:[{actor:prompt.actor,dodge:{actor:prompt.actor,card:dodge.action.costs[0],target:null}}]};
const window={actor,turn,versionKey:"msgs-2973-classic",openingRevision:0};
const ban={actor,turn,cards:[]};
assert.equal(zhongyong(scratch,window,ban,receipt,{kind:"take"}),"take");
const proposed=scratch.transfers.at(-1);
assert.deepEqual(ban.cards,[58]);
assert.throws(()=>certify(slash.next,project(scratch),dodge.action),/rejected move 58 from 1 to 3/);
assert.equal(zhongyong(scratch,window,ban,receipt,{kind:"take"}),undefined);
assert.ok(m.state.discardPile.includes(58));

let armor=newMatch(mode,3);
while(armor.state.revision<83)armor=step(armor);
const events=step(armor).state.events.filter(e=>e.seq>armor.state.sequence);
assert.deepEqual(events.map(e=>e.type),["judge"]);
assert.equal(events[0].name,"八卦阵");
assert.ok(["♥","♦"].includes(mode.cards[events[0].card].suit));
console.log("Standard identity rejected discard recovery. Armor produced no physical response.");
mkdirSync(".nsh/verify",{recursive:true});
const path=resolve(".nsh/verify/loyalty.json");
writeFileSync(path,JSON.stringify({initial,before,slash,dodge,proposed}));
execFileSync(process.platform==="win32"?"lake.exe":"lake",["env","lean","--run","LoyaltyPilot.lean",path],
  {cwd:"formal",stdio:"inherit"});
