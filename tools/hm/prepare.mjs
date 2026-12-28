// Build a disposable integration tree. No changes to the live registry or user saves.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {hero} from "../../engine/abilities/hm.ts";
const versions=[hero];
const work=".nsh/hm/";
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
  ["def lookup (name : String) := roster.find?",`def hm : List Hero := [
${lean}]
def identityNames := names ++ hm.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ hm).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','hmkey(p.general)'],
  ['row.map(h=>h.name)','row.map(hmkey)'],
  ['heroes.set("",0);',`heroes.set("",0);
const hm=${JSON.stringify(versions)};
for(const h of hm)heroes.set(h.versionKey,h.hp);
function hmkey(g){
  const h=hm.find(v=>v.name===g?.name);
  if(!h)return g?.name??"";
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="蜀" && g.hp===h.hp && g.gender===h.gender && !g.skills.length && !g.portable?.length,"HM profile");
  return h.versionKey;
}`],
]);
// Only the exact opening menu, with a visible owner and a matching
// spade debit, may charge a virtual drink to the active player.
patch("engine/kernel.ts",[
  ['flags:g.turn.flags, callAllowed','flags:q?.kind==="pick" && q.title==="嬉战" && g.hm?[...g.turn.flags,"hm1146"]:g.turn.flags, callAllowed'],
  ['  requireRule(sameList(next.modes,debits)',`  if(next.flags.includes("hm1146")){
    const player=next.people[next.actor];
    requireRule(next.turn>before.turn && next.phase===0 && next.prompt===2 && next.owner!==next.actor &&
      player.life===0 && player.general==="msgs-1124-classic" &&
      next.count===player.hand.length+player.equipment.length+1,"Xizhan prompt");
  }
  if(before.flags.includes("hm1146")){
    const p=before.people[before.actor],cards=[...p.hand,...p.equipment];
    requireRule(before.prompt===2 && c.kind===0 && before.phase===0 && before.owner!==before.actor &&
      p.general==="msgs-1124-classic" && before.count===cards.length+1,"Xizhan window");
    if(c.choice<cards.length){
      const id=cards[c.choice];
      requireRule(next.transfers.some(m=>m.id===id && m.dst===1 &&
        m.src===(p.hand.includes(id)?hand(before.actor):gear(before.actor))),"Xizhan payment");
      if(catalog[id][2]===0)debits=[0];
    }else{
      requireRule(next.people[before.actor].changes.some(d=>d.kind===1 && d.amount===1),"Xizhan HP");
    }
  }
$&`]]);
patch("formal/OpenSha/Intent.lean",[
  ['def debitOK (s t : Frame) (c : Command) : Bool :=',`def hmCost (s t : Frame) (c : Command) : Bool :=
  match s.people[s.actor]? with
  | none => false
  | some p =>
    let cards := p.hand ++ p.equipment
    s.prompt == 2 && s.phase == 0 && s.owner != s.actor &&
    p.general == "msgs-1124-classic" && s.count == cards.length + 1 &&
    match cards[c.choice]? with
    | none => c.choice == cards.length && t.modes.isEmpty &&
        (t.people[s.actor]?.any fun q => q.changes.any fun d => d.kind == 1 && d.amount == 1)
    | some id =>
      let src := (if p.hand.contains id then 3 else 4) + 4*s.actor
      t.transfers.any (fun m => m.id == id && m.dst == 1 && m.src == src) &&
      (if (Deck.card id).suit == 0 then t.modes == [0] || t.modes == [0,5] || t.modes == [0,6]
       else t.modes.isEmpty)

