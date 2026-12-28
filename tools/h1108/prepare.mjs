// Disposable host only. No writes to the registry, UI or shared rule sources.
import {cpSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const root=".nsh/h1108/";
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
lean("Roster",[["def lookup (name : String) := roster.find?",`def rong : Hero := ⟨"msgs-1108-classic","蜀","女",4,["巨象","烈刃"]⟩
def identityNames := rong.name :: names
theorem rong_unique : identityNames.Nodup := by decide
def lookup (name : String) := (rong :: roster).find?`]]);
for(const name of ["State","Selection"])lean(name,[["Roster.names","Roster.identityNames"]]);
lean("Kernel",[
  ["def advances",readFileSync("tools/h1108/ledger.lean","utf8")+"def advances"],
  ["e.next.book = s.book ∧","rongCheck s e.next e.action = true ∧ e.next.book = s.book ∧"]
]);
lean("Extension",[[".extensions.",".extensions.2."]]);
function host(name,edits){
  const path=(name.includes("/")?"../":"./")+"abilities/msgs-1108.ts";
  patch("engine/"+name+".ts",edits,
    'import {isRong,key1108,rongSkills,rongCue,canCompare,rankBranch} from "'+path+'";\n');
}
host("abilities/loadout",[['!!p.general?.skills.includes(skill)',
  '(isRong(p.general)?rongSkills.some(s=>s.name===skill):$&)']]);
host("intent",[['const slots =','skills.set(key1108,rongSkills.map(s=>s.name));\nconst slots =']]);
host("ruleset/core",[
  ['p.general?.name ?? ""','isRong(p.general)?key1108:p.general?.name ?? ""'],
  ['skills:publicSkills(p)','skills:!p.concealed && isRong(p.general)?rongSkills.map(s=>s.name):publicSkills(p)']]);
host("game",[['transfers:[], ticks:[]','rongLedger:[], $&']]);
host("use",[
  ['  g.stack.push({ kind: "time", point: useTimings[11]',`  if(e.kind==="invasion" && g.scenario.identity && g.players.some(x=>
    x.seat!==u.actor && x.life==="alive" && isRong(x.general)))openRaid(g,u);
$&`],
  ['  if ((g.scenario.training && e.kind==="invasion" && blocksRaid(t))',`  if(isRong(t.general) && e.kind==="invasion" && blocksRaid(t)){
    emit(g,{type:"skill",actor:t.seat,...rongCue("immune")});
    g.rongLedger.push("rong.immune");
  }
  if (((g.scenario.training || isRong(t.general)) && e.kind==="invasion" && blocksRaid(t))`]]);
host("effects",[
  ['case "invasionEnd": closeRaid(g,e);break;',`case "invasionEnd":{
      if(!g.scenario.identity){closeRaid(g,e);break}
      g.rongLedger.push("rong.closed");
      const p=g.players.find(x=>x.seat!==e.user && x.life==="alive" && isRong(x.general));
      if(!p)break;
      for(const id of e.ids){
        if(!g.resolving.includes(id) || g.scenario.cards[id].name!=="南蛮入侵")continue;
        settle(g,id);
        remove(g.discardPile,id);
        receive(g,p,id,1);
        g.rongLedger.push("rong.claim","rong.material."+id);
        emit(g,{type:"skill",actor:p.seat,...rongCue("claim")});
      }
      break;
    }`],
  ['      emit(g, { type: "take",',`      if(e.rong && isRong(g.players[e.actor].general))
        emit(g,{type:"skill",actor:e.actor,...rongCue(e.card===null?"hand":"gear")});
$&`]]);
host("damage",[['  if(g.scenario.training){damageTraits',`  if(g.scenario.identity && e.source!=null && isRong(g.players[e.source].general) &&
    canCompare(key1108,e.source,p.seat,!!e.slash,!!e.propagated)){
    g.rongLedger.push("rong.slash."+p.seat);
    g.stack.push({kind:"ability",name:"烈刃",actor:e.source,target:p.seat});
  }
$&`]]);
host("abilities/actions",[
  ['[show(actor,name),...(e.name==="烈刃"?[]:[flag(name)])',
    '[...(isRong(p.general) && e.name==="烈刃"?[]:[show(actor,name)]),...(e.name==="烈刃"?[]:[flag(name)])'],
  ['  if(skill==="烈刃" && won)',`  if(skill==="烈刃" && isRong(p.general)){
    if(won)g.rongLedger.push("rong.win");
    emit(g,{type:"skill",actor,...rongCue(rankBranch(left,right))});
  }
$&`],
  ['      if(opts.length)pick(g,actor,"烈刃 · 获得牌",opts);',`      if(isRong(p.general))for(const o of opts)for(const step of o.steps)if(step.kind==="take")step.rong=true;
$&`]]);
host("kernel",[
  ['p.general?.name ?? ""','rongKey(p.general)'],['row.map(h=>h.name)','row.map(rongKey)'],
  ['transfers:g.transfers','transfers:rongTransfers(g)'],
  ['heroes.set("",0);',`$&
heroes.set(key1108,4);
function rongKey(h:Game["players"][number]["general"]){
  if(isRong(h))return key1108;
  requireRule(!h?.versionKey && h?.name!=="祝融" && h?.name!==key1108,"rong profile");
  return h?.name??"";
}
// The stock routing VM has no discard-to-hand instruction. Project only the
// adjacent, checked settlement pair as a single net move. Keep both in Game.
function rongTransfers(g:Game){
  const i=g.players.findIndex(p=>isRong(p.general));
  const out:Game["transfers"]=[];
  for(const m of g.transfers){
    if(m.src!==trash || m.dst===deck){out.push(m);continue}
    const prior=out.pop();
    requireRule(i>=0 && m.dst===hand(i) && !m.bottom && prior?.id===m.id && prior.src===table &&
      prior.dst===trash && !prior.bottom && catalog[m.id][0]==="南蛮入侵" &&
      g.rongLedger.includes("rong.material."+m.id),"rong settlement");
    out.push({...m,src:table});
  }
  return out;
}
function rongFlags(g:Game,q:Game["prompt"]){
  const f=[...g.turn.flags,...g.rongLedger];
  if(!g.result)for(const e of g.stack)if(e.kind==="ability" && e.name==="烈刃")f.push("rong.wait."+e.target);
  if(!g.result)for(const e of g.stack)if(e.kind==="invasionEnd")f.push("rong.active","rong.raid."+e.card);
  if(!g.result && g.stack.some(r=>r.kind==="target" && isRong(g.players[r.use.target!]?.general) &&
    g.scenario.cards[r.use.card].name==="南蛮入侵"))f.push("rong.pending");
  if(q?.kind==="pick"){
    if(q.title==="烈刃")f.push("rong.offer","rong.opp."+q.options[0].target);
    const e=q.options[0].steps[0];
    if(q.title==="烈刃 · 拼点" && e.kind==="ability" && e.name==="比点"){
      f.push("rong.opp."+e.target);
      if(e.actor===q.actor)f.push("rong.first");
      else f.push("rong.second","rong.seal."+e.card);
    }
    if(q.title==="烈刃 · 获得牌" && e.kind==="take"){
      f.push("rong.loot","rong.opp."+e.target);
      q.options.forEach((o,n)=>{
        const r=o.steps[0];
        if(r.kind==="take")f.push("rong.take."+n+":"+(r.card??"hand"));
      });
    }
  }
  return f;
}
function rongCheck(s:Frame,t:Frame,c:Command){
  const i=s.people.findIndex(p=>p.general===key1108),p=s.people[i];
  const has=(tag:string)=>s.flags.includes("rong."+tag),now=(tag:string)=>t.flags.includes("rong."+tag);
  const start=c.kind===2 && c.costs.some(id=>catalog[id][0]==="南蛮入侵") &&
    (!c.name || c.name==="南蛮入侵") && i>=0 && i!==s.actor && p.life===0;
  const owned=start || has("active");
  requireRule(!(now("pending") && now("immune")) && (!now("pending") || now("active")) &&
    (t.result!==0 || (start || has("pending"))===(now("immune") || now("pending"))) &&
    now("active")===(owned && !now("closed") && !t.result) && (!now("closed") || owned),"rong immune");
  const belongs=(id:number)=>start?c.costs.includes(id):has("raid."+id);
  if(now("active"))requireRule((start?c.costs:s.resolving).some(id=>belongs(id) && now("raid."+id)) ||
    s.flags.some(f=>f.startsWith("rong.raid.") && t.flags.includes(f)),"rong continuity");
  if(now("closed") && t.people[i]?.life===0)
    requireRule(!t.transfers.some(m=>m.src===table && m.dst===trash && belongs(m.id)),"rong omitted");
  const gain=t.transfers.some(m=>m.src===table && m.dst===hand(i) && catalog[m.id][0]==="南蛮入侵");
  if(gain)requireRule(t.transfers.some(m=>m.src===table && m.dst===hand(i) &&
    catalog[m.id][0]==="南蛮入侵" && belongs(m.id) && now("material."+m.id)),"rong material");
  requireRule(gain===now("claim") && (!gain || (now("closed") && t.people[i].life===0)),"rong claim");
  if(now("offer")){
    const target=t.people.findIndex((_,n)=>now("opp."+n));
    requireRule(target>=0 && t.actor===i && (has("wait."+target) ||
      (now("slash."+target) && t.people[target].changes.some(x=>x.kind===0))),"rong timing");
  }
  if(!["offer","first","second","loot"].some(has))return;
  const j=s.people.findIndex((_,n)=>has("opp."+n)),q=s.people[j];
  requireRule(i!==j && p?.life===0 && q?.life===0 && c.kind===0 && s.prompt===2 &&
    s.actor===(has("second")?j:i),"rong participants");
  if(has("loot")){
    const moves=t.transfers.filter(m=>m.dst===hand(i) && (m.src===hand(j)||m.src===gear(j)));
    requireRule(moves.length===1 && has("take."+c.choice+":"+(moves[0].src===hand(j)?"hand":moves[0].id)),"rong loot");
    return;
  }
  requireRule(p.hand.length && q.hand.length,"rong empty hand");
  if(has("offer"))requireRule((c.choice===0)===now("first") && (c.choice!==0 || now("opp."+j)),"rong offer");
  else if(has("first"))requireRule(now("second") && t.actor===j && now("opp."+j) &&
    !t.transfers.length && now("seal."+p.hand[c.choice]),"rong seal");
  else{
    const a=p.hand.find(id=>has("seal."+id)),b=q.hand[c.choice];
    const paid=(n:number,id:number)=>t.transfers.some(m=>m.src===hand(n) && m.dst===trash && m.id===id);
    requireRule(a!=null && paid(i,a) && paid(j,b),"rong cost");
    const win=catalog[a][3]>catalog[b][3];
    requireRule(now("win")===win && (win || !now("loot")),"rong rank");
  }
}`],
  ['flags:g.turn.flags,','flags:rongFlags(g,q),'],
  ['requireRule(scheduled(before,next)','rongCheck(before,next,c);\n  $&']]);
patch("engine/model.ts",[
  ['  transfers: Transfer[];','  rongLedger: string[];\n$&'],
  ['{ type: "skill"; actor: Seat; name: string }',
    '{ type: "skill"; actor: Seat; name: string; origin?: ReturnType<typeof import("./abilities/msgs-1108.ts").rongCue>["origin"] }']]);
patch("engine/cards.ts",[['export type General = {','$&\n  readonly versionKey?:string;\n  readonly revision?:number;']]);
writeFileSync(root+"tsconfig.json",JSON.stringify({extends:"../tsconfig.json",
  compilerOptions:{allowImportingTsExtensions:true},include:["engine/**/*.ts","standard/**/*.ts"]}));
patch("engine/model.ts",[['{ kind: "take";','{ kind: "take"; rong?:boolean;']]);
