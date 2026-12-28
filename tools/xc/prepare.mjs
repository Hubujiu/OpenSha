// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {hero} from "../../engine/abilities/xc.ts";
const versions=[hero];
const work=".nsh/xc/";
mkdirSync(work,{recursive:true});
for(const name of ["formal","engine","standard"])cpSync(name,work+name,{recursive:true,filter:p=>!p.endsWith("/.lake")});
function patch(file,edits){
  const path=work+file;
  let body=readFileSync(path,"utf8");
  for(const [source,target] of edits){
    assert.ok(body.includes(source),file+" missing "+source);
    body=body.replaceAll(source,target);
  }
  writeFileSync(path,body);
}
const lean=versions.map(v=>'  ⟨"'+v.versionKey+'","蜀","'+v.gender+'",'+v.hp+',[]⟩').join(",\n");
patch("formal/OpenSha/Roster.lean",[
  ["def lookup (name : String) := roster.find?",`def xc : List Hero := [
${lean}]
def identityNames := names ++ xc.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ xc).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','xckey(p.general)'],
  ['row.map(h=>h.name)','row.map(xckey)'],
  ['heroes.set("",0);',`heroes.set("",0);
const xc=${JSON.stringify(versions)};
for(const h of xc)heroes.set(h.versionKey,h.hp);
function xckey(g){
  const h=xc.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"XC profile");
  return h.versionKey;
}`],
]);
cpSync("tools/xc/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import * as xcHost from "./host.mjs";\nfunction enter(g:'],
  ['case "start": begin(g,','case "start": if(!g.turn.number)xcHost.open(g);begin(g,'],
  ['emit(g, { type: "phase", actor, phase });','$& if(phase==="prepare")xcHost.prepare(g,actor,g.sequence);'],
  ['else g.prompt = { kind: "play", actor: seat };','else {g.prompt = { kind: "play", actor: seat }; xcHost.offer(g,seat);}'],
  ['const g = fork(previous);','$& if(g.xc)g.xc=structuredClone(g.xc);'],
  ['else if (q.kind === "pick") g.stack.push','else if (q.kind === "pick" && !xcHost.choose(g,q,action.index)) g.stack.push']
]);
patch("engine/responses.ts",[
  ["export function resolveReply(", 'import {hold} from "./abilities/xc-guying.ts";\n$&'],
  ["for (const card of costs) settle(g, card);","for (const card of costs) if(costs.length!==1 || !hold(g,card))settle(g,card);"]]);
patch("engine/effects.ts",[
  ["export function resolveEffect(", 'import {hold} from "./abilities/xc-guying.ts";\n$&'],
  ["      settle(g, e.card);","      if(!hold(g,e.card))settle(g,e.card);"],
  ['case "discard":\n      discard(g,e.card,detach(g,g.players[e.actor],e.card));','case "discard": {\n      const src=detach(g,g.players[e.actor],e.card);'],
  ['emit(g, { type: "discard", actor: e.actor, card: e.card });','$&\n      if(!hold(g,e.card,src))discard(g,e.card,src); }'],
  ['else discard(g,id,src);\n      emit(g, { type: "take", actor: e.actor, target: e.target, card: e.obtain ? e.card : id, obtain: e.obtain });',
   'emit(g, { type: "take", actor: e.actor, target: e.target, card: e.obtain ? e.card : id, obtain: e.obtain });\n      if(!(e.obtain && g.players[e.actor].life!=="dead") && !hold(g,id,src))discard(g,id,src);']]);
patch("engine/movement.ts",[
  ["  g.transfers.push({id,src,dst,bottom});","  if(src===table && g.xc?.paid)delete g.xc.paid[id];\n$&"]]);
patch("engine/use.ts",[
  ["export function commit(", 'import {track} from "./abilities/xc-guying.ts";\n$&'],
  ['  emit(g, { type: "play", actor, card,','  if(actor===payer && !prepaid)track(g,actor,physical);\n$&']]);
patch("engine/responses.ts",[
  ["import {hold}", "import {hold,track}"],
  ['  emit(g, { type: "respond", actor, card: reply.card, as: reply.as });\n  dispatch(g,{point:"打出时"',
   '  if(!prepaid)track(g,actor,costs);\n$&']]);
