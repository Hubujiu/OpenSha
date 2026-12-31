import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {newMatch,submit,trySubmit,chooseBotAction,perspective} from '../../engine/index.ts';
import {project} from '../../engine/kernel.ts';
import {hand,trash,deck} from '../../engine/movement.ts';
import {attackRange,distance} from '../../engine/rules.ts';
import {identity} from '../../standard/identity.ts';
import {pilotIdentity} from '../../standard/hero-pilot.ts';
import {heroScenarioById,ruleEdition,installedIdentity} from '../../standard/unified-identity.ts';
import {distanceFlag,distanceScope} from '../../engine/skill-dsl/collection-book.ts';
import {balance} from '../../engine/skill-dsl/reserve-book.ts';
import {singleBatch} from '../../engine/skill-dsl/refunds.ts';
import {adjusted} from '../../engine/skill-dsl/staged-book.ts';
import {outcomeOf} from '../../engine/abilities/private-compare.ts';

// Only a public view can select a command. Inspect the resulting private
// state in the verifier, never to change an input or steer a decision.
function play(scenario,seed,revision,select){
  let match=newMatch(scenario,seed);
  const selections=[];
  for(let n=0;n<revision;n++){
    const g=match.state,q=g.prompt;
    assert(q&&g.revision===n,'Prefix no longer reaches the reviewed choice');
    const view=perspective(g,q.actor);
    const action=select(view,n)??chooseBotAction(view);
    if(q.kind==='pick'&&action.type==='choose'){
      const target=q.options[action.index]?.target;
      if(target!==undefined)selections.push({revision:n,target});
    }
    match=submit(match,action);
  }
  const {state}=match;
  assert.equal(state.revision,revision);
  return {match,state,prompt:state.prompt,selections,context:{scenario:scenario.id,seed,revision}};
}

function prefix(key,name,seed,revision){
  return play(key?pilotIdentity(5,key):identity(5),seed,revision,view=>{
    const draft=view.candidates.findIndex(h=>key?h.versionKey===key:h.name===name);
    if(view.prompt.kind==='draft'&&draft>=0)return view.actions[draft];
  });
}

function mixed(revision,{pages=[2047,2086,3670,3998,3664],seed=21,choices={},archive=false}={}){
  const table=installedIdentity(pages.map(n=>'msgs-'+n+'-classic'));
  const mode=archive?heroScenarioById(table.id.replace('pool-3-','pool-2-')):table;
  assert(mode&&ruleEdition(mode)===(archive?0:1));
  return play(mode,seed,revision,({prompt:q,actions},n)=>{
    if(Object.hasOwn(choices,n)){
      const choice=choices[n];
      const action=typeof choice==='number'?actions[choice]:actions.find(a=>a.type==='activate'&&a.name===choice);
      assert(action,'Missing public command at '+n);
      return action;
    }
    if(q.kind==='pick'&&q.title.startsWith('借兵'))return actions[0];
  });
}

function choose(match,select){
  const g=match.state;
  const action=select(perspective(g,g.prompt.actor).actions);
  assert(action,'Missing command after revision '+g.revision);
  return submit(match,action);
}
const first=actions=>actions[0];

function injury({match,state,prompt:q,context}){
  assert(q?.kind==='pick'&&q.title==='遗计'&&state.players[q.actor].general.name==='郭嘉');
  const event=state.events.findLast(e=>e.type==='damage'&&e.actor===q.actor);
  assert.equal(event?.amount,2);
  assert.equal(q.options.at(-1).label,'放弃');
  const next=choose(match,actions=>actions.at(-1)).state;
  return {page:2051,field:'nextPointAfterDecline',context:{...context,damage:event.amount,actor:q.actor},
    expected:true,actual:next.prompt?.actor===q.actor&&next.prompt?.title===q.title};
}

function participants({match,prompt:q,selections,context}){
  assert(q?.kind==='pick'&&q.title.startsWith('离间'));
  const [one,two]=selections.slice(-2);
  assert(one.revision===context.revision-2&&two.revision===context.revision-1&&one.target!==two.target);
  const duels=q.options[0].steps.filter(step=>step.kind==='duel');
  assert.equal(duels.length,1);
  const next=choose(match,first).state.prompt;
  assert.equal(next?.kind,'duel');
  assert.deepEqual([next.source,next.actor],[duels[0].source,duels[0].target]);
  return {page:3608,field:'duelDirection',context:{...context,selections:[one,two]},
    expected:{source:two.target,target:one.target},actual:{source:next.source,target:next.actor}};
}

