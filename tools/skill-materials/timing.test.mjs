import test from 'node:test';
import assert from 'node:assert/strict';
import {act,checkState,createGame,legalActions,phases} from '../../engine/index.ts';
import {applyCard} from '../../engine/use.ts';
import {installedIdentity} from '../../standard/unified-identity.ts';

// Five versions give each seat exactly one draft option. All decisions below
// go through the engine. Marked local probes set up only the timing condition
// being compared and do not claim a naturally reachable game or saved replay.
function draft(seed,pages=[363,3833,2224,14396,1536]){
  const table=installedIdentity(pages.map(id=>'msgs-'+id+'-classic'));
  let g=createGame(table,seed);
  while(g.draft)g=move(g,'choose');
  assert.equal(g.prompt.kind,'play');
  return g;
}
function move(g,type,match=()=>true){
  const action=legalActions(g).find(a=>a.type===type&&match(a));
  assert.ok(action,`Missing ${type} at ${g.prompt?.kind} on step ${g.revision}`);
  const next=act(g,action);
  checkState(next);
  return next;
}
const choose=(g,index)=>move(g,'choose',a=>a.index===index);
const decline=g=>choose(g,g.prompt.options.length-1);
const play=(g,face,target)=>move(g,'play',a=>a.target===target&&g.scenario.cards[a.card].name===face);
function windowFor(g,actor,title){
  assert.equal(g.prompt.kind,'pick');
  assert.equal(g.prompt.actor,actor);
  assert.equal(g.prompt.title,title);
}

test('3491 铁骑 is offered before checking whether the target holds a dodge',()=>{
  const g=draft(0),target=g.players[1];
  assert.equal(g.players[g.turn.seat].general.name,'马超');
  assert.ok(target.hand.every(id=>g.scenario.cards[id].name!=='闪'));
  const offer=play(g,'杀',target.seat);
  windowFor(offer,g.turn.seat,'铁骑');
  assert.equal(offer.players[1].hp,target.hp);
  const passed=decline(offer);
  assert.equal(passed.players[1].hp,target.hp-1);
  assert.equal(passed.prompt.kind,'play');
  assert.ok(!passed.events.some(e=>e.type==='judge'));
});

test('3491 local timing probe: 藤甲 immunity ends the normal slash before 铁骑',()=>{
  const g=draft(0),target=g.players[1];
  const index=g.drawPile.findIndex(id=>g.scenario.cards[id].name==='藤甲');
  assert.notEqual(index,-1);
  target.equipment.armor=g.drawPile.splice(index,1)[0];
  checkState(g);
  const after=play(g,'杀',target.seat);
  assert.equal(after.prompt.kind,'play');
  assert.equal(after.players[1].hp,target.hp);
  assert.ok(after.events.some(e=>e.type==='immune'&&e.actor===target.seat));
});

test('3491 local timing probe: a forced hit bypasses the standard 铁骑 ballot',()=>{
  // Inject only the incoming use flags at the production application boundary.
  // Neither flag is claimed to be available to 马超 in this draft.
  const g=draft(0),actor=g.turn.seat,target=2;
  assert.ok(g.players[target].hand.some(id=>g.scenario.cards[id].name==='闪'));
  const card=g.players[actor].hand.find(id=>g.scenario.cards[id].name==='杀');
  assert.ok(Number.isInteger(card));
  for(const flags of [{},{unanswerable:true},{insist:true}]){
    const state=structuredClone(g),hand=state.players[actor].hand;
    state.prompt=null;
    hand.splice(hand.indexOf(card),1);
    state.resolving.push(card);
    applyCard(state,{actor,target,card,...flags});
    assert.equal(state.stack.length,g.stack.length+1);
    const step=state.stack.at(-1);
    if(flags.unanswerable||flags.insist){
      assert.equal(step.kind,'hit');
      assert.equal(step.attack.target,target);
    }else{
      assert.equal(step.kind,'eventChoice');
      assert.equal(step.id,300010);
    }
  }
});

test('3848 励战 sees the wounds after the other player resolves 骁果',()=>{
  const g=draft(4),owner=g.turn.seat;
  assert.equal(g.players[owner].general.name,'SP曹仁');
  // Leave one seat wounded so 励战 is already eligible before 骁果.
  const duel=play(g,'决斗',1);
  assert.equal(duel.prompt.kind,'counter');
  const hurt=move(duel,'pass');
  assert.equal(hurt.players[1].hp,g.players[1].hp-1);
  const other=move(hurt,'end');
  windowFor(other,3,'骁果');
  assert.equal(other.turn.phase,'end');
  const passed=decline(other),paid=choose(other,0);
  windowFor(passed,owner,'励战 · 选择伤者');
  windowFor(paid,owner,'励战 · 选择伤者');
  const targets=q=>q.options.flatMap(o=>o.target===undefined?[]:[o.target]);
  assert.deepEqual(targets(passed.prompt),[1]);
  assert.deepEqual(targets(paid.prompt),[owner,1]);
  assert.equal(paid.players[owner].hp,passed.players[owner].hp-1);
  assert.equal(paid.stack.at(-1).kind,'phaseBody');
  assert.equal(paid.stack.at(-1).phase,'end');
});

function beforeXia(){
  const g=draft(8,[363,3833,1536,14396,2078]);
  const before=move(g,'end');
  assert.equal(before.prompt.kind,'discard');
  assert.equal(before.prompt.count,1);
  assert.equal(before.players[4].general.name,'谋夏侯渊');
  return before;
}

test('14402 神速 opens at preparation, while a local face-down turn skips the whole phase sequence',()=>{
  const before=beforeXia(),normal=move(before,'discard');
  windowFor(normal,4,'神速 · 选择跳过的阶段');
  assert.equal(normal.turn.phase,'prepare');
  const down=structuredClone(before);
  down.players[4].faceDown=true;
  const skipped=move(down,'discard');
  assert.equal(skipped.players[4].faceDown,false);
  assert.equal(skipped.turn.number,normal.turn.number+1);
  assert.deepEqual(skipped.events.filter(e=>e.type==='skip'&&e.actor===4).map(e=>e.phase),phases);
});

test('14401 local timing probe: an eligible 整辎 requires entry into the end phase',()=>{
  let g=decline(move(beforeXia(),'discard'));
  assert.equal(g.turn.seat,4);
  assert.equal(g.prompt.kind,'play');
  // Keep the same qualifying damage total on both branches. Only the
  // second branch bypasses the end phase.
  g.turn.dealt=g.players[4].hp;
  g=move(g,'end');
  assert.equal(g.prompt.kind,'discard');
  while(g.prompt.count>1)g=move(g,'discard');
  const normal=move(g,'discard');
  windowFor(normal,4,'整辎 · 恢复体力并复原');
  assert.equal(normal.turn.phase,'end');
  const bypass=structuredClone(g);
  bypass.turn.skipped.push('end');
  const skipped=move(bypass,'discard');
  assert.ok(skipped.events.some(e=>e.type==='skip'&&e.actor===4&&e.phase==='end'));
  assert.equal(skipped.turn.number,normal.turn.number+1);
});
