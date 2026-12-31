// Typed receipts emitted by the transition kernel retain event identities
// even when the same revision also resolves other, nested effects.
import {deck,hand,gear,delay,table,trash,attached} from "../../engine/movement.ts";

function reserve({a,owner,step:s,from,to,branch,before,prior,route,draw,hit,paid,sent}){
  const r=from.reserve;
  if(s?.kind!=="reserve"||s.id!==a.id||s.actor!==owner||r?.id!==a.id||r.owner!==owner||
    to.reserveCue!==owner+"/"+a.key+"/"+branch)return;
  switch(s.stage){
    case "seal":
      if(branch==="set"&&sent(owner,table,s.card)&&route(table,attached(owner),s.card))
        return {kind:"sealed-reserve"};
      break;
    case "price":
      if(branch==="retaliate"&&paid(owner,[...s.prefix,s.card])&&hit("damage",r.target,e=>e.source===owner))
        return {kind:"paid-retaliation",target:r.target};
      break;
    case "inspect":{
      const target=s.hit.source;
      const cards=prior.people[target].hand.filter(id=>before.scenario.cards[id].suit===a.inspect[2]);
      if(branch==="inspect"&&r.target===target&&cards.length&&cards.every(id=>route(hand(target),hand(owner),id)))
        return {kind:"inspection-gain",target,count:cards.length};
      break;
    }
    case "post":
      if(branch==="post"&&hit("reveal",s.target,e=>sent(owner,table,e.card)&&route(table,attached(s.target),e.card)))
        return {kind:"posted-attachment",target:s.target};
      break;
    case "rank":
      if(branch==="base"&&draw(s.target,a.give[1]))return {kind:"rank-draw",target:s.target};
      break;
    case "send":
      if(branch==="yang"&&sent(owner,hand(s.target),s.card)&&hit("damage",s.target,e=>e.source===owner))
        return {kind:"gift-and-damage",target:s.target};
  }
}

function progress({a,owner,branch,action,cmd,step:s,from,to,prior,next,draw,hit,sent}){
  if(branch!=="base")return;
  const track=p=>p.paymentTracks.find(t=>t.owner===owner);
  switch(a.watch){
    case "healed":{
      if(s?.kind!=="progress"||s.id!==a.id||from.reward?.owner!==owner||to.reward?.cue!==a.key+"/printed")return;
      const choice=a.menu.find(row=>row[0]===s.choice);
      const target=s.choice==="healed"?prior.owner:owner;
      if(choice&&draw(target,choice[1]))return {kind:"recovery-draw",target,count:choice[1]};
      break;
    }
    case "conversion":
      if(action.via===a.key&&cmd.actor===owner&&cmd.costs.length&&cmd.costs.every(id=>sent(owner,table,id))&&
        track(to)?.program===a.id&&track(to).uses===(track(from)?.uses??0)+1)
        return {kind:"paid-conversion",count:cmd.costs.length};
      break;
    case "prepare":
      if(a.grow&&to.awakeningProof&&next.people[owner].returned&&!prior.people[owner].returned&&hit("gainMaxHp",owner))
        return {kind:"max-hp-awakening"};
      if(a.override&&track(to)?.discount===a.id&&track(from)?.discount!==a.id&&track(to).uses>=a.require[1])
        return {kind:"conversion-discount",count:track(to).uses};
  }
}

function staged({a,owner,step:s,from,to,branch,next,route,paid,hit}){
  if(s?.kind!=="staged"||s.id!==a.id||s.actor!==owner)return;
  if(s.stage==="answer"&&branch==="duel"&&from.shown&&hit("reveal",owner,e=>e.card===from.shown-1)&&
    hit("reveal",s.target,e=>e.card===s.card)&&paid(owner,[from.shown-1])&&paid(s.target,[s.card]))
    return {kind:"deferred-comparison",target:s.target};
  if(s.stage==="muster"&&branch===a.cue&&!from.spent&&to.spent&&
    hit("play",s.target,e=>route(deck,table,e.card)&&route(table,gear(s.target),e.card)))
    return {kind:"install-equipment",target:s.target};
  if(s.stage==="price"&&s.commit&&branch===a.cue&&to.range>0&&
    next.transfers.filter(t=>[gear(owner),hand(owner)].includes(t.src)&&t.dst===trash).length===to.range)
    return {kind:"paid-range",count:to.range};
}

