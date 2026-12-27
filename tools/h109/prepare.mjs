// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h109.ts";
const recovery=process.argv.includes("--jieyu");
const work=recovery?".nsh/h109-jieyu/":".nsh/h109/";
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
const guan="msgs-3799-classic";
const lean=versions.map(v=>'  ⟨"'+v.versionKey+'","蜀","'+v.gender+'",'+v.hp+',[]⟩').join(",\n");
patch("formal/OpenSha/Roster.lean",[
  ["def lookup (name : String) := roster.find?",`def h109 : List Hero := [
${lean}]
def identityNames := names ++ h109.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h109).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("formal/OpenSha/Kernel.lean",[
  ["⟨cap,cap,0⟩",`⟨cap,if q.general == "${guan}" then cap + 1 else cap,0⟩`]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h109key(p.general)'],
  ['row.map(h=>h.name)','row.map(h109key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h109=${JSON.stringify(versions)};
for(const h of h109)heroes.set(h.versionKey,h.hp);
function h109key(g){
  const h=h109.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"H109 profile");
  return h.versionKey;
}`],
  ['current = {cap,hp:cap,life:0}',`current = {cap:q.general==="${guan}"?cap+1:cap,hp:cap,life:0}`]]);
patch("engine/identity.ts",[['    draw(g, p, g.scenario.initialHand);',`    if(p.general?.versionKey==="${guan}")p.maxHp+=1;
    draw(g, p, g.scenario.initialHand);`]]);
cpSync("tools/h109/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import {onPhase,onStep,onPlay,beforeEffect} from "./host.mjs";\nfunction enter(g:'],
  ['emit(g, { type: "phase", actor, phase });','emit(g, { type: "phase", actor, phase });onPhase(g);'],
  ['    const e = g.stack.pop();','    beforeEffect(g);\n    const e = g.stack.pop();'],
  ['case "play": resume(g); break;', 'case "play": resume(g);onPlay(g); break;'],
  ['      default: resolveEffect(g, e);\n    }','      default: resolveEffect(g, e);\n    }\n    onStep(g);'],
  ['const g = fork(previous);','const g = fork(previous);\n  for(const k of ["h109a","h109b","h109c"])if(g[k])g[k]=structuredClone(g[k]);']]);
// 巨贾 adds the current cap, in both the actual discard phase and its two auditors.
const mi="msgs-2762-classic";
patch("formal/OpenSha/State.lean",[
  ["let base := s.activeHP.toNat",`let extra := (s.people[s.actor]?.map (fun p => if p.general == "${mi}" then p.cap else 0)).getD 0
  let base := s.activeHP.toNat + extra`]]);
patch("engine/kernel.ts",[
  ["const hp=Math.max(0,s.people[s.actor]?.hp??0);",`const player=s.people[s.actor];
  const hp=Math.max(0,player?.hp??0)+(player?.general==="${mi}"?player.cap:0);`]]);
patch("engine/rules.ts",[
  ["extendedLimit(g,p) : handLimit(p);",`extendedLimit(g,p) : handLimit(p)+(p.general?.versionKey==="${mi}"?p.maxHp:0);`]]);
patch("engine/game.ts",[
  ["import {onPhase,onStep,onPlay,beforeEffect}", "import {onPhase,onStep,onPlay,beforeEffect,openHost,pickHost}"],
  ["case \"start\": begin(g,", "case \"start\": if(!g.turn.number)openHost(g);begin(g,"],
  ["    onStep(g);","    onStep(g,e);"],
  ['else if (q.kind === "pick") g.stack.push','else if (q.kind === "pick" && !pickHost(g,q,action.index)) g.stack.push'],
  ['emit(g, { type: "discard", actor, card: action.card });','emit(g, { type: "discard", actor, card: action.card });onStep(g,action);']]);
patch("engine/use.ts",[
  ['  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });',
   '  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });\n  if(g.h109a)jintaoUse(g,actor,card);\n  if(g.h109c)fumanUse(g);']]);
writeFileSync(work+"engine/use.ts",'import {jintaoUse} from "./abilities/h109a.ts";\nimport {fumanUse} from "./abilities/h109c.ts";\n'+readFileSync(work+"engine/use.ts","utf8"));
patch("engine/rules.ts",[
  ["export function legalActions(g: Game): Action[] {",`import {allowsA} from "./abilities/h109a.ts";
export function legalActions(g: Game): Action[] {`],
  ["    playChoices(g,p,materials(g,p,q),list,true);",`    playChoices(g,p,materials(g,p,q),list,true);
    if(g.h109a)for(let i=list.length-1;i>=0;i--)
      if(list[i].type==="play" && !allowsA(g,list[i]))list.splice(i,1);`]]);