function mandatory({match,prompt:q,context}){
  assert(q?.kind==='pick'&&q.title.startsWith('借兵'));
  const choices=q.options.map(o=>o.steps[0]);
  assert(choices.every(op=>op.kind==='recordReply'&&op.hit?.amount>0));
  const legal=choices.filter(op=>op.target!==null).map(op=>op.target);
  assert(legal.length);
  const view=perspective(match.state,q.actor);
  const skip=view.prompt.options.findIndex(o=>o.label==='放弃');
  assert.equal(skip,choices.findIndex(op=>op.target===null));
  if(skip!==-1)submit(match,view.actions[skip]);
  return {page:3667,field:'canDeclineWithTargets',context:{...context,legal},expected:false,actual:skip!==-1};
}

// Turn the raw-rank example into a real comparison where +2 changes the
// winner. Read the damage recipient independently of the comparison box.
function opponent(a,archive){
  const {state:g,context}=mixed(18,{choices:{15:1,16:2,17:0},archive});
  const {owner,target,cards,ranks,winner,loser}=g.comparison.outcome;
  assert.deepEqual([owner,target,cards],[3,1,[65,5]]);
  assert.equal(g.players[target].general.versionKey,a.versionKey);
  const [left,rank]=cards.map(id=>g.scenario.cards[id].rank);
  assert.deepEqual([left,rank,adjusted(a,rank)],[11,10,12]);
  const [reveal,reply,hit]=g.events.slice(-3);
  assert.deepEqual([reveal.type,reveal.actor,reveal.card,reply.type,reply.actor,reply.card],
    ['reveal',owner,cards[0],'reveal',target,cards[1]]);
  assert.deepEqual([ranks[0],hit.type,hit.source,hit.actor,hit.amount],[left,'damage',winner,loser,1]);
  assert.notEqual(ranks[0],ranks[1]);
  assert.deepEqual([winner,loser],ranks[0]>ranks[1]?[owner,target]:[target,owner]);
  return {page:3674,field:'privateComparisonRankAsTarget',context:{...context,owner,target,cards,rank,
    ranks,winner,damageTarget:hit.actor},expected:12,actual:ranks[1]};
}

function refill(archive){
  const {match,state:g,prompt:q,context}=mixed(51,{pages:[3998,351,228,2047,1536],seed:18,archive});
  const h=g.stack.at(-1);
  assert(q.title==='贲育 · 补牌'&&h.kind==='afterDamage');
  const held=g.players[q.actor].hand.length,source=g.players[h.source].hand.length;
  assert.deepEqual([held,source],[1,9]);
  const t=choose(match,first).state;
  const cards=t.transfers.filter(m=>m.src===deck&&m.dst===hand(q.actor)).map(m=>m.id);
  assert(cards.length>0);
  assert.deepEqual(cards,g.drawPile.slice(-cards.length).reverse());
  return {page:4000,field:'drawWhenBehind',context:{...context,held,source},expected:Math.min(source-held,5),
    actual:cards.length};
}

function range(a,archive){
  const {match,state:g,context}=mixed(9,{pages:[13676,2086,3670,3998,2475],
    choices:{5:a.key,6:2,7:2,8:2},archive});
  const p=g.players[3],note=g.collectionNotes.at(-1),card=30;
  assert.equal(p.general.versionKey,a.versionKey);
  assert.deepEqual([note.actor,note.id,note.cards],[p.seat,a.id,[51,18,65]]);
  assert(note.cards.every(id=>g.scenario.cards[id].family==='基本'&&g.discardPile.includes(id)));
  assert(g.turn.flags.includes(distanceFlag(a))&&distanceScope(a,g.turn.flags,'锦囊'));
  assert.equal(g.scenario.cards[card].name,'火杀');
  const reach=attackRange(g,p,card),gap=distance(g,p.seat,0,card);
  assert.deepEqual([reach,gap],[1,2]);
  const plays=perspective(g,p.seat).actions.filter(x=>x.type==='play'&&x.card===card);
  const targets=plays.map(x=>x.target);
  const near=plays.find(x=>x.target===2);
  assert(near);
  submit(match,near);
  const far=trySubmit(match,{...near,target:0});
  assert.equal(far.accepted,targets.includes(0));
  if(!far.accepted){
    assert.equal(far.match,match);
    assert.match(far.reason,/Illegal action at step 9/);
  }
  return {page:2476,field:'basicDistanceAfterNoTrickDiscard',
    context:{...context,family:'基本',paid:note.cards,card,reach,gap,targets},expected:true,actual:far.accepted};
}

