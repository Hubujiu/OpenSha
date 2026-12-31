import {accountOwner,licensed} from "./training.ts";
import { validSeizure,raidFrame } from "./seizure.ts";
import { enduranceFrame,validEndurance } from "./endurance-check.ts";
import { validHits,waitingHits } from "./injury.ts";
import { strategyValid } from "./strategy-check.ts";
import { rageBook,validRage } from "./rage-check.ts";
import { validWeather } from "./weather.ts";
import { legalFate,pendingMarks } from "./sentence.ts";
import { maskSnapshot,masksLegal } from "./masks.ts";
import { has,seatOrder } from "../rules.ts";
import { distinctScars,supported } from "./defiance.ts";
import { pendingFruit,validTokens } from "./tokens.ts";
import type { Action,Game } from "../model.ts";
import { checkPiles,checkTransfers,locations } from "../ledger.ts";
import { attached,gear,hand } from "../movement.ts";
import { lifeCode } from "../codes.ts";
import { trialVitals } from "../health.ts";
import { rule } from "../vm.ts";

function demand(ok:unknown,why:string):asserts ok {
  if(!ok)throw new Error("Skill bench rejected "+why);
}
const code=(g:Game)=>g.result===null ? 0 : g.result==="draw" ? 1 : typeof g.result==="number"?2+g.result:-1;
function oathChange(g:Game,t:Game) {
  const a=g.oath,b=t.oath;
  if(!a && !b || a===b && a?.state!=="pending")return null;
  demand(b,"declaration erased");
  if(b.state==="pending")demand(t.prompt?.actor===b.queue[0] && t.resolving.includes(b.card) &&
      b.turn===t.turn.number && b.judge==null,"missing sealed payment");
  else demand(!b.queue.length,"outstanding challenge");
  if(a?.state!=="pending"){
    const p=g.players[b.actor],face=g.scenario.cards[b.face];
    const queue=seatOrder(g,g.turn.seat).filter(i=>i!==b.actor && !has(g.players[i],"缠怨"));
    demand(b.turn===g.turn.number && (a?.turn??-1)<b.turn && p?.seat===g.prompt?.actor && has(p,"蛊惑") &&
      p.hand.includes(b.card) && t.transfers.some(m=>m.id===b.card && m.src===hand(b.actor) && m.dst===2) &&
      (face?.family==="基本" || face?.family==="锦囊") && b.judge==null &&
      b.state===(queue.length?"pending":"trusted") && b.queue.length===queue.length &&
      queue.every((j,k)=>b.queue[k]===j),"invalid declaration");
    return null;
  }
  const [judge,...rest]=a.queue;
  demand(judge===g.prompt?.actor && b.actor===a.actor && b.turn===a.turn && b.card===a.card &&
    b.face===a.face && !g.players[judge].resent,"changed declaration");
  if(b.judge==null){
    demand(b.state===(rest.length?"pending":"trusted") && b.queue.length===rest.length &&
      rest.every((i,k)=>b.queue[k]===i),"skipped challenge");
    return null;
  }
  const honest=g.scenario.cards[b.face].name===g.scenario.cards[b.card].name;
  demand(b.judge===judge && b.state===(honest?"honest":"false"),"false challenge result");
  if(!honest)demand(t.transfers.some(m=>m.id===b.card && m.src===2 && m.dst===1),"unpaid bluff");
  return honest?judge:null;
}
export function certifyTrial(g:Game,t:Game,a:Action){
  demand(g.scenario===t.scenario && g.rules===t.rules && g.players.length===t.players.length &&
    rule("contestStep",code(g),g.revision,t.revision,g.prompt!.actor,a.actor,a.at),"command");
  if(g.sky || t.sky)demand(validWeather(g,t),"invalid star cost");
  demand(validSeizure(g,t,a),"invalid temporary skill transfer");
  demand(validHits(g,t),"invalid damage receipts");
  demand(strategyValid(g,t,a),"invalid strategy payment");
  demand(validEndurance(g,t,a),"invalid endurance or extra turn");
  demand(legalFate(g,t),"invalid nightmare judgement");
  if(g.masks || t.masks)demand(masksLegal(g,t),"invalid mask change");
  demand(t.deaths.length<=1,"skill loss count");
  const curse=t.deaths[0],judge=oathChange(g,t);
  if(curse) {
    const p=g.players[curse.victim];
    demand(p && p.life!=="dead" && accountOwner(g,p,"deathSilence") && !p.silenced &&
      t.players[p.seat].life==="dead" && curse.credit!=null && curse.credit!==p.seat &&
      g.players[curse.credit] && g.players[curse.credit].life!=="dead" && !g.players[curse.credit]?.silenced,"skill loss source");
  }
  for(const [i,p] of g.players.entries()) {
    const q=t.players[i];
    demand(p.seat===i && q.seat===i && p.team===q.team && p.general?.name===q.general?.name,"seating");
    if(accountOwner(g,p,"fury"))demand(validRage(g,t,p,q),"rage account");
    else demand(q.rage==null && !q.breaches,"foreign rage");
    if(accountOwner(g,q,"rotation")){
      demand(q.life==="dead" || !has(q,"结营") || q.linked,"permanent chain");
      const moved=t.rotated===p.seat;
      demand(!!q.yin===(!!p.yin!==moved) && (!moved || t.changes[i].some(d=>
        d.amount===1 && d.kind===(p.yin?3:1))),"unpaid stance change");
    }
    demand(!!q.resent===((!!p.resent || i===judge) && curse?.credit!==i),"unearned challenge penalty");
    demand(!q.disabled?.some(k=>q.equipment[k]!=null) && (!q.noJudge || !q.delays.length) &&
      (!q.storage.length || q.equipment.treasure!=null),"disabled area");
    if(p.noJudge){
      demand(q.noJudge,"restored judgment area");
      for(const k of p.disabled??[])if(!q.disabled?.includes(k))
        demand(t.transfers.some(m=>{
          const e=t.scenario.cards[m.id]?.effect;
          return e?.kind==="equipment" && e.slot===k && m.dst===hand(i) &&
            g.players.some(from=>from.seat!==i && m.src===gear(from.seat));
        }),"unpaid slot recovery");
    }
    if(p.benefit)demand(q.benefit===p.benefit && p.disabled?.every(k=>q.disabled?.includes(k)),"lost permanent benefit");
    if(q.raided || p.raided){
      const history=q.raided??[];
      demand(accountOwner(g,p,"previousTargets") && (p.raided??[]).every((target,j)=>target===history[j]) &&
        history.every(target=>target!==i && g.players[target]) && new Set(history).size===history.length,"raid history");
    }
    const old=p.spent??[], used=q.spent??[];
    demand(old.every((skill,i)=>used[i]===skill) && used.length===new Set(used).size,"limited ability reused");
    demand(!!q.silenced===(!!p.silenced || curse?.credit===i) &&
      (!p.silenced || old.length===used.length),"unexplained skill loss or restoration");
    const captain=g.scenario.training?.captain===i;
    demand(used.every(k=>licensed(g,p,k)),"skill owner");
    const checkpoint=t.thresholds?.[i];
    const claimed=used.slice(old.length).some(k=>k==="凿险" || k==="鸿举");
    demand((checkpoint!=null)===claimed,"threshold receipt");
    if(checkpoint!=null){
      demand(Number.isInteger(checkpoint) && checkpoint>=0 && checkpoint<=t.transfers.length,"threshold step");
      const slot=attached(i);
      let held=p.fields?.length??0;
      for(let j=0;j<checkpoint;j++){
        const m=t.transfers[j];
        held+=Number(m.dst===slot)-Number(m.src===slot);
      }
      demand(held>=3 && t.changes[i].filter(d=>d.kind===3 && d.amount===1).length===1,"threshold cost");
    }
    const promoted=captain && !old.includes("若愚") && used.includes("若愚");
    demand(t.changes[i].filter(d=>d.kind===5).length===Number(promoted),"promotion count");
    const v=t.changes[i].reduce((v,d)=>{
      if(d.kind===8){
        demand(!d.amount && v.life!==2 && d===t.changes[i].at(-1),"invalid elimination");
        return {...v,hp:Math.min(0,v.hp),life:2};
      }
      if(d.kind!==6 && d.kind!==7)return trialVitals(v,d,promoted);
      demand(accountOwner(g,p,"lastStand") && !p.silenced && v.hp<=0 && v.cap>0,"waiver holder");
      if(d.kind===7){
        demand(curse?.credit===i && v.life===0 && d.amount===0,"reauthorized dying");
        return {...v,life:1};
      }
      demand(v.life===1 && Number.isSafeInteger(d.amount) && d.amount>=0 && d.amount<=t.transfers.length,"waiver timing");
      const slot=attached(i),ids=new Set(p.fields);
      for(let j=0;j<d.amount;j++){
        const m=t.transfers[j];
        if(m.src===slot)ids.delete(m.id);
        if(m.dst===slot)ids.add(m.id);
      }
      demand(distinctScars(t,[...ids],v.hp),"waiver cards");
      return {...v,life:0};
    },{hp:p.hp,cap:p.maxHp,life:lifeCode[p.life]});
    if(q.life==="alive" && q.hp<=0)demand(supported(t,q),"unbacked survival");
    demand(q.hp===v.hp && q.maxHp===v.cap && lifeCode[q.life]===v.life,"unexplained health change");
  }
  if(g.tokens || t.tokens || g.players.some(p=>p.oranges) || t.players.some(p=>p.oranges))
    demand(validTokens(g,t),"fruit ledger");
  checkTransfers(g,t);
  checkPiles(g,t);
  if(t.result!==null) {
    const sides=[...new Set(t.players.filter(p=>p.life!=="dead").map(p=>p.team))];
    demand(code(t)===rule("contestResult",sides.length,sides[0]??0),"result");
  }
}

