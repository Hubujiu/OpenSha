// Disposable host only. No writes to the registry, UI or shared rule sources.
import {cpSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const root=".nsh/h1753/";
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
lean("Roster",[["def lookup (name : String) := roster.find?",`def shan : Hero := ⟨"msgs-1753-classic","蜀","男",3,["享乐","放权","若愚"]⟩
def identityNames := shan.name :: names
theorem shan_unique : identityNames.Nodup := by decide
def lookup (name : String) := (shan :: roster).find?`]]);
for(const name of ["State","Selection"])lean(name,[["Roster.names","Roster.identityNames"]]);
lean("Intent",[["p.role == 0 && has p name && s.callAllowed",
  'p.role == 0 && (has p name || (name == "激将" && p.general == "msgs-1753-classic" && s.flags.contains "shan.awake")) && s.callAllowed']]);
lean("Kernel",[
  ["def advances",readFileSync("tools/h1753/ledger.lean","utf8")+"def advances"],
  ["balanced (dealing s ","shanBalanced (dealing s "],
  ["e.next.book = s.book ∧","(shanGrowth s e.next && shanCosts s e.next e.action) = true ∧ e.next.book = s.book ∧"]
],"import OpenSha.Endowment\n");
lean("Safety",[["no_revival (step.ledger","shan_no_revival (step.ledger"]]);
lean("Extension",[[".extensions.",".extensions.2."]]);
function engine(name,edits,extra=""){
  patch("engine/"+name+".ts",edits,
    'import {isShan,key1753,shanSkills,shanCue,shanAwakens,shanPayment} from "'+
    (name.includes("/")?"./":"./abilities/")+'msgs-1753.ts";\n'+extra);
}
engine("abilities/loadout",[
  ['!!p.general?.skills.includes(skill)','(isShan(p.general)?shanSkills.slice(0,3).some(s=>s.name===skill):$&)']]);
engine("abilities/filters",[['return g.scenario.training?.captain===p.seat;',
  'return g.scenario.training?.captain===p.seat || (!!g.scenario.identity && isShan(p.general) && p.role==="主公");']]);
engine("health",[['g.scenario.training?.captain===p.seat && !!p.spent',
  '(g.scenario.training?.captain===p.seat || (!!g.scenario.identity && isShan(p.general) && p.role==="主公")) && !!p.spent']]);
engine("game",[
  ['if(g.scenario.training && has(p,"放权"))','if((g.scenario.training || isShan(p.general)) && has(p,"放权"))'],
  ['  if(!checked && g.scenario.training','  if(!checked && isShan(p.general) && phase==="play" && skipPlay(g,p))return;\n$&'],
  ['  if(g.contest) contestPhase(g,p);','$&\n  if(isShan(p.general) && phase==="prepare")legacyPhase(g,p,phase);'],
  ['emit(g, { type: "skill", actor, name: action.name });','if(!isShan(g.players[actor].general))$&']
],'import {legacyPhase} from "./abilities/awakening.ts";\n');
engine("use",[['slash && g.scenario.training && indulge','slash && (g.scenario.training || isShan(t.general)) && indulge']]);
engine("abilities/awakening",[
  ['  announce(g,t.seat,"享乐");','  if(!isShan(t.general))announce(g,t.seat,"享乐");'],
  ['steps:[discardOne(p.seat,card),{kind:"target",use:{...u,taxed:true}}]',
    'steps:[discardOne(p.seat,card),...(isShan(t.general)?[{kind:"shanCue",actor:t.seat,branch:"pay"}]:[]),{kind:"target",use:{...u,taxed:true}}]'],
  ['if(opts.length)pick(g,p.seat,"享乐 · 追加基本牌",[...opts,{label:"此杀无效",steps:[cancel]}]);\n  else g.stack.push(cancel);',`const denied=isShan(t.general)?[{kind:"shanCue",actor:t.seat,branch:"void"},cancel]:[cancel];
  if(opts.length)pick(g,p.seat,"享乐 · 追加基本牌",[...opts,{label:"此杀无效",steps:denied}]);
  else g.stack.push(...denied.reverse());`],
  ['priority:t.team===p.team?2:-1,\n        steps:[discardOne(actor,card),{kind:"extraTurn",target:t.seat}]',
   'priority:isShan(p.general)?0:t.team===p.team?2:-1,\n        steps:[discardOne(actor,card),...(isShan(p.general)?[{kind:"shanCue",actor,branch:"grant"}]:[]),{kind:"extraTurn",target:t.seat}]']]);
engine("effects",[['case "legacy":legacy(g,e);break;',
  'case "shanCue":emit(g,{type:"skill",actor:e.actor,...shanCue(e.branch)});break;\n    $&']]);
engine("zones",[['export function emit(g: Game, data: EventData) {',`$&
  if(data.type==="skill" && !data.origin && isShan(g.players[data.actor]?.general)){
    if(data.name==="放权")data={...data,...shanCue("skip")};
    if(data.name==="若愚")data={...data,...shanCue("awaken")};
  }`]]);
engine("skills",[['steps: [log(actor, name), { kind: "request"', 'steps: [...(isShan(p.general)?[]:[log(actor,name)]), { kind: "request"']]);
engine("responses",[
  ['if (q.kind === "evade" || q.kind === "duel") defended(g, q);',
   'if(q.kind==="duel" && isShan(g.players[q.actor].general))emit(g,{type:"skill",actor:q.actor,...shanCue("respond")});\n  $&'],
  ['    commit(g, { actor:r.actor, target:r.target',`    if(isShan(g.players[r.actor].general)){
      const costs=reply.materials??[reply.card];
      for(const id of costs){
        processCard(g,id,detach(g,p,id,id===costs[0]));
        g.stack.push({kind:"settle",card:id});
      }
      dispatch(g,{point:"打出时",actor,card:reply.card,as:reply.as});
      const card=g.scenario.cards.findIndex(c=>c.name==="杀");
      commit(g,{actor:r.actor,target:r.target,card,as:"杀",materials:[]},false,r.actor,r.kind==="lordAttack");
      emit(g,{type:"skill",actor:r.actor,...shanCue("use")});
      return;
    }
$&`]]);
engine("intent",[['const lord = p.role === 0 && has(p,name) && s.callAllowed;',
  'const lord=p.role===0 && s.callAllowed && (has(p,name) || (name==="激将" && p.general===key1753 && s.flags.includes("shan.awake")));']]);
engine("kernel",[
  ['p.general?.name ?? ""','shanKey(p.general)'],['row.map(h=>h.name)','row.map(shanKey)'],
  ['heroes.set("",0);',`$&
heroes.set(key1753,3);
function shanKey(h){
  if(isShan(h))return key1753;
  requireRule(!h?.versionKey && h?.name!=="刘禅" && h?.name!==key1753,"shan profile");
  return h?.name??"";
}
function shanFlags(g,q){
  const f=[...g.turn.flags];
  if(g.players.some(p=>isShan(p.general)&&p.spent?.includes("若愚")))f.push("shan.awake");
  if(q?.kind==="pick"){
    if(q.title==="放权 · 跳过出牌阶段")f.push("shan.skip");
    if(q.title==="放权 · 指定额外回合"){
      f.push("shan.gift");
      q.options.forEach((o,i)=>{if(o.card!=null)f.push("shan.give."+o.target+"."+i+":"+o.card)});
    }
    if(q.title==="享乐 · 追加基本牌"){
      f.push("shan.tax");
      q.options.forEach((o,i)=>{if(o.card!=null)f.push("shan.pay."+i+":"+o.card)});
    }
  }
  return f;
}
function shanVerify(s,t,c){
  const i=t.first,used=s.flags.includes("shan.awake");
  const open=s.people.map((p,j)=>s.prompt===1 && t.prompt!==1 ?
    {life:0,hp:t.people[j].base+rule("lordBonus",t.people[j].role,s.people.length)}:p);
  const prepare=t.ticks.some((e,n)=>e.kind<2 && e.value===i &&
    t.ticks[n+1]?.kind===2 && t.ticks[n+1].value===0);
  const due=prepare && open[i].life===0 && shanAwakens(t.people[i].general,true,used,"prepare",
    open[i].hp,open.filter((p,j)=>j!==i && p.life!==2).map(p=>p.hp));
  requireRule((s.turn!==0 || !used) && t.people.some(p=>p.changes.some(d=>d.kind===5))===due &&
    t.flags.includes("shan.awake")===(used||due),"shan growth");
  const pick=c.kind===0 && s.prompt===2 && c.choice+1<s.count;
  const paid=t.transfers.filter(m=>m.src===hand(s.actor)&&m.dst===trash);
  const extra=t.ticks.filter(k=>k.kind===3);
  const living=s.people.flatMap((p,j)=>p.life===0?[j]:[]);
  const owner=s.people.findIndex(p=>p.general===key1753);
  const cost=(kind,target,m)=>shanPayment(kind,s.actor,target,living,s.people[s.actor].hand,
    m.id,catalog[m.id][1]===0,s.flags.includes("放权"));
  if(pick && s.flags.includes("shan.gift")){
    requireRule(owner===s.actor && owner===s.owner && s.phase===5 && extra.length===1 &&
      paid.length===1 && cost("grant",extra[0].value,paid[0]) &&
      s.flags.includes("shan.give."+extra[0].value+"."+c.choice+":"+paid[0].id),"shan grant");
  }else requireRule(!extra.length,"shan extra");
  if(pick && s.flags.includes("shan.tax"))requireRule(paid.some(m=>cost("pay",owner,m) &&
    s.flags.includes("shan.pay."+c.choice+":"+m.id)),"shan tax");
  if(s.flags.includes("shan.skip") && c.kind===0)
    requireRule(owner===s.actor && owner===s.owner && (c.choice===0 ?
      (s.turn===t.turn ? t.flags.includes("放权") && t.phase!==3 : !s.people[owner].hand.length) :
      s.turn===t.turn && t.phase===3 && !t.flags.includes("放权")),"shan skip");
}`],
  ["flags:g.turn.flags,","flags:shanFlags(g,q),"],
  ["for (const d of q.changes) current = nextVitals(current,d);",`if(q.changes.some(d=>d.kind===5)){
      requireRule(i===next.first && q.general===key1753 && p.life===0 && q.role===0 &&
        q.changes[0].kind===5 && q.changes[1]?.kind===2 && q.changes[1].amount===1,"shan growth ledger");
      current=trialVitals(current,q.changes[0],true);
      for(const d of q.changes.slice(1))current=nextVitals(current,d);
    }else $&`],
  ["requireRule(scheduled(before,next)",'shanVerify(before,next,c);\n  $&']
],'import {trialVitals} from "./health.ts";\n');
// A suspended subscription must observe the same roster key and printed names as Frame.rulesView.
patch("engine/ruleset/core.ts",[
  ['p.general?.name ?? ""','isShan(p.general)?key1753:p.general?.name ?? ""'],
  ['skills:publicSkills(p)','skills:!p.concealed && isShan(p.general)?shanSkills.slice(0,3).map(s=>s.name):publicSkills(p)']
],'import {isShan,key1753,shanSkills} from "../abilities/msgs-1753.ts";\n');
patch("engine/intent.ts",[['const slots =','skills.set(key1753,shanSkills.slice(0,3).map(s=>s.name));\nconst slots =']]);
