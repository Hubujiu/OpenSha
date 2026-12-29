import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {newMatch,submit,chooseBotAction,perspective} from '../../engine/index.ts';
import {identity} from '../../standard/identity.ts';
import {pilotIdentity} from '../../standard/hero-pilot.ts';
import {distanceFlag,distanceScope} from '../../engine/skill-dsl/collection-book.ts';
import {balance} from '../../engine/skill-dsl/reserve-book.ts';
import {singleBatch} from '../../engine/skill-dsl/refunds.ts';
import {adjusted} from '../../engine/skill-dsl/staged-book.ts';
import {outcomeOf} from '../../engine/abilities/private-compare.ts';

// Compact fully submitted prefixes. Draft candidates are selected by the
// requested identity, remaining actions use only the actor's public view.
function prefix(key,name,seed,revision){
  const scenario=key?pilotIdentity(5,key):identity(5);
  let match=newMatch(scenario,seed);
  const selections=[];
  for(let n=0;n<revision;n++){
    const g=match.state,q=g.prompt;
    assert(q&&g.revision===n,'Prefix no longer reaches the reviewed choice');
    const view=perspective(g,q.actor);
    const draft=view.candidates.findIndex(h=>key?h.versionKey===key:h.name===name);
    const action=g.draft&&draft>=0?view.actions[draft]:chooseBotAction(view);
    if(q.kind==='pick'&&action.type==='choose'){
      const target=q.options[action.index]?.target;
      if(target!==undefined)selections.push({revision:g.revision,target});
    }
    match=submit(match,action);
  }
  const {state}=match;
  assert.equal(state.revision,revision);
  return {match,state,prompt:state.prompt,selections,context:{scenario:scenario.id,seed,revision}};
}

function injury(){
  const {match,state,prompt:q,context}=prefix(null,'郭嘉',1,166);
  assert(q?.kind==='pick'&&q.title==='遗计'&&state.players[q.actor].general.name==='郭嘉');
  const event=state.events.findLast(e=>e.type==='damage'&&e.actor===q.actor);
  assert.equal(event?.amount,2);
  assert.equal(q.options.at(-1).label,'放弃');
  const next=submit(match,{type:'choose',at:state.revision,actor:q.actor,index:q.options.length-1}).state;
  return {page:2051,field:'nextPointAfterDecline',context:{...context,damage:event.amount,actor:q.actor},
    expected:true,actual:next.prompt?.actor===q.actor&&next.prompt?.title===q.title};
}

function participants(){
  const {prompt:q,selections,context}=prefix(null,'貂蝉',0,55);
  assert(q?.kind==='pick'&&q.title.startsWith('离间'));
  const [first,second]=selections.slice(-2);
  assert(first.revision===context.revision-2&&second.revision===context.revision-1&&first.target!==second.target);
  const duels=q.options.flatMap(o=>o.steps).filter(step=>step.kind==='duel');
  assert.equal(duels.length,1);
  return {page:3608,field:'duelDirection',context:{...context,selections:[first,second]},
    expected:{source:second.target,target:first.target},actual:{source:duels[0].source,target:duels[0].target}};
}

function mandatory(){
  const {match,state,prompt:q,context}=prefix('msgs-3664-classic','杨阜',0,47);
  assert(q?.kind==='pick'&&q.title.startsWith('借兵'));
  const choices=q.options.map(o=>o.steps[0]);
  assert(choices.every(op=>op.kind==='recordReply'&&op.hit?.amount>0));
  const legal=choices.filter(op=>op.target!==null).map(op=>op.target);
  assert(legal.length);
  const skip=choices.findIndex(op=>op.target===null);
  if(skip!==-1){
    const next=submit(match,{type:'choose',at:state.revision,actor:q.actor,index:skip}).state;
    assert.equal(next.revision,context.revision+1);
  }
  return {page:3667,field:'canDeclineWithTargets',context:{...context,legal},expected:false,actual:skip!==-1};
}

// The remaining checks compare individual host operations. Only the first
// three examples claim a reachable choice reached by a legal action prefix.
function opponent(a){
  const {state:g}=prefix(a.versionKey,a.title,0,5);
  const player=g.players.find(p=>p.general?.versionKey===a.versionKey);
  const other=g.players.find(p=>p!==player&&p.hand.length);
  const id=player.hand.find(id=>g.scenario.cards[id].rank<=11);
  assert(other&&id!==undefined);
  const rank=g.scenario.cards[id].rank;
  return {page:3674,field:'privateComparisonRankAsTarget',context:{rank},
    expected:adjusted(a,rank),actual:outcomeOf(g,other.seat,player.seat,other.hand[0],id).ranks[1]};
}

export function installedWitnesses(report,catalog){
  const byPage=page=>{
    const row=report.rows.find(r=>r.reference.skillPageId===page);
    const owner=catalog.find(h=>h.versionKey===row.versionKey);
    const programs=owner.skills.find(s=>s.key===row.key).programs;
    assert.equal(programs.length,1);
    return programs[0].executable;
  };
  const cost=byPage(2476),refund=byPage(13704);
  const legal=[injury(),participants(),mandatory()];
  const operations=[
    opponent(byPage(3674)),
    {page:4000,field:'drawWhenBehind',context:{held:4,source:8},
      expected:Math.min(8-4,5),actual:balance(byPage(4000),4,8,4)?.draw??0},
    {page:2476,field:'basicDistanceAfterNoTrickDiscard',context:{family:'基本'},
      expected:true,actual:distanceScope(cost,[distanceFlag(cost)],'基本')},
    {page:13704,field:'discardScope',context:{single:singleBatch(refund,1,1,0)},
      expected:{count:1,source:'any-discard'},actual:{count:refund.batch[2],source:refund.batch.slice(0,2).join('-')}},
  ];
  return [...legal,...operations].map(w=>{
    const r=report.rows.find(r=>r.reference.skillPageId===w.page);
    return {...w,kind:legal.includes(w)?'legal-prefix':'operation',reference:r.reference,
      programs:r.programs,aligned:isDeepStrictEqual(w.expected,w.actual)};
  });
}
