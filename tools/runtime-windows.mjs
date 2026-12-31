// Capture real reducer boundaries for formal/tla/RuntimeWindows.tla. Do not
// call the kernel's projection or implement the scheduler relation here.
import assert from "node:assert/strict";
import {isDeepStrictEqual} from "node:util";
import {newMatch,trySubmit,restore,encode} from "../engine/match.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {delay,hand,trash} from "../engine/movement.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {installedIdentity} from "../standard/unified-identity.ts";

const pilot="msgs-2731-classic";
const versions=ids=>installedIdentity(ids.map(id=>"msgs-"+id+"-classic"));
// The matrix lineups are explicit so that a change to the pool covering
// algorithm cannot silently replace a counterexample. Each scope includes
// all intervening decisions. The seat list fixes the renaming at entry.
const samples=[
  {seed:324,scopes:[["closing",79,83,[4,3,0]]]},
  {seed:0,pilot:true,scopes:[["miss",70,71,[4,3]],["interrupted",114,118,[4,0,2]]]},
  {seed:0,pilot:true,decline:true,scopes:[["cancel",70,71,[4,3,0]]]},
  {seed:10283,ids:[3521,3004,2224,3833,2731],scopes:[["terminal",165,167,[0,1]]]},
  {seed:10025,ids:[2828,3776,12848,1536,12405],scopes:[["counter",71,76,[1,3,4]]]},
  {seed:10183,ids:[2828,3004,2078,3120,1541],scopes:[["rescue",58,61,[4]]]},
];

function decision(g,view,sample,random){
  if(sample.pilot){
    const i=view.candidates.findIndex(h=>h.versionKey===pilot);
    if(g.draft&&i>=0)return view.actions[i];
    if(g.prompt.kind==="pick"&&g.prompt.options[0].steps[0]?.kind==="delayAction"){
      return sample.decline?view.actions.at(-1):view.actions[0];
    }
  }
  if(sample.ids&&random%5===0)return view.actions[(random>>>8)%view.actions.length];
  return chooseBotAction(view);
}

const blocked=g=>g.bookmark?.restricted===g.turn.number;
function boundary(g){
  return {revision:g.revision,actor:g.prompt?.actor??5,ended:g.result!==null,
    seats:g.players.flatMap(p=>perspective(g,p.seat).actions.length?[p.seat]:[]),
    depth:g.stack.length,blocked:blocked(g),
    clock:{turn:g.turn.number,seat:g.turn.seat,phase:g.turn.phase}};
}

function observed(before,after,action){
  const events=after.events.filter(e=>e.seq>before.sequence);
  assert.equal(events.length,after.sequence-before.sequence,"truncated decision journal");
  return {revision:action.at,actor:action.actor,
    clocks:events.filter(e=>e.type==="turn"||e.type==="phase")
      .map(e=>({turn:e.turn,seat:e.actor,phase:e.type==="turn"?"turn":e.phase})),
    results:events.filter(e=>e.type==="result").length,next:boundary(after),negative:[]};
}

function ask(p){
  if(!p)return "closed";
  if(p.kind!=="pick")return p.kind;
  const steps=p.options[0].steps,first=steps[0];
  if(steps.some(s=>s.kind==="judgeStart"))return "interrupt";
  if(steps.some(s=>s.kind==="replaceJudge"))return "replace";
  if(first.kind==="payment")return "price";
  return first.stage??first.kind;
}

function operation(p,a){
  if(a.type!=="choose")return a.type;
  const option=p.options[a.index];
  if(!option)return "invalid";
  switch(ask(p)){
    case "clear":case "interrupt":return option.steps.length?"accept":"decline";
    case "replace":return option.steps.some(s=>s.kind==="swapJudge")?"replace":"decline";
    case "price":return option.steps.some(s=>s.kind==="payment")?"pay":"decline";
    default:return a.type;
  }
}

