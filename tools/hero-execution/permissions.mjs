import {productionCatalog} from "../../engine/skill-dsl/catalog.ts";
import {sameData} from "../../engine/same-data.ts";
import {has} from "../../engine/abilities/loadout.ts";
import {printed} from "../../engine/abilities/filters.ts";
import {viewAs,recoveryBonus,responseCount,retrial,skipPhase} from "../../engine/atomic/queries.ts";
import {isBlack} from "../../engine/cards.ts";
import {isLord} from "../../engine/contest/events.ts";
import {legalActions,recruitRule,sameAction} from "../../engine/rules.ts";
import {modify} from "../../engine/ruleset/core.ts";
import {def} from "../../engine/zones.ts";
import {hand,table,trash} from "../../engine/movement.ts";
import {committedCard,deliveredDraw} from "./receipts.mjs";

const holders=new Map(productionCatalog.heroes.map(h=>[h.versionKey,
  h.skills.flatMap(s=>s.programs.filter(p=>["library","rule","query"].includes(p.kind))
    .map(({kind,executable:a})=>({skill:s.key,type:kind,a})))]));

const physical=(t,id,src,dst)=>t.transfers.some(m=>m.src===src&&m.dst===dst&&m.id===id&&!m.bottom);
const contains=(options,x)=>options.some(a=>sameAction(a,x));

// The control is a separate menu calculation only. Withhold a query
// skill or one installed rule. Never publish the actor's unplayed cards.
function control(g,owner,skill,type,a){
  if(type==="query"){
    const players=g.players.slice();
    players[owner]={...players[owner],withheld:skill};
    return legalActions({...g,players});
  }
  const rules=g.rules.rules.filter(r=>r.id!==a.id);
  return legalActions({...g,rules:{...g.rules,rules}});
}

