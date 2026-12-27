// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h112.ts";
const work=".nsh/h112/";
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
  ["def lookup (name : String) := roster.find?",`def h112 : List Hero := [
${lean}]
def identityNames := names ++ h112.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h112).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h112key(p.general)'],
  ['row.map(h=>h.name)','row.map(h112key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h112=${JSON.stringify(versions)};
for(const h of h112)heroes.set(h.versionKey,h.hp);
function h112key(g){
  const h=h112.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"H112 profile");
  return h.versionKey;
}`],
]);
// Private gain receipts. Only Li Yan's hand gets this exclusion. Require
// the per-turn acquisition ledger before accepting any replay in this trial.
patch("formal/OpenSha/State.lean",[
  ["  journal : List Ruleset.Observation","$&\n  gains : List Nat\n  turnStart : Nat"],
  ["def exempt (s : Frame) (id : Nat) := s.handGate",`def gainStep (s t : Frame) : Bool :=
  let same := s.turn == t.turn
  let p := t.people[t.owner]?
  let li := p.map Person.general == some "msgs-2977-classic"
  let old := if same then s.gains else []
  let earned := (t.transfers.drop t.turnStart).filterMap fun m =>
    if m.dst == 3+4*t.owner then some m.id else none
  let now := if li then ((p.map Person.hand).getD []).filter (old ++ earned).contains else []
  (if same then t.turnStart == 0 else decide (t.turnStart ≤ t.transfers.length)) &&
    t.gains == now

def exempt (s : Frame) (id : Nat) :=
  (s.owner == s.actor && s.gains.contains id) || s.handGate`]]);
patch("formal/OpenSha/Match.lean",[
  ["false,[],[],[],[]⟩","false,[],[],[],[],[],0⟩"]]);
patch("formal/Main.lean",[
  ["  let result := Kernel.audited",`  unless t.initial.gains.isEmpty && t.initial.turnStart == 0 do throw "invalid initial gains"
  let mut prior := t.initial
  for e in t.moves do
    unless prior.gainStep e.next do throw "invalid turn gains"
    prior := e.next
  let result := Kernel.audited`]]);
patch("engine/kernel.ts",[
  ["revision:g.revision, turn:g.turn.number,",`$&
    gains:g.h112a?.owner===g.turn.seat?g.h112a.gained:[],turnStart:g.h112Start??0,`],
  ["  return hasHandRules(s.book)?",`  if(s.actor===s.owner && s.gains.length)return limit+s.gains.length;
  return hasHandRules(s.book)?`],
  ["  if(c.kind===5 && hasHandRules(s.book))",`  if(c.kind===5 && s.actor===s.owner)requireRule(!s.gains.includes(c.costs[0]),"gained card");
$&`],
  ["  closePhase(before,next,c);",`  const sameTurn=before.turn===next.turn,owner=next.people[next.owner];
  const old=sameTurn?before.gains:[];
  const earned=next.transfers.slice(next.turnStart).filter(m=>m.dst===hand(next.owner)).map(m=>m.id);
  const expected=owner?.general==="msgs-2977-classic"?owner.hand.filter(id=>old.includes(id)||earned.includes(id)):[];
  requireRule(natural(next.turnStart) && next.turnStart<=(sameTurn?0:next.transfers.length) &&
    sameList(next.gains,expected),"turn gains");
$&`]]);
patch("engine/rules.ts",[
  ["export function discardOptions(", 'import {fulinCards} from "./abilities/h112a.ts";\n$&'],
  ["  return hasHandRules(book)?discardPlan",`  if(g.h112a && p.seat===g.turn.seat){
    const ids=fulinCards(g,p.seat);
    if(ids.length)return {choices:p.hand.filter(id=>!ids.includes(id)),allowance:base+ids.length};
  }
$&`]]);
cpSync("tools/h112/host.mjs",work+"engine/host.mjs");
patch("engine/game.ts",[
  ['function enter(g:', 'import {openHost,onPhase,onPlay,beforeEffect,extraDraw,start,sync} from "./host.mjs";\nfunction enter(g:'],
  ['case "start": begin(g,','case "start": if(!g.turn.number)openHost(g);begin(g,'],
  ['emit(g, { type: "turn", actor: seat });','$&start(g);'],
  ['emit(g, { type: "phase", actor, phase });','$&onPhase(g);'],
  ['    const e = g.stack.pop();','    if(beforeEffect(g))continue;\n$&'],
  ['case "play": resume(g); break;', 'case "play": resume(g);onPlay(g); break;'],
  ['else draw(g, p, drawCount(g));','else draw(g, p, drawCount(g)+extraDraw(g));'],
  ['  advance(g);\n  if(previous.attempts','  advance(g);sync(g);\n  if(previous.attempts'],
  ['const g = fork(previous);','$&\n  g.h112Start=0;\n  for(const k of ["h112a","h112b","h112c"])if(g[k])g[k]=structuredClone(g[k]);']]);
