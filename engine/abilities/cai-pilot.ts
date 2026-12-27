import type {Action,Game,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {has,publicName} from "../rules.ts";
import {label,targetOption,omit} from "./jobs.ts";
import {cai3807,chenqing,costs3807,discard3807,moshi,moshiChoices,remember3807} from "./msgs-3807.ts";
export type CaiStep={kind:"cai"} & ({stage:"choose";helper:number|null}|
  {stage:"pay";cards:number[]}|{stage:"recall"}|{stage:"commit";action:Action});

function owner(g:Game){
  const p=g.players.find(t=>t.general?.versionKey===cai3807.versionKey && t.life!=="dead" && !t.concealed);
  if(!p || g.draft || g.result!==null)return;
  return g.cai??={actor:p.seat};
}
export function recordCai(g:Game,actor:number){
  if(g.players[actor].general?.versionKey!==cai3807.versionKey)return;
  const s=owner(g);
  if(s)remember3807(g,s);
}
export function askCai(g:Game){
  const top=g.stack.at(-1),e=g.events.at(-1);
  if(top?.kind!=="rescue" || e?.type!=="dying" || e.actor!==top.target)return;
  const s=owner(g);
  if(!s || s.declined===e.seq || s.pending || s.round===g.turn.round ||
    !has(g.players[s.actor],cai3807.skills[0]))return;
  const opts=g.players.filter(p=>p.life==="alive" && p.seat!==s.actor && p.seat!==top.target)
    .map(p=>targetOption(p,[{kind:"cai",stage:"choose",helper:p.seat}]));
  if(opts.length)pick(g,s.actor,"陈情 · 选择协助者",[...opts,{label:"放弃",steps:[{kind:"cai",stage:"choose",helper:null}]}]);
}
export function caiStep(g:Game,e:CaiStep){
  const s=owner(g);
  if(!s)return;
  const depth=g.stack.length;
  switch(e.stage){
    case "choose":{
      const event=chenqing(g,s,g.revision,e.helper);
      if(event)g.stack.splice(depth,0,{kind:"cai",stage:"pay",cards:[]});
      break;
    }
    case "pay":{
      if(!s.pending)return;
      const actor=s.pending.helper,pool=costs3807(g,s,actor);
      if(e.cards.length>=Math.min(4,pool.length)){
        discard3807(g,s,g.revision,actor,e.cards);
        break;
      }
      const opts:Option[]=pool.filter(id=>!e.cards.includes(id)).map(card=>({
        label:label(g,card),card,steps:[{kind:"cai",stage:"pay",cards:[...e.cards,card]}]}));
      pick(g,actor,"陈情 · 弃牌 "+e.cards.length+"/4",opts);
      break;
    }
    case "recall":{
      const opts:Option[]=[];
      for(const a of moshiChoices(g,s,s.actor)){
        if(a.type!=="play")continue;
        const names=[a.target,...a.extra??[]].filter(t=>t!=null).map(t=>publicName(g.players[t]));
        opts.push({label:label(g,a.card)+" → "+a.as+" "+names.join("、"),card:a.card,
          target:a.target??undefined,steps:[{kind:"cai",stage:"commit",action:a}]});
      }
      if(opts.length)pick(g,s.actor,"默识 · 使用牌",[...opts,omit]);
      break;
    }
    case "commit":{
      // The private option belongs to the preceding revision. Recompute
      // declarations before committing the stamped choice.
      if(e.action.at!==g.revision-1)throw Error("Expired 默识");
      const event=moshi(g,s,g.revision,s.actor,{...e.action,at:g.revision});
      if(!event)throw Error("Invalid 默识");
      if(s.memory?.next===1)g.stack.splice(depth,0,{kind:"cai",stage:"recall"});
      break;
    }
  }
}
