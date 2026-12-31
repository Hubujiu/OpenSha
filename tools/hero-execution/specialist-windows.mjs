import {deck,hand,table,trash,attached} from "../../engine/movement.ts";
import {distance} from "../../engine/rules.ts";
import {distanceCredit} from "../../engine/atomic/intercepts.ts";
import {familyFlag} from "../../engine/skill-dsl/reaction-book.ts";

function history({a,owner,prior,next,action,branch,draw,hit,used,cue}){
  if(branch!==a.branch||owner!==action.actor)return;
  if(a.listen==="published"){
    if(action.type==="activate"&&action.name===a.key&&next.flags.includes(a.key)&&draw(owner,a.close[2][1]))
      return {kind:"threshold-draw",count:a.close[2][1]};
    return;
  }
  const use=used(owner),mark=a.key+(a.listen==="use"?"/use":"");
  const tally=f=>f.flags.filter(v=>v===mark).length;
  if(!use||use.seq>=cue.seq||tally(next)!==tally(prior)+1)return;
  if(a.listen==="use")return {kind:"distance-counter",count:tally(next)};
  if(a.listen==="commit"&&use.type==="play"&&hit("damage",use.target,e=>e.source===owner&&e.seq>cue.seq))
    return {kind:"committed-hit",target:use.target,count:tally(next)};
}

function challenge({a,owner,branch,step:s,paid,hit,route,to}){
  if(s?.kind!=="challenge"||s.id!==a.id||s.actor!==owner)return;
  const target=s.target;
  if(!a.compare&&s.stage==="target"){
    const [op,amount,label]=a.prices[s.price];
    if(branch===label&&op==="hp"&&hit("loseHp",owner,e=>e.amount===amount)&&hit("damage",target,e=>e.source===owner))
      return {kind:"hp-for-damage",target};
  }
  if(!a.compare||s.stage!=="peer"||!hit("reveal",owner,e=>e.card===s.first)||
    !hit("reveal",target,e=>e.card===s.card))return;
  if(a.compare.settle==="payment"){
    if(a.announce.includes(branch)&&paid(owner,[s.first])&&paid(target,[s.card]))return {kind:"paid-comparison",target};
  }else{
    const results=a.compare.channel===1?to.compareResults:to.comparison2Results;
    if(a.announce===branch&&route(hand(owner),table,s.first)&&route(hand(target),table,s.card)&&
      results?.some(r=>r.owner===owner&&r.target===target&&r.cards[0]===s.first&&r.cards[1]===s.card))
      return {kind:"sealed-comparison",target};
  }
}

// A locked credit can be announced while every reachable seat is already
// adjacent. Require an actual change from the physical five-seat distance.
function range({a,owner,branch,after}){
  if(a.body[1][2]!==branch)return;
  const seats=after.players.filter(p=>p.life==="alive");
  if(seats.length!==5)return;
  const p=seats[owner],credit=a.body[0][1]==="lostHp"?p.maxHp-p.hp:a.body[0][1];
  if(credit<=0||distanceCredit(after,owner)!==credit)return;
  for(const t of seats){
    const gap=Math.abs(t.seat-owner);
    const base=Math.min(gap,seats.length-gap)+Number(t.equipment.defensive!=null)-Number(p.equipment.offensive!=null);
    if(base<=1)continue;
    const d=distance(after,owner,t.seat);
    if(d===Math.max(1,base-credit))return {kind:"distance-credit",target:t.seat,count:base-d};
  }
}

function intercept(x){
  const {a,owner,branch,step:s,hit,judge,paid,draw}=x;
  if(a.timing==="distance")return range(x);
  if(s?.id!==a.id)return;
  if(s.kind==="gateReply"&&s.actor===owner&&s.accept&&branch==="ambush"&&draw(owner,1))
    return {kind:"preparation-draw"};
  if(s.kind!=="hitReply"||s.hit.source!==owner)return;
  const target=s.hit.target;
  if(a.timing==="replace"&&branch==="base"&&judge(owner)&&hit("loseMaxHp",target))
    return {kind:"replace-hit",target};
  if(a.timing==="enhance"&&s.stage==="bill"){
    if(branch==="boost"&&s.cards===null&&hit("damage",target,e=>e.source===owner&&e.amount===s.hit.damage+1))
      return {kind:"enhanced-hit",target};
    if(branch==="discard"&&paid(target,s.cards)&&paid(owner,[x.before.players[owner].equipment.weapon]))
      return {kind:"weapon-bill",target};
  }
}

