import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,legalActions,trySubmit} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {xcVersion,muzhenKey} from "../engine/abilities/xc-binding.ts";
const mode=pilotIdentity(5,xcVersion),hash=x=>createHash("sha256").update(x).digest("hex"),start=Date.now();
const own=(i,z)=>z===3+4*i||z===4+4*i,hand=i=>3+4*i,gear=i=>4+4*i;
function game(seed,strategy){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},owner,seen=new Set(),rows=[],cancelled=new Set(),voices=[],debtVoiceTurns=new Set(),restores=0,retained=0,invalid=0,stale=0,privacy=0,offered=0;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,p=g.players[q.actor],acts=legalActions(g),v=perspective(g,q.actor),s=project(g),x=s.pilot.xc;
  let choice=chooseBotAction(v);
  if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===xcVersion);if(i>=0){choice=acts[i];owner=q.actor;}}
  if(q.kind==="play"&&owner!==undefined){
   if(q.actor===owner){const weapon=(strategy==="seek-use"&&!p.equipment.weapon||strategy==="seek-gear"&&!Object.keys(p.equipment).length)&&acts.find(x=>x.type==="play"&&g.scenario.cards[x.card].effect.kind==="equipment"&&(strategy==="seek-gear"||g.scenario.cards[x.card].effect.slot==="weapon"));const a=acts.find(x=>x.type==="activate"&&x.name===muzhenKey);if(weapon)choice=weapon;else if(a)choice=a;}
   else if(g.players[owner].life==="alive"){
    const face=a=>a.as??g.scenario.cards[a.card].name;
    const borrow=strategy==="seek-use"?acts.find(a=>a.type==="play"&&a.target===owner&&face(a)==="借刀杀人"):undefined;
    const rescue=strategy==="seek-use"&&g.players[owner].hand.some(id=>g.scenario.cards[id].name==="桃")?acts.find(a=>a.type==="play"&&a.target!==null&&a.target!==owner&&g.players[a.target].hp<=1&&["杀","火杀","雷杀","决斗"].includes(face(a))):undefined;
    const a=borrow??rescue??acts.find(a=>a.type==="play"&&a.target===owner&&["过河拆桥","杀","火杀","雷杀","决斗"].includes(face(a)));
    if(borrow||rescue)console.log("xc-use-opportunity "+JSON.stringify({seed,revision:g.revision,borrow:!!borrow,rescue:!!rescue,owner,action:a}));
    if(a)choice=a;
   }
  }
  if(q.kind==="evade"||q.kind==="duel"||q.kind==="counter"||q.kind==="borrow"||q.kind==="rescue"){if(q.actor===owner){const a=acts.find(a=>a.type==="respond");if(a){choice=a;if(q.kind==="borrow"||q.kind==="rescue")console.log("xc-use-submitted "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,owner,action:a}));}}}
  if(q.kind==="pick"){
   const take=q.options.findIndex(o=>o.steps[0]?.kind==="take"&&o.steps[0].target===owner&&!o.steps[0].obtain&&o.steps[0].card!==null&&Object.values(g.players[owner].equipment).includes(o.steps[0].card));
   if(take>=0)choice=acts[take];
   if(x?.menu.length){
    const named=x.menu.find(Boolean),stage=named.stage;
    const cold=restore(mode,encode(m));assert.deepEqual(project(cold.state),s);m=cold;restores++;
    assert.equal(trySubmit(m,{type:"choose",actor:q.actor,index:q.options.length,at:g.revision}).accepted,false);invalid++;
    const spectator=perspective(g,(q.actor+1)%g.players.length);assert.equal(spectator.prompt.options.length,0);assert.equal(spectator.actions.length,0);assert.ok(!("xc" in spectator));privacy++;
    assert.equal(q.title.startsWith("固营"),stage==="compensate"||stage==="pay");
    if(stage==="compensate"){
     assert.equal(q.actor,g.turn.seat);assert.notEqual(q.actor,owner);assert.ok(x.held);
     const prefer=g.scenario.cards[x.held.card].family==="装备"?"return":strategy==="return-first"&&!seen.has("return")?"return":!seen.has("give")?"give":"return";
     const i=x.menu.findIndex(o=>o?.stage==="compensate"&&o.choice===prefer);choice=acts[i>=0?i:0];offered++;if(strategy==="seek-gear"&&x.menu.length===1&&x.menu[0].choice==="return")seen.add("only-return");
    }else if(stage==="pay"){assert.equal(q.actor,owner);choice=acts[0];
     if(strategy==="seek-gear"){
      const equipment=Object.values(g.players[owner].equipment);
      const preferred=x.menu.findIndex(m=>m&&(m.stage==="placeCard"&&equipment.length||m.stage==="placeTarget"&&equipment.includes(m.card)||m.stage==="placeDone"&&g.players[m.target].hand.length===0));
      if(preferred>=0)choice=acts[preferred];
     }}
    else{
     assert.equal(q.actor,owner);choice=acts[0];
     if(x.menu.at(-1)===null&&!cancelled.has(stage)){
      const old=JSON.stringify(project(m.state)),branch=submit(m,acts.at(-1)),f=project(branch.state);
      assert.equal(JSON.stringify(project(m.state)),old);assert.equal(f.pilot.xc.debt,x.debt);assert.equal(f.pilot.xc.usedTurn,x.usedTurn);
      assert.deepEqual(f.flags,s.flags);assert.equal(f.transfers.length,0);assert.deepEqual(project(restore(mode,encode(branch)).state),f);
      assert.equal(trySubmit(branch,choice).accepted,false);cancelled.add(stage);
      assert.ok(!branch.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===xcVersion));
      const prefix={initial:trace.initial,moves:[...trace.moves,{action:command(acts.at(-1)),next:f}]},raw=JSON.stringify(prefix)+"\n",filename="xc-cancel-"+seed+"-"+strategy+"-"+stage+".trace.ndjson";
      if(process.argv.includes("--capture")){const work=resolve(fileURLToPath(new URL("../",import.meta.url)),".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,filename),raw);}
      console.log("xc-cancel-prefix "+JSON.stringify({seed,strategy,stage,revision:g.revision,moves:prefix.moves.length,file:filename,sha:hash(raw)}));
     }
    }
   }
  }
  const old=m.state,bytes=JSON.stringify(project(old)),c=command(choice);
  try{m=submit(m,choice);checkState(m.state);assert.equal(JSON.stringify(project(old)),bytes);retained++;}
  catch(error){console.log("xc-error "+JSON.stringify({seed,strategy,revision:g.revision,prompt:q.kind,choice,x,error:String(error)}));throw error;}
  const n=m.state,t=project(n),nx=t.pilot.xc;
  if(x?.menu.length){assert.equal(trySubmit(m,choice).accepted,false);stale++;}
  const expectedVoice=[];
  if(nx){assert.equal(nx.owner,owner);for(const r of nx.receipts){
   if(r.kind==="give"||r.kind==="return")expectedVoice.push([r.actor,"sk-2902",r.kind]);
   if(r.kind==="pay"&&!debtVoiceTurns.has(r.turn)){debtVoiceTurns.add(r.turn);expectedVoice.push([r.actor,"sk-2902","debt"]);}
   if(r.kind==="gift"||r.kind==="place")expectedVoice.push([r.actor,"sk-2903",r.kind==="gift"?"give":"place"]);
   seen.add(r.kind);
   if(r.kind==="track")assert.ok(t.transfers.some(m=>m.id===r.card&&m.dst===2&&own(owner,m.src)));
   if(r.kind==="hold"){assert.ok(t.resolving.includes(r.card));assert.equal(nx.held.card,r.card);seen.add("hold-"+nx.held.kind);console.log("xc-hold-source "+JSON.stringify({seed,revision:g.revision,held:nx.held,prompt:q.kind,title:q.title??null,choice}));}
   if(r.kind==="give"){assert.ok(t.transfers.some(m=>m.id===r.card&&m.src===2&&m.dst===1));assert.ok(t.transfers.some(m=>m.id===r.ids[0]&&own(r.target,m.src)&&m.dst===hand(owner)));}
   if(r.kind==="return"){assert.ok(t.transfers.some(m=>m.id===r.card&&m.src===2&&m.dst===hand(owner)));if(g.scenario.cards[r.card].family==="装备"){assert.ok(t.transfers.some(m=>m.id===r.card&&m.src===hand(owner)&&m.dst===2));seen.add("return-equipment");}}
   if(r.kind==="gift"){assert.equal(r.ids.length,2);assert.ok(r.ids.every(id=>t.transfers.some(m=>m.id===id&&own(owner,m.src)&&m.dst===hand(r.target))));assert.ok(t.transfers.some(m=>m.id===r.card&&m.src===gear(r.target)&&m.dst===hand(owner)));}
   if(r.kind==="place"){if(strategy==="seek-gear"&&r.src===gear(owner))seen.add("gear-place");assert.ok(t.transfers.some(m=>m.id===r.card&&m.dst===gear(r.target)));assert.ok(r.ids.every(id=>t.transfers.some(m=>m.id===id&&m.src===hand(r.target)&&m.dst===hand(owner))));if(!r.ids.length)seen.add("empty-place");}
   if(r.kind==="pay")assert.ok(t.transfers.some(m=>m.id===r.card&&own(owner,m.src)&&m.dst===1));
   rows.push({...r,revision:g.revision,physical:t.transfers.filter(m=>m.id===r.card||r.ids.includes(m.id)),beforeDebt:x?.debt??0,afterDebt:nx.debt});
  }}
  const actualVoice=n.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===xcVersion).map(e=>{assert.equal(e.origin.sourceId,"printed");return [e.actor,e.origin.skillId,e.origin.branchId];});
  assert.deepEqual(actualVoice,expectedVoice);for(const e of actualVoice)voices.push({revision:n.revision,turn:n.turn.number,actor:e[0],skillId:e[1],branchId:e[2]});
  trace.moves.push({action:c,next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(mode,save)),save);
 if(process.argv.includes("--capture")){const work=resolve(fileURLToPath(new URL("../",import.meta.url)),".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,"xc-"+seed+"-"+strategy+".trace.ndjson"),JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"xc-"+seed+"-"+strategy+".save.json"),save);}
 return {seed,strategy,owner,steps:trace.moves.length,winner:m.state.result,seen:[...seen],cancelled:[...cancelled],restores,retained,invalid,stale,privacy,offered,rows,voices,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
if(process.argv.includes("--fixed")){for(const [seed,strategy] of [[0,"give-first"],[1,"give-first"],[45,"seek-use"],[2,"seek-gear"]])console.log("xc-fixed "+JSON.stringify(game(seed,strategy)));}else{
const seek=process.argv.includes("--use"),gearSeek=process.argv.includes("--gear");
let found=false,tries=0;
for(let seed=0;seed<200&&tries<64;seed++){
 const g=newMatch(mode,seed).state;if(!g.draft?.pool.some(row=>row.some(h=>h.versionKey===xcVersion)))continue;
 const r=game(seed,gearSeek?"seek-gear":seek?"seek-use":"give-first");tries++;
 console.log("xc-trial "+JSON.stringify(r));
 if(gearSeek?r.winner&&r.seen.includes("gear-place"):seek?r.winner&&r.seen.includes("hold-use"):r.winner&&["gift","place","give","return","pay"].every(x=>r.seen.includes(x))){found=true;if(gearSeek&&r.seen.includes("empty-place")||seek||!gearSeek&&r.seen.includes("return-equipment"))break;}
}
console.log("xc-summary "+JSON.stringify({found,tries,elapsedMs:Date.now()-start}));
assert.ok(found,gearSeek?"No actual completed equipment-to-equipment placement":seek?"No completed real off-turn use in bounded strategy":"No real complete five-seat core five-branch game");
}
