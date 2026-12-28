// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {hero} from "../../engine/abilities/xj.ts";
const versions=[hero];
const work=".nsh/xj/";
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
  ["def lookup (name : String) := roster.find?",`def xj : List Hero := [
${lean}]
def identityNames := names ++ xj.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ xj).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','xjkey(p.general)'],
  ['row.map(h=>h.name)','row.map(xjkey)'],
  ['heroes.set("",0);',`heroes.set("",0);
const xj=${JSON.stringify(versions)};
for(const h of xj)heroes.set(h.versionKey,h.hp);
function xjkey(g){
  const h=xj.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"XJ profile");
  return h.versionKey;
}`],
]);
patch("formal/OpenSha/State.lean",[["  journal : List Ruleset.Observation","$&\n  ejian : List Nat"]]);
patch("formal/OpenSha/Match.lean",[["false,[],[],[],[]⟩","false,[],[],[],[],[]⟩"]]);
patch("formal/OpenSha/Routing.lean",[
  ["decide (path.code.eval [kind m.src, kind m.dst] = 1)",
   "($& || decide (m.src = 1 ∧ kind m.dst = 3))"],
  ["    Path (kind m.src) (kind m.dst)","    (Path (kind m.src) (kind m.dst) ∨ (m.src = 1 ∧ kind m.dst = 3))"],
  ["[valid,Legal, Bool.and_eq_true","[valid,Legal, Bool.or_eq_true, Bool.and_eq_true"]]);
// Only the first transfer after a non-cancelled Ejian choice may extract
// a spade. Every remaining transfer runs through the stock pile checker.
patch("formal/OpenSha/Kernel.lean",[
  [`def deckOrder (s t : Frame) :=
  Piles.check (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers`,
  `def deckOrder (s t : Frame) (c : Command) : Bool :=
  let normal := Piles.check (dealing s t) t.initialOrder s.draw s.discard t.draw t.discard t.transfers
  match s.ejian with
  | [] => normal
  | rng :: targets =>
    let spades := (s.draw ++ s.discard).filter (fun i => (Deck.card i).suit == 0)
    let roll := (1664525 * rng + 1013904223) % 4294967296
    s.prompt == 2 && c.kind == 0 && s.count == targets.length + 1 &&
    (s.people[s.actor]?.map Person.general) == some "msgs-2584-classic" &&
    if c.choice == targets.length then normal else
      match targets[c.choice]?, t.transfers with
      | some victim, m :: rest =>
        (s.people[victim]?.map Person.life) == some 0 &&
        spades[roll * spades.length / 4294967296]? == some m.id &&
        m.dst == 3 + 4 * victim && !m.bottom &&
        ((m.src == 0 && s.draw.contains m.id) || (m.src == 1 && s.discard.contains m.id)) &&
        Piles.check false t.initialOrder (s.draw.erase m.id) (s.discard.erase m.id) t.draw t.discard rest
      | _, _ => false`],
  ["deckOrder s t &&","deckOrder s t c &&"],
  ["  piles : Piles.Valid (dealing s e.next) e.next.initialOrder s.draw s.discard\n    e.next.draw e.next.discard e.next.transfers","  piles : deckOrder s e.next e.action = true"],
  ["Inventory.paid_iff,deckOrder,Piles.check_iff,","Inventory.paid_iff,"]]);
patch("engine/kernel.ts",[
  ["revision:g.revision, turn:g.turn.number,",`$& ejian:g.xj?.ejian?[g.rng,...g.xj.ejian.targets]:[],`],
  ["  const board = locations(before);\n  for (const m of next.transfers) {",`  const board = locations(before);
  let extract=false;
  if(before.ejian.length){
    const [rng,...targets]=before.ejian;
    requireRule(before.prompt===2 && c.kind===0 && before.count===targets.length+1 &&
      before.people[before.actor].general==="msgs-2584-classic","Ejian prompt");
    if(c.choice!==targets.length){
      const pool=[...stock,...waste].filter(i=>catalog[i][2]===0);
      const roll=(Math.imul(1664525,rng)+1013904223)>>>0;
      const id=pool[Math.floor(roll*pool.length/4294967296)],seat=targets[c.choice],first=next.transfers[0];
      requireRule(before.people[seat]?.life===0 && first && first.id===id && first.dst===hand(seat) &&
        (first.src===deck || first.src===trash) && !first.bottom,"Ejian choice");
      extract=true;
    }
  }
  for (const m of next.transfers) {`],
  ['rule("path",category(m.src),category(m.dst))','(extract || $&)'],
  ["    if (m.src === trash) {",`    if(extract){
      const src=m.src===deck?stock:waste;
      requireRule(src.includes(m.id),"Ejian pool");
      src.splice(src.indexOf(m.id),1);
      extract=false;
    }else if (m.src === trash) {`]]);
patch("engine/movement.ts",[
  ["  g.transfers.push({id,src,dst,bottom});",`$&
  const i=g.xj?.owner;
  if(i!==undefined && g.turn.number>0 && dst>=3 && (dst-3)%4===0 &&
     (dst===hand(i) || src===hand(i) || src===gear(i)))g.xj.gained=g.turn.number;`]]);
patch("engine/game.ts",[
  ["function advance(g:",`import {bind,hero} from "./abilities/xj.ts";
import {offerBoming,pickBoming} from "./abilities/xj-boming.ts";
import {afterTrick,chooseEjian,checkLoss} from "./abilities/xj-ejian.ts";
function advance(g:`],
  ["case \"start\": begin(g,",`case "start":
        if(!g.turn.number){
          const p=g.players.find(p=>p.general?.versionKey===hero.versionKey);
          if(p && !bind(g,p.seat))throw Error("XJ binding");
        }
        begin(g,`],
  ["    const e = g.stack.pop();",`    if(checkLoss(g) || offerBoming(g))continue;
$&`],
  ["default: resolveEffect(g, e);",`$&
        if(e.kind==="time" && e.point==="使用结算结束后")afterTrick(g,e.use);`],
  ["const g = fork(previous);","$& if(g.xj)g.xj=structuredClone(g.xj);"],
  ['else if (q.kind === "pick") g.stack.push',`else if(q.kind==="pick" && q.title.startsWith("博名 · ")){
        if(!pickBoming(g,q,action.index))throw Error("Invalid Boming choice");
      }else if(q.kind==="pick" && q.title==="恶荐 · 选择目标"){
        if(!chooseEjian(g,q,action.index))throw Error("Invalid Ejian choice");
      }else if (q.kind === "pick") g.stack.push`]]);
// A Boming action selected through pick still pays a physical card and
// must run the existing wine budget transition, even on another turn.
patch("formal/OpenSha/State.lean",[["  ejian : List Nat","$&\n  boming : List Nat"]]);
patch("formal/OpenSha/Match.lean",[["false,[],[],[],[],[]⟩","false,[],[],[],[],[],[]⟩"]]);
patch("formal/OpenSha/Intent.lean",[
  ["  else if (c.kind = 0 ∧ c.choice ∈ s.followUps)",`  else if c.kind = 0 ∧ s.prompt = 2 ∧ (s.boming[c.choice]?.map Deck.face) = some "酒" then [0]
$&`]]);
patch("formal/OpenSha/Kernel.lean",[
  ["def deckOrder (s t : Frame) (c : Command) : Bool :=",`def paysBoming (s t : Frame) (c : Command) :=
  if s.boming.isEmpty then true else
    s.ejian.isEmpty && s.prompt == 2 && c.kind == 0 && s.count == s.boming.length + 1 &&
    (s.people[s.actor]?.map Person.general) == some "msgs-2584-classic" &&
    (c.choice == s.boming.length ||
      match s.boming[c.choice]?, t.transfers.head? with
      | some i, some m => m.id == i && m.src == 3+4*s.actor && m.dst == 2
      | _, _ => false)
$&`],
  ["  match s.ejian with","  paysBoming s t c &&\n  match s.ejian with"]]);
patch("engine/kernel.ts",[
  ["ejian:g.xj?.ejian?",'boming:g.xj?.bm?.stage==="use"?q.options.slice(0,-1).map(o=>o.card):[], $&'],
  ["  const board = locations(before);",`  if(before.boming.length){
    const id=before.boming[c.choice],m=next.transfers[0];
    requireRule(!before.ejian.length && before.prompt===2 && c.kind===0 &&
      before.count===before.boming.length+1 && before.people[before.actor].general==="msgs-2584-classic" &&
      (c.choice===before.boming.length || m && m.id===id && m.src===hand(c.actor) && m.dst===table),"Boming material");
  }
$&`],
  ['  if (c.kind === 2 && k === 3) debits = [0];',`  if(c.kind===0 && before.prompt===2 && catalog[before.boming[c.choice]]?.[0]==="酒")debits=[0];
  else if (c.kind === 2 && k === 3) debits = [0];`]]);
patch("engine/game.ts",[["  advance(g);","  checkLoss(g);\n$&\n  checkLoss(g);"]]);
// Journal observers and the private frame must agree even if another
// general supplies live extension rules. Keep presentation names intact.
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":p.general?.versionKey ?? p.general?.name ?? ""']]);
