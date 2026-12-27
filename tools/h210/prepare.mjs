// H1 #40's disposable host pattern. Only the generated copy is edited.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h210.ts";
const work=".nsh/h210/";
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
const lean=versions.map(v=>'  ⟨"'+v.versionKey+'","蜀","'+v.gender+'",'+v.hp+','+JSON.stringify(v.skills)+'⟩').join(",\n");
patch("formal/OpenSha/Roster.lean",[
  ["def lookup (name : String) := roster.find?",`def h210 : List Hero := [
${lean}]
def identityNames := names ++ h210.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h210).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h210key(p.general)'],
  ['row.map(h=>h.name)','row.map(h210key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h210=${JSON.stringify(versions)};
for(const h of h210)heroes.set(h.versionKey,h.hp);
function h210key(g){
  const h=h210.find(v=>v.name===g?.name);
  if(!h){requireRule(!g?.versionKey,"foreign key");return g?.name??"";}
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" &&
    g.hp===h.hp && g.gender===h.gender && JSON.stringify(g.skills)===JSON.stringify(h.skills) &&
    !g.portable,"H210 profile");
  return h.versionKey;
}`],
  ['  let sweeping = false;',`  let recovered=false;
  let sweeping = false;`],
  ['  for (const m of next.transfers) {\n    requireRule(natural(m.id)',`  for (const m of next.transfers) {
    const i=(m.dst-3)/4;
    if(m.src===trash && m.dst!==deck){
      const k=waste.indexOf(m.id);
      requireRule(natural(m.id) && natural(m.dst) && !recovered && !sweeping && !m.bottom && k>=0 && board[m.id]===trash &&
        Number.isInteger(i) && next.people[i]?.general==="msgs-2759-classic" &&
        next.ticks.some(x=>x.kind<=1 && x.value===i) &&
        ["杀","火杀","雷杀"].includes(catalog[m.id][0]),"Dangxian retrieval");
      recovered=true;waste.splice(k,1);board[m.id]=m.dst;continue;
    }
    requireRule(natural(m.id)`]]);
// A second ledger guards the special route by exact recipient, face,
// turn-start tick, discard membership and a one-shot credit per transition.
patch("formal/OpenSha/Routing.lean",[
  ["  decide (path.code.eval [kind m.src, kind m.dst] = 1)",
   "  decide (path.code.eval [kind m.src, kind m.dst] = 1 ∨ (m.src = 1 ∧ kind m.dst = 3))"],
  ["    Path (kind m.src) (kind m.dst)","    (Path (kind m.src) (kind m.dst) ∨ (m.src = 1 ∧ kind m.dst = 3))"],
]);
patch("formal/OpenSha/Kernel.lean",[
  ["def deckOrder (s t : Frame) :=",`def trialPiles (t : Frame) : Bool → Piles.Piles → List Routing.Move → Option Piles.Piles
  | _, p, [] => some p
  | spent, p, m :: ms =>
    if m.src == 1 && m.dst != 0 then
      let i := (m.dst - 3) / 4
      if !spent && !p.sweeping && !m.bottom && p.waste.contains m.id &&
        m.dst == 3+4*i && (t.people[i]?.map Person.general) == some "msgs-2759-classic" &&
        t.ticks.any (fun x => decide (x.kind ≤ 1) && x.value == i) &&
        ["杀","火杀","雷杀"].contains (Deck.face m.id) then
        trialPiles t true {p with waste := p.waste.erase m.id} ms
      else none
    else (Piles.step p m).bind fun q => trialPiles t spent q ms

def deckOrder (s t : Frame) :=`],
  ["Piles.check (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers",`if t.transfers.any (fun m => m.src == 1 && m.dst != 0) then
    !dealing s t && t.initialOrder.isEmpty &&
    trialPiles t false ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩
  else Piles.check (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers`],
  ["Piles.Valid (dealing s e.next) e.next.initialOrder s.draw s.discard\n    e.next.draw e.next.discard e.next.transfers","deckOrder s e.next = true"],
  ["Inventory.paid_iff,deckOrder,Piles.check_iff,","Inventory.paid_iff,"],
  ["def advances (s t : Frame)",`def revivedFromDying : Health.Vitals → List Health.Delta → Bool
  | _, [] => false
  | v, d :: ds =>
    let next := Health.applyDelta v d
    (v.life == 1 && d.kind == 2 && next.life == 0) || revivedFromDying next ds

def trialStatus (s t : Frame) (c : Command) (p q : Person) :=
  if p.general == "msgs-2759-classic" && q.edits == [⟨5,1⟩] then
    revivedFromDying p.vitals q.changes && q.life == 0 &&
    q.status == {p.status with faceDown := !p.status.faceDown}
  else statusMatches (inUse s c) (activeCards s t) p q

def advances (s t : Frame)`],
  ["statusMatches (inUse s c) (activeCards s t) pair.1 pair.2","trialStatus s t c pair.1 pair.2"],
  ["statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2","trialStatus s e.next e.action pair.1 pair.2"]]);
