import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {trialWitnesses} from './witnesses.mjs';
import {deck,hand,gear,table,trash} from '../../engine/movement.ts';
import {command,project} from '../../engine/kernel.ts';
import {newMatch,submit,encode} from '../../engine/match.ts';
import {chooseBotAction} from '../../engine/bot.ts';
import {perspective} from '../../engine/view.ts';
import {challengePrograms} from '../../engine/skill-dsl/installed.ts';
import {poolKeys} from '../../content/installed-pool.ts';
import {installedIdentity} from '../../standard/unified-identity.ts';

function trial(...rules){
  const {versionKey}=rules[0];
  return {additions:[versionKey],checks:[{versionKey,installed:false,profile:{skills:rules.map(a=>a.key)},
    compiled:rules.map(a=>({key:a.key,executables:[a]}))}]};
}

// Run an existing price-based challenge through the new-slot observer.
// This exercises real submission, events, the projected ledger and replay
// addresses without installing an imported hero in the production catalog.
function paidMatch(seed){
  const a=challengePrograms.find(x=>!x.compare&&x.prices.some(p=>p[0]==='hp'));
  const keys=[...new Set([a.versionKey,...poolKeys])].slice(0,5);
  const trace={moves:[]},trialPlan=trial(a),book=trialWitnesses(trialPlan);
  let match=newMatch(installedIdentity(keys),seed),receipt;
  while(match.state.prompt&&trace.moves.length<600){
    const g=match.state,q=g.prompt,view=perspective(g,q.actor);
    const index=q.kind==='pick'?q.options.findIndex(o=>o.steps.some(s=>s.kind==='challenge'&&
      s.id===a.id&&s.stage==='target'&&a.prices[s.price][0]==='hp')):-1;
    const action=view.actions.find(x=>x.type==='activate'&&x.name===a.key)||
      view.actions.find(x=>x.type==='choose'&&x.index===index)||chooseBotAction(view);
    match=submit(match,action);
    trace.moves.push({action:command(action),next:project(match.state)});
    book.record(g,action,match.state,trace);
    if(!receipt&&book.has(a.key))receipt={g,action,after:match.state,trace:{moves:trace.moves.slice()}};
  }
  assert(match.state.result);
  const seats=match.state.players.map(p=>p.general.versionKey);
  const game={seed,keys,seats,steps:trace.moves.length,sha256:createHash('sha256').update(encode(match)).digest('hex')};
  return {row:book.finish([game])[0],game,trialPlan,receipt};
}

test('a real commitment has one deterministic trace address and requires the original price and source',()=>{
  const {row,game,trialPlan,receipt}=paidMatch(1101);
  assert.deepEqual(row,paidMatch(1101).row);
  assert.equal(row.trace,1);
  assert.equal(row.sha256,game.sha256);
  assert.equal(row.hp,1);
  assert.deepEqual(receipt.trace.moves[row.revision].action,row.command);
  for(const patch of [
    r=>r.trace.moves.at(-2).action.name+='/foreign',
    r=>r.trace.moves.at(-1).next.people[row.actor].changes=[],
    r=>r.trace.moves.at(-1).next.people[row.target].changes=[],
    r=>r.trace.moves.at(-1).next.people[row.target].changes[0].amount++,
    r=>r.after.events.find(e=>e.seq>row.event&&e.type==='damage').source=row.target,
    r=>r.after.events.find(e=>e.seq>row.event&&e.type==='damage').amount++,
    r=>r.after.events.find(e=>e.seq===row.event).origin.versionKey+='/foreign',
    r=>r.after.events.find(e=>e.seq===row.event).origin.sourceId='sk-100',
    r=>r.after.events.find(e=>e.seq===row.event).origin.branchId='weapon',
    r=>r.after.events.find(e=>e.seq===row.event).actor++,
  ]){
    const r=structuredClone(receipt),book=trialWitnesses(trialPlan);
    patch(r);
    book.record(r.g,r.action,r.after,r.trace);
    assert.throws(()=>book.finish([game]),/Missing real skill witness/);
  }
});

