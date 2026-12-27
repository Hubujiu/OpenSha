// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h110.ts";
const work=".nsh/h110/";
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
  ["def lookup (name : String) := roster.find?",`def h110 : List Hero := [
${lean}]
def identityNames := names ++ h110.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h110).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h110key(p.general)'],
  ['row.map(h=>h.name)','row.map(h110key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h110=${JSON.stringify(versions)};
for(const h of h110)heroes.set(h.versionKey,h.hp);
function h110key(g){
  const h=h110.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"H110 profile");
  return h.versionKey;
}`],
]);
cpSync("tools/h110/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import {onPhase,onStep,onPlay,beforeEffect} from "./host.mjs";\nfunction enter(g:'],
  ['emit(g, { type: "phase", actor, phase });','emit(g, { type: "phase", actor, phase });onPhase(g);'],
  ['    const e = g.stack.pop();','    beforeEffect(g);\n    const e = g.stack.pop();'],
  ['case "play": resume(g); break;', 'case "play": resume(g);onPlay(g); break;'],
  ['      default: resolveEffect(g, e);\n    }','      default: resolveEffect(g, e);\n    }\n    onStep(g);'],
  ['const g = fork(previous);','const g = fork(previous);\n  for(const k of ["h110a","h110b","h110c"])if(g[k])g[k]=structuredClone(g[k]);']]);
// In this isolated table, rule queries and the kernel use the same stable
// identifier. Perspective still displays the source's Chinese hero name.
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":p.general?.versionKey ?? p.general?.name ?? ""']]);
patch("engine/game.ts",[
  ["import {onPhase,onStep,onPlay,beforeEffect}","import {onPhase,onStep,onPlay,beforeEffect,openHost,pickHost,startTurn}"],
  ['case "start": begin(g,','case "start": if(!g.turn.number)openHost(g);begin(g,'],
  ["    onStep(g);","    onStep(g,e);"],
  ["    beforeEffect(g);","    if(beforeEffect(g))continue;"],
  ['else if (q.kind === "pick") g.stack.push','else if (q.kind === "pick" && !pickHost(g,q,action.index)) g.stack.push'],
  ['  dispatch(g,{point:"回合开始时",actor:seat});','  startTurn(g,seat);\n  dispatch(g,{point:"回合开始时",actor:seat});']]);
patch("engine/rules.ts",[
  ["export function legalActions(", 'import {allowsB} from "./abilities/h110b.ts";\nexport function legalActions('],
  ["    playChoices(g,p,materials(g,p,q),list,true);",`    playChoices(g,p,materials(g,p,q),list,true);
    if(g.h110b)for(let i=list.length-1;i>=0;i--){
      const a=list[i];
      if(a.type==="play" && !allowsB(g,q.actor,a.card,a.as))list.splice(i,1);
    }`]]);
patch("engine/use.ts",[
  ["export function commit(", 'import {benxi} from "./abilities/h110c.ts";\nexport function commit('],
  ['  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });',
   '$&\n  if(g.h110c)benxi(g,actor);']]);
patch("engine/responses.ts",[
  ["export function resolveReply(", 'import {zhongyongReply} from "./abilities/h110c.ts";\nexport function resolveReply('],
  ["  for (const card of costs) settle(g, card);","  if(g.h110c)zhongyongReply(g,q,reply,g.h110c.owner);\n$&"]]);
// In the pilot the scoped pack already applies 马术 to distance().
patch("engine/abilities/h110b.ts",[
  ['distanceB(g,actor,h.target,distance(raw,actor,h.target))','distance(raw,actor,h.target)']]);
// Same distance calculation for AI, human menus and resolution. Reuse the
// unmodified action enumeration when constructing the one-HP conversion.
patch("engine/abilities/h110c.ts",[
  ["function reduction(","export function reduction("],
  ["distance(g,owner,to)-reduction(g,owner)","distance(g,owner,to)"],
  ["function announce(","export function announce("]]);
patch("engine/rules.ts",[
  ["function materials(g:",'import {reduction,forcedShizhi} from "./abilities/h110c.ts";\nfunction materials(g:'],
  ["    const strike=forced?",'    if(forcedShizhi(g,p.seat,card)){list.push({card,as:"杀"});continue}\n$&'],
  ["    if(!changed && !field)cache[index]=d;","    if(g.h110c)d=Math.max(1,d-reduction(g,from));\n$&"]]);
patch("engine/game.ts",[
  ["export function transition(", 'import {announce,forcedShizhi} from "./abilities/h110c.ts";\nexport function transition('],
  ["  const actor = action.actor;",`$&
  if(g.h110c?.versionKey==="msgs-3369-classic" && g.h110c.owner===actor &&
     (action.type==="play" || action.type==="respond") && action.as==="杀" &&
     !action.materials && forcedShizhi(g,actor,action.card))announce(g,"矢志");`]]);
patch("engine/use.ts",[
  ["import {benxi}",'import {targetsB} from "./abilities/h110b.ts";\nimport {benxi,benxiArmor}'],
  ["ignoreArmor: slash && weapon === \"青釭剑\"",'ignoreArmor: slash && weapon === "青釭剑" || !!g.h110c && benxiArmor(g,actor,t.seat)'],
  [" : selected;","$&\n  if(g.h110b?.binding.versionKey==='msgs-1493-classic')targetsB(g,g.h110b.binding,g.sequence,u,list,[],null);"]]);