patch("engine/status.ts",[
  ['export function statusMatches(',`import {nextVitals} from "./health.ts";
function revived(p,changes){
  let v=p;
  for(const d of changes){
    const next=nextVitals(v,d);
    if(v.life===1 && d.kind===2 && next.life===0)return true;
    v=next;
  }
  return false;
}
export function statusMatches(`],
  ['else if (kind === 3',`else if(kind===5 && v===1 && q.edits.length===1 && p.general==="msgs-2759-classic" &&
        q.life===0 && revived(p,q.changes))faceDown=!faceDown;
      else if (kind === 3`]]);
patch("engine/rules.ts",[['if(!changed && !field)cache[index]=d;',
  'if(g.players[from].general?.versionKey==="msgs-1556-classic")d=Math.max(1,d-1);\n    $&']]);
patch("engine/intent.ts",[['const base = rule("distance", gap, seats.length-gap, +q.slots.includes("defensive"), +mount);',
  'const base = Math.max(1,rule("distance", gap, seats.length-gap, +q.slots.includes("defensive"), +mount)-Number(p.general==="msgs-1556-classic"));']]);
patch("formal/OpenSha/Intent.lean",[['  let e := Ruleset.Signal.mk "@distance"',
  '  let base := if p.general == "msgs-1556-classic" then max 1 (base-1) else base\n$&']]);
import {existsSync} from "node:fs";
const adapters=[];
for(const {versionKey:key} of versions){
  const id=key.split("-")[1],file=id+".mjs";
  assert.ok(existsSync("tools/h210/"+file));
  cpSync("tools/h210/"+file,work+"engine/"+file);
  adapters.push({id,key,file});
}
cpSync("tools/h210/host.mjs",work+"engine/host.mjs");
writeFileSync(work+"engine/adapters.mjs",
  adapters.map(a=>'import * as a'+a.id+' from "./'+a.file+'";').join("\n")+
  "\nexport const adapters={"+adapters.map(a=>JSON.stringify(a.key)+":a"+a.id).join(",")+"};\n");
function hooks(file,edits){
  patch("engine/"+file+".ts",edits);
  const path=work+"engine/"+file+".ts";
  writeFileSync(path,'import {trial} from "./host.mjs";\n'+readFileSync(path,"utf8"));
}
hooks("game",[
  ['emit(g, { type: "phase", actor, phase });','$&trial(g,"phase");'],
  ['    const e = g.stack.pop();','    if(trial(g,"before",g.stack.at(-1)))continue;\n$&'],
  ['case "play": resume(g); break;', 'case "play": resume(g);trial(g,"play"); break;'],
  ['      default: resolveEffect(g, e);\n    }','$&\n    if(!g.result)trial(g,"step",e);'],
  ['const g = fork(previous);',`$&
  if(g.h210){
    g.h210=structuredClone(g.h210);
    g.stack=structuredClone(g.stack);
    trial(g,"beforeAction",action,q);
  }`],
  ['  advance(g);\n  if(previous.attempts','  trial(g,"action",action);\n$&']]);
