// The UI caption, menu entry and an attempted activation are not receipts.
// Join the selected operation to fresh events AND the committed wire frame.
import assert from 'node:assert/strict';
import {actionCode} from '../../engine/codes.ts';
import {command as toCommand} from '../../engine/kernel.ts';
import {deck,gear,hand,table,trash} from '../../engine/movement.ts';
import {drawDeficit} from '../../engine/atomic/events.ts';
import {attackName} from '../../engine/skill-dsl/offer-book.ts';
import {matchesQuery} from '../../engine/skill-dsl/queries.ts';

const moved=(m,card,src,dst)=>m?.id===card&&m.src===src&&m.dst===dst&&!m.bottom;
const paid=(moves,card,src,dst)=>moves.some(m=>moved(m,card,src,dst));
const printed=(e,a,actor)=>e.actor===actor&&e.name===(a.title??a.announce)&&
  e.origin?.sourceId==='printed'&&e.origin.versionKey===a.versionKey&&
  a.key===a.versionKey+'/'+e.origin.skillId;

// For a source-dependent reward, choose a direct physical hit so the
// independent replay can identify both the user and the available card.
// A material-free hit is legal, but cannot demonstrate a recovery.
function directAttack(g,prior,actor,hit,claimed){
  const c=prior?.action,source=hit.source;
  if(!c||c.stamp+1!==g.revision||c.kind!==actionCode.play||c.name!==''||
    c.actor!==source||source===actor||c.targets.length!==1||c.targets[0]!==actor||c.costs.length!==1)return;
  const card=c.costs[0],f=prior.next;
  if(!attackName(g.scenario.cards[card]?.name)||
    !paid(f.transfers,card,hand(source),table)||!f.resolving.includes(card)||
    !f.people[actor].changes.some(d=>d.kind===0&&d.amount===hit.amount))return;
  return {source,card,claimed};
}

function injured({a,actor,g,prior,steps,notice,events,moves}){
  const hit=g.events.findLast(e=>e.type==='damage'&&e.actor===actor);
  if(!hit||hit.amount<=0||hit.turn!==notice.turn||hit.seq>=notice.seq||
     !steps.some(e=>e.kind==='logSkill'&&printed(e,a,actor)&&e.origin.branchId===notice.origin.branchId))return;
  const damage={hit:hit.seq,amount:hit.amount};
  for(const s of steps){
    if(s.actor!==actor)continue;
    if(s.kind==='take'&&s.obtain&&s.target===hit.source){
      const receipt=moves.find(t=>!t.bottom&&t.dst===hand(actor)&&
        (s.card===null?t.src===hand(s.target):t.id===s.card&&[gear(s.target),hand(s.target)].includes(t.src)));
      const effect=events.find(e=>e.type==='take'&&e.seq>notice.seq&&e.actor===actor&&
        e.target===s.target&&e.obtain&&e.card===s.card);
      const attack=directAttack(g,prior,actor,hit,false);
      if(effect&&receipt&&attack)return {...damage,effect:effect.seq,target:s.target,cards:[receipt.id],attack};
    }
    const op=s.kind==='eventCondition'&&s.id===a.id?a.blocks[s.block]?.[s.index]:null;
    const drawTo=op?.[0]==='drawTo';
    if(s.kind==='draw'||drawTo){
      const target=drawTo?s.recipient:actor;
      const p=g.players[target];
      const wanted=drawTo?drawDeficit(p.hand.length,op[2]==='hp'?p.hp:p.maxHp,op[3]):s.count;
      const effect=events.find(e=>e.type==='draw'&&e.seq>notice.seq&&e.actor===target&&e.amount>0);
      if(!effect||effect.amount!==Math.min(wanted,g.drawPile.length+g.discardPile.length))continue;
      const cards=moves.filter(t=>!t.bottom&&t.src===deck&&t.dst===hand(target)).slice(0,effect.amount).map(t=>t.id);
      if(cards.length!==effect.amount)continue;
      if(!drawTo&&a.blocks.some(b=>b.some(op=>op[0]==='claim'&&op[1]==='availableCosts'))){
        const attack=directAttack(g,prior,actor,hit,true);
        if(!attack||!steps.slice(0,steps.indexOf(s)).some(x=>x.kind==='gain'&&x.actor===actor&&x.card===attack.card)||
          !moved(moves[0],attack.card,table,hand(actor))||
          !cards.every((card,i)=>moved(moves[i+1],card,deck,hand(actor))))return;
        return {...damage,effect:effect.seq,target,cards,attack};
      }
      return {...damage,effect:effect.seq,target,cards,attack:null};
    }
  }
}

