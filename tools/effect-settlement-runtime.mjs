// Execute the physical fragment with the installed host. No zone arithmetic,
// expiry test or hypothetical move is used to construct an observed report.
import assert from "node:assert/strict";
import {pack} from "../standard/pack.ts";
import {createGame} from "../engine/game.ts";
import {distress} from "../engine/damage.ts";
import {pay} from "../engine/abilities/payment.ts";
import {updateVitals} from "../engine/health.ts";
import {locations,checkTransfers,checkPiles} from "../engine/ledger.ts";
import {checkState} from "../engine/invariants.ts";
import {legalActions} from "../engine/rules.ts";
import {trySubmit} from "../engine/match.ts";
import {remove,pick} from "../engine/zones.ts";
import {resolveEffect} from "../engine/effects.ts";
import {atom} from "../engine/atomic/commands.ts";
import {permitted} from "../engine/atomic/access.ts";
import {claimProcessing,recoverDiscard} from "../engine/atomic/apply.ts";
import {enqueueEffects,popEffect} from "../engine/atomic/stack.ts";

export const card={table:0,waste:1,hand:2,second:3,other:4,field:5,cargo:6,stock:7,weapon:8,treasure:9,delay:10};
const cards=[...pack.filter(c=>c.effect.kind==="attack").slice(0,8),
  pack.find(c=>c.effect.slot==="weapon"),pack.find(c=>c.effect.slot==="treasure"),
  pack.find(c=>c.effect.kind==="delay")];
const games=new Map();

// No subscribers. The frame port observes only direct debits, without
// collateral cargo loss, death cleanup, escrow, or public market aliases.
export function fixture(owner=0){
  const n=Math.max(4,owner+1);
  if(!games.has(n)){
    const seats=Array.from({length:n},(_,team)=>({team,maxHp:4}));
    const game=createGame({id:"physical-"+n,seats,cards,training:{captain:null},
      initialHand:0,drawCount:0,attackLimit:1,baseRange:1},123);
    games.set(n,game);
  }
  const g=structuredClone(games.get(n)),p=g.players[owner];
  g.stack=[];g.prompt=null;
  for(const id of Object.values(card))if(id!==card.stock)remove(g.drawPile,id);
  g.resolving.push(card.table);
  g.discardPile.push(card.waste);
  p.hand.push(card.hand,card.second);
  g.players[1].hand.push(card.other);
  p.fields=[card.field];
  p.storage.push(card.cargo);
  p.equipment={weapon:card.weapon,treasure:card.treasure};
  p.delays.push({card:card.delay,source:owner});
  return g;
}

export function changeLife(g,{seat,value}){
  permitted(g,"address",seat);
  const p=g.players[seat];
  if(p.life==="alive"&&value!=="alive")updateVitals(g,p,"loseHp",p.hp);
  if(p.life==="dying"&&value==="alive")updateVitals(g,p,"heal",1);
  if(p.life==="dying"&&value==="dead")updateVitals(g,p,"death",0);
  assert.equal(p.life,value);
}

const board=g=>({life:g.players.map(p=>p.life),zones:Array.from(locations(g))});
export const job=(op,seat,card=0,required=false)=>({request:{op,seat,card},required});
export const recover=(actor,card)=>({kind:"ability",name:"拾取",actor,card});
// A completed one-card inspection reaches the real required acquisition
// handler even when another continuation has already claimed the card.
export const reserved=(actor,card)=>({kind:"inspection",name:"分色",actor,cards:[card],picked:[card]});

const required=new WeakSet();
function frame({request:{op,seat,card},required:strict}){
  const e=({
    address:()=>atom.announce(seat,"settlement"),
    recipient:()=>atom.draw(seat,0),
    discard:()=>atom.discard(seat,card),
    claim:()=>atom.claim(seat,card),
    recover:()=>recover(seat,card),
  })[op]();
  if(strict)required.add(e);
  return e;
}

function request(e){
  const op={gain:"claim",ability:"recover",draw:"recipient",logSkill:"address",discard:"discard"}[e.kind];
  assert.ok(op,"Unmodeled effect "+e.kind);
  if(e.kind==="ability")assert.equal(e.name,"拾取");
  return job(op,e.actor,e.card,required.has(e));
}