hooks("identity",[
  ['g.stack.push({ kind: "start", seat: g.first });','$&trial(g,"start");'],
  ['emit(g, { type: "death", actor: p.seat });','$&trial(g,"death",p.seat);']]);
hooks("rules",[
  ['  return list;\n}\n\nfunction sameIds','  return trial(g,"choices",list)??list;\n}\n\nfunction sameIds']]);
// Filter before opening a response window as well as when rendering its
// options. A prohibited response must not create a pass-only prompt.
hooks("responses",[['canCall || responses(g, q).length || canDeclare(g,q)',
  'canCall || responseCount(g,q) || canDeclare(g,q)']]);
writeFileSync(work+"engine/responses.ts",readFileSync(work+"engine/responses.ts","utf8")+`
function responseCount(g,q){
  const list=responses(g,q);
  return (trial({...g,prompt:q},"choices",list)??list).length;
}
`);
patch("engine/game.ts",[['if(g.scenario.training && specialDraw(g,p))break;',
  'if(g.turn.seat===g.h210?.i && trial(g,"draw") || g.scenario.training && specialDraw(g,p))break;']]);

// Dangxian starts *before* the first ordinary phase tick. A counter prompt
// can outlive the command that opened it. Preserve the real "play" phase in
// Game, but project its outer slot and an explicit pre-prepare marker. No
// synthetic ticks, cursor skips, or changes to ordinary phase transitions.
const marker="msgs-2759-classic/sk-4775:before-prepare";
patch("engine/kernel.ts",[
  ["export function project(g: Game) {",`$&
  const pre=g.h210?.key==="msgs-2759-classic" && g.h210.i===g.turn.seat &&
    g.h210.s.extraActive && g.h210.s.extraTurn===g.turn.number &&
    g.turn.phase==="play" && g.stack.some(e=>e.kind==="h210LiaoClose");`],
  ["phase:phases.indexOf(g.turn.phase)","phase:pre?0:phases.indexOf(g.turn.phase)"],
  ["flags:g.turn.flags, callAllowed",'flags:pre?[...g.turn.flags,"'+marker+'"]:g.turn.flags, callAllowed']]);
patch("engine/schedule.ts",[
  ["import { rule }", 'import { catalog } from "./generated.ts";\n$&'],
  ["export function scheduled(s: Frame, t: Frame) {",`function pre(s:Frame){return s.flags.includes("${marker}");}
function validPre(s:Frame){
  return !pre(s) || s.turn>0 && s.phase===0 && s.prompt===5 && s.demand===3 &&
    s.people[s.owner]?.general==="msgs-2759-classic" &&
    s.resolving.some(i=>catalog[i]?.[0]==="无中生有");
}
export function scheduled(s: Frame, t: Frame) {
  if(!validPre(s) || !validPre(t))return false;`],
  ["turn === 0 ? 0 : s.phase+1","turn === 0 || pre(s) ? 0 : s.phase+1"],
  ["t.turn === 0 ? 0 : t.phase+1","t.turn === 0 || pre(t) ? 0 : t.phase+1"]]);
patch("formal/OpenSha/State.lean",[
  ["def clock (s : Frame)",`def prePlay (s : Frame) := s.flags.contains "${marker}"

def validPre (s : Frame) : Bool :=
  !s.prePlay || (s.turn != 0 && s.phase == 0 && s.prompt == 5 && s.demand == 3 &&
    (s.people[s.owner]?.map Person.general) == some "msgs-2759-classic" &&
    s.resolving.any (fun id => Deck.face id == "无中生有"))

def clock (s : Frame)`],
  ["if s.turn = 0 then 0 else s.phase+1","if s.turn = 0 ∨ s.prePlay = true then 0 else s.phase+1"]]);
patch("formal/OpenSha/Kernel.lean",[
  ["  e.next.book = s.book ∧","  s.validPre = true ∧ e.next.validPre = true ∧ e.next.book = s.book ∧"]]);
// Extends now carries two frame validity proofs ahead of its previous pair.
patch("formal/OpenSha/Extension.lean",[
  [".extensions.1",".extensions.2.2.1"],
  [".extensions.2 same",".extensions.2.2.2 same"]]);