// Small transition fixtures let us remove one item from an otherwise valid
// receipt. No fixtures are read by play.mjs or used to satisfy admission.
const versionKey='msgs-700001-classic';
const skill=(id,fields)=>({versionKey,id,key:versionKey+'/sk-'+id,...fields});
const demand=skill(1,{point:'recruit',value:'魏',conditions:[
  {fact:'lord',allowed:['yes']},{fact:'need',allowed:['evade']},
]});
const draw=skill(2,{point:'injured',title:'补牌',blocks:[[['drawTo','recipient','maxHp',5]]]});
const swap=skill(3,{point:'retrial',announce:'改判',value:'discard',conditions:[{fact:'zone',allowed:['equipment']}]});
const origin=a=>({versionKey,skillId:'sk-'+a.id,sourceId:'printed',branchId:a.point==='retrial'?'retrial':'draw'});
const sampleSeats=[versionKey,'msgs-700002-classic'];
const sampleGame={seed:8,keys:sampleSeats,seats:sampleSeats,steps:3,sha256:'a'.repeat(64)};
function sample(a){
  const response=a===demand,actor=response?1:0;
  const players=[{role:'主公',general:{versionKey,skills:[a.key]}},
    {hand:[8],maxHp:2,general:{versionKey:'msgs-700002-classic',faction:'魏'}}];
  const printed={actor:0,name:a.title??a.announce,origin:origin(a)};
  const steps=a===swap?[{kind:'swapJudge',actor:0,name:a.announce,queryId:a.id,card:9,old:2,obtain:false}]:
    [{kind:'logSkill',...printed},{kind:'eventCondition',id:a.id,actor:0,block:0,index:0,recipient:1}];
  const prompt=response?{actor,kind:'assist',request:{kind:'evade',actor:0}}:{actor,kind:'pick',options:[{steps}]};
  const event=response?{type:'skill',actor:0,name:a.key}:{type:'damage',actor:0,amount:2};
  const g={players,prompt,drawPile:[9,10],discardPile:[],revision:1,seed:8,sequence:10,events:[{seq:10,turn:1,...event}]};
  const action=response?{actor,at:1,type:'respond',card:9}:{actor,at:1,type:'choose',index:0};
  const after={seed:8,revision:2,events:response?[{type:'respond',actor:1,card:9,seq:11}]:
    [{type:'skill',...structuredClone(printed),seq:11,turn:1},...a===draw?[{type:'draw',actor:1,amount:1,seq:12}]:[]]};
  const transfers=response?[{id:9,src:hand(1),dst:table}]:a===draw?[{id:9,src:deck,dst:hand(1)}]:
    [{id:2,src:table,dst:trash},{id:9,src:gear(0),dst:table}];
  const next={revision:2,people:players.map(p=>({general:p.general.versionKey})),transfers};
  const previous=command({type:'activate',actor:0,at:0,name:a.key});
  const trace={moves:[{action:previous},{action:command(action),next}]};
  return {g,action,after,trace,next};
}
function record(book,{g,action,after,trace}){book.record(g,action,after,trace);}

test('every added initial slot is mandatory, including a single input with no title or announcement',()=>{
  const rules=[demand,draw,swap];
  for(const omitted of rules){
    const book=trialWitnesses(trial(...rules));
    for(const rule of rules.filter(a=>a!==omitted))record(book,sample(rule));
    assert.throws(()=>book.finish([sampleGame]),e=>e.message.includes(omitted.key));
    record(book,sample(omitted));
    assert.deepEqual(book.finish([sampleGame]).map(w=>w.key),rules.map(a=>a.key));
  }
  assert.throws(()=>trialWitnesses(trial(demand)).finish([sampleGame]),/Missing real skill witness/);
  assert.throws(()=>trialWitnesses(trial(skill(4,{point:'unknown'}))).finish([sampleGame]),/Missing real skill witness/);
  for(const patch of [
    c=>c.compiled.pop(),c=>c.compiled[0].executables.pop(),
    c=>c.compiled[1].executables[0].versionKey+='x',c=>c.compiled[0].executables[0].key=draw.key,
  ]){
    const partial=structuredClone(trial(demand,draw));
    patch(partial.checks[0]);
    assert.throws(()=>trialWitnesses(partial));
  }
  assert.throws(()=>trialWitnesses(trial(demand,demand)));
  const installed=trial(demand);
  installed.checks[0].installed=true;
  assert.throws(()=>trialWitnesses(installed));
  assert.deepEqual(trialWitnesses({...installed,additions:[]}).finish([sampleGame]),[]);
});