function transfer({a,owner,branch,step:s,from,route,draw}){
  if(s?.id!==a.id)return;
  if(s.kind==="giftOffer"&&branch==="assist"&&s.owner===owner&&s.stage==="accept"&&draw(owner,1))
    return {kind:"assist-draw"};
  if(s.kind==="replyAllocation"&&branch==="base"&&s.receipt.actor===owner&&
    route(table,hand(s.recipient),s.receipt.dodge))return {kind:"reply-allocation",target:s.recipient};
  if(s.kind==="chooseAllocation"&&branch==="keep"&&s.choice.recipient===owner&&from.slash.length&&
    from.slash.every(id=>route(table,hand(owner),id)))return {kind:"recover-material",count:from.slash.length};
}

function setResult(x){
  const {a,owner,branch,step:s,from,draw,paid,hit,used,route,prior,next,before}=x;
  if(a.form==="rankUse"){
    const use=used(owner);
    if(use&&prior.atlasRank>0&&next.atlasRank>0&&next.atlasRank===before.scenario.cards[use.card].rank&&
      prior.atlasRank%next.atlasRank===0&&a.cues.slice(1).includes(branch)&&draw(owner,1))return {kind:"divisor-draw"};
    return;
  }
  if(s?.id!==a.id||from.group?.id!==a.id||from.group.owner!==owner)return;
  if(s.kind==="drawExchange"&&s.owner===owner&&draw(s.actor,1)){
    const count=prior.people[s.actor].hand.length+1;
    if(s.actor!==owner&&branch===a.cues[1]&&
      next.transfers.filter(t=>t.src===hand(s.actor)&&t.dst===hand(owner)).length===count)
      return {kind:"hand-exchange",target:s.actor,count};
    return;
  }
  if(s.kind!=="setStep"||s.actor!==owner||s.next!==undefined||a.price&&!paid(owner,s.cards))return;
  const targets=s.targets;
  if(a.seats?.[1]==="equipped"&&branch===a.cue&&targets.length>=2&&targets.every(t=>draw(t,1)))
    return {kind:"distributed-draw",count:targets.length};
  if(a.seats?.[1]==="linked"&&branch===a.cue&&targets.length&&targets.every(t=>prior.people[t].status.linked&&
    hit("link",t,e=>!e.active)&&hit("damage",t,e=>e.source===owner&&e.nature==="fire")))
    return {kind:"unlink-damage",count:targets.length};
  if(a.seats?.[1]==="wounded"&&a.cue.slice(1).includes(branch)&&targets.length&&targets.every(t=>hit("heal",t)))
    return {kind:"distributed-heal",count:targets.length};
  if(a.body[0][0]==="searchRank"&&branch===a.cue){
    const rank=id=>before.scenario.cards[id].rank,n=a.body[0][1];
    const goal=s.cards.reduce((total,id)=>total+rank(id),0)%n||n;
    if(next.transfers.some(t=>t.src===deck&&t.dst===table&&rank(t.id)===goal&&route(table,hand(owner),t.id)))
      return {kind:"paid-rank-search",count:s.cards.length};
  }
}

function offer({a,owner,branch,step:s,from,hit,draw,paid}){
  if(s?.kind!=="offer"||s.id!==a.id||s.actor!==owner||from.offer?.id!==a.id||from.offer.owner!==owner)return;
  const target=s.target;
  if(s.stage==="confirm"&&branch==="base"&&s.cards.length&&s.cards.every(t=>draw(t,1)))
    return {kind:"wounded-draw",count:s.cards.length};
  if(s.stage==="inspect"&&branch==="slash"&&hit("play",owner,e=>e.target===target&&e.as===a.cases[0].at(-1)[1]))
    return {kind:"inspection-attack",target};
  if(s.stage!=="reply"||s.card==null||!paid(target,[s.card]))return;
  if(branch==="duel"&&hit("play",owner,e=>e.target===target&&e.card===s.cards[0]))
    return {kind:"forced-duel",target};
  if(branch==="equip"&&draw(owner,1))return {kind:"equipment-reply",target};
  if(branch==="discard"&&hit("discard",target,e=>e.card===s.card))return {kind:"reply-discard",target};
}