function strike({a,owner,step:s,from,to,branch,hit,route,sent}){
  if(s?.kind!=="strikeChoice"||s.id!==a.id||s.owner!==owner)return;
  const publish=p=>p.strike?.notes.find(n=>n.kind==="publish"&&n.owner===owner&&n.cue===a.key+"/printed/"+branch);
  if(s.stage==="obtain"){
    const note=publish(from);
    if(note&&note.serial===from.strike.menu.serial&&hit("take",owner,e=>e.target===note.target&&e.obtain)&&
      sent(note.target,hand(owner),s.card))return {kind:"strike-gain",target:note.target};
  }
  if(s.stage==="offer"&&s.accept){
    const note=publish(to);
    if(note&&note.serial===s.use.strikeId&&note.shown.length&&note.shown.every(id=>
      hit("reveal",owner,e=>e.card===id)&&route(deck,table,id)))
      return {kind:"strike-reveal",target:note.target,count:note.shown.length};
  }
}

function decision({a,owner,step:s,prior,next,branch,used,before,hit}){
  if(a.decision==="face"){
    const e=used(owner);
    if(e&&branch===a.cue&&prior.people[owner].hp===a.when[1]&&
      before.scenario.cards[e.card].name===a.replace[0]&&e.as===a.replace[1])return {kind:"converted-face"};
  }else if(s?.kind==="decisionChoice"&&s.id===a.id&&s.actor===owner&&next.decisionBranch===branch&&
    next.decisionTarget===s.target&&a.cells[s.row]?.[s.column]?.[6]===branch&&hit("damage",s.target,e=>e.source===owner))
    return {kind:"sealed-hit",target:s.target};
}

function sequence({a,owner,step:s,branch,from,draw,hit,sent}){
  if(s?.kind!=="sequence"||s.id!==a.id||s.owner!==owner)return;
  if(s.stage==="choose"&&branch===a.grant[2]&&draw(s.helper,a.grant[1]))return {kind:"helper-draw",target:s.helper};
  if(s.stage==="commit"&&from.declaration?.name===s.action.as&&a.cues[from.declaration.position]===branch&&
    hit("play",owner,e=>e.card===s.action.card&&e.as===s.action.as)&&sent(owner,table,s.action.card))
    return {kind:"repeat-use"};
}

function collection({a,owner,step:s,action,branch,to,from,cue,route,hit,draw}){
  if(a.collection==="discount"){
    if(action.type==="activate"&&action.name===a.key&&to.collectionNotes?.some(n=>
      n.id===a.id&&n.actor===owner&&n.seq===cue.seq&&n.branch===branch)&&draw(owner,a.draw[1]))
      return {kind:"equipment-draw",count:a.draw[1]};
  }else if(s?.kind==="collection"&&s.id===a.id&&s.stage==="show"&&s.actor===owner&&from.collection?.id===a.id){
    const target=s.remaining[0];
    if(branch===a.cue&&hit("reveal",target,e=>e.card===s.card)&&route(hand(target),hand(owner),s.card))
      return {kind:"visiting-gain",target};
  }
}

function phaseCost({a,owner,branch,to,step:s,hit}){
  const n=to.phaseAccount?.note;
  if(s?.kind!=="phaseCost"||s.id!==a.id||s.actor!==owner||n?.id!==a.id||n.branch!==branch||n.stage!==s.stage)return;
  if(s.stage==="attack"&&n.target===s.target&&to.phaseAccount.skipped.length>=2&&
    hit("play",owner,e=>e.target===s.target&&e.as===n.face))return {kind:"phase-attack",target:s.target};
  if(s.stage==="settle"&&hit("heal",owner))return {kind:"phase-recovery"};
}

function claim({a,owner,branch,to,step:s,hit,paid,draw,route}){
  const l=to.claimLedger,n=l?.note;
  if(s?.kind!=="claim"||s.id!==a.id||s.actor!==owner||n?.id!==a.id||n.owner!==owner||
    n.stage!==s.stage||n.branch!==branch)return;
  if(s.stage==="reclaim"&&s.cards.length&&s.cards.every(id=>route(table,hand(owner),id))&&draw(owner,s.draw))
    return {kind:"reclaim-and-draw",count:s.cards.length};
  if(s.stage==="pay"&&l.window?.id===a.id&&l.window.stage==="inspect"&&paid(owner,l.window.paid))
    return {kind:"suit-payment",count:l.window.paid.length};
  if(s.stage==="redirect"&&s.hit.target===owner&&s.target!==owner&&hit("damage",s.target,e=>e.source===s.hit.source))
    return {kind:"redirected-hit",target:s.target};
}

