import type {Action,Game} from "../engine/model.ts";
import {newMatch,submit,trySubmit,perspective,chooseBotAction,encode} from "../engine/index.ts";
import {restoreChunks} from "../engine/match.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {caoAng} from "./caoang-reference.ts";
import {offersGift} from "../engine/atomic/transfers.ts";
import {hand,gear,table} from "../engine/movement.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg)}
export type Policy="accept"|"decline"|"declineEquip";
export function angDecision(g:Game,policy:Policy):Action{
  const v=perspective(g,g.prompt!.actor),q=v.prompt;
  if(g.draft){const i=v.candidates.findIndex(h=>h.versionKey===caoAng);if(i>=0)return v.actions[i]}
  if(q?.kind==="pick"){
    if(q.title==="慷忾")return v.actions[policy==="decline"?1:0];
    if(q.title==="慷忾 · 使用装备")return v.actions[policy==="declineEquip"?1:0];
    if(q.title==="慷忾 · 交牌"){
      const equip=Object.values(v.players[v.viewer].equipment),i=q.options.findIndex(o=>o.card!==undefined && equip.includes(o.card));
      if(i>=0)return v.actions[i];
      const next=q.options.findIndex(o=>o.card!==undefined && g.scenario.cards[o.card].effect.kind==="equipment");
      return v.actions[next<0?0:next];
    }
  }
  return chooseBotAction(v);
}
function* steps(seed:number,policy:Policy,capture=false){
  const scenario=pilotIdentity(5,caoAng);let m=newMatch(scenario,seed),owner=-1;
  const trace={initial:project(m.state),moves:[] as {action:ReturnType<typeof command>;next:ReturnType<typeof project>}[]};
  const windows:{index:number;title:string;actor:number;card?:number;target?:number}[]=[];
  const c={selected:0,offers:0,accept:0,decline:0,selfDraw:0,otherDraw:0,gift:0,gearGift:0,plainGift:0,equipGift:0,equipUse:0,equipDecline:0,stale:0,foreign:0,badIndex:0,voice:0,intro:0,death:0,resultVoice:0,restoreOffer:0,restoreGift:0,restoreEquip:0};
  const voice=pilotSpeech();voice.reset(caoAng+":"+seed+":"+policy,0);
  while(m.state.prompt && m.state.revision<1500){
    const g=m.state,q=g.prompt!,a=angDecision(g,policy),seq=g.sequence,before=JSON.stringify(g);
    const ang=q.kind==="pick" && q.title.startsWith("慷忾");
    if(ang){
      check(a.type==="choose","wrong KangKai command");
      if(capture)windows.push({index:trace.moves.length,title:q.title,actor:q.actor,card:q.options[a.index].card,target:q.options[a.index].target});
      const v=perspective(g,(q.actor+1)%g.players.length);
      check(v.prompt?.kind==="pick" && v.prompt.options.length===0 && v.actions.length===0,"KangKai private choice leaked");
      const wrong=trySubmit(m,{...a,index:q.options.length});check(!wrong.accepted && wrong.match===m,"invalid choice accepted");c.badIndex++;
      const restoreKey=q.title==="慷忾"?"restoreOffer":q.title==="慷忾 · 交牌"?"restoreGift":"restoreEquip";
      if(!c[restoreKey]){
        yield;
        const restored=yield* restoreChunks(scenario,encode(m));
        check(encode(restored)===encode(m),"private checkpoint restore differs");
        c[restoreKey]++;yield;
      }
    }
    const stale=trySubmit(m,{...a,at:a.at-1}),foreign=trySubmit(m,{...a,actor:(a.actor+1)%g.players.length});
    check(!stale.accepted && stale.match===m && !foreign.accepted && foreign.match===m && JSON.stringify(g)===before,"invalid action changed state");c.stale++;c.foreign++;
    const next=submit(m,a),p=next.state.players.find(p=>p.general?.versionKey===caoAng);if(p)owner=p.seat;
    if(g.draft&&!next.state.draft){check(owner>=0,"exact hero not selected");c.selected++;}
    const events=next.state.events.filter(e=>e.seq>seq),routed=voice.observe(perspective(next.state,Math.max(owner,0)),seq);
    for(const x of routed){if(x.address.kind==="intro")c.intro++;else if(x.address.kind==="death")c.death++;else if(["win","loss","draw"].includes(x.address.kind))c.resultVoice++;}
    if(ang && q.kind==="pick" && a.type==="choose"){
      if(q.title==="慷忾"){
        c.offers++;
        const step=q.options[0].steps[0];check(step.kind==="giftOffer"&&step.stage==="accept"&&offersGift(g,q.actor,step.use),"incorrect target eligibility");
        const skill=events.filter(e=>e.type==="skill" && e.origin?.versionKey===caoAng && e.origin.skillId==="sk-3440");
        if(a.index===0){
          c.accept++;check(skill.length===1,"accepted skill did not publish exactly once");
          check(events.some(e=>e.type==="draw"&&e.actor===q.actor&&e.amount===1),"accepted skill did not draw one");
          const self=step.use.target===q.actor;if(self){c.selfDraw++;check(next.state.prompt?.kind!=="pick"||!next.state.prompt.title.startsWith("慷忾 ·"),"self-target incorrectly opened gift/equip");}
          else{c.otherDraw++;check(next.state.prompt?.kind==="pick"&&next.state.prompt.title==="慷忾 · 交牌","missing private paid choice");}
          check(routed.some(e=>e.seq===skill[0].seq && e.address.kind==="skill" && e.address.branchId==="assist"),"exact voice route missing");c.voice++;
        }else{c.decline++;check(!skill.length,"decline emitted skill");}
      }else if(q.title==="慷忾 · 交牌"){
        const step=q.options[a.index].steps[0];check(step.kind==="giftOffer"&&step.stage==="transfer","wrong private payment");
        const id=step.card,target=step.target;const wasGear=Object.values(g.players[q.actor].equipment).includes(id);
        check(next.state.transfers.some(m=>m.id===id && m.src===(wasGear?gear(q.actor):hand(q.actor)) && m.dst===hand(target)),"actual transfer missing");
        check(events.filter(e=>e.type==="reveal"&&e.actor===target&&e.card===id).length===1,"gift not revealed once");
        c.gift++;if(wasGear)c.gearGift++;
        if(g.scenario.cards[id].effect.kind==="equipment"){
          c.equipGift++;check(next.state.prompt?.kind==="pick"&&next.state.prompt.actor===target&&next.state.prompt.title==="慷忾 · 使用装备","recipient did not receive equipment choice");
        }else{c.plainGift++;check(next.state.prompt?.kind!=="pick"||next.state.prompt.title!=="慷忾 · 使用装备","non-equipment offered use");}
      }else{
        const step=q.options[0].steps[0];check(step.kind==="giftOffer"&&step.stage==="equip"&&step.target===q.actor,"wrong equipment recipient");
        if(a.index===0){c.equipUse++;check(events.some(e=>e.type==="play"&&e.actor===q.actor&&e.card===step.card),"no actual equipment use");
          check(next.state.transfers.some(m=>m.id===step.card&&m.src===hand(q.actor)&&m.dst===table)&&next.state.transfers.some(m=>m.id===step.card&&m.src===table&&m.dst===gear(q.actor)),"equipment not physically installed");
        }else{c.equipDecline++;check(!events.some(e=>e.type==="play"&&e.actor===q.actor&&e.card===step.card),"declined equipment played");
          if(next.state.players[q.actor].life==="alive")check(next.state.players[q.actor].hand.includes(step.card),"declining equipment removed the gifted card");}
      }
    }
    check(!voice.take(),"unapproved recording queued");check(!voice.observe(perspective(next.state,Math.max(owner,0)),seq).length,"voice replayed");
    if(capture)trace.moves.push({action:command(a),next:project(next.state)});
    m=next;if(m.state.revision%16===0)yield;
  }
  check(m.state.result!==null&&c.selected===1,"game did not finish");yield;
  // Forward every validated save page to the headless runner's scheduler.
  const restored=yield* restoreChunks(scenario,encode(m));
  check(encode(restored)===encode(m)&&JSON.stringify(restored.state)===JSON.stringify(m.state),"terminal replay differs");
  voice.reset(caoAng,m.state.sequence);check(!voice.observe(perspective(restored.state,owner),m.state.sequence).length,"restored voice replayed");
  return {summary:{key:caoAng,seed,policy,moves:m.state.revision,owner,result:m.state.result,...c},trace,windows};
}
export function runAng(seed:number,policy:Policy,capture=false){const iter=steps(seed,policy,capture);for(;;){const r=iter.next();if(r.done)return r.value;}}
export async function runAngHeadless(seed:number,policy:Policy){const iter=steps(seed,policy);for(;;){const r=iter.next();if(r.done)return r.value;await new Promise<void>(resolve=>setTimeout(resolve,0));}}