function field({a,owner,branch,step:s,from,to,next,prior,draw,hit,route}){
  if(a.form==="threshold"&&a.timing==="before"){
    const count=prior.people[owner].fields.length;
    if(branch===a.reward[2]&&count>=a.require[1]&&to.field?.id===a.id&&draw(owner,count))
      return {kind:"threshold-redraw",count};
    return;
  }
  if(s?.id!==a.id||s.kind!=="field"||from.field?.id!==a.id||s.actor!==owner)return;
  if(a.form==="threshold"&&s.stage==="reward"&&branch==="draw"&&draw(owner,a.reward[1][1])&&
    hit("loseMaxHp",owner)&&next.people[owner].awakened)return {kind:"awaken"};
  if(a.form!=="collect"||branch!==a.cue)return;
  if(s.stage==="accept"&&to.field?.stage==="deposit"&&to.field.id===a.id&&draw(owner,1))return {kind:"deposit-draw"};
  const attachedCards=next.people[owner].fields.filter(id=>!prior.people[owner].fields.includes(id)&&route(table,attached(owner),id));
  if(attachedCards.length)return {kind:"attachment",count:attachedCards.length};
}

function gift({a,owner,branch,step:s,draw,prior,next,to,hit,sent,route,cue,before}){
  if(branch!==a.cue)return;
  if(a.trigger==="deal"){
    const count=next.people[owner].cap;
    if(before.draft&&cue.turn===0&&draw(owner,count,e=>e.seq===cue.seq+1)&&
      draw(owner,before.scenario.initialHand,e=>e.seq<cue.seq))return {kind:"deal-bonus",count};
    return;
  }
  if(s?.kind!=="donate"||s.id!==a.id||s.owner!==owner)return;
  const target=s.target;
  if(["target","send"].includes(s.stage)&&s.cards.length&&s.cards.every(id=>sent(owner,hand(target),id)))
    return {kind:"donation",target,count:s.cards.length};
  if(s.stage==="obtain"&&sent(target,hand(owner),s.card)&&hit("take",owner,e=>e.target===target&&e.obtain))
    return {kind:"phase-take",target};
  if(s.stage==="reveal"&&to.giftChoice?.id===a.id&&to.giftChoice.stage==="exact"&&to.giftChoice.other===target&&
    prior.people[owner].hand.length>=a.minimum&&prior.people[owner].hand.every(id=>hit("reveal",owner,e=>e.card===id)))
    return {kind:"hand-reveal",target};
  if(s.stage==="return"&&route(trash,hand(prior.owner),s.card))return {kind:"return-discard",target:prior.owner};
}

function reaction({a,owner,branch,step:s,draw,to,judge,next}){
  if(s?.kind!=="reaction"||s.id!==a.id||s.actor!==owner||to.reactionCue!==owner+"/"+a.key+"/"+branch)return;
  if(s.stage==="resolve"&&branch==="draw"&&draw(s.choice.target,2))return {kind:"suit-draw",target:s.choice.target};
  if(s.stage==="bind"&&to.relations?.some(r=>r.id===a.id&&r.actor===owner&&r.target===s.target))
    return {kind:"bind-seat",target:s.target};
  if(s.stage==="judge"&&s.accept&&judge(owner))return {kind:"damage-judgment"};
  if(s.stage==="cancel"&&s.use.target===owner&&s.use.chosen?.length>=2&&draw(owner,1))return {kind:"cancel-and-draw"};
  if(s.stage==="impose"&&branch===s.family&&next.flags.includes(familyFlag(a,s.event.turn,s.event.source,s.family)))
    return {kind:"restrict-family",target:s.event.source};
}

const windows={history,challenge,intercept,transfer,set:setResult,offer,field,gift,reaction};
export const windowResult=x=>windows[x.family]?.(x);