test('a recruited reply needs the right request, role, faction, fresh response and physical cost',()=>{
  for(const patch of [
    r=>r.trace.moves[0].action.name+='x',r=>r.g.events[0].actor=1,r=>r.g.players[0].general.skills=[],
    r=>r.g.players[0].role='忠臣',r=>r.g.players[1].general.faction='吴',
    r=>r.g.prompt.request.called=true,r=>r.g.prompt.request.kind='duel',
    r=>r.after.events[0].seq=10,r=>r.after.events[0].actor=0,
    r=>r.after.events[0].card++,r=>r.next.transfers[0].src=hand(0),r=>r.next.transfers=[],
    r=>r.next.transfers.unshift({id:2,src:table,dst:trash}),
  ]){
    const sampleRow=sample(demand),book=trialWitnesses(trial(demand));
    patch(sampleRow);
    record(book,sampleRow);
    assert(!book.has(demand.key));
  }
  const book=trialWitnesses(trial(demand));
  record(book,sample(demand));
  const [row]=book.finish([{...sampleGame,seed:7},sampleGame]);
  assert.deepEqual([row.trace,row.actor,row.helper,row.command.actor,row.cards],[2,0,1,1,[9]]);
});

test('a damage choice cannot credit a stale, empty, unrelated or uncommitted draw',()=>{
  for(const patch of [
    r=>r.g.events=[],r=>r.g.events[0].actor=1,r=>r.g.events[0].amount=0,
    r=>r.g.players[1].hand.push(11),r=>r.g.players[1].maxHp++,r=>r.g.drawPile=[],
    r=>r.after.events[0].seq=10,r=>r.after.events[1].amount=0,r=>r.after.events[1].actor=0,
    r=>r.after.events.pop(),r=>r.next.transfers[0].dst=hand(0),r=>r.next.transfers[0].src=trash,
    r=>r.g.prompt.options[0].steps[1].id++,r=>r.g.prompt.options[0].steps[0].origin.skillId='sk-3',
  ]){
    const r=sample(draw),book=trialWitnesses(trial(draw));
    patch(r);record(book,r);
    assert(!book.has(draw.key));
  }
});

test('retrial needs both movements, its declared zone and the selected query',()=>{
  for(const patch of [
    r=>r.next.transfers.reverse(),r=>r.next.transfers.pop(),r=>r.next.transfers.shift(),r=>r.next.transfers[1].src=hand(0),
    r=>r.next.transfers[1].src=gear(1),r=>r.next.transfers[0].dst=hand(0),
    r=>r.g.prompt.options[0].steps[0].queryId++,r=>r.g.prompt.options[0].steps[0].obtain=true,
  ]){
    const r=sample(swap),book=trialWitnesses(trial(swap));
    patch(r);record(book,r);
    assert(!book.has(swap.key));
  }
});

test('duplicate seeds, stale commands and foreign trace ownership fail admission',()=>{
  for(const patch of [
    r=>r.after.seed++,r=>r.after.revision++,r=>r.next.revision++,
    r=>r.trace.moves[1].action.choice++,r=>r.next.people[0].general+='x',
  ]){
    const r=sample(draw);
    patch(r);
    assert.throws(()=>record(trialWitnesses(trial(draw)),r));
  }
  const book=trialWitnesses(trial(draw));
  record(book,sample(draw));
  for(const games of [[sampleGame,sampleGame],[{...sampleGame,keys:[]}],[{...sampleGame,seats:[...sampleSeats].reverse()}],
    [{...sampleGame,steps:1}],[{...sampleGame,seed:7}]])
    assert.throws(()=>book.finish(games));
});

function attacked(a){
  const r=sample(a);
  r.g.events[0].source=1;
  r.g.scenario={cards:{11:{name:'杀'}}};
  r.trace.moves[0]={action:command({at:0,actor:1,type:'play',card:11,target:0}),
    next:{resolving:[11],transfers:[{id:11,src:hand(1),dst:table}],people:[{changes:[{kind:0,amount:2}]}]}};
  return r;
}

test('taking a hidden card requires an actual transfer from the damage source',()=>{
  const take=skill(4,{point:'injured',title:'取牌'});
  const r=attacked(take);
  r.g.prompt.options[0].steps[1]={kind:'take',actor:0,target:1,card:null,obtain:true};
  r.after.events.push({type:'take',actor:0,target:1,card:null,obtain:true,seq:12});
  r.next.transfers=[{id:8,src:hand(1),dst:hand(0)}];
  const book=trialWitnesses(trial(take));
  record(book,r);
  const [row]=book.finish([sampleGame]);
  assert.deepEqual(row.cards,[8]);
  assert.deepEqual(row.attack,{source:1,card:11,claimed:false});
  for(const patch of [
    x=>x.g.events[0].source=0,x=>x.after.events[1].obtain=false,
    x=>x.trace.moves[0].action.actor=0,x=>x.trace.moves[0].action.targets=[],
    x=>x.trace.moves[0].next.people[0].changes[0].amount++,
    x=>x.next.transfers[0].src=deck,x=>x.next.transfers[0].dst=trash,
  ]){
    const copy=structuredClone(r),bad=trialWitnesses(trial(take));
    patch(copy);record(bad,copy);
    assert(!bad.has(take.key));
  }
});

