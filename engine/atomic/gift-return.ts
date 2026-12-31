import type {Command,Frame} from "../kernel.ts";
import type {Game,Effect,Action} from "../model.ts";
import {validIntent,visible} from "../intent.ts";
import {catalog} from "../generated.ts";
import {hand,gear,table,trash} from "../movement.ts";
import {giftClose} from "../skill-dsl/gift-book.ts";
import {sameData} from "../same-data.ts";

type Sources={possible:number[];required:number[]};
type Recovery=Sources&{menu:number[][];played:number[]};
const point=(e?:Effect)=>e?.kind==="donate"&&(e.stage==="return"||e.stage==="use")?e:undefined;
export const returningDiscard=(s:Frame)=>s.pilot.tag==="restoreDiscard";
export const usingPhysical=(s:Frame)=>s.pilot.tag==="followPhysical";
export const physicalChoice=(s:Frame,c:Command)=>c.kind===0&&usingPhysical(s)?
  s.pilot.recovery?.menu[c.choice]?.[0]:undefined;
export const inReturn=(s:Frame)=>returningDiscard(s)||usingPhysical(s);
const active=(s:Frame)=>s.people.some(p=>giftClose(p.general));
const row=(a:Extract<Action,{type:"play"}>)=>[a.card,...a.target===null?[]:[a.target,...a.extra??[]]];
const empty=():Sources=>({possible:[],required:[]});

// Physical moves certify the upper bound on discards. The command provides
// a lower bound for compulsory payments. Other moves to the discard pile
// do not by themselves authorize the host to publish a discard event.
function sources(s:Frame,turn:number,moves:Frame["transfers"],c:Command):Sources{
  if(s.turn!==turn||!active(s))return empty();
  const previous=s.pilot.recovery??empty(),from=hand(s.owner),equipment=gear(s.owner);
  const paid=c.kind===3?[]:moves.flatMap((m,i)=>{
    if(m.dst!==trash||m.bottom||m.src!==from&&m.src!==equipment)return [];
    const next=moves[i+1];
    if(m.src===equipment&&next?.src===table&&next.dst===equipment&&
        catalog[m.id][4]===catalog[next.id][4])return [];
    return [m.id];
  });
  return {possible:[...previous.possible,...paid],
    required:c.kind===5?[...previous.required,...c.costs]:previous.required};
}
export function saveReturnSources(s:Frame,g:Game,c:Command){
  if(!g.returnSources&&!active(s))return;
  const next=sources(s,g.turn.number,g.transfers,c);
  if(next.possible.length||next.required.length)g.returnSources=next;
  else delete g.returnSources;
}

export function returnView(g:Game,first:Effect|undefined){
  const q=g.prompt,e=point(first),menu:number[][]=[],returns:number[]=[],follow:number[]=[];
  if(!e&&q?.kind==="pick"&&q.options.some(o=>o.steps.some(x=>point(x))))throw Error("Mixed recovery window");
  if(e){
    const owner=g.turn.seat,a=giftClose(g.players[e.owner]?.general?.versionKey);
    if(!a||a.id!==e.id||q?.kind!=="pick"||q.actor!==(e.stage==="return"?e.owner:owner)||
      g.turn.phase!=="end"||g.turn.skipped.includes("end")||g.returnHistory?.turn!==g.turn.number)
      throw Error("Invalid recovery owner");
    if(e.stage==="use"){
      if(!g.returnHistory.cards.includes(e.card))throw Error("Missing return source");
      returns.push(e.card);
    }
    for(const [i,o] of q.options.entries()){
      const x=point(o.steps[0]),last=i+1===q.options.length;
      if(!x||o.steps.length!==1||x.id!==a.id||x.owner!==e.owner||e.stage!==x.stage||o.target!==undefined)
        throw Error("Mixed recovery window");
      if(x.stage==="return"){
        if(last!==(x.card===null)||x.card!==(o.card??null))throw Error("Invalid return choice");
        if(x.card!==null)returns.push(x.card);
      }else{
        if(e.stage!=="use"||x.card!==e.card||x.actor!==owner||o.card!==undefined||last!==(x.action===null))
          throw Error("Invalid physical continuation");
        const b=x.action;
        if(!b)continue;
        if(b.type!=="play"||b.actor!==owner||b.at!==g.revision||b.card!==e.card||b.materials!==undefined||
          b.as!==undefined||b.via!==undefined||b.extra!==undefined&&(b.target===null||!b.extra.length))
          throw Error("Invalid physical action");
        menu.push(row(b));
        if(catalog[e.card][6]===1)follow.push(i);
      }
    }
    if(e.stage==="return"&&!sameData(returns,g.returnHistory.cards.filter(id=>g.discardPile.includes(id))))
      throw Error("Discard event order mismatch");
  }
  const played=g.returnedPlay??[];
  const recovery:Recovery|undefined=g.returnSources||e||played.length?{...g.returnSources??empty(),menu,played}:undefined;
  return {tag:e?.stage==="return"?"restoreDiscard":e?"followPhysical":"",returns,recovery,follow};
}

