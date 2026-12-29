import { insertEffects } from "./stack.ts";
import {announceSkill,applyDraw} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Action,Game,Option,Player} from "../model.ts";
import type {SequenceProgram,Intervention,Repeat} from "../skill-dsl/sequences.ts";
import {interventionFor,repeatFor,sequenceById,helpers,roundAvailable,paymentSize,completeSuits,canRescue,
  remember,atPosition,resumes} from "../skill-dsl/sequence-book.ts";
import {declarations,has,publicName,responses,sameAction} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {def,pick} from "../zones.ts";
import {printed,rescueAllowed} from "../abilities/filters.ts";
import {owned,label,targetOption,omit} from "../abilities/jobs.ts";
import {cost,payment} from "../abilities/payment.ts";

type Play=Extract<Action,{type:"play"}>;
type Cursor={turn:number;seq:number;names:readonly string[];next:number;depth?:number};
type Price={helper:number;patient:number;turn:number;depth:number};
export type SequenceState={id:number;owner:number;spent?:number;declined?:number;due?:Price;memory?:Cursor};
export type PlayedName={owner:number;turn:number;seq:number;card:number;name:string};
export type SequenceNotice={id:number;owner:number;seq:number;helper:number;patient:number;cards:number[];targets:number[];face:string};
type Instruction={stage:"choose";helper:number|null;patient:number;seq:number}|
  {stage:"pay";cards:number[]}|{stage:"recall"}|{stage:"commit";action:Play};