/** No prompts, captions, judgments in progress or private hand order
 * cross this verification boundary. Keep all traces out of the bundle. */
export function trialFrame(g:Game){
  return {stratagem:g.stratagem??null,fireline:g.fireline??null,disarms:g.disarms??[],
    endurance:enduranceFrame(g),rage:rageBook(g),raid:raidFrame(g),hits:g.hits??[],settledHits:g.settledHits??[],waitingHits:waitingHits(g),
    rotated:g.rotated??null,camp:g.camp??null,camps:g.camps??[],starts:g.ticks.filter(t=>t.kind<=1).map(t=>t.value),sky:g.sky??null,fate:g.fate??null,verdictAt:g.verdictAt??null,queued:pendingMarks(g),
    patterns:g.patterns??[],masks:maskSnapshot(g),oath:g.oath??null,turn:g.turn.number,active:g.turn.seat,tokens:g.tokens??[],pending:pendingFruit(g),curse:g.deaths[0]?.credit??null,revision:g.revision,actor:g.prompt?.actor??g.players.length,result:code(g),
    winners:g.winners,stock:g.drawPile,waste:g.discardPile,locations:Array.from(locations(g)),seats:g.players.map(p=>({
      strategy:p.strategy??0,yin:!!p.yin,linked:p.linked,nightmares:p.nightmares??0,team:p.team,name:p.general!.name,resent:!!p.resent,hp:p.hp,cap:p.maxHp,life:lifeCode[p.life],
      areas:{closed:p.disabled??[],noJudge:!!p.noJudge,benefit:p.benefit??null},
      checkpoint:g.thresholds?.[p.seat]??null,oranges:p.oranges??0,raided:p.raided??[],silenced:!!p.silenced,captain:g.scenario.training?.captain===p.seat,spent:p.spent??[],changes:g.changes[p.seat],
    }))};
}