test('a claim and draw require the attack material, its recovery and then the draw',()=>{
  const claim=skill(6,{point:'injured',title:'回收',
    blocks:[[['announce','draw'],['claim','availableCosts'],['draw','owner',1,0]]]});
  const r=attacked(claim);
  r.g.prompt.options[0].steps.splice(1,1,{kind:'gain',actor:0,card:11},{kind:'draw',actor:0,count:1});
  r.after.events.push({type:'draw',actor:0,amount:1,seq:12});
  r.next.transfers=[{id:11,src:table,dst:hand(0)},{id:75,src:deck,dst:hand(0)}];
  const book=trialWitnesses(trial(claim));
  record(book,r);
  const [row]=book.finish([sampleGame]);
  assert.deepEqual(row.cards,[75]);
  assert.deepEqual(row.attack,{source:1,card:11,claimed:true});
  for(const patch of [
    x=>x.trace.moves[0].action.costs=[],x=>x.trace.moves[0].action.name='杀',
    x=>x.trace.moves[0].action.stamp++,x=>x.trace.moves[0].next.resolving=[],
    x=>x.trace.moves[0].next.transfers[0].dst=trash,x=>x.g.scenario.cards[11].name='闪',
    x=>x.g.prompt.options[0].steps[1].card++,x=>x.g.prompt.options[0].steps[1].actor=1,
    x=>x.g.prompt.options[0].steps[2].count++,
    x=>x.g.prompt.options[0].steps.reverse(),x=>x.g.prompt.options[0].steps.splice(1,1),
    x=>x.next.transfers[0].id++,x=>x.next.transfers[0].dst=hand(1),
    x=>x.next.transfers.reverse(),x=>x.next.transfers.shift(),x=>x.next.transfers.pop(),
  ]){
    const copy=structuredClone(r),bad=trialWitnesses(trial(claim));
    patch(copy);record(bad,copy);
    assert(!bad.has(claim.key));
  }
});

test('a comparison needs both reveals, both payments and the completed damage clause',()=>{
  const duel=skill(5,{title:'拼点',timing:'play',compare:{settle:'payment'},announce:['win','not-win'],
    body:[['notWin',[['damage','target','owner',1]]]]});
  const r=sample(duel);
  r.g.revision=3;
  r.g.prompt.actor=1;
  r.g.prompt.options[0].steps=[{kind:'challenge',id:duel.id,actor:0,stage:'peer',target:1,first:8,card:9}];
  r.action={actor:1,at:3,type:'choose',index:0};
  r.after.revision=r.next.revision=4;
  r.after.events[0].origin.branchId='not-win';
  r.after.events.push({type:'reveal',seq:12,actor:0,card:8},{type:'reveal',seq:13,actor:1,card:9},
    {type:'damage',seq:14,actor:0,source:1,amount:1});
  r.next.people[0].changes=[{kind:0,amount:1}];
  r.next.transfers=[{id:8,src:hand(0),dst:trash},{id:9,src:hand(1),dst:trash}];
  r.trace.moves.splice(1,1,...[1,2].map(at=>({action:command({actor:0,at,type:'choose',index:0})})),
    {action:command(r.action),next:r.next});
  const book=trialWitnesses(trial(duel));
  record(book,r);
  const [row]=book.finish([{...sampleGame,steps:5}]);
  assert.deepEqual([row.actor,row.command.actor,row.cards],[0,1,[8,9]]);
  for(const patch of [
    x=>x.trace.moves[0].action.name+='x',x=>x.after.events[1].actor=1,x=>x.after.events[2].card=8,
    x=>x.next.transfers.reverse(),x=>x.next.transfers.shift(),x=>x.next.transfers.pop(),x=>x.next.transfers[1].src=hand(0),
    x=>x.after.events[3].seq=13,
    x=>x.next.people[0].changes=[],x=>x.next.people[0].changes[0].amount++,
    x=>x.after.events[0].origin.branchId='win',x=>x.after.events[3].source=0,
    x=>x.after.events[3].amount++,x=>x.after.events[3].actor=1,x=>x.after.events.pop(),
  ]){
    const copy=structuredClone(r),bad=trialWitnesses(trial(duel));
    patch(copy);record(bad,copy);
    assert(!bad.has(duel.key));
  }
});
