// Disposable host only. No writes to the registry, UI or shared rule sources.
import {cpSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const root=".nsh/h1097/";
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
lean("Roster",[["def lookup (name : String) := roster.find?",`def wolong : Hero := ⟨"msgs-1097-classic","蜀","男",3,["八阵","火计","看破"]⟩
def identityNames := wolong.name :: names
theorem wolong_unique : identityNames.Nodup := by decide
def lookup (name : String) := (wolong :: roster).find?`]]);
for(const name of ["State","Selection"])lean(name,[["Roster.names","Roster.identityNames"]]);
lean("Kernel",[
  ["def advances",readFileSync("tools/h1097/ledger.lean","utf8")+"def advances"],
  ["e.next.book = s.book ∧","wolongCheck s e.next e.action = true ∧ e.next.book = s.book ∧"]
]);
lean("Extension",[[".extensions.",".extensions.2."]]);
function host(name,edits){
  const path=(name.includes("/")?"../":"./")+"abilities/msgs-1097.ts";
  patch("engine/"+name+".ts",edits,
    'import {isWolong,key1097,wolongSkills,wolongCue,virtualArmor,convert1097} from "'+path+'";\n');
}
host("abilities/loadout",[['!!p.general?.skills.includes(skill)',
  '(isWolong(p.general)?wolongSkills.some(s=>s.name===skill):$&)']]);
host("intent",[['const slots =','skills.set(key1097,wolongSkills.map(s=>s.name));\nconst slots =']]);
host("ruleset/core",[
  ['p.general?.name ?? ""','isWolong(p.general)?key1097:p.general?.name ?? ""'],
  ['skills:publicSkills(p)','skills:!p.concealed && isWolong(p.general)?wolongSkills.map(s=>s.name):publicSkills(p)']]);

lean("Intent",[['      (c.name == "过河拆桥"',`      (c.name == "火攻" && c.kind == 2 && s.phase == 3 && s.owner == s.actor &&
        p.general == "msgs-1097-classic" && has p "火计" && red s i && p.hand.contains i) ||
      (c.name == "无懈可击" && c.kind == 6 && s.demand == 3 &&
        p.general == "msgs-1097-classic" && has p "看破" && !red s i && p.hand.contains i) ||
$&`]]);
host("rules",[
  ['id==null && g.scenario.training && has(p,"八阵")',
   'id==null && (g.scenario.training || (isWolong(p.general) && virtualArmor(p.general?.versionKey,id,false))) && has(p,"八阵")'],
  ['if(g.scenario.training)variation(g,p,id,names);',`$&
  if(isWolong(p.general) && p.hand.includes(id))variation(g,p,id,names);`]]);
patch("engine/intent.ts",[['    case "过河拆桥":',`    case "火攻": return c.kind===2 && s.phase===3 && s.owner===s.actor && has(p,"火计") &&
      convert1097(p.general,p.hand.includes(i),red,"play")===c.name;
    case "无懈可击": return c.kind===6 && s.demand===3 && has(p,"看破") &&
      convert1097(p.general,p.hand.includes(i),red,"counter")===c.name;
$&`]]);
host("game",[['transfers:[], ticks:[]','wolongLedger:[], $&']]);
host("use",[['  emit(g, { type: "play", actor, card, target: u.target, as: u.as, extra: u.extra });',`$&
  if(isWolong(p.general) && u.as==="火攻"){
    g.wolongLedger.push("wl.fire");
    emit(g,{type:"skill",actor,...wolongCue("fire")});
  }`]]);
host("responses",[['  if(g.scenario.training)dragon(g,p,reply);',`  if(q.kind==="counter" && isWolong(p.general) && reply.as==="无懈可击"){
    g.wolongLedger.push("wl.counter");
    emit(g,{type:"skill",actor,...wolongCue("counter")});
  }
$&`]]);
host("judge",[
  ['  const revealed = takeTop(g);',`$&
  const p=g.players[judge.actor];
  if(judge.reason==="八卦阵" && isWolong(p.general) &&
    virtualArmor(p.general?.versionKey,p.equipment.armor,!!judge.attack?.ignoreArmor)){
    if(revealed===null)g.wolongLedger.push("wl.empty");
    else g.wolongJudge=true;
  }`],
  ['    emit(g, { type: "judge", actor, card: revealed, name: reason });',`$&
    if(reason==="八卦阵" && g.wolongJudge && isWolong(g.players[actor].general)){
      delete g.wolongJudge;
      const branch=red?"red":"black";
      g.wolongLedger.push("wl."+branch,"wl.card."+revealed);
      emit(g,{type:"skill",actor,...wolongCue(branch)});
    }`]]);
host("kernel",[
  ['p.general?.name ?? ""','wolongKey(p.general)'],['row.map(h=>h.name)','row.map(wolongKey)'],
  ['heroes.set("",0);',`$&
heroes.set(key1097,3);
function wolongKey(h:Game["players"][number]["general"]){
  if(isWolong(h))return key1097;
  requireRule(!h?.versionKey && h?.name!=="卧龙诸葛" && h?.name!==key1097,"wolong profile");
  return h?.name??"";
}
function wolongFlags(g:Game,q:Game["prompt"]){
  const f=[...g.turn.flags,...g.wolongLedger];
  if(g.wolongJudge)f.push("wl.judging");
  if(q?.kind!=="pick")return f;
  const step=q.options[0]?.steps[0];
  if(step?.kind==="show" && isWolong(g.players[step.source].general))f.push("wl.show");
  if(!isWolong(g.players[q.actor].general))return f;
  if(q.title==="八卦阵" && g.players[q.actor].equipment.armor==null)f.push("wl.offer");
  if(q.title.startsWith("火攻 · 弃置 ")){
    f.push("wl.match","wl.suit."+["♠","♥","♣","♦"].indexOf(q.title.slice(-1)));
    q.options.forEach((o,n)=>{if(o.card!=null)f.push("wl.pay."+n+"."+o.card)});
  }
  return f;
}
function wolongCheck(s:Frame,t:Frame,c:Command){
  const has=(tag:string)=>s.flags.includes("wl."+tag),now=(tag:string)=>t.flags.includes("wl."+tag);
  const actor=s.people[s.actor]?.general===key1097;
  const fire=actor && c.kind===2 && c.name==="火攻",counter=actor && c.kind===6 && c.name==="无懈可击";
  requireRule(now("fire")===fire && now("counter")===counter &&
    (!(fire||counter) || c.costs.some(id=>t.transfers.some(m=>m.id===id && m.src===hand(s.actor) && m.dst===table))),"wolong conversion");
  const noArmor=(f:Frame)=>f.people.some(p=>p.general===key1097 && !p.slots.includes("armor"));
  const accepted=has("offer") && c.kind===0 && c.choice===0;
  const due=accepted || has("judging"), judged=now("red") || now("black");
  requireRule((!now("offer") || (noArmor(t) && t.people[t.actor]?.general===key1097)) &&
    (!accepted || (actor && noArmor(s))) && !(now("red") && now("black")) &&
    due===(judged || now("judging") || now("empty")) &&
    (!now("empty") || (!judged && !now("judging") && !s.draw.length && !s.discard.length)) &&
    (!judged || (noArmor(s) && !now("judging") && t.transfers.some(m=>m.src===table && m.dst===trash &&
      now("card."+m.id) && (catalog[m.id][2]%2===1)===now("red")))),"wolong judgment");
  if(now("match")){
    const shown=s.people[s.actor].hand[c.choice];
    requireRule(has("show") && c.kind===0 && shown!=null &&
      now("suit."+catalog[shown][2]) && t.people[t.actor]?.general===key1097,"wolong shown suit");
  }
  if(has("match") && c.kind===0 && c.choice+1<s.count)
    requireRule(actor && t.transfers.some(m=>m.src===hand(s.actor) && m.dst===trash &&
      has("pay."+c.choice+"."+m.id) && has("suit."+catalog[m.id][2])),"wolong payment");
}`],
  ['flags:g.turn.flags,','flags:wolongFlags(g,q),'],
  ['requireRule(scheduled(before,next)','wolongCheck(before,next,c);\n  $&']]);
patch("engine/model.ts",[
  ['  transfers: Transfer[];','  wolongLedger: string[]; wolongJudge?:boolean;\n$&'],
  ['{ type: "skill"; actor: Seat; name: string }',
    '{ type: "skill"; actor: Seat; name: string; origin?: ReturnType<typeof import("./abilities/msgs-1097.ts").wolongCue>["origin"] }']]);
patch("engine/cards.ts",[['export type General = {','$&\n  readonly versionKey?:string;\n  readonly revision?:number;']]);
writeFileSync(root+"tsconfig.json",JSON.stringify({extends:"../tsconfig.json",
  compilerOptions:{allowImportingTsExtensions:true},include:["engine/**/*.ts","standard/**/*.ts"]}));