function snapshot(g,accepted){
  return {accepted,...board(g),pending:g.stack.toReversed().map(request),moves:g.transfers.slice()};
}

// Observe success from the acquisition's return value or the actual event.
// Required is the consuming caller's mode, not a field on host Effects.
function dispatch(g,e){
  const mode=required.has(e)?"required":"race";
  if(e.kind==="gain")return claimProcessing(g,e.actor,e.card,mode);
  if(e.kind==="ability")return recoverDiscard(g,e.actor,e.card,mode);
  assert.ok(e.kind!=="draw"||mode==="race","No required recipient on the draw port");
  const start=g.sequence;
  resolveEffect(g,e);
  const events=g.events.filter(row=>row.seq>start);
  if(!events.length&&e.kind==="draw")return false;
  assert.equal(events.length,1);
  const [event]=events;
  assert.equal(event.actor,e.actor);
  assert.equal(event.type,e.kind==="logSkill"?"skill":e.kind);
  if(e.kind==="discard")assert.equal(event.card,e.card);
  return true;
}

const invalid=/^(Invalid effect (seat|card) authority|Expired reserved material|Invalid atomic authority: (address|discard)\/[0-9]+(\/[0-9]+)?)$/;

// The primitive API does not own a transaction. On a rejection compare its
// failed status AND the last valid execution prefix, never invent a rollback.
// Only the independent trySubmit path below reports a rolled-back snapshot.
export function runFrames(rows,label,g,pending,events){
  const input={board:board(g),pending,events};
  const base=structuredClone(g),popped=[],verdicts=[];
  const current=()=>({...snapshot(g,true),popped:popped.slice(),verdicts:verdicts.slice()});
  let i=-1,previous,sequence;
  try{
    enqueueEffects(g,...pending.toReversed().map(frame));
    for(i=0;i<events.length;i++){
      previous=current();sequence=g.sequence;
      const event=events[i];
      if(event.push)enqueueEffects(g,...event.push.jobs.map(frame));
      else if(event.life)changeLife(g,event.life);
      else {
        assert.equal(event,"pop");
        const e=popEffect(g);
        if(!e)throw Error("Missing continuation");
        const committed=dispatch(g,e);
        popped.push(request(e));
        verdicts.push(committed?"commit":"expired");
      }
    }
    rows.push({domain:"physical",label,input,observed:current()});
  }catch(error){
    if(!invalid.test(error.message)&&error.message!=="Missing continuation")throw error;
    if(previous){
      assert.deepEqual(board(g),{life:previous.life,zones:previous.zones});
      assert.deepEqual(g.transfers,previous.moves);
      assert.equal(g.sequence,sequence);
      if(events[i]!=="pop")assert.deepEqual(current(),previous,label+" published partial batch");
      if(i>0)rows.push({domain:"physical",label:label+" (prefix)",prefix:true,
        input:{...input,events:events.slice(0,i)},observed:previous});
    }else assert.deepEqual(g.stack,[],label+" admitted invalid snapshot");
    // Cut the input at the first failure. An early host rejection must not
    // hide behind an unrelated later failure in the formal execution.
    rows.push({domain:"physical",label,input:{...input,events:events.slice(0,i+1)},
      observed:{accepted:false},reason:error.message});
  }
  checkTransfers(base,g);
  checkPiles(base,g);
}

// Expand only *inputs* to the independent Lean port. Private prices debit
// their exact ordered hand/equipment selection before processing 'after'.
function projection(e){
  if(e.kind==="payment"){
    assert.equal(e.count,e.cards.length);
    assert.equal(e.to,undefined);
    return [...e.cards.map(id=>job("discard",e.actor,id,true)),...e.after.flatMap(projection)];
  }
  if(e.kind==="inspection"){
    assert.deepEqual(e,reserved(e.actor,e.cards[0]));
    return [job("claim",e.actor,e.cards[0],true)];
  }
  return [request(e)];
}

// A choice above a resume boundary preserves the older pending jobs.
const tail=[job("discard",1,card.other),job("recipient",2)];
function opening(g,steps){
  enqueueEffects(g,...tail.toReversed().map(frame),{kind:"resume"});
  pick(g,0,"physical",[{label:"settle",steps}]);
  checkState(g);
  return {state:g,moves:[]};
}