function suit({a,owner,branch,to,step:s,draw,paid,hit}){
  const n=to.suitWindow.note;
  if(s?.kind!=="suit"||s.program!==a.id||s.actor!==owner||n?.program!==a.id||n.actor!==owner||n.branch!==branch)return;
  if(s.stage==="reward"&&(branch==="draw"&&draw(owner,1)||branch==="heal"&&hit("heal",owner)))return {kind:"suit-reward"};
  if(s.stage==="pay"&&n.card===s.card&&n.target===s.target&&paid(s.target,[s.card]))
    return {kind:"suit-discard",target:s.target};
}

function judgment({a,owner,branch,from,to,step:s,draw,paid,judge}){
  if(s?.kind!=="judgment"||s.program!==a.id||s.actor!==owner||from.judgment.program!==a.id)return;
  const j=to.judgment;
  if(s.stage==="target"&&branch===a.judge[3]&&paid(owner,[s.card])&&j.journal.some(r=>
    r.program===a.id&&r.owner===owner&&r.paid===s.card&&r.target===s.target&&judge(s.target)?.card===r.card-1))
    return {kind:"paid-judgment",target:s.target};
  if(s.stage==="answer"&&s.accept){
    const w=from.judgment.waiting.find(r=>r.program===a.id&&r.owner===owner&&r.seq===s.seq);
    if(w&&w.kind===branch&&j.answered.some(r=>r.seq===s.seq&&r.owner===owner&&r.result==="accept")&&draw(w.actor,1))
      return {kind:"status-draw",target:w.actor};
  }
}

function delayResult({a,owner,step:s,to,route,hit,branch}){
  if(s?.kind!=="delayAction"||s.program!==a.id||s.actor!==owner||branch!==a.play[2])return;
  const w=to.delayWindow;
  if(s.stage==="place"){
    const n=w.declared;
    if(n?.program===a.id&&n.owner===owner&&n.target===s.target&&n.card===s.card&&
      route(trash,hand(owner),s.card)&&route(hand(owner),table,s.card)&&route(table,delay(s.target),s.card))
      return {kind:"delay-reuse",target:s.target};
  }else if(s.stage==="clear"){
    const n=w.pending??w.result?.attack;
    if(n?.program===a.id&&n.owner===owner&&n.card===s.card&&n.launched&&
      route(delay(n.target),trash,s.card)&&hit("play",owner,e=>e.target===n.target))
      return {kind:"clear-and-attack",target:n.target};
  }
}

function stock({a,owner,to,route,paid,cue,branch}){
  const n=to.stockWindow.note;
  if((branch===a.take[3]||branch===a.repeat?.[2])&&n?.program===a.id&&n.owner===owner&&
    n.seq===cue.seq&&paid(owner,n.paid)&&n.got.length&&
    n.got.every(id=>route(deck,table,id)&&route(table,hand(owner),id)))
    return {kind:"stock-search",count:n.got.length};
}

function counter({a,owner,prior,next,step:s,cue,events,paid,branch}){
  const p=prior.counterWindow.pending[0];
  if(s?.kind!=="damageResponse"||p?.program!==a.id||p.owner!==owner||s.seq!==p.seq||branch!==a.discard[6])return;
  const bill=next.counterWindow.steps.find(r=>r.seq===s.seq&&r.stamp===cue.seq&&r.op==="discard"&&r.value===s.value);
  const loss=bill&&events.find(e=>e.type==="discard"&&e.card===bill.card-1);
  if(loss&&paid(loss.actor,[loss.card]))return {kind:"counter-discard",target:loss.actor};
}

function refund({a,owner,step:s,prior,next,route,draw,branch}){
  if(s?.kind==="refund"&&s.program===a.id&&s.owner===owner&&s.accept&&branch===a.offer[3]&&prior.refund.program===a.id&&
    next.refund.used.includes(s.recipient)&&route(trash,hand(s.recipient),s.card)&&draw(owner,1))
    return {kind:"refund-and-draw",target:s.recipient};
}

const ledgers={reserve,progress,staged,strike,decision,sequence,collection,phaseCost,claim,
  suit,judgment,delay:delayResult,stock,counter,refund};
export const ledgerResult=x=>ledgers[x.family]?.(x);
