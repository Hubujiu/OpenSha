// Disposable host only. No writes to the registry, UI or shared rule sources.
import {cpSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const root=".nsh/h1462/";
mkdirSync(root,{recursive:true});
for(const tree of ["engine","standard","formal"])
  cpSync(tree,root+tree,{recursive:true,filter:p=>!p.endsWith("/.lake")});
function patch(file,edits,head=""){
  let s=readFileSync(root+file,"utf8");
  for(const [a,b] of edits){
    assert.ok(s.includes(a),file+" missing "+a);
    s=s.replaceAll(a,b);
  }
  writeFileSync(root+file,head+s);
}
const lean=(name,edits,head)=>patch("formal/OpenSha/"+name+".lean",edits,head);
lean("Roster",[["def lookup (name : String) := roster.find?",`def meng : Hero := ⟨"msgs-1462-classic","蜀","男",4,["祸首","再起"]⟩
def identityNames := meng.name :: names
theorem meng_unique : identityNames.Nodup := by decide
def lookup (name : String) := (meng :: roster).find?`]]);
for(const name of ["State","Selection"])lean(name,[["Roster.names","Roster.identityNames"]]);
lean("Kernel",[
  ["def advances",readFileSync("tools/h1462/ledger.lean","utf8")+"def advances"],
  ["e.next.book = s.book ∧","mengCheck s e.next e.action = true ∧ e.next.book = s.book ∧"]
]);
lean("Extension",[[".extensions.",".extensions.2."]]);
function host(name,edits){
  const path=(name.includes("/")?"../":"./")+"abilities/msgs-1462.ts";
  patch("engine/"+name+".ts",edits,
    'import {isMeng,key1462,mengSkills,mengCue,revealCount,splitReveal} from "'+path+'";\n');
}
host("abilities/loadout",[['!!p.general?.skills.includes(skill)',
  '(isMeng(p.general)?mengSkills.some(s=>s.name===skill):$&)']]);
host("intent",[['const slots =','skills.set(key1462,mengSkills.map(s=>s.name));\nconst slots =']]);
host("ruleset/core",[
  ['p.general?.name ?? ""','isMeng(p.general)?key1462:p.general?.name ?? ""'],
  ['skills:publicSkills(p)','skills:!p.concealed && isMeng(p.general)?mengSkills.map(s=>s.name):publicSkills(p)']]);
host("game",[
  ['transfers:[], ticks:[]','mengLedger:[], $&'],
  ['if(g.scenario.training && specialDraw(g,p))','if((g.scenario.training || isMeng(p.general)) && specialDraw(g,p))']]);
host("abilities/economy",[
  ['steps:[show(actor,"再起"),','steps:[...(isMeng(p.general)?[]:[show(actor,"再起")]),'],
  ['for(let n=p.maxHp-p.hp+1;', 'for(let n=isMeng(p.general)?revealCount(key1462,p.hp,p.maxHp,g.turn.phase):p.maxHp-p.hp+1;'],
  ['  let hearts=0;',`  if(isMeng(p.general)){
    const result=splitReveal(ids,id=>g.scenario.cards[id].suit==="♥");
    for(const id of result.heal){remove(g.resolving,id);discard(g,id,table)}
    if(result.heal.length)heal(g,p,result.heal.length);
    for(const id of result.gain){remove(g.resolving,id);receive(g,p,id,table)}
    g.mengLedger.push("meng.reveal");
    emit(g,{type:"skill",actor:p.seat,...result.cue});
    return;
  }
$&`]]);
host("use",[
  ['  g.stack.push({ kind: "time", point: useTimings[11]',`  const chief=e.kind==="invasion" && g.scenario.identity &&
    g.players.find(x=>x.seat!==u.actor && isMeng(x.general) && x.life==="alive");
  if(chief)openRaid(g,u);
$&`],
  ['  // Each chosen player',`  if(chief)g.stack.push({kind:"mengSource",actor:chief.seat});
$&`],
  ['  if ((g.scenario.training && e.kind==="invasion" && blocksRaid(t))',`  if(isMeng(t.general) && e.kind==="invasion" && blocksRaid(t)){
    emit(g,{type:"skill",actor:t.seat,...mengCue("immune")});
    g.mengLedger.push("meng.immune");
  }
  if (((g.scenario.training || isMeng(t.general)) && e.kind==="invasion" && blocksRaid(t))`]]);
host("effects",[['    case "invasionEnd":',`    case "mengSource":
      g.mengLedger.push("meng.source");
      emit(g,{type:"skill",actor:e.actor,...mengCue("source")});
      break;
$&`]]);
patch("engine/effects.ts",[['case "invasionEnd": closeRaid(g,e);break;',`case "invasionEnd":
      if(g.scenario.identity && isMeng(g.players[e.source]?.general))g.mengLedger.push("meng.closed");
      closeRaid(g,e);break;`]]);
host("responses",[['q.invasion && g.scenario.training ? dealer','q.invasion && (g.scenario.training || g.scenario.identity) ? dealer']]);
host("damage",[['  updateVitals(g,p,"damage",amount);',`  if(e.invasion && g.stack.some(r=>r.kind==="invasionEnd" && r.card===e.card && isMeng(g.players[r.source].general)))
    g.mengLedger.push("meng.hit."+e.source+"."+p.seat);
$&`]]);
host("kernel",[
  ['p.general?.name ?? ""','mengKey(p.general)'],['row.map(h=>h.name)','row.map(mengKey)'],
  ['heroes.set("",0);',`$&
heroes.set(key1462,4);
function mengKey(h:Game["players"][number]["general"]){
  if(isMeng(h))return key1462;
  requireRule(!h?.versionKey && h?.name!=="孟获" && h?.name!==key1462,"meng profile");
  return h?.name??"";
}
function mengFlags(g:Game,q:Game["prompt"]){
  const f=[...g.turn.flags,...g.mengLedger];
  if(q?.kind==="pick" && q.title==="再起")f.push("meng.offer");
  if(!g.result && g.stack.some(r=>r.kind==="invasionEnd" && isMeng(g.players[r.source].general)))f.push("meng.active");
  if(!g.result && g.stack.some(r=>r.kind==="target" && isMeng(g.players[r.use.target!]?.general) &&
    g.scenario.cards[r.use.card].name==="南蛮入侵"))f.push("meng.pending");
  if(f.includes("meng.active") && !g.resolving.some(id=>g.scenario.cards[id].name==="南蛮入侵"))
    f.push("meng.taken");
  if(!g.result && g.stack.some(r=>r.kind==="mengSource"))f.push("meng.selecting");
  return f;
}
function mengCheck(s:Frame,t:Frame,c:Command){
  const i=s.people.findIndex(p=>p.general===key1462);
  const start=c.kind===2 && c.costs.some(id=>catalog[id][0]==="南蛮入侵") &&
    (!c.name || c.name==="南蛮入侵") && i>=0 && i!==s.actor && s.people[i].life===0;
  const raid=start || s.flags.includes("meng.active");
  const ongoing=t.resolving.some(id=>catalog[id][0]==="南蛮入侵");
  const active=t.flags.includes("meng.active"),closed=t.flags.includes("meng.closed");
  const claimed=t.transfers.some(m=>m.src===2 && m.dst>=3 && (m.dst-3)%4===0 && catalog[m.id][0]==="南蛮入侵");
  const selecting=t.flags.includes("meng.selecting");
  requireRule((start || s.flags.includes("meng.selecting"))===(t.flags.includes("meng.source")||selecting) &&
    (!selecting || (active && t.flags.includes("meng.pending") && !t.flags.includes("meng.source"))) && (!closed || (raid && !ongoing)) &&
    active===(raid && !closed && !t.result) &&
    t.flags.includes("meng.taken")===(active && !ongoing) &&
    (!active || ongoing || claimed || s.flags.includes("meng.taken")),"raid owner");
  const pending=t.flags.includes("meng.pending"),immune=t.flags.includes("meng.immune");
  requireRule(!(pending && immune) && (!pending || t.flags.includes("meng.active")) &&
    (t.result!==0 || (start || s.flags.includes("meng.pending"))===(immune || pending)),"immune");
  for(const f of t.flags.filter(x=>x.startsWith("meng.hit."))){
    const victim=Number(f.split(".")[3]);
    requireRule(raid && i!==victim && f==="meng.hit."+i+"."+victim &&
      t.people[victim]?.changes.some(d=>d.kind===0),"raid damage");
  }
  const chosen=s.flags.includes("meng.offer") && c.kind===0 && c.choice===0;
  requireRule(chosen===t.flags.includes("meng.reveal"),"replacement draw");
  if(!chosen)return;
  const p=s.people[i],ids=t.transfers.filter(m=>m.src===deck && m.dst===table).map(m=>m.id);
  const {heal,gain}=splitReveal(ids,id=>catalog[id][2]===1);
  requireRule(s.phase===2 && i===s.actor && i===s.owner && s.prompt===2 && p.life===0 &&
    ids.length===revealCount(p.general,p.hp,p.cap,"draw") && ids.length>0 &&
    t.people[i].hp===p.hp+heal.length && !t.transfers.some(m=>m.src===deck && m.dst===hand(i)) &&
    ids.every(id=>t.transfers.some(m=>m.id===id && m.src===table &&
      m.dst===(gain.includes(id)?hand(i):trash))),"reveal routes");
}`],
  ['flags:g.turn.flags,','flags:mengFlags(g,q),'],
  ['requireRule(scheduled(before,next)','mengCheck(before,next,c);\n  $&']]);
patch("engine/model.ts",[
  ['  transfers: Transfer[];','  mengLedger: string[];\n$&'],
  ['  | { kind: "time";','  | { kind: "mengSource"; actor: Seat }\n$&'],
  ['{ type: "skill"; actor: Seat; name: string }',
    '{ type: "skill"; actor: Seat; name: string; origin?: ReturnType<typeof import("./abilities/msgs-1462.ts").mengCue>["origin"] }']]);
patch("engine/cards.ts",[['export type General = {','$&\n  readonly versionKey?:string;\n  readonly revision?:number;']]);
writeFileSync(root+"tsconfig.json",JSON.stringify({extends:"../tsconfig.json",
  compilerOptions:{allowImportingTsExtensions:true},include:["engine/**/*.ts","standard/**/*.ts"]}));