// The public API exposes events and transfers, not internal pop receipts.
function choose(rows,label,match,script,index=0,nextPrompt="play"){
  const g=match.state,before=structuredClone(match);
  const jobs=script.filter(e=>!e.life).toReversed();
  const input={board:board(g),pending:tail,events:[{push:{jobs}},...script.map(e=>e.life?e:"pop")]};
  const action=legalActions(g).find(a=>a.type==="choose"&&a.index===index);
  assert.ok(action,label+" missing choice");
  const result=trySubmit(match,action);
  assert.deepEqual(match,before,label+" modified original");
  const t=result.match.state;
  assert.equal(t.revision,g.revision+Number(result.accepted));
  assert.equal(result.match.moves.length,match.moves.length+Number(result.accepted));
  if(result.accepted){
    assert.deepEqual(result.match.moves,[...match.moves,action]);
    assert.equal(t.prompt.kind,nextPrompt);
  }else{
    assert.equal(result.match,match);
    if(!invalid.test(result.reason)&&!["Invalid private payment","Repeated effect list entry violates authority"].includes(result.reason))
      throw Error(label+" rejected unexpectedly: "+result.reason);
  }
  checkState(t);
  // A rejection still points at the prior *revision's* ledger. Count only
  // transfers published by this submission and check the prior ledger above.
  const transfers=result.accepted?t.transfers:t.transfers.slice(g.transfers.length);
  const stack=t.stack.slice();
  if(t.prompt.kind==="pick")assert.deepEqual(stack.pop(),{kind:"resume"});
  // A real rescue below the payment is cancelled by successful healing.
  // Like resume, this host-only frame has no physical request.
  if(!result.accepted&&g.stack[0].kind==="rescue")assert.deepEqual(stack.shift(),g.stack[0]);
  const published={...t,stack,transfers};
  checkTransfers(g,published);
  checkPiles(g,published);
  rows.push({domain:"physical",label,input,observed:snapshot(published,result.accepted),
    reason:result.reason,events:t.events.filter(e=>e.seq>g.sequence)});
  return result.match;
}

export function runSubmission(rows,label,g,steps){
  choose(rows,label,opening(g,steps),steps.flatMap(projection));
}

// One paid item is privately selected. The second pick can spend the newly
// acquired card or keep it available for the later debit. Branch both ways
// from the *same* committed match with a nonempty prior transfer ledger.
export function runSuspendedPrice(rows){
  const {table,hand,second}=card,after=atom.discard(0,table);
  const acquire=atom.claim(0,table);
  const price={...pay(0,"reserved",2,[after]),cards:[hand]};
  const prior=choose(rows,"suspend price",opening(fixture(),[acquire,price]),[request(acquire)],0,"pick");
  assert.equal(prior.state.transfers.length,1);
  for(const id of [table,second]){
    const index=prior.state.prompt.options.findIndex(o=>o.card===id);
    const jobs=[job("discard",0,hand,true),job("discard",0,id,true),request(after)];
    choose(rows,"resume price "+id,prior,jobs,index);
  }
}

// Execute life changes through advance as well as the isolated vitals port.
// An empty-handed seat can die without introducing extra cleanup moves.
export function runLifeWindows(rows){
  const seat=2;
  for(const value of ["alive","dead"])for(const stale of [true,false]){
    const g=fixture();
    if(value==="alive"){
      changeLife(g,{seat,value:"dying"});
      distress(g,g.players[seat],null);
      assert.equal(g.stack[0].kind,"rescue");
    }
    const debit=atom.discard(0,card.hand);
    const interrupt=value==="alive"?atom.heal(seat,1):atom.loseMaxHp(seat,4);
    const rest=[atom.claim(seat,card.table),atom.claim(1,card.table),atom.draw(seat,0)];
    if(stale)rest.push(debit);
    const match=opening(g,[debit,interrupt,...rest]);
    choose(rows,"life window "+value+"/"+stale,match,[request(debit),{life:{seat,value}},...rest.map(request)]);
  }
}