function retrial({a,actor,steps,notice,moves}){
  const swap=steps.find(s=>s.kind==='swapJudge'&&s.queryId===a.id&&s.actor===actor);
  if(!swap||swap.name!==a.announce||swap.obtain!==(a.value==='obtain')||notice.origin.branchId!=='retrial')return;
  const {old,card}=swap;
  const zone=moved(moves[1],card,hand(actor),table)?'hand':moved(moves[1],card,gear(actor),table)?'equipment':null;
  if(zone&&a.conditions.find(c=>c.fact==='zone')?.allowed.includes(zone)&&
    moved(moves[0],old,table,swap.obtain?hand(actor):trash))return {old,card,zone};
}

function challenge({a,actor,steps,notice,events,moves,next,activated}){
  const s=steps.find(s=>s.kind==='challenge'&&s.actor===actor&&s.id===a.id);
  if(!s)return;
  const {target}=s;
  const debit=(branch,from,to,source,victim,after=notice.seq)=>{
    const ops=a.body.find(([tag])=>tag===branch)?.[1];
    const op=ops?.[0];
    if(ops?.length!==1||op.length!==4||op[0]!=='damage'||op[1]!==from||op[2]!==to||!(op[3]>0))return false;
    const d=next.people[victim].changes[0];
    return d?.kind===0&&d.amount===op[3]&&events.some(e=>e.type==='damage'&&
      e.seq>after&&e.actor===victim&&e.source===source&&e.amount===op[3]);
  };
  if(!a.compare&&s.stage==='target'&&activated(1)){
    const price=a.prices[s.price];
    // A paid challenge may be interrupted by a rescue or prevention.
    // Only publish a complete receipt with an actual target delta.
    if(price?.[2]!==notice.origin.branchId||
       !debit('paid','owner','target',actor,target))return;
    if(price[0]==='hp'&&events.some(e=>e.seq>notice.seq&&e.type==='loseHp'&&e.actor===actor&&e.amount===price[1])&&
      next.people[actor].changes.some(d=>d.kind===1&&d.amount===price[1]))return {target,price:s.price,hp:price[1]};
    if(price[0]==='discardSlot'&&[hand(actor),gear(actor)].some(src=>paid(moves,s.card,src,trash)))
      return {target,price:s.price,card:s.card};
  }
  if(a.compare?.settle==='payment'&&s.stage==='peer'&&activated(3)){
    // The winning branch can still be waiting for an additional target.
    // Certify a completed non-win instead of crediting a pending choice.
    const cards=[s.first,s.card],reveals=events.filter(e=>e.seq>notice.seq&&e.type==='reveal');
    if(notice.origin.branchId===a.announce[1]&&cards[0]!==cards[1]&&
      [actor,target].every((seat,i)=>reveals[i]?.actor===seat&&
        reveals[i].card===cards[i]&&moved(moves[i],cards[i],hand(seat),trash))&&
      debit('notWin','target','owner',target,actor,reveals[1].seq))return {target,cards};
  }
}

// Response recruitment uses a qualified name in the request log. Require
// the actual next helper's physical reply to this request in the same trace.
function recruit({a,actor,g,action,events,moves,activated}){
  const q=g.prompt,helper=q.actor,provider=g.players[helper],owner=g.players[actor];
  const need=q.request.kind==='evade'?'evade':q.request.kind==='lordAttack'?'playSlash':'slash';
  if(q.request.called||helper===actor||provider.general?.faction!==a.value||
    !matchesQuery(a,{lord:owner.role==='主公'?'yes':'no',need})||!activated(1))return;
  const call=g.events.at(-1),reply=events.find(e=>e.type==='respond'&&e.actor===helper&&e.card===action.card);
  if(call?.type!=='skill'||call.actor!==actor||call.name!==a.key||call.seq!==g.sequence||!reply)return;
  const cards=action.materials??[action.card];
  if(cards.length&&cards.every((id,i)=>moved(moves[i],id,hand(helper),table)))
    return {event:call.seq,effect:reply.seq,helper,need,cards};
}

