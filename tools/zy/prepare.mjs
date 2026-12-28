// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {hero} from "../../engine/abilities/zy.ts";
const versions=[hero];
const work=".nsh/zy/";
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
  ["def lookup (name : String) := roster.find?",`def zy : List Hero := [
${lean}]
def identityNames := names ++ zy.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ zy).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','zykey(p.general)'],
  ['row.map(h=>h.name)','row.map(zykey)'],
  ['heroes.set("",0);',`heroes.set("",0);
const zy=${JSON.stringify(versions)};
for(const h of zy)heroes.set(h.versionKey,h.hp);
function zykey(g){
  const h=zy.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"ZY profile");
  return h.versionKey;
}`],
]);
patch("engine/game.ts",[
  ["function begin(", 'import * as zy from "./abilities/zy.ts";\n$&'],
  ['    case "prepare":','$&\n      zy.prepare(g,actor);'],
  ['else if (q.kind === "pick") g.stack.push',`else if(q.kind==="pick" && g.zy){
        if(!zy.answer(g,q,action.index))throw Error("Invalid Zongyu choice");
      }else if (q.kind === "pick") g.stack.push`]]);
patch("engine/use.ts",[
  ["export function beginTarget(", 'import {guard} from "./abilities/zy.ts";\n$&'],
  ['if(slash && g.scenario.training && offerStance', 'if(slash && !use.zyPaid && guard(g,use))return;\n  $&']]);
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":p.general?.versionKey ?? p.general?.name ?? ""']]);
