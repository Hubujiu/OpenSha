import {cpSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const root=".nsh/h236/";
mkdirSync(root,{recursive:true});
for(const tree of ["engine","standard","formal"])
  cpSync(tree,root+tree,{recursive:true,filter:path=>!path.endsWith("/.lake")});
function patch(file,changes){
  let s=readFileSync(root+file,"utf8");
  for(const [a,b] of changes){
    assert.equal(s.split(a).length,2,file+" needs one "+a);
    s=s.replace(a,b);
  }
  writeFileSync(root+file,s);
}
patch("formal/OpenSha/Roster.lean",[
  ["def lookup (name : String) := roster.find?",`def bei : Hero := ⟨"msgs-236-classic","蜀","男",4,["仁德","激将"]⟩
def identityNames := bei.name :: names
theorem bei_distinct : identityNames.Nodup := by decide
def lookup (name : String) := (bei :: roster).find?`]]);
for(const name of ["State","Selection"]){
  const f=root+"formal/OpenSha/"+name+".lean";
  writeFileSync(f,readFileSync(f,"utf8").replaceAll("Roster.names","Roster.identityNames"));
}
patch("formal/OpenSha/Intent.lean",[
  ["def debits (s : Frame)",`def beiPick (s : Frame) (c : Command) (tagName : String) :=
  c.kind == 0 && s.prompt == 2 && s.phase == 3 && s.actor == s.owner &&
  (s.people[s.actor]?.map Person.general) == some "msgs-236-classic" &&
  s.flags.contains "rule#236-second" && !s.flags.contains "rule#236-offered" &&
  s.flags.contains (tagName ++ toString c.choice)

def debits (s : Frame)`],
  ["  else if (c.kind = 0 ∧ c.choice ∈ s.followUps)",`  else if beiPick s c "bei-wine-" then [0]
  else if beiPick s c "bei-slash-" then
    [if (s.people[s.owner]?.map (fun p => extended s p c)).getD false then 2 else 1]
  else if (c.kind = 0 ∧ c.choice ∈ s.followUps)`]]);
patch("formal/OpenSha/Kernel.lean",[
  ["def Extends (s : Frame)",`def beiLedger (s t : Frame) : Bool :=
  if (s.people[s.owner]?.map Person.general) != some "msgs-236-classic" ||
    s.turn != t.turn || s.phase != 3 || s.owner != s.actor || s.prompt != 2 then true
  else
    let gifts := t.transfers.filter fun m => m.src == 3+4*s.owner &&
      decide (3 ≤ m.dst) && (m.dst-3)%4 == 0
    let prior := s.flags.contains "rule#236-first"
    let used := s.flags.contains "rule#236-second"
    let pending := used && !s.flags.contains "rule#236-offered"
    let toSeat := fun i => "rule#236-to-" ++ toString i
    let target := ((gifts.head?.map Routing.Move.dst).getD 3 - 3) / 4
    let check := fun i => t.flags.contains (toSeat i) ==
      (s.flags.contains (toSeat i) || (!gifts.isEmpty && i == target))
    ((List.range s.people.length).all check) &&
    (t.flags.contains "rule#236-offered" == used) && (!pending || gifts.isEmpty) &&
    (t.flags.contains "rule#236-first" == (prior || !gifts.isEmpty)) &&
    (t.flags.contains "rule#236-second" == (used || decide (2 ≤ gifts.length + (if prior then 1 else 0)))) &&
    (gifts.isEmpty || (target != s.owner && !s.flags.contains (toSeat target) &&
      (s.people[target]?.map Person.life) == some 0 &&
      gifts.all (fun m => m.dst == 3+4*target)))

def Extends (s : Frame)`],
  ["e.next.book = s.book ∧","beiLedger s e.next = true ∧ e.next.book = s.book ∧"]]);
patch("formal/OpenSha/Extension.lean",[
  [").extensions.1",").extensions.2.1"]]);
const ext=root+"formal/OpenSha/Extension.lean";
writeFileSync(ext,readFileSync(ext,"utf8").replaceAll("step.extensions.2 same","step.extensions.2.2 same"));
cpSync("tools/h236/runtime.mjs",root+"engine/bei.mjs");
const mod='import {isBei,key236,recipient,crossed,offered,one} from "./abilities/msgs-236.ts";\n';
function engine(name,edits,imports=""){
  const path="engine/"+name+".ts";
  patch(path,edits);
  writeFileSync(root+path,mod+imports+readFileSync(root+path,"utf8"));
}
patch("engine/abilities/loadout.ts",[
  ['import type { Game,Player }','import {isBei,printed236} from "./msgs-236.ts";\n$&'],
  ['!!p.general?.skills.includes(skill)', '(isBei(p.general)?printed236.some(s=>s.name===skill):$&)']]);
engine("intent",[['const slots =','skills.set(key236,["仁德","激将"]);\nconst slots =']]);
engine("rules",[
  ['if (others.length && ready("仁德")','if (others.some(t=>!isBei(p.general) || !g.turn.flags.includes(recipient(t.seat))) && ready("仁德")'],
  ['function playChoices(',`export function beiChoices(g,p,names){
    const list=[];
    const inputs=names.map(as=>({as,card:g.scenario.cards.findIndex(c=>c.name===as),materials:[]})).filter(x=>x.card>=0);
    playChoices(g,p,inputs,list,false);
    return list;
  }
function playChoices(`]]);
engine("skills",[
  ['steps: [log(actor, name), { kind: "request"', 'steps: [...(isBei(p.general)?[]:[log(actor,name)]), { kind: "request"'],
  ['if (t === p && name !== "青囊"', 'if(name==="仁德" && isBei(p.general) && g.turn.flags.includes(recipient(t.seat)))continue;\n      if (t === p && name !== "青囊"'],
  ['else if (name === "仁德") {',`else if(name==="仁德" && isBei(p.general)){
      steps.splice(0,steps.length,{kind:"beiGift",actor,target,cards,at:g.revision+1});
    }else if (name === "仁德") {`]]);
engine("effects",[['case "gift":',`case "beiGift": give(g,e);break;
    case "beiAfter": after(g,e);break;
    case "beiBasic": basic(g,e);break;
    case "gift":`]],'import {give,after,basic} from "./bei.mjs";\n');
engine("game",[['emit(g, { type: "skill", actor, name: action.name });',
  'if(!isBei(g.players[actor].general))emit(g, { type: "skill", actor, name: action.name });']]);
engine("responses",[
  ['if (q.kind === "evade" || q.kind === "duel") defended(g, q);',
   'if(q.kind==="duel" && isBei(g.players[q.actor].general))cue(g,q.actor,"respond");\n  $&'],
  ['    commit(g, { actor:r.actor, target:r.target',`    if(isBei(g.players[r.actor].general)){
      const costs=reply.materials??[reply.card];
      for(const id of costs){
        processCard(g,id,detach(g,p,id,id===costs[0]));
        g.stack.push({kind:"settle",card:id});
      }
      dispatch(g,{point:"打出时",actor,card:reply.card,as:reply.as});
      const card=g.scenario.cards.findIndex(c=>c.name==="杀");
      commit(g,{actor:r.actor,target:r.target,card,as:"杀",materials:[]},false,r.actor,r.kind==="lordAttack");
      cue(g,r.actor,"use");
      return;
    }
$&`]],'import {cue} from "./bei.mjs";\n');
engine("kernel",[
  ['p.general?.name ?? ""','beiKey(p.general)'],['row.map(h=>h.name)','row.map(beiKey)'],
  ['heroes.set("",0);',`$&
heroes.set(key236,4);
function beiKey(h){
  if(isBei(h))return key236;
  requireRule(!h?.versionKey && h?.name!=="界刘备" && h?.name!==key236,"Bei profile");
  return h?.name??"";
}`],
  ['flags:g.turn.flags,',`flags:q?.kind==="pick" && q.title==="仁德 · 基本牌"?
      [...g.turn.flags,...q.options.flatMap((o,i)=>{
        const a=o.steps[0]?.as;
        return !a||a==="桃"?[]:[(a==="酒"?"bei-wine-":"bei-slash-")+i];
      })]:g.turn.flags,`],
  ['let debits:number[] = [];',`let debits:number[] = [];
  const bei=before.people[before.owner].general===key236 && before.prompt===2 &&
    before.actor===before.owner && before.phase===3 && c.kind===0;
  if(bei && before.turn===next.turn){
    const gifts=next.transfers.filter(m=>m.src===hand(before.owner) && m.dst>=3 && (m.dst-3)%4===0);
    const target=gifts.length?(gifts[0].dst-3)/4:-1;
    requireRule(!gifts.length || (target!==before.owner && before.people[target]?.life===0 &&
      !before.flags.includes(recipient(target)) && gifts.every(m=>m.dst===hand(target))),"Bei target");
    for(let i=0;i<before.people.length;i++)requireRule(next.flags.includes(recipient(i))===
      (before.flags.includes(recipient(i)) || i===target),"Bei recipient");
    const prior=before.flags.includes(one);
    requireRule(next.flags.includes(offered)===before.flags.includes(crossed) &&
      (!before.flags.includes(crossed) || before.flags.includes(offered) || !gifts.length),"Bei window");
    requireRule(next.flags.includes(one)===(prior || gifts.length>0) &&
      next.flags.includes(crossed)===(before.flags.includes(crossed) || gifts.length+Number(prior)>=2),"Bei threshold");
  }
  const bonus=bei && before.flags.includes(crossed) && !before.flags.includes(offered);`],
  ['if (c.kind === 2 && k === 3) debits',`if(bonus && before.flags.includes("bei-slash-"+c.choice))debits=[extended(before,c)?2:1];
  else if(bonus && before.flags.includes("bei-wine-"+c.choice))debits=[0];
  else if (c.kind === 2 && k === 3) debits`]]);
