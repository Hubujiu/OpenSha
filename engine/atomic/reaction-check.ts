import {committedCosts} from "./use-history.ts";
import type {Command,Frame} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import type {Branch} from "../skill-dsl/reactions.ts";
import {familyFlag,originalSet,pointBranch,reactionById,reactionFor,restricted,restrictionFlag,suitBranch} from "../skill-dsl/reaction-book.ts";
import {catalog} from "../generated.ts";
import {rulesView} from "../intent.ts";
import {decide} from "../ruleset/permissions.ts";
import {hand,gear,delay,stored,trash} from "../movement.ts";
import {intervened} from "../impact.ts";

type Window={id:number;stage:string;index:number;ref:number;seats:number[];menu:number[][]};
const colors=["♠","♥","♣","♦"];
const eq=<T>(x:T[],y:T[])=>x.length===y.length&&x.every((v,i)=>v===y[i]);
const categories=["basic","trick","equipment"] as const;
export function reactionCue(g:Game){
  const event=g.events.findLast(e=>e.seq===g.reactionNotice);
  if(event?.type!=="skill"||event.origin?.sourceId!=="printed")throw Error("Missing reaction event");
  return [event.actor,event.origin.versionKey,event.origin.skillId,event.origin.branchId].join("/");
}
function committed(s:Frame,w:Window,choice:number[]){
  if(!choice.length)return;
  const a=reactionById(w.id);
  let cue:string;
  switch(a.on){
    case "opening":cue=a.cues[0];break;
    case "targeted":cue=a.body[1][1];break;
    case "injured":cue=categories[choice[0]-1];break;
    default:{
      if(a.on==="injuredPoint"&&w.stage==="judge"){cue=a.check[2];break;}
      const b=branch(s,w)!;
      const boost=b[2][0]==="draw"&&b[2][3]&&s.pilot.relations?.some(r=>r.actor===s.actor&&r.target===choice[0]-1);
      cue=boost&&b[2][0]==="draw"?b[2][3]![2]:b[0];
    }
  }
  return [s.actor,a.key,cue].join("/");
}
export function reactionView(g:Game,e:Effect|undefined):Window|undefined{
  if(g.prompt?.kind!=="pick"||e?.kind!=="reaction")return;
  const {stage,id}=e;
  let index=0,ref=0,seats:number[]=[];
  switch(stage){
    case "judge":
    case "impose":
      index=e.event.seq;
      if(e.event.type!=="damage")throw Error("Missing damage event");
      ref=stage==="judge"?e.event.amount:(e.event.source??-1)+1;
      break;
    case "resolve":
      if("serial" in e.session){
        ref=e.session.serial;
        index=g.suitTrack!.suits.length;
      }else{
        ref=e.session.card;
        index=+e.session.black;
      }
      break;
    case "cancel":index=e.use.card;ref=e.use.actor;seats=e.use.chosen??[];break;
    case "bind":break;
    default:throw Error("Unknown reaction choice");
  }
  const menu=g.prompt.options.map(o=>{
    const x=o.steps[0];
    if(!x)return [];
    if(x.kind!=="reaction"||x.id!==e.id||x.actor!==e.actor||x.stage!==stage)
      throw Error("Mixed reaction menu");
    switch(x.stage){
      case "bind":return [x.target+1];
      case "judge":return x.accept?[1]:[];
      case "impose":return x.family?[categories.indexOf(x.family)+1]:[];
      case "cancel":return [1];
      case "resolve":{
        if(!x.choice)return [];
        const {target,card}=x.choice;
        return card===undefined?[target+1]:[target+1,(card??-1)+1];
      }
      default:throw Error("Unreachable reaction option");
    }
  });
  return {stage,id,index,ref,seats,menu};
}
export function trackView(g:Game){
  if(g.suitTrack)return {...g.suitTrack,suits:g.suitTrack.suits.map(s=>colors.indexOf(s))};
}

