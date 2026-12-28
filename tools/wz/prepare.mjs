// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {hero} from "../../engine/abilities/wz.ts";
const versions=[hero];
const work=".nsh/wz/";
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
  ["def lookup (name : String) := roster.find?",`def wz : List Hero := [
${lean}]
def identityNames := names ++ wz.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ wz).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','wzkey(p.general)'],
  ['row.map(h=>h.name)','row.map(wzkey)'],
  ['heroes.set("",0);',`heroes.set("",0);
const wz=${JSON.stringify(versions)};
for(const h of wz)heroes.set(h.versionKey,h.hp);
function wzkey(g){
  const h=wz.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"WZ profile");
  return h.versionKey;
}`],
]);
// Carry a damage receipt across dying/rescue. Reactions copy the effect,
// but only the first afterDamage step consumes its receipt.
patch("engine/damage.ts",[
  ["export function damage(", 'import {remember} from "./abilities/wz.ts";\n$&'],
  ['emit(g, { type: "damage", actor: p.seat, source: e.source, amount, nature: e.nature });', '$&\n  const wzSeq=remember(g);'],
  ['g.stack.push({ kind: "afterDamage",','g.stack.push({ kind: "afterDamage",wzSeq,']]);
patch("engine/identity.ts",[
  ["export function fall(", 'import {death as wzDeath} from "./abilities/wz.ts";\n$&'],
  ['  clearZones(g, p);\n}', '  clearZones(g, p);\n  wzDeath(g,p.seat);\n}']]);
patch("engine/game.ts",[
  ["function begin(g:",'import * as wz from "./abilities/wz.ts";\n$&'],
  ['emit(g, { type: "turn", actor: seat });',`$&
  if(g.turn.number===1){
    const p=g.players.find(p=>p.general?.versionKey===wz.hero.versionKey);
    if(p && (!wz.bind(g,p.seat) || !wz.opening(g)))throw Error("Missing Xunyi assignment");
  }`],
  ["const g = fork(previous);","$& if(g.wz)g.wz=structuredClone(g.wz);"],
  ["default: resolveEffect(g, e);",'$& if(e.kind==="afterDamage" && !e.reaction)wz.resolve(g,e,e.wzSeq);'],
  ['else if (q.kind === "pick") g.stack.push',`else if(q.kind==="pick" && q.title.startsWith("殉义 · ")){
        if(!wz.choose(g,q,action.index))throw Error("Invalid Xunyi choice");
      }else if (q.kind === "pick") g.stack.push`]]);
patch("engine/view.ts",[["    events: g.events,","    yi:g.wz?.partner,\n$&"]]);
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":p.general?.versionKey ?? p.general?.name ?? ""']]);
// The initial selection suspends before any prepare event. Start the
// existing first phase clock once, then resume its body after the choice.
patch("engine/game.ts",[
  ['  dispatch(g,{point:"回合开始时",actor:seat});',`  if(g.wz?.pending?.stage==="mark"){
    tick(g,"phase",0);
    return;
  }
  startSignals(g,seat);
}
function startSignals(g,seat){
$&`],
  ['  tick(g,"phase",phases.indexOf(phase));\n  g.turn.phase = phase;',
   '  if(!(g.wz?.opened && g.turn.number===1 && phase==="prepare"))tick(g,"phase",phases.indexOf(phase));\n  g.turn.phase = phase;'],
  ['if(!wz.choose(g,q,action.index))throw Error("Invalid Xunyi choice");',
   '$&\n        if(previous.wz?.pending?.stage==="mark")startSignals(g,g.first);']]);
