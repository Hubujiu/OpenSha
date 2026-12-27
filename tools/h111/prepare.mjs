// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h111.ts";
const work=".nsh/h111/";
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
  ["def lookup (name : String) := roster.find?",`def h111 : List Hero := [
${lean}]
def identityNames := names ++ h111.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h111).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h111key(p.general)'],
  ['row.map(h=>h.name)','row.map(h111key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h111=${JSON.stringify(versions)};
for(const h of h111)heroes.set(h.versionKey,h.hp);
function h111key(g){
  const h=h111.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"H111 profile");
  return h.versionKey;
}`],
]);
// Only the four-seat trial supports attached cards, and only on Liu Feng.
// They count for conservation and death cleanup, never as hand or cargo.
patch("formal/OpenSha/State.lean",[
  ["  storage : List Nat","$&\n  counters : List Nat"],
  ["p.privateCards ++ p.delays","$& ++ p.counters"]]);
patch("formal/OpenSha/Routing.lean",[
  ["def valid (n",`def counterRoute (n : Nat) (m : Move) : Prop :=
  n = 4 ∧ ((3 ≤ m.src ∧ m.src < 19 ∧ (m.src-3)%4 = 0 ∧
    43 ≤ m.dst ∧ m.dst < 47 ∧ (m.src-3)/4 ≠ m.dst-43) ∨
    (43 ≤ m.src ∧ m.src < 47 ∧ m.dst = 1))
instance (n : Nat) (m : Move) : Decidable (counterRoute n m) := by
  unfold counterRoute
  infer_instance

def valid (n`],
  ["  decide (m.src < 3+4*n ∧ m.dst < 3+4*n) &&\n  decide (path.code.eval [kind m.src, kind m.dst] = 1)",
   "  ((decide (m.src < 3+4*n ∧ m.dst < 3+4*n) &&\n  decide (path.code.eval [kind m.src, kind m.dst] = 1)) || decide (counterRoute n m))"],
  ["∧ m.src < 3+4*n ∧ m.dst < 3+4*n ∧\n    Path (kind m.src) (kind m.dst)",
   "∧ ((m.src < 3+4*n ∧ m.dst < 3+4*n ∧\n    Path (kind m.src) (kind m.dst)) ∨ counterRoute n m)"],
  ["[valid,Legal, Bool.and_eq_true","[valid,Legal, Bool.or_eq_true, Bool.and_eq_true"]]);
patch("formal/OpenSha/Inventory.lean",[
  ["mark (5+4*i) p.delays","$& ++ mark (43+i) p.counters"],
  ["def paid (s",`def counterOwner (s : Frame) (z : Nat) : Bool :=
  z < 43 || (s.people[z-43]?.map Person.general == some "msgs-2590-classic")

def paid (s`],
  ["  c.costs.all (payment c t.transfers) &&","  (t.transfers.all (fun m => counterOwner t m.src && counterOwner t m.dst)) &&\n$&"],
  ["  bills : ∀","  holders : ∀ m ∈ t.transfers, counterOwner t m.src = true ∧ counterOwner t m.dst = true\n$&"],
  ["⟨⟨a,b⟩,d⟩; exact ⟨a,b,d⟩","⟨⟨⟨h,a⟩,b⟩,d⟩; exact ⟨h,a,b,d⟩"],
  ["⟨a,b,d⟩; exact ⟨⟨a,b⟩,d⟩","⟨h,a,b,d⟩; exact ⟨⟨⟨h,a⟩,b⟩,d⟩"]]);
patch("engine/kernel.ts",[
  ["storage:p.storage,","$& counters:p.fields??[],"],
  ["add(p.storage);","$& add(p.counters);"],
  ["p.storage.length + p.delays.length","$& + p.counters.length"],
  ["mark(p.delays,delay(i));","$& mark(p.counters,43+i);"],
  ["m.dst < 3+4*n && rule(\"path\",category(m.src),category(m.dst))",`((m.src < 3+4*n && $&) ||
        (n===4 && (m.src>=43 && next.people[m.src-43]?.general==="msgs-2590-classic" && m.dst===trash ||
         m.dst>=43 && next.people[m.dst-43]?.general==="msgs-2590-classic" &&
         m.src>=3 && m.src<19 && category(m.src)===3 && (m.src-3)/4!==m.dst-43)))`]]);
patch("engine/invariants.ts",[
  ['check(!p.fields?.length || !!g.scenario.training,','check(!p.fields?.length || !!g.scenario.training || (g.h111c?.owner===p.seat && p.general?.versionKey==="msgs-2590-classic"),']]);
cpSync("tools/h111/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import {openHost,onPhase,onPlay,endPlay,beforeEffect,afterStep} from "./host.mjs";\nfunction enter(g:'],
  ['case "start": begin(g,','case "start": if(!g.turn.number)openHost(g);begin(g,'],
  ['emit(g, { type: "phase", actor, phase });','$&onPhase(g);'],
  ['    const e = g.stack.pop();','    if(beforeEffect(g))continue;\n$&'],
  ['case "play": resume(g); break;', 'case "play": resume(g);onPlay(g); break;'],
  ['      default: resolveEffect(g, e);\n    }','$&\n    afterStep(g,e);'],
  ['      dispatch(g,{point:"出牌阶段结束时",actor});','      endPlay(g,actor);\n$&'],
  ['const g = fork(previous);','$&\n  for(const k of ["h111a","h111b","h111c"])if(g[k])g[k]=structuredClone(g[k]);']]);
for(const [file,decl,play] of [
  ["use","commit",'emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });'],
  ["responses","answer",'emit(g, { type: "respond", actor, card: reply.card, as: reply.as });']
])patch("engine/"+file+".ts",[
  ["export function "+decl+"(", 'import {steal} from "./host.mjs";\n$&'],
  [play,'$&steal(g,actor);']]);
patch("formal/OpenSha/Match.lean",[
  ["⟨r,4,4,0,[],[],[],[],[],false","⟨r,4,4,0,[],[],[],[],[],[],false"]]);
