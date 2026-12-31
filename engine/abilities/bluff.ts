import { enqueueEffects } from "../atomic/stack.ts";
import {enterProcessing,finishProcessing} from "../atomic/materials.ts";
import type { Seat } from "../cards.ts";
import type { Action,Game,Option,Prompt,Response } from "../model.ts";
import { declarations,has,publicName,seatOrder } from "../rules.ts";
import { emit,pick } from "../zones.ts";
import { answer,ask } from "../responses.ts";
import { commit } from "../use.ts";
import { announce,label } from "./jobs.ts";

type Origin=Response | {kind:"play";actor:Seat};
type Choice=Extract<Action,{type:"play"|"respond"}>;
export type Bluff={kind:"bluff";origin:Origin} & (
  {name:"撤回"} | {name:"声明";card:number} |
  {name:"扣置"|"信任"|"质疑";choice:Choice}
);

/** Remains private. Only the name and the targets are declared before
 * the first challenge. The queue shrinks once per independent answer. */
export type Oath={
  turn:number;actor:Seat;card:number;face:number;queue:readonly Seat[];
  state:"pending"|"trusted"|"honest"|"false";judge:Seat|null;
};

function describe(g:Game,a:Choice) {
  const targets=a.type==="play" && a.target!=null?[a.target,...a.extra??[]]:[];
  return a.as!+(targets.length?" → "+targets.map(i=>publicName(g.players[i])).join("、"):"");
}
const cancel=(origin:Origin):Option=>({label:"取消",priority:-5,steps:[{kind:"bluff",origin,name:"撤回"}]});

export function beginBluff(g:Game,q:Prompt) {
  if(q.kind==="draft" || q.kind==="discard" || q.kind==="pick")throw Error("Invalid declaration");
  const options:Option[]=[];
  for(const card of g.players[q.actor].hand){
    if(!declarations(g,q,card).length)continue;
    const keep=["桃","闪"].includes(g.scenario.cards[card].name);
    options.push({label:label(g,card),card,priority:keep?0:1,steps:[{kind:"bluff",origin:q,name:"声明",card}]});
  }
  pick(g,q.actor,"蛊惑 · 选择手牌",[...options,cancel(q)]);
}

function challenge(g:Game,origin:Origin,choice:Choice) {
  const oath=g.oath!;
  const judge=oath.queue[0];
  if(judge==null){
    g.oath={...oath,state:"trusted"};
    g.veil={card:oath.card,face:oath.face};
    use(g,origin,choice);
    return;
  }
  const suspicious=g.players[judge].team!==g.players[oath.actor].team && g.players[judge].hp>1;
  pick(g,judge,"蛊惑 · "+publicName(g.players[oath.actor])+"声明"+describe(g,choice),[
    {label:"质疑",priority:suspicious?1:-1,steps:[{kind:"bluff",name:"质疑",origin,choice}]},
    {label:"不质疑",steps:[{kind:"bluff",name:"信任",origin,choice}]},
  ]);
}

function use(g:Game,origin:Origin,choice:Choice){
  if(choice.type==="play"){
    const {actor,card,target,as,extra}=choice;
    commit(g,{actor,card,target,as,extra},true,actor,true,true);
  }else if(origin.kind!=="play")answer(g,origin,choice,true);
  else throw Error("Mismatched declaration");
}

export function bluff(g:Game,e:Bluff) {
  const {origin}=e,{actor}=origin,p=g.players[actor];
  switch(e.name){
    case "撤回":g.prompt=origin;return;
    case "声明":{
      const options:Option[]=[];
      for(const choice of declarations(g,origin,e.card)){
        if(choice.type!=="play" && choice.type!=="respond")continue;
        const honest=choice.as===g.scenario.cards[e.card].name;
        const target=choice.type==="play"?choice.target??undefined:undefined;
        const useful=choice.as==="无中生有" || choice.as==="桃";
        const enemy=target!=null && g.players[target].team!==p.team;
        options.push({label:describe(g,choice),target,priority:honest && (useful || enemy || choice.type==="respond")?4:
          useful?2:enemy?1:0,steps:[{kind:"bluff",name:"扣置",origin,choice}]});
      }
      pick(g,actor,"蛊惑 · 声明牌名及目标",[...options,cancel(origin)]);
      return;
    }
    case "扣置":{
      const {card,as}=e.choice;
      if(g.oath?.turn===g.turn.number || !p.hand.includes(card) || !has(p,"蛊惑"))throw Error("Illegal declaration");
      const face=g.scenario.cards.findIndex(c=>c.name===as);
      const queue=seatOrder(g,g.turn.seat).filter(i=>i!==actor && !has(g.players[i],"缠怨"));
      g.oath={turn:g.turn.number,actor,card,face,state:"pending",queue,judge:null};
      announce(g,actor,"蛊惑");
      enterProcessing(g,actor,"commitHand",card);
      challenge(g,origin,e.choice);
      return;
    }
    case "信任":{
      const oath=g.oath!;
      g.oath={...oath,queue:oath.queue.slice(1)};
      challenge(g,origin,e.choice);
      return;
    }
    case "质疑":{
      const oath=g.oath!,judge=oath.queue[0],card=oath.card;
      const truth=g.scenario.cards[card].name===e.choice.as;
      g.oath={...oath,judge,state:truth?"honest":"false",queue:[]};
      announce(g,judge,"质疑");
      emit(g,{type:"reveal",actor,card});
      if(truth){
        g.players[judge].resent=true;
        announce(g,judge,"缠怨");
        use(g,origin,e.choice);
      }else{
        finishProcessing(g,"release",[card]);
        if(origin.kind==="play")enqueueEffects(g,{kind:"resume"});
        else ask(g,origin);
      }
      return;
    }
  }
}