patch("engine/game.ts",[
  ["stack: [...g.stack], events:", "stack: g.h112b?structuredClone(g.stack):[...g.stack], events:"]]);
patch("engine/rules.ts",[
  ["export function legalActions(", 'import {redMenu} from "./host.mjs";\n$&'],
  ["    playChoices(g,p,materials(g,p,q),list,true);","$&redMenu(g,list);"]]);
patch("engine/game.ts",[
  ["import {openHost,", "import {redPlay,openHost,"],
  ["      const use={actor,card:action.card,", "      if(redPlay(g,q,action))break;\n$&"]]);
// Permit the extra target only for one naturally red physical Slash on
// Wu Xian's turn. Preserve the independent material, range and usage checks.
patch("engine/intent.ts",[
  ['  const more=k===1',`  const red=k===1 && p.general==="msgs-3412-classic" && s.actor===s.owner &&
    s.flags.includes("h112.red") && !s.flags.includes("h112.spent") &&
    !c.name && c.costs.length===1 && [1,3].includes(catalog[c.costs[0]][2]) && c.targets.length===2;
$&`],
  ["  if(more){",'  if(more && p.general==="msgs-3412-classic" && !halberd && c.targets.length>1 && !red)return false;\n$&']]);
patch("formal/OpenSha/Intent.lean",[
  ["def targetLimit (s",`def h112Red (s : Frame) (p : Person) (c : Command) : Bool :=
  p.general == "msgs-3412-classic" && s.actor == s.owner &&
  s.flags.contains "h112.red" && !s.flags.contains "h112.spent" &&
  c.name == "" && c.costs.length == 1 && red s (c.costs.headD 0) &&
  tag (effective c) == 1 && c.targets.length == 2

def targetLimit (s`],
  ["  if s.book.any (·.point == \"@selectTarget\") then",`  if p.general == "msgs-3412-classic" && !halberd p c && !h112Red s p c then 1
  else if s.book.any (·.point == "@selectTarget") then`]]);
patch("engine/rules.ts",[
  ['  if(!listens(g.rules.rules,"@selectTarget"))return n;', '  if(p.general?.versionKey==="msgs-3412-classic")return n;\n$&']]);
patch("formal/Main.lean",[
  ["    prior := e.next",`    if prior.turn == e.next.turn then
      let p := prior.people[prior.actor]?
      let used := e.action.kind == 2 && p.any (fun x => Intent.h112Red prior x e.action)
      if (used || prior.flags.contains "h112.spent") && !e.next.flags.contains "h112.spent" then
        throw "forgotten red payment"
      if e.next.flags.contains "h112.red" && !prior.flags.contains "h112.red" then
        throw "late red grant"
$&`]]);
patch("engine/kernel.ts",[
  ["  closePhase(before,next,c);",`  if(sameTurn){
    const flags=before.flags;
    requireRule(!next.flags.includes("h112.red")||flags.includes("h112.red"),"late red grant");
    if(flags.includes("h112.spent") || flags.includes("h112.red") && c.kind===2 &&
      c.targets.length===2 && cardTag(c)===1 && !c.name && [1,3].includes(catalog[c.costs[0]][2]))
      requireRule(next.flags.includes("h112.spent"),"forgotten red payment");
  }
$&`]]);
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":(g.scenario.id.startsWith("h112-alt-")?p.general?.versionKey:undefined) ?? p.general?.name ?? ""']]);