function begin(g,[name,start,stop,roles]){
  const seats=[...new Set([...roles,...g.players.map(p=>p.seat)])];
  assert.equal(seats.length,5);
  const opener=ask(g.prompt)==="clear"?g.prompt.options[0].steps[0]:undefined;
  if(opener){
    assert.equal(opener.actor,seats[0]);
    assert.equal(g.turn.seat,seats[1]);
    assert.equal(opener.seq,g.sequence);
    assert.ok(g.players[g.turn.seat].delays.some(d=>d.card===opener.card));
  }
  const scope={name,start,stop,seats,opener,turn:g.turn.number,depth:g.stack.length,
    paid:0,hits:0,rows:[],restores:0};
  scope.initial=windowState(scope,g);
  return scope;
}
function role(w,seat){
  if(seat===undefined)return 5;
  const i=w.seats.indexOf(seat);
  assert.notEqual(i,-1);
  return i;
}
function windowState(w,g){
  const p=g.prompt,q=g.delayResult,attack=g.delayAttack??q?.attack;
  const returns=g.stack.filter(s=>s.kind==="delayAction"&&s.stage==="finish");
  const parked=g.stack.filter(s=>s.kind==="reaction"&&s.stage==="offer"&&"serial" in s.session);
  const offered=ask(p)==="resolve"?p.options[0].steps[0].session.serial:0;
  // Preserve concrete card, owner, target, event and stack identity before
  // erasing them in the seat/clock abstraction.
  if(attack){
    const {program,actor,card,seq}=w.opener;
    assert.deepEqual(attack,{program,owner:actor,target:w.seats[1],card,seq,turn:w.turn,
      depth:w.depth,hits:w.hits,launched:true});
    assert.ok(!(q&&g.delayAttack));
    if(q){
      assert.ok(0<=q.start&&q.start<=q.stop&&q.stop<=g.transfers.length);
      const reward=m=>m.src===0&&m.dst===hand(actor);
      assert.equal(g.transfers.slice(q.start,q.stop).filter(reward).length,q.draw);
      assert.equal(g.transfers.filter(reward).length,q.draw);
      if(q.expired)assert.deepEqual([q.start,q.stop],[g.transfers.length,g.transfers.length]);
    }
  }
  for(const frame of returns){
    assert.equal(g.stack.indexOf(frame),w.depth);
    for(const k of ["program","actor","seq"])assert.equal(frame[k],w.opener[k]);
  }
  for(const frame of [...parked,...(offered?p.options.map(o=>o.steps[0]):[])]){
    assert.equal(frame.id,g.suitTrack.program);
    assert.equal(frame.actor,g.suitTrack.actor);
    assert.equal(frame.actor,w.seats[0]);
    assert.equal(g.suitTrack.turn,g.turn.number);
    if(frame.stage==="resolve")assert.equal(frame.session.serial,offered);
  }
  const marks=prefix=>g.turn.flags.filter(f=>f===prefix+"/"+w.opener?.program+"/"+w.seats[0]).length;
  return {revision:g.revision-w.start,turn:g.turn.number-w.turn,phase:g.turn.phase,
    ask:ask(p),actor:role(w,p?.actor),blocked:blocked(g),used:marks("clear"),paid:w.paid,
    settled:marks("cleared"),receipt:g.delayAttack?"pending":q?q.expired?"expired":"settled":"none",
    hits:attack?.hits??0,reward:q?.draw??0,returns:returns.length,
    pending:g.suitTrack?.pending??[],parked:parked.map(s=>s.session.serial),offered,
    cancel:g.stack.some(s=>s.kind==="cancel"),ended:g.result!==null};
}

function record(w,match,a,op,commit){
  const before=match.state,saved=encode(match),prior=commit?null:structuredClone(before);
  const result=trySubmit(match,a),after=result.match.state;
  assert.equal(result.accepted,commit,w.name+" at "+before.revision+" "+op+" "+(result.reason??""));
  if(!result.accepted){
    assert.equal(result.match,match);
    assert.deepEqual(after,prior);
    assert.equal(encode(result.match),saved);
  }else if(w.opener){
    w.paid+=after.transfers.filter(m=>m.id===w.opener.card&&m.src===delay(w.seats[1])&&m.dst===trash).length;
    w.hits+=after.events.filter(e=>e.seq>before.sequence&&e.type==="damage"&&e.source===w.seats[0])
      .reduce((n,e)=>n+e.amount,0);
  }
  w.rows.push({command:{revision:a.at-w.start,actor:role(w,a.actor),op},accepted:result.accepted,
    next:windowState(w,after),retimed:false,negative:[]});
  return result.match;
}

function probe(w,match,a,view){
  const g=match.state,p=g.prompt,op=operation(p,a);
  const restored=restore(g.scenario,encode(match));
  assert.deepEqual(restored.state,g);
  assert.equal(encode(restored),encode(match));
  w.restores++;
  for(const {seat} of g.players)if(seat!==a.actor){
    record(w,restored,{...a,actor:seat},op,false);
  }
  record(w,restored,{...a,at:a.at+1},op,false);
  if(a.type==="choose")record(w,restored,{...a,index:p.options.length},"invalid",false);

  // The second client chooses from the same valid menu, before the first
  // commit. Preserve its old revision when delivering it after that commit.
  const rival=view.actions.find(x=>!isDeepStrictEqual(x,a))??a;
  const next=record(w,restored,a,op,true),old=operation(p,rival);
  record(w,next,rival,old,false);
  // Distinguish a stale collision from a command whose seat or option also
  // changed. Try the identical payload with only its stamp updated on a fork.
  const t=next.state,fresh={...rival,at:t.revision};
  if(t.prompt?.actor===rival.actor&&perspective(t,rival.actor).actions.some(x=>isDeepStrictEqual(x,fresh))&&
      operation(t.prompt,fresh)===old){
    const fork=trySubmit(next,fresh);
    assert.ok(fork.accepted,fork.reason);
    assert.equal(fork.match.state.revision,t.revision+1);
    const row=w.rows.at(-1);
    row.retimed=true;
    row.retimedNext=windowState(w,fork.match.state);
    row.negative.push({name:"stale-wins-"+w.name,command:row.command,accepted:true,next:row.retimedNext});
  }
  if(next.state.result!==null)record(w,next,{...a,at:next.state.revision},op,false);
  return next;
}