patch("engine/use.ts",[
  ["import {jintaoUse}", "import {jintaoUse,noReplyA,markedUse}"],
  ["  const u = { ...input };",`  const u = { ...input };
  if(g.h109a && e.kind==="attack" && e.aim==="other" && noReplyA(g,actor,u.target))u.unanswerable=true;`],
  ["if(g.h109a)jintaoUse(g,actor,card);","if(g.h109a){markedUse(g,u);jintaoUse(g,actor,card)}"]]);
// In this isolated table, rule queries and the kernel use the same stable
// identifier. Perspective still displays the source's Chinese hero name.
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":p.general?.versionKey ?? p.general?.name ?? ""']]);
// A revealed 雪恨 material must never escape through the ordinary menu.
patch("engine/rules.ts",[
  ["  return list;\n}\n\nfunction sameIds",`  if(g.h109b?.binding.owner===q.actor && g.h109b.marked.length)
    return list.filter(a=>!["play","respond","recast"].includes(a.type) ||
      !(a.materials??[a.card]).some(id=>g.h109b.marked.includes(id)));
  return list;
}

function sameIds`]]);
if(recovery){
  cpSync("tools/h109/Jieyu.lean",work+"formal/OpenSha/Jieyu.lean");
  patch("formal/OpenSha/State.lean",[["  journal : List Ruleset.Observation","$&\n  jieyu : List Nat"]]);
  patch("formal/OpenSha/Match.lean",[["false,[],[],[],[]⟩","false,[],[],[],[],[]⟩"]]);
  patch("formal/OpenSha/Routing.lean",[
    ["decide (path.code.eval [kind m.src, kind m.dst] = 1)",
     "($& || decide (m.src = 1 ∧ kind m.dst = 3))"],
    ["    Path (kind m.src) (kind m.dst)","    (Path (kind m.src) (kind m.dst) ∨ (m.src = 1 ∧ kind m.dst = 3))"],
    ["[valid,Legal, Bool.and_eq_true","[valid,Legal, Bool.or_eq_true, Bool.and_eq_true"]]);
  patch("formal/OpenSha/Inventory.lean",[
    ["import OpenSha.Intent","import OpenSha.Jieyu"],
    ["  c.costs.all (payment c t.transfers) &&","  Jieyu.authorized s t &&\n$&"],
    ["  bills : ∀","  recovered : Jieyu.authorized s t = true\n$&"],
    ["⟨⟨a,b⟩,d⟩; exact ⟨a,b,d⟩","⟨⟨⟨h,a⟩,b⟩,d⟩; exact ⟨h,a,b,d⟩"],
    ["⟨a,b,d⟩; exact ⟨⟨a,b⟩,d⟩","⟨h,a,b,d⟩; exact ⟨⟨⟨h,a⟩,b⟩,d⟩"]]);
  patch("formal/OpenSha/Kernel.lean",[
    ["Piles.check","Jieyu.check"],["Piles.Valid","Jieyu.Valid"]]);
}
if(recovery){
  cpSync("tools/h109/recovery.mjs",work+"engine/recovery.mjs");
  patch("engine/game.ts",[
    ["const g = fork(previous);","$&\n  g.jieyu=[];"],
    ["    beforeEffect(g);","    if(beforeEffect(g))continue;"]]);
  patch("engine/host.mjs",[
    ['  if(g.h109a && g.turn.phase==="end")a.jieyu(g,g.h109a.owner,g.sequence,false);',`  const state=g.h109a;
  if(state?.versionKey==="msgs-13582-classic" && g.turn.phase==="end" && state.owner===g.turn.seat){
    const receipt=[state.owner,g.transfers.length,state.threats,g.ticks.length];
    if(a.jieyu(g,state.owner,g.sequence,true)){
      assert.ok(!g.jieyu.length);
      g.jieyu=receipt;
    }
  }`],
    ['export function beforeEffect(g){','$&\n  if(g.h109a && a.jieyuCount(g))return true;']]);
  patch("engine/kernel.ts",[
    ["revision:g.revision, turn:g.turn.number,","$& jieyu:g.jieyu??[],"],
    ["function checkTransfers(","import {recovery} from './recovery.mjs';\n$&"],
    ["  const board = locations(before);\n  for (const m of next.transfers) {",`  const board = locations(before);
  const group=recovery(before,next,catalog,requireRule);
  for (const [j,m] of next.transfers.entries()) {
    const retrieving=group(j,waste,sweeping);`],
    ['rule("path",category(m.src),category(m.dst))','(retrieving || $&)'],
    ["    if (m.src === trash) {",`    if(retrieving){
      const i=waste.indexOf(m.id);
      requireRule(i>=0 && !sweeping,"recovery card");
      waste.splice(i,1);
    }else if (m.src === trash) {`],
    ['  requireRule(!sweeping && sameList(stock,next.draw)',"  group(next.transfers.length,waste,sweeping);\n$&"]]);
}