export type SequenceStep={kind:"sequence";id:number;owner:number}&Instruction;
const step=(s:SequenceState,e:Instruction):SequenceStep=>({kind:"sequence",id:s.id,owner:s.owner,...e});
function enabled(g:Game,p:Player,a:SequenceProgram){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&p.life!=="dead"&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function state(g:Game,id:number,owner:number){
  const found=g.series?.find(w=>w.id===id&&w.owner===owner);
  if(found)return found;
  const s:SequenceState={owner,id};
  (g.series??=[]).push(s);
  return s;
}
function announce(g:Game,s:SequenceState,a:SequenceProgram,branchId:string,cards:number[],targets:number[],
  face="",helper=0,patient=0){
  const owner=s.owner;
  announceSkill(g,atom.announce(owner,a.title,{versionKey:a.versionKey,sourceId:"printed",
    skillId:a.key.slice(a.versionKey.length+1),branchId}));
  const receipt={id:a.id,owner,seq:g.sequence,helper,patient,cards:cards.slice(),targets,face};
  if(a.sequence==="intervention"&&branchId===a.price[5]&&!cards.length)g.seriesEmpty=receipt;
  else g.seriesNotice=receipt;
}
function candidates(g:Game,owner:number,patient:number){
  return helpers(g.players.filter(p=>p.life==="alive").map(p=>p.seat),owner,patient);
}
export function offerIntervention(g:Game){
  const top=g.stack.at(-1),e=g.events.at(-1);
  if(g.prompt||top?.kind!=="rescue"||e?.type!=="dying"||e.actor!==top.target)return;
  for(const p of g.players){
    const a=interventionFor(p.general?.versionKey);
    if(!a||!enabled(g,p,a))continue;
    const s=state(g,a.id,p.seat),patient=e.actor;
    if(s.due||!roundAvailable(g.turn.round,e.seq,s.spent,s.declined))continue;
    const option=(helper:number|null)=>step(s,{stage:"choose",helper,patient,seq:e.seq});
    const opts=candidates(g,s.owner,patient).map(i=>targetOption(g.players[i],[option(i)]));
    if(opts.length)return pick(g,p.seat,a.title+" · "+a.helper[2],[...opts,{label:a.helper[3],steps:[option(null)]}]);
  }
}
function startPayment(g:Game,s:SequenceState,a:Intervention,e:Extract<Instruction,{stage:"choose"}>){
  const {helper,patient,seq}=e,top=g.stack.at(-1),event=g.events.at(-1);
  if(!enabled(g,g.players[s.owner],a)||s.due||!roundAvailable(g.turn.round,seq,s.spent,s.declined)||
    top?.kind!=="rescue"||top.target!==patient||event?.type!=="dying"||event.actor!==patient||
    event.seq!==seq||g.players[patient].life!=="dying")throw Error("Expired rescue window");
  if(helper===null){s.declined=seq;return;}
  if(!candidates(g,s.owner,patient).includes(helper))throw Error("Invalid assisting seat");
  s.spent=g.turn.round;
  s.due={helper,patient,turn:g.turn.number,depth:g.stack.length};
  announce(g,s,a,a.grant[2],[],[],"",helper,patient);
  applyDraw(g,atom.draw(helper,a.grant[1]));
  insertEffects(g,s.due.depth,step(s,{stage:"pay",cards:[]}));
}
function continuePayment(g:Game,s:SequenceState,a:Intervention,cards:number[]){
  const w=s.due,top=g.stack.at(-1);
  if(!w)throw Error("Missing rescue continuation");
  const {helper,patient}=w,p=g.players[helper];
  if(p.life!=="alive"||w.turn!==g.turn.number||g.stack.length!==w.depth||
     top?.kind!=="rescue"||top.target!==patient){delete s.due;return;}
  const pool=owned(p).filter(id=>canTake(g,helper,helper,false,id));
  const count=paymentSize(a,pool.length);
  if(cards.length>count||new Set(cards).size!==cards.length||!cards.every(id=>pool.includes(id)))
    throw Error("Invalid intervention price");
  if(cards.length<count){
    const opts=pool.filter(id=>!cards.includes(id)).map(card=>({label:label(g,card),card,
      steps:[step(s,{stage:"pay",cards:[...cards,card]})]}));
    return pick(g,helper,a.title+" · "+a.price[4]+" "+cards.length+"/"+a.price[3],opts);
  }
  const complete=completeSuits(a.price[3],cards.map(id=>printed(g,p,id).suit));
  delete s.due;
  payment(g,cost(helper,a.title,cards));
  const virtual={card:cards[0],as:a.rescue[2],materials:[]};
  const dying=g.players[patient].life==="dying",allowed=rescueAllowed(g,helper,patient);
  const legal=complete&&dying&&allowed&&responses(g,
    {kind:"rescue",actor:helper,target:patient,source:top.source,rest:[]},[virtual]).length>0;
  const save=canRescue(complete,dying,allowed,legal);
  announce(g,s,a,save?a.rescue[3]:a.price[5],cards,save?[patient]:[],save?virtual.as:"",helper,patient);
  if(save)commit(g,{...virtual,actor:helper,target:patient,rescuing:true},false);
}

// Capture eligible public plays before other listeners emit their own notices.
// No historical material or target is reused by the later declaration.
export function recordName(g:Game,actor:number){
  const p=g.players[actor],a=repeatFor(p.general?.versionKey),e=g.events.at(-1);
  if(!a||!enabled(g,p,a)||g.turn.seat!==actor||g.turn.phase!=="play"||
    e?.type!=="play"||e.actor!==actor||e.turn!==g.turn.number)return;
  const s=state(g,a.id,actor);
  const m:Cursor=s.memory?.turn===e.turn?s.memory:{turn:e.turn,seq:0,names:[],next:0};
  if(m.seq>=e.seq)return;
  const face=def(g,e),names=remember(a,m.names,face.name,face.family??"");
  if(names===m.names)return;
  s.memory={...m,seq:e.seq,names};
  (g.seriesPlays??=[]).push({owner:actor,turn:e.turn,seq:e.seq,card:e.card,name:face.name});
}
function repeatChoices(g:Game,s:SequenceState,a:Repeat):Play[]{
  const m=s.memory,p=g.players[s.owner];
  if(!m||!enabled(g,p,a)||p.life!=="alive"||g.turn.number!==m.turn||g.turn.seat!==p.seat||
    g.turn.phase!==a.at||g.turn.lockedHand===p.seat||!resumes(m.depth,g.stack.length)||
    g.series?.some(x=>x.owner===p.seat&&x.due))return [];
  const face=atPosition(a,m.names,m.next);
  if(!face)return [];
  const query={...g,turn:{...g.turn,attacks:0}};
  return p.hand.flatMap(card=>declarations(query,{kind:"play",actor:p.seat},card)
    .filter((v):v is Play=>v.type==="play"&&v.as===face));
}
export const targetsOf=(act:Play)=>[...act.target==null?[]:[act.target],...act.extra??[]];
function showDeclarations(g:Game,s:SequenceState,a:Repeat){
  const options:Option[]=repeatChoices(g,s,a).map(action=>{
    const names=targetsOf(action).map(i=>publicName(g.players[i]));
    return {label:label(g,action.card)+" → "+action.as+" "+names.join("、"),card:action.card,
      target:action.target??undefined,steps:[step(s,{stage:"commit",action})]};
  });
  if(options.length)pick(g,s.owner,a.title+" · "+a.declare[4],[...options,omit]);
}
export function atEnd(g:Game,p:Player){
  const a=repeatFor(p.general?.versionKey),s=a&&g.series?.find(x=>x.id===a.id&&x.owner===p.seat);
  if(s&&a)showDeclarations(g,s,a);
}
function useName(g:Game,s:SequenceState,a:Repeat,action:Play){
  const m=s.memory;
  if(!m||action.at!==g.revision-1)throw Error("Expired declaration");
  const selected=repeatChoices(g,s,a).find(x=>sameAction(x,{...action,at:g.revision}));
  if(!selected)throw Error("Invalid declaration");
  m.depth=g.stack.length;
  announce(g,s,a,a.cues[m.next++],[selected.card],targetsOf(selected),selected.as);
  commit(g,{actor:s.owner,card:selected.card,as:selected.as,target:selected.target,extra:selected.extra},false);
  if(m.next<a.cues.length)insertEffects(g,m.depth,step(s,{stage:"recall"}));
}
export function runSequence(g:Game,e:SequenceStep){
  const a=sequenceById(e.id),s=g.series?.find(x=>x.id===e.id&&x.owner===e.owner);
  if(!a||!s||g.prompt||g.players[s.owner]?.general?.versionKey!==a.versionKey)
    throw Error("Detached sequence");
  if(a.sequence==="intervention"){
    if(e.stage==="choose")return startPayment(g,s,a,e);
    if(e.stage==="pay")return continuePayment(g,s,a,e.cards);
  }else{
    if(e.stage==="recall")return showDeclarations(g,s,a);
    if(e.stage==="commit")return useName(g,s,a,e.action);
  }
  throw Error("Mismatched sequence point");
}