// Preserve every predecessor and every other observation. TLC checks the
// unmodified edge and requires each altered edge to fail the same relation.
function controls(games,windows){
  function change(row,name,edit){
    const {negative,...source}=row;
    const bad=structuredClone({name,...source});
    edit(bad);
    assert.notDeepEqual(bad,{name,...source},name);
    negative.push(bad);
  }
  const whole=games.find(g=>g.seed===324).rows;
  change(whole[0],"second-controller",r=>r.next.seats.push(0));
  change(whole[79],"foreign-command",r=>r.actor=3);
  change(whole[79],"stale-command",r=>r.revision--);
  change(whole[79],"phase-owner",r=>r.clocks[0].seat=3);
  change(whole[79],"backwards-phase",r=>r.clocks[0].phase="play");
  change(whole[79],"premature-result",r=>r.results=1);
  change(whole[82],"missing-turn",r=>r.clocks.shift());
  change(whole[82],"surviving-restriction",r=>r.next.blocked=true);
  change(whole.at(-1),"no-result",r=>r.results=0);
  change(whole.at(-1),"orphan-terminal-stack",r=>r.next.depth++);
  function corrupt(scope,revision,name,edit){
    const w=windows.find(x=>x.name===scope);
    const row=w.rows.find(r=>r.accepted&&r.command.revision===revision-w.start);
    change(row,name,r=>edit(r.next,r.command));
  }
  corrupt("closing",79,"early-expiry",s=>s.blocked=false);
  corrupt("closing",80,"wrong-return-seat",s=>s.actor=1);
  corrupt("closing",81,"lost-restriction",s=>s.blocked=false);
  corrupt("closing",82,"late-expiry",s=>s.blocked=true);
  corrupt("cancel",70,"cancelled-debit",s=>s.paid=1);
  corrupt("miss",70,"unpaid-draw",s=>s.paid=0);
  corrupt("miss",70,"missing-reward",s=>s.reward=0);
  corrupt("interrupted",114,"double-quota",s=>s.used=2);
  corrupt("interrupted",115,"lost-parent",s=>s.returns=0);
  corrupt("interrupted",116,"wrong-owner",(_,c)=>c.actor=0);
  corrupt("interrupted",117,"stale-answer",(_,c)=>c.revision--);
  corrupt("interrupted",117,"reward-on-hit",s=>s.reward=1);
  corrupt("terminal",166,"lost-expiry",s=>s.receipt="pending");
  corrupt("terminal",166,"post-game-reward",s=>s.reward=1);
  corrupt("counter",71,"premature-parent",s=>s.offered=s.pending[0]);
  corrupt("counter",72,"lost-parked-offer",s=>s.parked=[]);
  corrupt("rescue",58,"missing-child",s=>s.pending.pop());
  corrupt("rescue",59,"replayed-child",s=>s.offered++);
}

export function runtimeWindows(){
  const games=[],windows=[];
  for(const sample of samples){
    const scenario=sample.pilot?pilotIdentity(5,pilot):sample.ids?versions(sample.ids):installedIdentity();
    let match=newMatch(scenario,sample.seed),random=sample.seed+888,w;
    const game={seed:sample.seed,initial:boundary(match.state),rows:[]};
    while(match.state.prompt){
      const g=match.state;
      assert.ok(g.revision<3000,"nonterminating game");
      const view=perspective(g,g.prompt.actor);
      random=(Math.imul(1664525,random)+1013904223)>>>0;
      const a=decision(g,view,sample,random);
      const opening=sample.scopes.find(([,start])=>g.revision===start);
      if(opening){
        assert.ok(!w);
        w=begin(g,opening);
      }
      if(w){
        match=probe(w,match,a,view);
        if(match.state.revision===w.stop){
          const {name,start,stop,initial,rows,restores,seats}=w;
          windows.push({name,start,stop,initial,rows,restores,seats,game:games.length+1});
          w=undefined;
        }
      }else{
        const result=trySubmit(match,a);
        assert.ok(result.accepted,result.reason);
        match=result.match;
      }
      game.rows.push(observed(g,match.state,a));
    }
    assert.ok(!w&&match.state.result);
    games.push(game);
  }
  assert.equal(windows.length,samples.flatMap(s=>s.scopes).length);
  controls(games,windows);
  return {games,windows};
}