const faces=["基本","锦囊","延时","装备"];
function face(id:number|null){
  if(id===null)return {name:"",family:""};
  const [name,f]=catalog[id];return {name,family:faces[f]};
}
function suit(s:Frame,id:number){
  const n=catalog[id][2];
  return s.book.some(r=>r.point==="@suit")?decide(s.book,rulesView(s),"@suit",s.actor,null,face(id),n,0,3):n;
}
function branch(s:Frame,w:Window):Branch|undefined{
  const v=s.people[s.actor]?.general,a=reactionFor("freshSuit",v),b=reactionFor("injuredPoint",v);
  if(a?.id===w.id){
    const track=s.pilot.suitTrack;
    if(track?.turn===s.turn&&track.actor===s.actor&&track.program===a.id&&s.actor===s.owner&&
       s.phase===3&&track.suits.length===w.index&&track.pending.at(-1)===w.ref)return suitBranch(a,w.index);
  }
  if(b?.id===w.id&&w.ref<catalog.length&&w.index===1-suit(s,w.ref)%2)return pointBranch(b,w.index===1);
}
function expected(s:Frame,w:Window):number[][]|undefined{
  const i=s.actor,p=s.people[i];
  if(s.prompt!==2||!p||p.life!==0||s.pilot.silenced?.includes(i)||w.stage!=="cancel"&&w.seats.length)return;
  const v=p.general;
  switch(w.stage){
    case "bind":
      if(reactionFor("opening",v)?.id!==w.id||w.index||w.ref||s.turn!==1||s.phase!==0||s.pilot.relations?.some(r=>r.actor===i))return;
      return s.people.flatMap((t,j)=>j!==i&&t.life===0?[[j+1]]:[]);
    case "cancel":{
      const a=reactionFor("targeted",v);
      if(a?.id===w.id&&s.people[w.ref]&&w.index<catalog.length&&originalSet(w.seats,i,a.match[2])&&
        w.seats.every(j=>s.people[j]))return [[1],[]];
      return;
    }
    case "judge":{
      const a=reactionFor("injuredPoint",v);
      if(a?.id===w.id&&w.index>0&&s.flags.filter(f=>f===a.key+"/"+w.index).length<w.ref)return [[1],[]];
      return;
    }
    case "impose":{
      const a=reactionFor("injured",v);
      if(a?.id===w.id&&w.index>0&&s.people[w.ref-1]?.life===0&&!s.flags.includes(a.key+"/event/"+w.index))
        return [[1],[2],[3],[]];
      return;
    }
    case "resolve":{
      const b=branch(s,w);
      if(!b)return;
      const opts:number[][]=[];
      for(const [j,t] of s.people.entries()){
        if(t.life!==0)continue;
        if(b[2][0]!=="discard"){
          if(b[2][0]!=="damage"||j!==i)opts.push([j+1]);
          continue;
        }
        const add=(id:number|null)=>{
          if(!s.book.some(r=>r.point==="@canDiscard")||decide(s.book,rulesView(s),"@canDiscard",i,j,face(id),1,0,1))
            opts.push([j+1,(id??-1)+1]);
        };
        if(i===j){
          for(const id of t.hand)if(!restricted(s.flags,s.turn,i,catalog[id][1]))add(id);
        }else if(t.hand.length)add(null);
        for(const id of [...t.equipment,...t.delays])add(id);
      }
      if(opts.length)return reactionFor("freshSuit",v)?.id===w.id?[...opts,[]]:opts;
    }
  }
}
function valid(s:Frame,w:Window){
  const rows=expected(s,w);
  return !!rows&&rows.length===s.count&&w.menu.length===s.count&&rows.every((row,i)=>eq(row,w.menu[i]));
}
function drawPaid(s:Frame,t:Frame,i:number,n:number){
  const count=Math.min(n,s.draw.length+s.discard.length);
  const moves=t.transfers.filter(m=>m.src!==1||m.dst!==0).slice(0,count);
  return moves.length===count&&moves.every(m=>m.src===0&&m.dst===hand(i)&&!m.bottom);
}
function removed(s:Frame,t:Frame,i:number,code:number){
  const p=s.people[i],card=code-1,loaded=code&&p.equipment.includes(card)&&catalog[card][4]==="treasure";
  const i0=loaded?p.storage.length:0,m=t.transfers[i0];
  if(!m||m.dst!==trash||m.bottom)return false;
  if(!code)return p.hand.includes(m.id)&&m.src===hand(i);
  if(loaded&&!p.storage.every((id,k)=>{
    const x=t.transfers[k];
    return x.id===id&&x.src===stored(i)&&x.dst===trash&&!x.bottom;
  }))return false;
  return m.id===card&&m.src===(p.hand.includes(card)?hand(i):p.equipment.includes(card)?gear(i):delay(i));
}
function suitHistory(s:Frame,t:Frame,c:Command){
  const before=s.pilot.suitTrack,next=t.pilot.suitTrack;
  const a=reactionFor("freshSuit",s.people[s.actor]?.general);
  const costs=committedCosts(s,t,c);
  const started=a&&costs&&s.owner===s.actor&&s.phase===3&&!s.pilot.silenced?.includes(c.actor);
  if(!before&&!next&&!started)return true;
  if(!next)return false;
  const prior=before?.turn===s.turn?before:undefined;
  const suits=started?[...prior?.suits??[]]:[...before?.suits??[]];
  const pending=started?[...prior?.pending??[]]:[...before?.pending??[]];
  if(started){
    if(next.actor!==s.actor||next.program!==a.id||next.turn!==s.turn||next.last!==(prior?.last??-1)+1)return false;
    if(costs.length===1){
      const color=suit(s,costs[0]);
      if(!suits.includes(color)){suits.push(color);pending.push(next.last);}
    }
  }else if(!before||before.actor!==next.actor||before.program!==next.program||before.turn!==next.turn||
     before.last!==next.last)return false;
  const w=s.pilot.reaction,v=t.pilot.reaction;
  if(w?.stage==="resolve"&&w.id===next.program&&pending.pop()!==w.ref)return false;
  if(!eq(suits,next.suits)||!eq(pending.slice(0,next.pending.length),next.pending))return false;
  // Both ordinary and nested launches schedule their material settlements
  // above any post-use offer. A card still in processing, with no recorded
  // exit, rules out a silent completion of this or an older pending offer.
  if(started&&costs.some(id=>t.resolving.includes(id)&&!t.transfers.some(m=>m.id===id&&m.src===2))&&
     (!eq(pending,next.pending)||v?.stage==="resolve"&&v.id===next.program))return false;
  if(v?.stage==="resolve"&&v.id===next.program)return eq(pending,next.pending)&&pending.at(-1)===v.ref;
  return !next.pending.length||!!t.result||t.turn===next.turn&&t.phase===3&&t.prompt!==3;
}
export function reactionMatches(s:Frame,t:Frame,c:Command){
  const w=s.pilot.reaction,v=t.pilot.reaction;
  if(v&&!valid(t,v)||w&&(!valid(s,w)||c.kind!==0||c.actor!==s.actor))return false;
  const choice=w?.menu[c.choice];
  if(w&&!choice||!suitHistory(s,t,c))return false;
  if(t.pilot.reactionCue!==(w?committed(s,w,choice!):undefined))return false;
  const before=s.pilot.relations??[],relations=t.pilot.relations??[];
  const links=w?.stage==="bind"?[...before,{id:w.id,actor:s.actor,target:choice![0]-1}]:before;
  if(links.length!==relations.length||!links.every((r,i)=>
    r.id===relations[i].id&&r.actor===relations[i].actor&&r.target===relations[i].target))return false;
  const flags=s.flags.filter(restrictionFlag),actual=t.flags.filter(restrictionFlag);
  if(w?.stage==="impose"){
    const a=reactionFor("injured",s.people[s.actor].general)!;
    flags.push(a.key+"/event/"+w.index);
    if(choice!.length){
      const flag=familyFlag(a,s.turn,w.ref-1,categories[choice![0]-1]);
      if(!flags.includes(flag))flags.push(flag);
    }
  }
  if(!eq(s.turn===t.turn?flags:[],actual))return false;
  if(!w||!choice)return true;
  if(w.stage==="judge"){
    const key=reactionFor("injuredPoint",s.people[s.actor].general)!.key+"/"+w.index;
    return s.turn!==t.turn||t.flags.filter(f=>f===key).length===s.flags.filter(f=>f===key).length+1;
  }
  if(!choice.length)return true;
  if(w.stage==="cancel")return drawPaid(s,t,s.actor,reactionFor("targeted",s.people[s.actor].general)!.body[2][2]);
  if(w.stage!=="resolve")return true;
  const i=choice[0]-1,op=branch(s,w)![2];
  switch(op[0]){
    case "damage":return t.people[i].changes.some(x=>x.kind===0&&x.amount===op[2])||intervened(t,s.actor,i,op[2]);
    case "discard":return removed(s,t,i,choice[1]);
    case "draw":return drawPaid(s,t,i,op[3]&&before.some(r=>r.actor===s.actor&&r.target===i)?op[3][1]:op[2]);
  }
}