function observed(context,p,skill,type,a){
  const {before:g,after:t,view,action,prior,next}=context;
  const owner=p.seat,q=g.prompt,actor=q.actor,active=actor===owner,played=action.type==="play";
  switch(a.point){
    case "viewAs":{
      if(!active||(!played&&action.type!=="respond")||action.as!==a.value)return;
      const id=action.card,raw=g.scenario.cards[id];
      if(!viewAs(p,id,printed(g,p,id),raw,g.turn.seat===owner,q.kind==="rescue").some(r=>r.id===a.id))return;
      if(!committedCard(context))return;
      if(contains(control(g,owner,skill,type,a),action))return;
      return {kind:"conversion",card:id,face:raw.name,as:a.value,window:q.kind};
    }
    case "retrial":{
      if(!active||action.type!=="choose"||q.kind!=="pick")return;
      const [step,resume]=q.options[action.index].steps;
      const qualified=a.key.startsWith(a.versionKey+"/"),name=a.announce??a.key;
      if(step?.kind!=="swapJudge"||step.actor!==owner||step.name!==name||step.obtain!==(a.value==="obtain")||
        step.queryId!==(qualified?a.id:undefined)||resume?.kind!=="replaceJudge"||resume.revealed!==step.card||
        !prior.resolving.includes(step.old)||!p.hand.includes(step.card)||
        retrial(p,"hand",isBlack(printed(g,p,step.card)))?.id!==a.id)return;
      const cue=context.events.find(e=>e.type==="skill"&&e.actor===owner&&e.name===name);
      if(!cue||!sameData(cue.origin,qualified?{sourceId:"printed",branchId:"retrial",versionKey:a.versionKey,
        skillId:a.key.slice(a.versionKey.length+1)}:undefined))return;
      if(physical(next,step.card,hand(owner),table)&&physical(next,step.old,table,step.obtain?hand(owner):trash))
        return {kind:"retrial",count:1};
      return;
    }
    case "recruit":{
      if(q.kind!=="assist"||q.request.actor!==owner||action.type!=="respond"||
        recruitRule(g,q.request)?.id!==a.id)return;
      if(committedCard(context))
        return {kind:"assistance",helper:actor,card:action.card,request:q.request.kind};
      return;
    }
    case "skipPhase":{
      const [id,phase,seat,choice]=next.phaseWindow.answer;
      if(active&&phase===4&&id===a.id&&seat===owner&&choice===0&&prior.phaseWindow.request[0]===id&&
        skipPhase(p,g.turn.flags,"discard")?.id===id&&action.type==="choose"&&action.index===0&&
        (t.turn.number>g.turn.number||next.phase>phase)&&!next.transfers.some(m=>m.src===hand(owner)&&m.dst===trash))
        return {kind:"skip",phase,hand:p.hand.length,hp:p.hp};
      return;
    }
    case "recoveryBonus":{
      if(q.kind!=="rescue"||q.target!==owner||action.type!=="respond"||
        recoveryBonus(p,g.players[actor],isLord(g,p))!==1||
        recoveryBonus({...p,withheld:skill},g.players[actor],isLord(g,p))!==0)return;
      const change=next.people[owner].changes.find(d=>d.kind===2&&d.amount>=2);
      if(change&&committedCard(context)&&physical(next,action.card,hand(actor),table))
        return {kind:"recovery",source:actor,card:action.card,hp:p.hp,amount:change.amount};
      return;
    }
    case "responseCount":{
      const r=t.prompt;
      if(r?.source!==owner||!["evade","duel"].includes(r.kind)||r.actor!==next.actor||
        next.demand!==(r.kind==="evade"?1:2))return;
      const n=r.kind==="evade"?r.attack.needed:r.needed;
      if(n===2&&responseCount(p,r.kind)===2&&responseCount({...p,withheld:skill},r.kind)===1)
        return {kind:"responses",target:r.actor,request:r.kind,count:n};
      return;
    }
    case "prohibit":{
      if(active||q.kind!=="play"||p.life!=="alive")return;
      const original=legalActions(g);
      const added=control(g,owner,skill,type,a).find(x=>x.type==="play"&&x.target===owner&&
        !contains(view.actions,x)&&!contains(original,x));
      if(added)return {kind:"excluded",target:owner,hand:p.hand.length};
      return;
    }
    case "unlimitedRange":case "@distance":case "@unlimitedUse":
    case "@targetInRange":case "@cardUsable":{
      if(!active||!played||action.target==null||!committedCard(context)||
        contains(control(g,owner,skill,type,a),action))return;
      return {kind:"permission",card:action.card,face:def(g,action).name,target:action.target,priorUses:g.turn.attacks};
    }
    case "@drawCount":{
      for(const obs of next.journal){
        const value=obs.query;
        if(!value||value.event.point!==a.point||value.event.actor!==owner)continue;
        const run=book=>modify(book,value.view,value.event,value.lo,value.hi);
        const enabled=run(g.rules.rules),without=run(g.rules.rules.filter(r=>r.id!==a.id)).result;
        if(enabled.result===value.result&&without!==value.result&&
            enabled.keys.some(k=>k.id===a.id&&k.owner===owner)&&
            deliveredDraw(context,owner,value.result))
          return {kind:"drawCount",count:value.result,without};
      }
      return;
    }
    default:{
      if(a.replace!==null||!active||prior.ruleAnswer?.id!==a.id||prior.ruleAnswer.owner!==owner||
          action.type!=="choose"||action.index!==0)return;
      for(const obs of next.journal){
        const x=obs.step?.label?.automatic?.note?.execute;
        if(!x||x.key.id!==a.id||x.key.owner!==owner||!x.effect||typeof x.effect!=="object")continue;
        if(x.effect.draw){
          const count=x.effect.draw.n;
          if(deliveredDraw(context,owner,count))return {kind:"draw",count};
        }
        if(x.effect.mark&&next.journal.some(o=>o.query?.event.point==="@drawCount"&&
          o.query.view.marks.some(k=>k.id===x.effect.mark.n&&k.owner===owner)))
          return {kind:"mark",mark:x.effect.mark.n};
      }
    }
  }
}

export function observe(context){
  for(const p of context.before.players){
    if(!p.general||p.concealed||p.life==="dead")continue;
    for(const {skill,type,a} of holders.get(p.general.versionKey)??[]){
      if(!has(p,skill))continue;
      // A counterfactual negative menu is useful only if the installed
      // rule was in the actual book before removal.
      if(type!=="query"&&!context.before.rules.rules.some(r=>r.id===a.id&&sameData(r,a)))continue;
      const facts=observed(context,p,skill,type,a);
      if(facts)context.emit({id:a.id,owner:p.seat,...facts});
    }
  }
}
