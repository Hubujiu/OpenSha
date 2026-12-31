import type {Action,Game} from "../engine/model.ts";
import {newMatch,submit,trySubmit,perspective,chooseBotAction,encode} from "../engine/index.ts";
import {restoreChunks} from "../engine/match.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zhouClassic} from "./zhou-classic-reference.ts";
import {hand,table,trash} from "../engine/movement.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg)}
export type Policy="self"|"gift"|"decline"|"declineFollow";
export function zhouDecision(g:Game,policy:Policy):Action{
  const v=perspective(g,g.prompt!.actor),q=v.prompt;
  if(g.draft){const i=v.candidates.findIndex(h=>h.versionKey===zhouClassic);if(i>=0)return v.actions[i]}
  if(q?.kind==="pick"){
    if(q.title==="忠勇 · 交闪"){
      if(policy==="decline")return v.actions.at(-1)!;
      const i=q.options.findIndex(o=>o.target!==undefined&&(policy==="self"?o.target===v.viewer:o.target!==v.viewer));
      return v.actions[i>=0?i:0];
    }
    if(q.title==="忠勇 · 追杀")return policy==="declineFollow"?v.actions.at(-1)!:v.actions[0];
  }
  return chooseBotAction(v);
}
function* steps(seed:number,policy:Policy,capture=false){
  const scenario=pilotIdentity(5,zhouClassic);let m=newMatch(scenario,seed),owner=-1,recipient=-1;
  const trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
  const windows:{index:number;title:string;actor:number;dodge?:number;target?:number;card?:number}[]=[];
  const c={selected:0,offers:0,self:0,gift:0,decline:0,follow:0,declineFollow:0,stale:0,foreign:0,badIndex:0,voice:0,intro:0,death:0,resultVoice:0,restoreOffer:0,restoreFollow:0};
  const voice=pilotSpeech();voice.reset(zhouClassic+":"+seed+":"+policy,0);
  while(m.state.prompt && m.state.revision<1500){
    const g=m.state,q=g.prompt!,a=zhouDecision(g,policy),seq=g.sequence,before=JSON.stringify(g);
    const z=q.kind==="pick" && ["忠勇 · 交闪","忠勇 · 追杀"].includes(q.title);
    if(z && q.kind==="pick"){
      check(a.type==="choose","wrong classic Zhou command");
      const v=perspective(g,(q.actor+1)%g.players.length);
      check(v.prompt?.kind==="pick" && !v.prompt.options.length && !v.actions.length,"private choice leaked");
      const wrong=trySubmit(m,{...a,index:q.options.length});check(!wrong.accepted&&wrong.match===m,"invalid index accepted");c.badIndex++;
      const restoreKey=q.title==="忠勇 · 交闪"?"restoreOffer":"restoreFollow";
      if(!c[restoreKey]){
        yield;
        const restored=yield* restoreChunks(scenario,encode(m));
        check(JSON.stringify(restored.state)===JSON.stringify(g),"pending restore differs");
        c[restoreKey]++;yield;
      }
      if(capture){const o=q.options[a.index],s=q.options[0].steps[0];windows.push({index:trace.moves.length,title:q.title,actor:q.actor,dodge:s.kind==="replyAllocation"?s.receipt.dodge:undefined,target:o.target,card:o.card});}
    }
    const stale=trySubmit(m,{...a,at:a.at-1}),foreign=trySubmit(m,{...a,actor:(a.actor+1)%g.players.length});
    check(!stale.accepted&&stale.match===m&&!foreign.accepted&&foreign.match===m&&JSON.stringify(g)===before,"invalid command mutated state");c.stale++;c.foreign++;
    const next=submit(m,a),p=next.state.players.find(p=>p.general?.versionKey===zhouClassic);if(p)owner=p.seat;
    if(g.draft&&!next.state.draft){check(owner>=0,"exact version not selected");c.selected++;}
    const events=next.state.events.filter(e=>e.seq>seq),routed=voice.observe(perspective(next.state,Math.max(owner,0)),seq);
    for(const x of routed){if(x.address.kind==="intro")c.intro++;else if(x.address.kind==="death")c.death++;else if(["win","loss","draw"].includes(x.address.kind))c.resultVoice++;}
    if(z&&q.kind==="pick"&&a.type==="choose"){
      if(q.title==="忠勇 · 交闪"){
        c.offers++;const s=q.options[0].steps[0];check(s.kind==="replyAllocation","wrong receipt");const r=s.receipt;
        check(r.actor===q.actor&&r.attack.target===r.defender&&g.resolving.includes(r.dodge)&&g.resolving.includes(r.attack.card)&&g.scenario.cards[r.dodge].effect.kind==="evade","missing physical final defense receipt");
        const selected=q.options[a.index],skill=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===zhouClassic&&e.origin.skillId==="sk-2971");
        if(selected.steps.length){
          const step=selected.steps[0];check(step.kind==="replyAllocation"&&step.recipient!==r.defender,"gift to original defender");recipient=step.recipient;
          check(next.state.transfers.filter(m=>m.id===r.dodge&&m.src===table&&m.dst===hand(recipient)).length===1,"actual Dodge table transfer missing");
          check(skill.length===1&&routed.some(x=>x.seq===skill[0].seq&&x.address.kind==="skill"&&x.address.versionKey===zhouClassic),"wrong exact committed voice origin");c.voice++;
          if(recipient===r.actor){c.self++;check(next.state.prompt?.kind!=="pick"||next.state.prompt.title!=="忠勇 · 追杀","self receipt offered self attack");}
          else c.gift++;
        }else{c.decline++;check(!skill.length,"decline emitted skill");check(next.state.transfers.some(m=>m.id===r.dodge&&m.src===table&&m.dst===trash),"declined dodge was not settled");}
      }else{
        const opt=q.options[a.index];
        if(opt.steps.length){const step=opt.steps[0];check(step.kind==="launch"&&step.use.target===recipient&&step.use.actor===q.actor&&g.players[q.actor].hand.includes(step.use.card),"wrong recipient or invalid physical follow-up");
          check(next.state.transfers.some(m=>m.id===step.use.card&&m.src===hand(q.actor)&&m.dst===table),"follow-up did not pay a real Slash");
          check(events.some(e=>e.type==="play"&&e.actor===q.actor&&e.card===step.use.card&&e.target===recipient),"follow-up not played to recipient");
          check(next.state.modes.includes(3)&&(! (g.turn.number===next.state.turn.number) || next.state.turn.attacks===g.turn.attacks),"forced follow-up usage charged incorrectly");c.follow++;
        }else{c.declineFollow++;check(!events.some(e=>e.type==="play"&&e.actor===q.actor&&e.target===recipient),"declined follow-up auto-played");}
      }
    }
    check(!voice.take(),"unapproved voice queued");check(!voice.observe(perspective(next.state,Math.max(owner,0)),seq).length,"event replayed");
    if(capture)trace.moves.push({action:command(a),next:project(next.state)});
    m=next;if(m.state.revision%16===0)yield;
  }
  check(m.state.result!==null&&c.selected===1,"game did not finish");yield;
  const restored=yield* restoreChunks(scenario,encode(m));
  check(JSON.stringify(restored.state)===JSON.stringify(m.state),"terminal restore differs");
  voice.reset(zhouClassic,m.state.sequence);check(!voice.observe(perspective(restored.state,owner),m.state.sequence).length,"restored speech replay");
  return {summary:{key:zhouClassic,seed,policy,moves:m.state.revision,owner,result:m.state.result,...c},trace,windows};
}
export function runZhou(seed:number,policy:Policy,capture=false){const it=steps(seed,policy,capture);for(;;){const r=it.next();if(r.done)return r.value;}}
export async function runZhouHeadless(seed:number,policy:Policy){const it=steps(seed,policy);for(;;){const r=it.next();if(r.done)return r.value;await new Promise<void>(resolve=>setTimeout(resolve,0));}}
