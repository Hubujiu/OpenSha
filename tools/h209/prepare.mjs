// H1 #40's disposable host pattern. Only the generated copy is edited.
import {cpSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {versions} from "../../engine/abilities/h209.ts";
const work=".nsh/h209/";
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
  ["def lookup (name : String) := roster.find?",`def h209 : List Hero := [
${lean}]
def identityNames := names ++ h209.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ h209).find?`]]);
for(const mod of ["State","Selection"])patch("formal/OpenSha/"+mod+".lean",[["Roster.names","Roster.identityNames"]]);
patch("engine/kernel.ts",[
  ['p.general?.name ?? ""','h209key(p.general)'],
  ['row.map(h=>h.name)','row.map(h209key)'],
  ['heroes.set("",0);',`heroes.set("",0);
const h209=${JSON.stringify(versions)};
for(const h of h209)heroes.set(h.versionKey,h.hp);
function h209key(g){
  const h=h209.find(v=>v.name===g?.name);
  if(!h){requireRule(!g?.versionKey,"foreign key");return g?.name??"";}
  requireRule(g.versionKey===h.versionKey && g.revision===h.revision && g.faction==="魏" &&
    g.hp===h.hp && g.gender===h.gender && JSON.stringify(g.skills)===JSON.stringify(h.skills) &&
    !g.portable,"H209 profile");
  return h.versionKey;
}`],
  ['statusMatches(before,next,inUse)','statusMatches(before,next,inUse,c)'],
  ['const k = cardTag(c);',`if(before.people[before.actor].general==="msgs-13875-classic" && c.name && [2,6].includes(c.kind) && before.turn===next.turn)
    requireRule(next.flags.includes("rule#zujin-"+c.name),"missing conversion debit");
  const k = cardTag(c);`]]);
// Restrict Zhenfu to a single living recipient at the last mandatory discard.
patch("engine/status.ts",[
  ['inUse:readonly Receipt[]) {',`inUse:readonly Receipt[],c) {
  let grant=c.kind===5 && s.actor===s.owner && s.prompt===4 && s.count===1 &&
    s.people[s.actor].general==="msgs-12848-classic" && s.people[s.actor].life===0;`],
  ['else if (kind === 3',`else if(kind===4 && grant && v===1 && q.edits.length===1 && p.life===0 && q.life===0 && i!==s.actor){shield++;grant=false;}
      else if (kind === 3`]]);
patch("formal/OpenSha/Kernel.lean",[
  ["def deckOrder",`def trialStatus (s t : Frame) (c : Command) (p q : Person) : Bool :=
  if q.edits == [⟨4,1⟩] then
    c.kind == 5 && s.actor == s.owner && s.prompt == 4 && s.count == 1 &&
    (s.people[s.actor]?.map Person.general) == some "msgs-12848-classic" &&
    (s.people[s.actor]?.map Person.life) == some 0 && p.general != "msgs-12848-classic" &&
    p.life == 0 && q.life == 0 && (t.people.filter fun r => r.edits == [⟨4,1⟩]).length == 1 &&
    q.status == {p.status with shield := p.status.shield + 1}
  else statusMatches (inUse s c) (activeCards s t) p q

def deckOrder`],
  ["statusMatches (inUse s c) (activeCards s t) pair.1 pair.2","trialStatus s t c pair.1 pair.2"],
  ["statusMatches (inUse s e.action) (activeCards s e.next) pair.1 pair.2","trialStatus s e.next e.action pair.1 pair.2"],
  ['    ∀ m ∈ s.ruleMarks, m ∈ e.next.ruleMarks)',`    ((s.people[s.actor]?.map Person.general) = some "msgs-13875-classic" →
      e.action.name ≠ "" → e.action.kind ∈ [2,6] → "rule#zujin-" ++ e.action.name ∈ e.next.flags) ∧
    ∀ m ∈ s.ruleMarks, m ∈ e.next.ruleMarks)`]]);
patch("formal/OpenSha/Intent.lean",[
  ['(c.name == "杀" && ((has p "武圣"',`(p.general == "msgs-13875-classic" && p.hand.contains i && family face == "基本" &&
       !s.flags.contains ("rule#zujin-" ++ c.name) &&
       ((c.name == "杀" && (p.hp == p.cap || s.people.any fun r => r.life != 2 && decide (r.hp < p.hp))) ||
        ((c.name == "闪" || c.name == "无懈可击") && decide (p.hp < p.cap)))) ||
      (c.name == "杀" && ((has p "武圣"`]]);
patch("engine/intent.ts",[['  switch (c.name) {',`  if(p.general==="msgs-13875-classic" && group===0 && p.hand.includes(i) &&
     !s.flags.includes("rule#zujin-"+c.name) &&
     (c.name==="杀" ? p.hp===p.cap || s.people.some(t=>t.life!==2 && t.hp<p.hp) :
       (c.name==="闪" || c.name==="无懈可击") && p.hp<p.cap))return true;
  switch (c.name) {`]]);
import {existsSync} from "node:fs";
const adapters=[];
for(const {versionKey:key} of versions){
  const id=key.split("-")[1],file=id+".mjs";
  if(!existsSync("tools/h209/"+file))continue;
  cpSync("tools/h209/"+file,work+"engine/"+file);
  adapters.push({id,key,file});
}
cpSync("tools/h209/host.mjs",work+"engine/host.mjs");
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
  if(g.h209){
    g.h209=structuredClone(g.h209);
    g.stack=structuredClone(g.stack);
    trial(g,"beforeAction",action,q);
  }`],
  ['  advance(g);\n  if(previous.attempts','  trial(g,"action",action);\n$&']]);
hooks("identity",[
  ['g.stack.push({ kind: "start", seat: g.first });','$&trial(g,"start");'],
  ['emit(g, { type: "death", actor: p.seat });','$&trial(g,"death",p.seat);']]);
hooks("damage",[['  updateVitals(g,p,"damage",amount);','  if(trial(g,"preHp",e,amount))return;\n$&']]);
hooks("movement",[
  ['  move(g,id,src,hand(p.seat),bottom);','  p=trial(g,"gainTo",p,id)??p;\n  if(src!==hand(p.seat))move(g,id,src,hand(p.seat),bottom);'],
  ['if(notify && g.turn.number)dispatch(g,{point:"获得牌后",actor:p.seat,amount:1});','$&\n  return p;']]);
patch("engine/zones.ts",[
  ['export function draw(g: Game, p: Player, count: number) {','$&\n  const counts=new Map();'],
  ['    receive(g,p,id,deck,false,bottom);','    const owner=receive(g,p,id,deck,false,bottom).seat;\n    counts.set(owner,(counts.get(owner)??0)+1);'],
  ['  emit(g, { type: "draw", actor: p.seat, amount });\n  if(amount && g.turn.number)dispatch(g,{point:"获得牌后",actor:p.seat,amount});',`  if(!counts.size)counts.set(p.seat,0);
  for(const [actor,amount] of counts){
    emit(g,{type:"draw",actor,amount});
    if(amount && g.turn.number)dispatch(g,{point:"获得牌后",actor,amount});
  }`]]);
hooks("rules",[
  ['const base=g.scenario.training ? extendedLimit(g,p) : handLimit(p);','const base=g.scenario.training ? extendedLimit(g,p) : Math.max(0,handLimit(p)+(trial(g,"handDelta",p)??0));'],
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
import {installGold} from "./gold.mjs";
installGold(patch);
import {installShi} from "./shi.mjs";
if(process.argv.includes("--shi"))installShi(patch);
