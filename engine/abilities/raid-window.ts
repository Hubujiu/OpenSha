import type {Game,Action,Option,Use} from "../model.ts";
import {def} from "../zones.ts";
import {distance,playChoices,publicName} from "../rules.ts";
import {ballot,owner,publish,raid} from "./pilot-contract.ts";
import {owned,label} from "./jobs.ts";
import type {Window} from "./h2/benxi.ts";
import {benxi,extend,finish} from "./h2/benxi.ts";

type Aim={seat:number;victim?:number};
export type RaidState=Window & {cost:number[];card?:number;hit:number;added:Aim[];choices:Aim[]};
export type RaidEffect={kind:"raidPay";card?:number;confirm?:boolean}|
  {kind:"raidAim";use:Use;choice?:Aim;open?:boolean}|{kind:"raidFinish";seq:number};

export function startRaid(g:Game,actor:number){
  if(!owned(g.players[actor]).length)return;
  g.raid={actor,turn:g.turn.number,versionKey:raid.versionKey,openingRevision:g.revision,
    cost:[],hit:0,added:[],choices:[]};
  g.stack.push({kind:"resume"});
  paymentMenu(g,g.raid);
}
function paymentMenu(g:Game,w:RaidState){
  const options:Option[]=owned(g.players[w.actor]).filter(i=>!w.cost.includes(i)).map(card=>({
    card,label:label(g,card),steps:[{kind:"raidPay",card}]}));
  if(w.cost.length)options.push({label:"确认弃置",steps:[{kind:"raidPay",confirm:true}]});
  options.push({label:"放弃",steps:[{kind:"raidPay"}]});
  ballot(g,raid,w.actor,"弃牌 "+w.cost.length,options);
}

// Ask the ordinary play enumerator before the use spends its quota or
// detaches its cost. Borrow's victim belongs to its armed primary only.
export function captureRaid(g:Game,u:Use){
  const w=g.raid;
  if(!w?.reduction || !owner(g,g.players[u.actor],raid) ||
    !extend(g,w,u,g.sequence+1,[],[]))return;
  w.card=u.card;
  g.stack.push({kind:"raidFinish",seq:w.useSeq!});
  const face=def(g,u).effect;
  const aims:Aim[]=[];
  if(face.kind==="draw" || face.kind==="recover"){
    for(const t of g.players)if(t.life==="alive" && (face.kind==="draw" || t.hp<t.maxHp))aims.push({seat:t.seat});
  }else if(u.target!=null){
    const plays:Action[]=[];
    playChoices(g,g.players[u.actor],[{card:u.card,as:u.as,materials:u.materials}],plays,false);
    for(const a of plays)if(a.type==="play" && a.target!=null && a.target!==u.target){
      if(face.kind==="borrow")aims.push({seat:a.target,victim:a.extra![0]});
      else if(!a.extra && !u.extra?.includes(a.target))aims.push({seat:a.target});
    }
  }
  w.choices=aims.filter(a=>a.seat!==u.actor && distance(g,u.actor,a.seat,u.materials??u.card)===1);
  return w.choices.length>0;
}

export function raidStep(g:Game,e:RaidEffect,schedule:(g:Game,u:Use,added:Aim[])=>void){
  const w=g.raid;
  if(!w)throw Error("Missing raid state");
  if(e.kind==="raidFinish"){
    if(owner(g,g.players[w.actor],raid) && !finish(g,w,e.seq,w.hit))throw Error("Wrong raid receipt");
    return;
  }
  if(!owner(g,g.players[w.actor],raid))throw Error("Wrong raid owner");
  if(e.kind==="raidPay"){
    if(w.closed || w.openingRevision!==g.revision-1)throw Error("Stale raid payment");
    w.openingRevision=g.revision;
    if(e.card!=null){
      w.cost=[...w.cost,e.card];
      return paymentMenu(g,w);
    }
    if(!e.confirm){delete g.raid;return}
    if(!benxi(g,w,w.cost))throw Error("Invalid raid cost");
    return publish(g,w.actor,raid,"base");
  }
  if(e.use.card!==w.card || w.settled)throw Error("Wrong raid use");
  if(e.choice){
    const {seat,victim}=e.choice;
    if(!w.choices.some(a=>a.seat===seat && a.victim===victim))throw Error("Invalid raid target");
    w.added=[...w.added,e.choice];
    w.choices=w.choices.filter(a=>a.seat!==seat);
  }
  if((e.choice || e.open) && w.choices.length && w.added.length<w.reduction!){
    const use=e.use;
    const options:Option[]=w.choices.map(choice=>({
      label:publicName(g.players[choice.seat])+(choice.victim==null?"":" → "+publicName(g.players[choice.victim])),
      target:choice.seat,priority:1,steps:[{kind:"raidAim",use,choice}]}));
    options.push({label:"完成",steps:[{kind:"raidAim",use}]});
    return ballot(g,raid,w.actor,"追加目标",options);
  }
  w.choices=[];
  schedule(g,e.use,w.added);
}

// Eight seats at most. Zero high nibble denotes a simple target.
export const encodeAim=(a:Aim)=>a.seat+16*((a.victim??-1)+1);
