import type {Action,Game,DamageEffect} from "../engine/model.ts";
import {newMatch,submit,perspective,chooseBotAction,encode,trySubmit} from "../engine/index.ts";
import {restoreChunks} from "../engine/match.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {maDai,wuYi,benxiFlag,cohortRiding} from "./h110-cohort-reference.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
import {distance} from "../engine/rules.ts";
import {def} from "../engine/zones.ts";
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg)}
function rejected(fn:()=>unknown){try{fn();return false}catch{return true}}
export function cohortDecision(g:Game,key:string,decline=false):Action {
  const v=perspective(g,g.prompt!.actor);
  if(g.draft){const i=v.candidates.findIndex(h=>h.versionKey===key);if(i>=0)return v.actions[i]}
  if(v.prompt?.kind==="pick" && v.prompt.title==="潜袭")return v.actions[decline?1:0];
  if(key===wuYi && v.prompt?.kind==="play" && v.players[v.viewer].general?.versionKey===key){
    const extra=v.actions.find(a=>a.type==="play" && a.extra?.length && a.target!==null && def(g,a).effect.kind==="attack");
    if(extra)return extra;
    const setup=v.actions.find(a=>a.type==="play" && ["equipment","draw","recover","wine"].includes(def(g,a).effect.kind));
    if(setup)return setup;
  }
  return chooseBotAction(v);
}
function* cohortSteps(key:string,seed:number,decline=false,capture=false){
  const scenario=pilotIdentity(5,key);
  let m=newMatch(scenario,seed),owner=0,pending:DamageEffect|undefined;
  const trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
  const counts={selected:0,skills:0,extraTargets:0,armorWindows:0,counterUses:0,ordinaryResponses:0,offTurnCounters:0,ambush:0,heart:0,heartDamage:0,nonHeart:0,maxHpReplacement:0,
    decline:0,privateChoices:0,riding:0,stale:0,foreign:0,duplicateTargets:0,forgedLedger:0,voice:0,intro:0,resultVoice:0,deathVoice:0,restoreAtSkill:0};
  const stream=pilotSpeech();stream.reset(key+":"+seed,0);
  while(m.state.prompt && m.state.revision<1200){
    const g=m.state,a=cohortDecision(g,key,decline),before=g.sequence,unchanged=JSON.stringify(g);
    if(a.type==="play" && a.extra?.length && g.players[a.actor]?.general?.versionKey===key && def(g,a).effect.kind==="attack"){
      counts.extraTargets++;
      check(a.target!==null,"extra target requires primary");
      const bad=trySubmit(m,{...a,extra:[a.target]});
      check(!bad.accepted && bad.match===m,"duplicate targets accepted");counts.duplicateTargets++;
    }
    if(g.prompt?.kind==="evade" && g.players[g.prompt.attack.source]?.general?.versionKey===key &&
      g.players[g.prompt.attack.target].equipment.armor!==undefined && g.prompt.attack.ignoreArmor)counts.armorWindows++;
    if(g.prompt?.kind==="pick" && g.prompt.title==="潜袭"){
      const other=perspective(g,(g.prompt.actor+1)%5);
      check(other.prompt?.kind==="pick" && !other.prompt.options.length && !other.actions.length,"private ambush choice leaked");
      counts.privateChoices++;
      if(decline)counts.decline++;
      else {
        const step=g.prompt.options[0].steps[0];
        check(step.kind==="hitReply"&&step.stage==="start"&&step.id===600004,"wrong judgement program");
        pending=step.hit;
      }
    }
    const stale=trySubmit(m,{...a,at:a.at-1}),foreign=trySubmit(m,{...a,actor:(a.actor+1)%5});
    check(!stale.accepted && stale.match===m && !foreign.accepted && foreign.match===m && JSON.stringify(g)===unchanged,"rejected action changed state");
    counts.stale++;counts.foreign++;
    const next=submit(m,a),target=next.state.players.find(t=>t.general?.versionKey===key);
    if(target)owner=target.seat;
    if(g.draft && !next.state.draft){
      check(target,"target not selected from real draft");counts.selected++;
      if(key===maDai){
        // Pure read-only control: same public state, remove only the scoped distance query.
        const state=next.state,seq=state.sequence,raw={...state,rules:{...state.rules,rules:state.rules.rules.filter(r=>r.id!==cohortRiding.id)}};
        for(const q of state.players)if(q.seat!==owner && q.life!=="dead"){
          const base=distance(raw,owner,q.seat);
          check(distance(state,owner,q.seat)===Math.max(1,base-1),"wrong Ma Dai riding distance");
          if(base>1)counts.riding++;
        }
        check(state.sequence===seq,"pure riding query emitted an event");
      }
    }
    const events=next.state.events.filter(e=>e.seq>before);
    if(key===wuYi && a.type==="respond" && g.players[a.actor]?.general?.versionKey===key){
      const printed=events.filter(e=>e.type==="skill" && e.actor===a.actor && e.origin?.versionKey===key && e.origin.skillId==="sk-3346");
      if(g.prompt?.kind==="counter"){
        if(g.turn.seat===a.actor){
          check(printed.length===1,"own-turn counter did not count exactly once");
          counts.counterUses++;
        }else{check(!printed.length,"off-turn counter counted");counts.offTurnCounters++;}
      }else if(g.prompt?.kind==="evade" || g.prompt?.kind==="duel"){
        check(!printed.length,"ordinary response counted as a use");counts.ordinaryResponses++;
      }
    }

    const routed=stream.observe(perspective(next.state,owner),before);
    for(const r of routed){
      if(r.address.kind==="intro")counts.intro++;
      else if(r.address.kind==="death")counts.deathVoice++;
      else if(["win","loss","draw"].includes(r.address.kind))counts.resultVoice++;
    }
    for(const e of events){
      if(e.type==="skill" && e.origin?.versionKey===key){
        counts.skills++;
        if(e.origin.skillId==="sk-1540")counts.ambush++;
        check(routed.some(x=>x.seq===e.seq && x.address.versionKey===key && x.address.kind==="skill"),"missing exact public skill route");
        check(!stream.take(),"unapproved recording entered queue");counts.voice++;
        if(!counts.restoreAtSkill){
          yield;
          check(JSON.stringify((yield* restoreChunks(scenario,encode(next))).state)===JSON.stringify(next.state),"skill checkpoint restore mismatch");
          counts.restoreAtSkill++;
        }
      }
      if(e.type==="judge" && e.name==="潜袭"){
        check(pending && pending.source===e.actor,"ambush judgment has no accepted hit");
        const rest=events.filter(x=>x.seq>e.seq),victim=pending.target,source=pending.source;
        if(next.state.scenario.cards[e.card].suit==="♥"){
          counts.heart++;
          check(!rest.some(x=>x.type==="loseMaxHp" && x.actor===victim),"heart incorrectly replaces damage");
          if(rest.some(x=>x.type==="damage" && x.actor===victim && x.source===source))counts.heartDamage++;
        }else{
          counts.nonHeart++;
          check(rest.some(x=>x.type==="loseMaxHp" && x.actor===victim && x.amount===1),"non-heart did not replace damage with cap loss");
          check(!rest.some(x=>x.type==="damage" && x.actor===victim && x.source===source),"non-heart also damaged victim");
          counts.maxHpReplacement++;
        }
        pending=undefined;
      }
    }
    if(key===wuYi && g.turn.number===next.state.turn.number && next.state.turn.flags.filter(x=>x===benxiFlag).length>g.turn.flags.filter(x=>x===benxiFlag).length){
      const b=project(g),t=project(next.state),c=command(a);
      check(rejected(()=>certify(b,{...t,flags:[...t.flags,benxiFlag]},c)),"forged extra Benxi count accepted");
      check(rejected(()=>certify(b,{...t,flags:t.flags.filter(x=>x!==benxiFlag)},c)),"erased Benxi count accepted");
      counts.forgedLedger+=2;
    }
    check(!stream.observe(perspective(next.state,owner),before).length,"voice event replayed");
    if(capture)trace.moves.push({action:command(a),next:project(next.state)});
    m=next;
    if(m.state.revision%16===0)yield;
  }
  check(m.state.result!==null,"not terminal");
  yield;
  // Drive every validated command page through the same generator as the UI.
  // The 449-move game otherwise blocks one synchronous NSH call on Windows.
  const restored=yield* restoreChunks(scenario,encode(m));
  check(encode(restored)===encode(m),"terminal command history mismatch");
  check(JSON.stringify(restored.state)===JSON.stringify(m.state),"terminal restore mismatch");
  stream.reset(key,m.state.sequence);
  check(!stream.observe(perspective(restored.state,owner),m.state.sequence).length,"restored voice replay");
  return {summary:{key,seed,declinePolicy:decline,moves:m.state.revision,owner,result:m.state.result,...counts},trace};
}

export function runCohort(key:string,seed:number,decline=false,capture=false){
  const steps=cohortSteps(key,seed,decline,capture);
  for(;;){const result=steps.next();if(result.done)return result.value;}
}
export async function runCohortHeadless(key:string,seed:number,decline=false){
  const steps=cohortSteps(key,seed,decline);
  for(;;){const result=steps.next();if(result.done)return result.value;
    await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
}
