import {announceSkill,discardOwned} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Game,Option,Player } from "../model.ts";
import type { Nature,Seat } from "../cards.ts";
import {attached,deck,move,table} from "../movement.ts";
import {pick,takeTop} from "../zones.ts";
import { has } from "./loadout.ts";
import { matchCards } from "./deposits.ts";
import { label,omit,targetOption } from "./jobs.ts";
import { rule } from "../vm.ts";

export type Weather={owner:Seat;wind:Seat|null;fog:readonly Seat[]};
export type Forecast={
  kind:"forecast";select?:boolean;actor:Seat;name:"狂风"|"大雾";cards:readonly number[];targets:readonly Seat[];
};

export function openingStars(g:Game) {
  for(const p of g.players)if(has(p,"七星")){
    const ids:number[]=[];
    for(let i=0;i<7;i++){
      const card=takeTop(g);
      if(card==null)throw Error("Insufficient opening stock");
      move(g,card,deck,table);
      move(g,card,table,attached(p.seat));
      ids.push(card);
    }
    p.fields=ids;
    announceSkill(g,atom.announce(p.seat,"七星"));
    g.stack.push(matchCards(p.seat,"七星"));
  }
}

export function clearSky(g:Game,p:Player) {
  if(g.sky?.owner===p.seat)delete g.sky;
}

export function endWeather(g:Game,p:Player) {
  if(!p.fields?.length || !has(p,"七星"))return;
  for(const name of ["大雾","狂风"] as const)
    g.stack.push({kind:"forecast",actor:p.seat,name,cards:[],targets:[]});
}

// Every paid star has one target. The payment is atomic even if moving
// the cards out of the pile queues another player's triggered skill.
export function forecast(g:Game,e:Forecast) {
  const {actor,name,cards,targets}=e,p=g.players[actor];
  if(p.life!=="alive" || !has(p,name) || !p.fields?.length)return;
  if(e.select)return chooseStars(g,e);
  const opts:Option[]=[];
  if(cards.length>targets.length){
    for(const t of g.players)if(t.life==="alive" && !targets.includes(t.seat))
      opts.push(targetOption(t,[{...e,targets:[...targets,t.seat]}],
        (t.team===p.team)===(name==="大雾")?1:-1));
    pick(g,actor,name+" · 选择目标",opts);
    return;
  }
  if(cards.length){
    if(cards.some(id=>!p.fields?.includes(id)) || cards.length!==new Set(cards).size ||
       targets.length!==new Set(targets).size || (name==="狂风" && targets.length!==1))
      throw Error("Invalid star selection");
    const prev=g.sky??{owner:actor,wind:null,fog:[]};
    g.sky=name==="狂风"?{...prev,wind:targets[0]}:{...prev,fog:targets};
    announceSkill(g,atom.announce(actor,name));
    for(const card of cards){
      discardOwned(g,p.seat,card);
    }
    return;
  }
  chooseStars(g,e);
}

function chooseStars(g:Game,e:Forecast){
  const {actor,name,cards}=e,p=g.players[actor];
  const opts:Option[]=[];
  const limit=name==="狂风"?1:g.players.filter(t=>t.life==="alive").length;
  const next:Forecast={...e,select:false,targets:[]};
  if(cards.length<limit)for(const card of p.fields??[])if(!cards.includes(card)){
    const more=[...cards,card];
    opts.push({label:label(g,card),card,priority:cards.length?-1:1,
      steps:[{...next,select:true,cards:more}]});
  }
  if(!cards.length)opts.push(omit);
  else if(!opts.length){g.stack.push(next);return}
  else opts.push({label:"选定 "+cards.length+" 张",priority:2,steps:[next]});
  pick(g,actor,name+" · 移去星",opts);
}

export function weatherDamage(g:Game,t:Seat,amount:number,nature:Nature){
  const sky=g.sky;
  if(!sky)return amount;
  const value=rule("weather",amount,nature==="thunder"?2:nature==="fire"?1:0,
    +(sky.wind===t),+sky.fog.includes(t));
  if(value!==amount)announceSkill(g,atom.announce(sky.owner,value?"狂风":"大雾"));
  return value;
}

export function validWeather(g:Game,t:Game){
  const a=g.sky,b=t.sky,i=a?.owner??b?.owner;
  if(i==null || g.players[i]?.general?.name!=="诸葛亮·神")return false;
  const p=g.players[i],q=t.players[i];
  const paid=t.transfers.filter(m=>m.src===attached(i) && m.dst===1).length;
  if((p.fields?.length??0)!==(q.fields?.length??0)+paid)return false;
  if(q.life==="dead" || q.silenced || t.ticks.some(t=>t.kind<=1 && t.value===i))return !b;
  if(!b || b.owner!==i || b.wind!=null && !g.players[b.wind] || b.fog.some(j=>!g.players[j]) ||
    b.fog.length!==new Set(b.fog).size)return false;
  if(a && (a.wind!=null && a.wind!==b.wind || a.fog.length && (b.fog.length!==a.fog.length ||
    a.fog.some((j,k)=>b.fog[k]!==j))))return false;
  const count=(s?:Weather)=>(s?.fog.length??0)+Number(s?.wind!=null);
  return count(b)>0 && count(b)===count(a)+paid && (!paid || g.prompt?.actor===i && g.turn.seat===i);
}