// A printed use waives only the attack count. The actual phase, cost,
// range, ordinary target restrictions and prior turn flags still apply.
export function physicalRows(s:Frame,id:number){
  if(!s.people[s.owner]?.hand.includes(id)||!catalog[id])return [];
  const play={...s,prompt:3,usage:{...s.usage,attacks:0}},k=catalog[id][6];
  const alive=s.people.flatMap((p,i)=>p.life===0?[i]:[]);
  const candidates:number[][]=[[]];
  for(const i of alive){
    candidates.push([i]);
    if(k===8)for(const j of alive)if(i!==j)candidates.push([i,j]);
    if(k===1||k===9)for(const j of alive)if(j>i){
      candidates.push([i,j]);
      if(k===1)for(const l of alive)if(l>j)candidates.push([i,j,l]);
    }
  }
  return candidates.flatMap(targets=>validIntent(play,{actor:s.actor,stamp:s.revision,
    kind:2,choice:0,costs:[id],targets,name:""})?[[id,...targets]]:[]);
}
function included(xs:number[],ys:number[]){
  let k=0;
  for(const id of ys)if(xs[k]===id)k++;
  return k===xs.length;
}
function holder(s:Frame){
  return s.people.findIndex((p,i)=>{
    const a=giftClose(p.general);
    return !!a&&p.life===0&&visible(s,p,i).includes(a.key);
  });
}
function shape(s:Frame){
  const r=s.pilot.recovery,cards=s.pilot.returns;
  if(!inReturn(s))return !cards.length&&!r?.menu.length;
  if(!r||s.prompt!==2||s.phase!==5||s.people[s.owner]?.life!==0||!cards.length)return false;
  if(returningDiscard(s))return s.actor===holder(s)&&s.count===cards.length+1&&!r.menu.length&&
    !s.followUps.length&&new Set(cards).size===cards.length&&included(cards,r.possible)&&
    cards.every(i=>s.discard.includes(i))&&r.required.every(i=>!s.discard.includes(i)||cards.includes(i));
  const [id]=cards;
  return s.actor===s.owner&&holder(s)>=0&&cards.length===1&&s.people[s.owner].hand.includes(id)&&
    s.count===r.menu.length+1&&sameData(r.menu,physicalRows(s,id))&&
    sameData(s.followUps,catalog[id][6]===1?r.menu.map((_,i)=>i):[]);
}
export function returnRoute(s:Frame,t:Frame,c:Command){
  const id=s.pilot.returns[c.choice];
  return returningDiscard(s)&&c.kind===0&&c.actor===s.actor&&id!==undefined&&shape(s)&&
    sameData(t.transfers,[{src:trash,dst:hand(s.owner),id,bottom:false}]);
}
export function returnMatches(s:Frame,t:Frame,c:Command){
  if(!shape(s)||!shape(t))return false;
  if(!s.pilot.recovery&&!t.pilot.recovery&&!active(s))return true;
  const history=sources(s,t.turn,t.transfers,c);
  const played=usingPhysical(s)?s.pilot.recovery!.menu[c.choice]??[]:[];
  const expected=history.possible.length||history.required.length||played.length||inReturn(t)?
    {...history,menu:usingPhysical(t)?physicalRows(t,t.pilot.returns[0]):[],played}:undefined;
  if(!sameData(t.pilot.recovery,expected))return false;
  if(!inReturn(s))return !usingPhysical(t);
  if(c.kind!==0||s.actor!==c.actor||c.choice>=s.count)return false;
  if(returningDiscard(s)){
    const id=s.pilot.returns[c.choice];
    if(id===undefined)return !usingPhysical(t)&&t.transfers.every(m=>m.src!==trash||m.dst!==hand(s.owner));
    return usingPhysical(t)&&t.turn===s.turn&&t.owner===s.owner&&t.pilot.returns[0]===id&&returnRoute(s,t,c);
  }
  const moved=t.transfers.some(m=>m.id===s.pilot.returns[0]&&m.src===hand(s.owner)&&m.dst===table&&!m.bottom);
  return !usingPhysical(t)&&moved===!!played.length;
}
