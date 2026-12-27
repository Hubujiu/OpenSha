// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h108.ts";
const work=".nsh/h108/";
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
const hu="msgs-2213-classic";
const lean=versions.map(v=>'  ⟨"'+v.versionKey+'","蜀","'+v.gender+'",'+v.hp+',[]⟩').join(",\n");
patch("formal/OpenSha/Roster.lean",[
  ["def lookup (name : String) := roster.find?",`def h108 : List Hero := [
${lean}]
def identityNames := names ++ h108.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h108).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("formal/OpenSha/Kernel.lean",[
  ["⟨cap,cap,0⟩",`⟨cap,if q.general == "${hu}" then cap + 4 else cap,0⟩`],
  ["q.base == 3 || q.base == 4",`q.base == 3 || q.base == 4 || (q.general == "${hu}" && q.base == 2)`]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h108key(p.general)'],
  ['row.map(h=>h.name)','row.map(h108key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h108=${JSON.stringify(versions)};
for(const h of h108)heroes.set(h.versionKey,h.hp);
function h108key(g){
  const h=h108.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"H108 profile");
  return h.versionKey;
}`],
  ['q.base === 3 || q.base === 4',`q.base === 3 || q.base === 4 || (q.general==="${hu}" && q.base===2)`],
  ['current = {cap,hp:cap,life:0}',`current = {cap:q.general==="${hu}"?cap+4:cap,hp:cap,life:0}`]]);
patch("engine/identity.ts",[['    draw(g, p, g.scenario.initialHand);',`    if(p.general?.versionKey==="${hu}")p.maxHp+=4;
    draw(g, p, g.scenario.initialHand);`]]);
cpSync("tools/h108/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import {onPhase,onStep,onPlay,beforeEffect} from "./host.mjs";\nfunction enter(g:'],
  ['emit(g, { type: "phase", actor, phase });','emit(g, { type: "phase", actor, phase });onPhase(g);'],
  ['    const e = g.stack.pop();','    beforeEffect(g);\n    const e = g.stack.pop();'],
  ['case "play": resume(g); break;', 'case "play": resume(g);onPlay(g); break;'],
  ['      default: resolveEffect(g, e);\n    }','      default: resolveEffect(g, e);\n    }\n    onStep(g);'],
  ['const g = fork(previous);','const g = fork(previous);\n  for(const k of ["h108a","h108b","h108c"])if(g[k])g[k]=structuredClone(g[k]);']]);
patch("engine/use.ts",[['  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });',
  '  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });\n  if(g.h108c)prayerLoss(g,actor,card);']]);
writeFileSync(work+"engine/use.ts",'import {prayerLoss} from "./abilities/h108c.ts";\n'+readFileSync(work+"engine/use.ts","utf8"));