// Branch from the same draft and opening hands. Both commands discard
// exactly the same physical card for the same recipient with fresh credit.
function refund(a,archive){
  const {match,state:g,context}=mixed(5,{pages:[13676,2086,3670,3998,2122],archive});
  const actor=3,owner=0,card=30;
  const ledger=project(g).refund;
  assert.deepEqual([ledger.program,ledger.owner,ledger.eligible,ledger.used],[a.id,owner+1,true,[]]);
  const discarded=t=>t.transfers.filter(m=>m.src===hand(actor)&&m.dst===trash).map(m=>m.id);
  const offered=t=>{
    if(t.prompt?.kind!=='pick'||t.prompt.actor!==owner)return false;
    return t.prompt.options.some(o=>o.steps.some(s=>s.kind==='refund'&&s.program===a.id&&s.accept&&
      s.owner===owner&&s.recipient===actor&&s.card===card));
  };
  const end=choose(match,actions=>actions.find(x=>x.type==='end'));
  const initial=project(end.state).refund.initial;
  assert.equal(initial,1);
  const forced=choose(end,actions=>actions.find(x=>x.type==='discard'&&x.card===card));
  assert.deepEqual(discarded(forced.state),[card]);
  const single=singleBatch(a,initial,discarded(forced.state).length,0);
  assert(single);
  assert(offered(forced.state));
  const returned=choose(forced,first).state;
  assert.deepEqual(returned.transfers.map(m=>[m.src,m.dst]),[[trash,hand(actor)],[deck,hand(owner)]]);
  assert.equal(returned.transfers[0].id,card);
  assert.deepEqual(project(returned).refund.used,[actor]);
  const activated=choose(match,actions=>actions.find(x=>x.type==='activate'&&x.name==='制衡'));
  const selected=choose(activated,first);
  const paid=choose(selected,actions=>actions.at(-2)).state;
  assert.deepEqual(discarded(paid),[card]);
  const events=paid.events.filter(e=>e.seq>g.sequence);
  assert(events.some(e=>e.type==='skill'&&e.actor===actor&&e.name==='制衡'));
  assert(events.some(e=>e.type==='discard'&&e.actor===actor&&e.card===card));
  const after=project(paid).refund;
  assert.deepEqual([after.program,after.owner,after.eligible,after.used],[a.id,owner+1,true,[]]);
  return {page:13704,field:'discardScope',context:{...context,actor,owner,card,
    compulsory:forced.state.revision,payment:paid.revision,single},
    expected:true,actual:offered(paid)};
}

export function installedWitnesses(report,catalog){
  const byPage=page=>{
    const row=report.rows.find(r=>r.reference.skillPageId===page);
    const owner=catalog.find(h=>h.versionKey===row.versionKey);
    const programs=owner.skills.find(s=>s.key===row.key).programs;
    assert.equal(programs.length,1);
    return programs[0].executable;
  };
  const cost=byPage(2476),refundRule=byPage(13704),rank=byPage(3674);
  // Preserve the previous operation checks as narrower controls.
  const {state:g}=prefix(rank.versionKey,rank.title,0,5);
  const player=g.players.find(p=>p.general?.versionKey===rank.versionKey);
  const other=g.players.find(p=>p!==player&&p.hand.length);
  const id=player.hand.find(id=>g.scenario.cards[id].rank<=11);
  assert.deepEqual([g.scenario.cards[id].rank,outcomeOf(g,other.seat,player.seat,other.hand[0],id).ranks[1]],[6,6]);
  assert.equal(balance(byPage(4000),4,8,4,0)?.draw,1);
  assert.equal(balance(byPage(4000),4,8,4)?.draw,4);
  assert.equal(distanceScope(cost,[distanceFlag(cost)],'基本'),false);
  assert.deepEqual(refundRule.batch,['compulsory','hand',1]);
  const pairs=[
    [injury(mixed(25)),injury(prefix(null,'郭嘉',1,166)),false],
    [participants(mixed(35)),participants(prefix(null,'貂蝉',0,55)),{source:0,target:1}],
    [mandatory(mixed(18)),mandatory(prefix('msgs-3664-classic','杨阜',0,47)),true],
    [opponent(rank,false),opponent(rank,true),10],
    [refill(false),refill(true),4],
    [range(cost,false),range(cost,true),false],
    [refund(refundRule,false),refund(refundRule,true),false],
  ];
  return pairs.map(([w,old,archived])=>{
    assert.equal(w.page,old.page);
    assert.deepEqual(old.actual,archived);
    const r=report.rows.find(r=>r.reference.skillPageId===w.page);
    return {...w,kind:'legal-prefix',control:{context:old.context,actual:old.actual},reference:r.reference,
      programs:r.programs,aligned:isDeepStrictEqual(w.expected,w.actual)};
  });
}