function observed(ctx){
  const {a,g,action,events,actor}=ctx;
  if(g.prompt.kind==='assist'&&action.type==='respond'&&a.point==='recruit')return recruit(ctx);
  if(g.prompt.kind!=='pick'||action.type!=='choose')return;
  const notice=events.find(e=>e.type==='skill'&&printed(e,a,actor));
  if(!notice)return;
  const verify=a.point==='injured'?injured:a.point==='retrial'?retrial:a.timing==='play'?challenge:null;
  const receipt=verify?.({...ctx,notice});
  if(receipt)return {event:notice.seq,branch:notice.origin.branchId,...receipt};
}

export function trialWitnesses({checks,additions}){
  // Derive obligations from the complete initial slots. Filtering only
  // programs with an announcement would omit e.g. response recruitment.
  const required=checks.filter(h=>!h.installed);
  assert.deepEqual(required.map(h=>h.versionKey),additions);
  const slots=required.flatMap(({versionKey,profile,compiled})=>{
    assert.deepEqual(compiled.map(s=>s.key),profile.skills);
    assert(compiled.length&&compiled.every(s=>s.key.startsWith(versionKey+'/')&&s.executables.length&&
      s.executables.every(a=>a.versionKey===versionKey&&a.key===s.key)));
    return compiled;
  });
  assert.equal(new Set(slots.map(s=>s.key)).size,slots.length);
  const found=new Map();
  function record(g,action,after,trace){
    if(found.size===slots.length||!['pick','assist'].includes(g.prompt.kind))return;
    const {revision,seed,prompt:q}=g;
    const steps=q.kind==='pick'&&action.type==='choose'?q.options[action.index].steps:[];
    const actor=q.kind==='assist'?q.request.actor:steps.find(s=>s.kind==='challenge')?.actor??q.actor;
    const owner=g.players[actor].general;
    if(!additions.includes(owner?.versionKey))return;
    const {action:command,next}=trace.moves[revision];
    assert.equal(trace.moves.length,revision+1);
    assert.equal(after.seed,seed);
    assert.equal(after.revision,revision+1);
    assert.equal(next.revision,after.revision);
    assert.deepEqual(command,toCommand(action));
    assert.equal(command.stamp,revision);
    assert.equal(command.actor,q.actor);
    assert.equal(next.people[actor].general,owner.versionKey);
    const events=after.events.filter(e=>e.seq>g.sequence);
    for(const {key,executables} of slots){
      if(found.has(key)||!owner.skills.includes(key))continue;
      for(const a of executables){
        if(a.versionKey!==owner.versionKey)continue;
        const activated=n=>{
          const prev=trace.moves[revision-n]?.action;
          return prev?.kind===actionCode.activate&&prev.actor===actor&&prev.stamp===revision-n&&prev.name===key;
        };
        const receipt=observed({a,actor,g,prior:trace.moves[revision-1],action,steps,events,next,moves:next.transfers,activated});
        if(!receipt)continue;
        found.set(key,{versionKey:a.versionKey,key,program:a.id,point:a.point??a.timing,
          seed,revision,actor,command,...receipt});
        break;
      }
    }
  }
  function finish(games){
    assert.equal(new Set(games.map(g=>g.seed)).size,games.length);
    return slots.map(({key})=>{
      const row=found.get(key);
      assert(row,'Missing real skill witness '+key);
      const index=games.findIndex(g=>g.seed===row.seed),game=games[index];
      assert(game?.keys.includes(row.versionKey)&&game.seats[row.actor]===row.versionKey&&row.revision<game.steps);
      // One-based accepted.ndjson line, zero-based moves[revision].
      return {...row,trace:index+1,sha256:game.sha256};
    });
  }
  return {record,finish,has:key=>found.has(key)};
}