$&
  if c.kind == 0 && s.flags.contains "hm1146" then hmCost s t c else`],
  ['simp [debitOK,h,flag]','simp [debitOK,h,flag,play]'],['simpa [debitOK,h]','simpa [debitOK,h,play]']]);
patch("engine/game.ts",[
  ["function begin(", 'import * as hm from "./abilities/hm.ts";\n$&'],
  ['emit(g, { type: "turn", actor: seat });','$&\n  if(hm.opening(g))tick(g,"phase",0);'],
  ['  tick(g,"phase",phases.indexOf(phase));\n  g.turn.phase = phase;', '  if(!(phase==="prepare" && g.hmClock===g.turn.number))tick(g,"phase",phases.indexOf(phase));\n  g.turn.phase = phase;'],
  ['    case "end":','$&\n      hm.end(g,actor);'],
  ['else if (q.kind === "pick") g.stack.push',`else if(q.kind==="pick" && g.hm){
        if(!hm.answer(g,q,action.index))throw Error("Invalid Xizhan choice");
      }else if (q.kind === "pick") g.stack.push`]]);
patch("engine/rules.ts",[
  ['function targets(', 'import {barred as hmBarred} from "./abilities/hm.ts";\n$&'],
  ['  let over=false;',`$&
  if((e.kind==="invasion" || e.kind==="attack" && e.aim==="allOthers") &&
     !g.players.some(t=>t!==p && t.life==="alive" && !hmBarred(g,p.seat,t.seat,card,cost)))return [];`],
  ['    if(over && !extraSlash','    if(hmBarred(g,p.seat,t.seat,card,cost))return false;\n$&']]);
patch("engine/use.ts",[
  ["export function commit(", 'import * as hm from "./abilities/hm.ts";\n$&'],
  ['const selected=targets(g,u);',`if(e.kind==="invasion" && hm.owner(g,"象阵"))openRaid(g,u);
  const selected=targets(g,u).filter(t=>!hm.barred(g,u.actor,t,def(g,u),physical));`],
  ['if ((g.scenario.training && e.kind==="invasion"', 'if (hm.immune(g,use) || (g.scenario.training && e.kind==="invasion"']]);
patch("engine/damage.ts",[
  ['export function damage(', 'import {credit as hmCredit} from "./abilities/invasion.ts";\n$&'],
  ['emit(g, { type: "damage", actor: p.seat, source: e.source, amount, nature: e.nature });','$&\n  if(g.scenario.identity && !g.scenario.training)hmCredit(g,e,amount);']]);
patch("engine/effects.ts",[
  ['import { closeRaid }', 'import {reward as hmReward} from "./abilities/hm.ts";\n$&'],
  ['case "invasionEnd": closeRaid(g,e);','case "invasionEnd": if(g.scenario.identity && !g.scenario.training)hmReward(g,e);else closeRaid(g,e);']]);
patch("engine/ruleset/core.ts",[
  ['general:p.concealed?"":p.general?.name ?? ""','general:p.concealed?"":p.general?.versionKey ?? p.general?.name ?? ""']]);
// Status-only receipt 162 is outside the deck. A club discarded for
// Xizhan can remain pending across counter prompts, never across turns.
patch("engine/use.ts",[['statusChange(g,t,"chain",card)','statusChange(g,t,"chain",u.as==="铁索连环" && u.materials?.length===0?162:card)']]);
patch("engine/kernel.ts",[
  ['"hm1146"]:g.turn.flags','"hm1146"]:q?.kind==="counter" && q.use.as==="铁索连环" && q.use.materials?.length===0?[...g.turn.flags,"hmChain"]:g.turn.flags'],
  ['requireRule(statusMatches(before,next,inUse),"status ledger");',`const pHM=before.people[before.actor];
  const freshHM=before.flags.includes("hm1146") && catalog[[...pHM.hand,...pHM.equipment][c.choice]]?.[2]===2;
  const pendingHM=before.flags.includes("hmChain") && before.prompt===5;
  const chainHM=freshHM || pendingHM;
  const carryHM=next.flags.includes("hmChain");
  requireRule(!carryHM || chainHM && next.turn===before.turn && next.prompt===5,"unpaid chain");
  const links=next.people.flatMap((p,i)=>p.edits.filter(x=>x.kind===0 && x.value===162).map(()=>i));
  requireRule(!links.length || chainHM && !carryHM && links.length===1 && links[0]===before.owner,"virtual link");
  requireRule(statusMatches(chainHM?{...before,resolving:[...before.resolving,162]}:before,next,
    chainHM?[...inUse,{id:162,kind:5}]:inUse),"status ledger");`]]);
patch("formal/OpenSha/Kernel.lean",[
  ['def advances (s t : Frame) (c : Command) : Bool :=',`def hmChain (s : Frame) (c : Command) : Bool :=
  (s.flags.contains "hmChain" && s.prompt == 5) ||
  (s.flags.contains "hm1146" && c.kind == 0 && s.people[s.actor]?.any fun p =>
    (p.hand ++ p.equipment)[c.choice]?.any fun id => (Deck.card id).suit == 2)

def hmLinks (s t : Frame) (c : Command) : Bool :=
  let carry := t.flags.contains "hmChain"
  let links := t.people.zipIdx.flatMap fun (p,i) =>
    (p.edits.filter fun e => e.kind == 0 && e.value == 162).map fun _ => i
  (!t.flags.contains "hm1146" || (t.turn > s.turn && t.phase == 0 && t.prompt == 2 &&
    t.owner != t.actor && t.people[t.actor]?.any fun p => p.life == 0 &&
    p.general == "msgs-1124-classic" && t.count == p.hand.length + p.equipment.length + 1)) &&
  (!carry || (hmChain s c && t.turn == s.turn && t.prompt == 5)) &&
  (links.isEmpty || (hmChain s c && !carry && links == [s.owner]))

def hmStatus (s t : Frame) (c : Command) (p q : Person) :=
  if hmChain s c then statusMatches (⟨162,5⟩ :: inUse s c) (162 :: activeCards s t) p q
  else statusMatches (inUse s c) (activeCards s t) p q

$&
  hmLinks s t c &&`],
  ['statusMatches (inUse s c) (activeCards s t) pair.1 pair.2','hmStatus s t c pair.1 pair.2'],
  ['statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2','hmStatus s e.next e.action pair.1 pair.2'],
  ['  clock : AdvanceOK','  virtualLink : hmLinks s e.next e.action = true\n$&']]);
patch("formal/OpenSha/Kernel.lean",[['⟨a,p,q,f,b,c,d,u,w,l,x,i,m,n,j,k,h,r,y,z⟩','⟨a,p,q,f,b,link,c,d,u,w,l,x,i,m,n,j,k,h,r,y,z⟩']]);
// A fire slash may kill the turn owner before the prepare body.
patch("engine/game.ts",[
  ['    tick(g,"phase",phases.indexOf(phase));\n    g.turn.phase = phase;',
   '    if(!(phase==="prepare" && g.hmClock===g.turn.number))tick(g,"phase",phases.indexOf(phase));\n    g.turn.phase = phase;']]);
