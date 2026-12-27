import type {Action,Game,Option,Player} from "../model.ts";
import {fall} from "../identity.ts";
import {pick} from "../zones.ts";
import {pip} from "../cards.ts";
import {guo2889,writers,names2889,reveal2889,declare2889,allowed2889,danWindow,danxin,used2889} from "./msgs-2889.ts";
import {canyun,tuneMenu,tune,dying2494,last2494,clubs2494,inherit2494} from "./msgs-2494.ts";

type Stage={step:"show";card:number;writer?:number}|{step:"declare";name:string}|
  {step:"dan";choice:"draw"|"upgrade"|null}|{step:"tune";cards:number[];targets:number[];done?:boolean}|
  {step:"last";target:number|null;source:number|null}|{step:"club";id?:number|null};
export type H5AStep={kind:"h5a";actor:number}&Stage;
const opt=(actor:number,e:Stage,label:string,priority=1):Option=>({label,priority,steps:[{kind:"h5a",actor,...e}]});
const cancel:Option={label:"放弃",steps:[]};
const label=(g:Game,id:number)=>pip(g.scenario.cards[id])+" "+g.scenario.cards[id].name;
export function active5A(g:Game,p:Player,out:string[]){
  if(writers(g,p.seat).length)out.push(guo2889.skills[0]);
  const m=tuneMenu(g,p.seat);
  if(m)out.push(m.key);
}
export function activate5A(g:Game,actor:number,name:string){
  if(name===guo2889.skills[0] && writers(g,actor).length){
    pick(g,actor,"矫诏 · 选手牌",[...g.players[actor].hand.map(card=>({
      ...opt(actor,{step:"show",card},label(g,card)),card})),cancel]);
    return true;
  }
  if(tuneMenu(g,actor)?.key!==name)return false;
  step5A(g,{kind:"h5a",actor,step:"tune",cards:[],targets:[]});
  return true;
}
export function window5A(g:Game){
  if(g.prompt)return;
  const w=danWindow(g);
  if(!w)return;
  const actor=w.actor;
  const options=[opt(actor,{step:"dan",choice:"draw"},"摸一张牌"),opt(actor,{step:"dan",choice:null},"放弃",0)];
  if(w.level<2)options.unshift(opt(actor,{step:"dan",choice:"upgrade"},"修改矫诏",2));
  pick(g,actor,"殚心 · 选择",options);
}
export function add5A(g:Game,list:Action[]){
  for(let i=list.length-1;i>=0;i--)if(!allowed2889(g,list[i]))list.splice(i,1);
}
export const used5A=used2889;
export function death5A(g:Game,p:Player,source:number|null){
  const actor=p.seat;
  if(!dying2494(g,actor))return false;
  const opts=g.players.filter(t=>t.life==="alive").map(t=>({
    ...opt(actor,{step:"last",source,target:t.seat},"授予 "+(t.seat+1)+" 号残韵",t.seat===source?0:2),target:t.seat}));
  g.stack.push({kind:"rescue",target:actor,source,seats:[]});
  pick(g,actor,"绝响 · 选择传人",[...opts,opt(actor,{step:"last",source,target:null},"放弃",0)]);
  return true;
}
export function step5A(g:Game,e:H5AStep){
  const {actor}=e;
  switch(e.step){
    case "show":{
      const card=e.card;
      if(e.writer==null){
        pick(g,actor,"矫诏 · 指定声明者",[...writers(g,actor).map(writer=>({
          ...opt(actor,{step:"show",card,writer},(writer+1)+" 号"),target:writer})),cancel]);
      }else if(reveal2889(g,actor,g.revision,card,e.writer)){
        const who=e.writer;
        pick(g,who,"矫诏 · 声明牌名",names2889(g,who).map(name=>opt(who,{step:"declare",name},name,name==="杀"?3:1)));
      }
      break;
    }
    case "declare":declare2889(g,actor,g.revision,e.name);break;
    case "dan":danxin(g,actor,g.revision,e.choice);break;
    case "tune":{
      const m=tuneMenu(g,actor);
      if(!m)break;
      const {cards,targets}=e;
      if(e.done || targets.length===m.max){tune(g,actor,g.revision,cards,targets);break;}
      const options:Option[]=[];
      if(cards.length===targets.length){
        for(const card of m.cards)if(!cards.includes(card))
          options.push({...opt(actor,{...e,cards:[...cards,card]},label(g,card)),card});
        if(cards.length)options.push(opt(actor,{...e,done:true},"确认",2));
      }else for(const target of m.targets)if(!targets.includes(target))
        options.push({...opt(actor,{...e,targets:[...targets,target]},(target+1)+" 号"),target});
      pick(g,actor,(m.key===canyun?"残韵":"清弦")+(cards.length===targets.length?" · 选择弃牌":" · 选择目标"),[...options,cancel]);
      break;
    }
    case "last":{
      const top=g.stack.at(-1);
      if(top?.kind!=="rescue" || top.target!==actor || top.seats.length)throw Error("Expired 绝响");
      g.stack.pop();
      const depth=g.stack.length;
      if(!last2494(g,actor,e.source,e.target))throw Error("Invalid 绝响");
      if(e.target!==null)g.stack.splice(depth,0,{kind:"h5a",step:"club",actor:e.target});
      fall(g,g.players[actor],e.source);
      break;
    }
    case "club":{
      if(e.id!==undefined){inherit2494(g,actor,g.revision,e.id);break}
      const clubs=clubs2494(g,actor);
      if(clubs.length)pick(g,actor,"绝响 · 弃置梅花获得绝响",[
        ...clubs.map(({card,seat})=>({...opt(actor,{step:"club",id:card},(seat+1)+" 号 "+label(g,card)),card})),
        opt(actor,{step:"club",id:null},"放弃",0)]);
    }
  }
}