patch("engine/effects.ts",[
  ["export function resolveEffect(", 'import {benxiValidate} from "./abilities/h110c.ts";\nexport function resolveEffect('],
  ['case "validate": validateTarget(g, e.use);','case "validate": if(!g.h110c || !benxiValidate(g,e.use))validateTarget(g, e.use);']]);

// Classic Shizhi only changes use/response material. Keep revealed faces
// (including Wurong), recasts and discards physical. h110key pins revision.
patch("engine/intent.ts",[
  ['const name=held(p,i) && s.book.some(r=>r.point==="@cardName")?',
   `const name=(c.kind===2 || c.kind===6) && p.general==="msgs-3369-classic" &&
    p.hp===1 && raw==="闪" ? "杀" : held(p,i) && s.book.some(r=>r.point==="@cardName")?`]]);
patch("formal/OpenSha/Intent.lean",[
  ["let face := aliasOf s p i",`let face := if (c.kind == 2 || c.kind == 6) && p.general == "msgs-3369-classic" &&
      p.hp == 1 && Deck.face i == "闪" then "杀" else aliasOf s p i`]]);

// Separate trace schema. Re-run prepare without --fuli for the baseline.
if(process.argv.includes("--fuli")){
  patch("engine/host.mjs",[
    ["a.fuli(g,g.h110a.owner,g.sequence,true);",
     "if(a.fuli(g,g.h110a.owner,g.sequence,true))g.edits[g.h110a.owner].push({kind:5,value:2753});"]]);
  patch("engine/kernel.ts",[
    ["edits:g.edits[i],","edits:g.edits[i], fuliSpent:g.h110a?.owner===i && g.h110a.revived===true,"],
    ["!p.edits.length &&","!p.edits.length && !p.fuliSpent &&"]]);
  patch("formal/OpenSha/Match.lean",[[',0,[],"",[],[]⟩',',0,[],"",[],[],false⟩']]);
  patch("formal/OpenSha/State.lean",[
    ["  edits : List Status.Change","  edits : List Status.Change\n  fuliSpent : Bool"],
    ["p.edits.isEmpty)","p.edits.isEmpty && p.fuliSpent == false)"],
    ["p.edits = [])","p.edits = [] ∧ p.fuliSpent = false)"]]);
  patch("formal/OpenSha/Kernel.lean",[
    ["def advances (s t : Frame)",`def fuliStatus (s t : Frame) (c : Command) (p q : Person) :=
  if p.fuliSpent == q.fuliSpent then statusMatches (inUse s c) (activeCards s t) p q
  else
    let live := s.people.filter (fun a => a.life != 2)
    let camps := live.filterMap (fun a => (Roster.lookup a.general).map Roster.Hero.faction)
    let goal := min camps.eraseDups.length p.cap
    p.general == "msgs-2741-classic" && !p.fuliSpent && q.fuliSpent &&
    q.edits == [⟨5,2753⟩] && q.status == {p.status with faceDown := !p.status.faceDown} &&
    camps.length == live.length && t.deaths.isEmpty && p.life == 0 && q.life == 0 &&
    q.hp == Int.ofNat goal &&
    match q.changes with
    | [hit, heal] =>
      let dying := Health.applyDelta p.vitals hit
      (hit.kind == 0 || hit.kind == 1) && dying.life == 1 &&
      heal.kind == 2 && dying.hp + Int.ofNat heal.amount == q.hp
    | _ => false

def advances (s t : Frame)`],
    ["statusMatches (inUse s c) (activeCards s t) pair.1 pair.2","fuliStatus s t c pair.1 pair.2"],
    ["statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2","fuliStatus s e.next e.action pair.1 pair.2"]]);
  patch("engine/status.ts",[
    ["import { catalog }", 'import {nextVitals} from "./health.ts";\nimport { catalog, roster }'],
    ["    let {linked,faceDown,shield}",`    if(p.fuliSpent!==q.fuliSpent){
      const [hit,heal]=q.changes;
      if(p.general!=="msgs-2741-classic" || p.fuliSpent || !q.fuliSpent || q.edits.length!==1 ||
         q.edits[0].kind!==5 || q.edits[0].value!==2753 || p.life!==0 || q.life!==0 ||
         t.deaths.length || q.changes.length!==2 || ![0,1].includes(hit.kind) || heal.kind!==2)return false;
      const camps=s.people.filter(a=>a.life!==2).map(a=>a.general==="msgs-2741-classic"?"蜀":
        roster.find(h=>h.name===a.general)?.faction);
      const dying=nextVitals(p,hit);
      return !camps.includes(undefined) && q.hp===Math.min(p.cap,new Set(camps).size) &&
        dying.life===1 && dying.hp+heal.amount===q.hp && p.status.faceDown!==q.status.faceDown &&
        p.status.linked===q.status.linked && p.status.shield===q.status.shield;
    }
    let {linked,faceDown,shield}`]]);
}

if(process.argv.includes("--fuhun")){
  assert.ok(!process.argv.includes("--fuli"));
  (await import("./fuhun.mjs")).install(patch);
}
