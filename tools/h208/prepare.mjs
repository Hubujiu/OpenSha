// H1 #40's disposable host pattern. Only the generated copy is edited.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h208.ts";
const work=".nsh/h208/";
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
const lean=versions.map(v=>'  ⟨"'+v.versionKey+'","魏","'+v.gender+'",'+v.hp+','+JSON.stringify(v.skills)+'⟩').join(",\n");
patch("formal/OpenSha/Roster.lean",[
  ["def lookup (name : String) := roster.find?",`def h208 : List Hero := [
${lean}]
def identityNames := names ++ h208.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h208).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("formal/OpenSha/Intent.lean",[['has p "武圣" && red s i','(has p "武圣" || has p "msgs-1189-classic/sk-1237") && red s i']]);
// Exactly one other death issues one mandatory growth right. Refuse multiple
// deaths in one decision for a living owner until ordered tickets exist.
patch("formal/OpenSha/Kernel.lean",[
  ["import OpenSha.Verdict","import OpenSha.Endowment\nimport OpenSha.Verdict"],
  ["def advances (s t : Frame)",`def h208Ledger (s t : Frame) (p q : Person) : Bool :=
  let n := ((s.people.zip t.people).filter fun z =>
    z.1.general != p.general && z.1.life != 2 && z.2.life == 2).length
  if p.life == 0 && p.general == "msgs-3432-classic" && n > 0 then
    n == 1 && Endowment.run p.vitals q.changes true == some q.vitals
  else balanced (dealing s t) s.people.length p q

theorem h208NoRevival {s t : Frame} {p q : Person} (ok : h208Ledger s t p q) (dead : p.life = 2) :
    q.life = 2 := by
  unfold h208Ledger at ok
  simp [dead] at ok
  exact no_revival ok dead

def advances (s t : Frame)`],
  ["balanced (dealing s t) s.people.length pair.1 pair.2","h208Ledger s t pair.1 pair.2"],
  ["balanced (dealing s e.next) s.people.length pair.1 pair.2","h208Ledger s e.next pair.1 pair.2"]]);
patch("formal/OpenSha/Safety.lean",[["no_revival (step.ledger","h208NoRevival (step.ledger"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h208key(p.general)'],
  ['row.map(h=>h.name)','row.map(h208key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h208=${JSON.stringify(versions)};
for(const h of h208)heroes.set(h.versionKey,h.hp);
function h208key(g){
  const h=h208.find(v=>v.name===g?.name);
  if(!h){requireRule(!g?.versionKey,"foreign key");return g?.name??"";}
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="魏" &&
    g.hp===h.hp && g.gender===h.gender && JSON.stringify(g.skills)===JSON.stringify(h.skills) &&
    !g.portable,"H208 profile");
  return h.versionKey;
}`],
  ["import { nextVitals }","import { nextVitals,trialVitals }"],
  ["for (const d of q.changes) current = nextVitals(current,d);",`let rights=p.general==="msgs-3432-classic" && p.life===0?
      before.people.filter((r,j)=>j!==i && r.life!==2 && next.people[j].life===2).length:0;
    requireRule(rights<=1,"ordered growth tickets needed");
    for(const d of q.changes){
      if(d.kind===5){current=trialVitals(current,d,rights===1);rights--;}
      else current=nextVitals(current,d);
    }
    requireRule(rights===0,"unspent growth right");`]]);
patch("engine/intent.ts",[['has(p,"武圣") && red','(has(p,"武圣") || p.general==="msgs-1189-classic") && red']]);
patch("engine/rules.ts",[['has(p, "武圣") && !isBlack(card)','(has(p, "武圣") || has(p,"msgs-1189-classic/sk-1237")) && !isBlack(card)']]);
cpSync("tools/h208/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import {onPhase,onStep,onPlay,beforeEffect,onDraw} from "./host.mjs";\nfunction enter(g:'],
  ['emit(g, { type: "phase", actor, phase });','emit(g, { type: "phase", actor, phase });onPhase(g);'],
  ['    const e = g.stack.pop();','    if(beforeEffect(g))continue;\n    const e = g.stack.pop();'],
  ['case "play": resume(g); break;', 'case "play": resume(g);onPlay(g); break;'],
  ['if(g.scenario.training && specialDraw(g,p))break;', 'if(onDraw(g) || g.scenario.training && specialDraw(g,p))break;'],
  ['      default: resolveEffect(g, e);\n    }','      default: resolveEffect(g, e);\n    }\n    onStep(g,e);'],
  ['const g = fork(previous);','const g = fork(previous);\n  if(g.h208)g.h208=structuredClone(g.h208);']]);
patch("engine/identity.ts",[
  ['export function fall(', 'import {death08} from "./host.mjs";\nexport function fall('],
  ['emit(g, { type: "death", actor: p.seat });','emit(g, { type: "death", actor: p.seat });death08(g,p.seat);']]);
// In these four-seat fixtures the SP print starts at four and only Danqi
// can lower its cap. Never apply this witness to a general mode or roster.
patch("engine/rules.ts",[['if(!changed && !field)cache[index]=d;',
  'if(g.h208?.id===1189 && g.h208.owner===from && g.h208.s.awakened)d=Math.max(1,d-1);\n    if(!changed && !field)cache[index]=d;']]);
patch("engine/intent.ts",[['const base = rule("distance", gap, seats.length-gap, +q.slots.includes("defensive"), +mount);',
  'const base = Math.max(1,rule("distance", gap, seats.length-gap, +q.slots.includes("defensive"), +mount)-Number(p.general==="msgs-1189-classic" && p.cap===3));']]);
patch("formal/OpenSha/Intent.lean",[['  let e := Ruleset.Signal.mk "@distance"',
  '  let base := if p.general == "msgs-1189-classic" && p.cap == 3 then max 1 (base-1) else base\n  let e := Ruleset.Signal.mk "@distance"']]);
patch("engine/use.ts",[['const u = { ...input };','const u = { ...input };applySp(g,u);']]);
writeFileSync(work+"engine/use.ts",'import {applySp} from "./host.mjs";\n'+readFileSync(work+"engine/use.ts","utf8"));
