import * as ye from "./abilities/msgs-16342.ts";
import * as luo from "./abilities/msgs-16351.ts";
import {seatOrder} from "./rules.ts";
import type {Game,Option,Prompt} from "./model.ts";
import {guardians,trainingById} from "../standard/pve.ts";
import {bindStage,type TrialBinding} from "./abilities/h1-05.ts";
import {maMian,trickery,maWindow,answerMa} from "./abilities/msgs-16322.ts";
import {niuTou,levy,executionWindow,executeNiu} from "./abilities/msgs-16315.ts";
import {baiWuChang,baiLevy,offerRequisition,answerRequisition} from "./abilities/msgs-16328.ts";

export function allowedStage(versionKey:string,revision:number,stage:number){
  return guardians.some(r=>r.versionKey===versionKey && r.revision===revision && r.stage===stage);
}

// The sealed, locally reconstructed scenario is the authority. A display
// name, a lobby index or an arbitrary general with the same key cannot bind.
export function openTraining(g:Game){
  const s=g.scenario;
  if(!s.id.startsWith("pve-training-v1/"))return;
  if(trainingById(s.id)!==s)throw Error("Unknown training scenario");
  const row=guardians.find(r=>r.versionKey===g.players[0].general?.versionKey);
  if(!row)throw Error("Missing guardian");
  const {versionKey,revision,stage,mode}=row;
  const b={versionKey,revision,stage,mode,owner:0,cursor:0,scenarioRevision:s.id,matchId:s.id+"/"+g.seed};
  if(versionKey!==niuTou.versionKey && versionKey!==ye.yeCha.versionKey && !bindStage(g,b))throw Error("Invalid training stage");
  g.guardian=b;
}
export function binding(g:Game,key:string):TrialBinding|undefined {
  const b=g.guardian;
  if(b?.versionKey===key)return {...b,cursor:g.revision};
}

type PickPrompt=Extract<Prompt,{kind:"pick"}>;
function menu(g:Game,title:string,options:Option[],pve:NonNullable<PickPrompt["pve"]>){
  options.push({label:"放弃",steps:[]});
  g.prompt={kind:"pick",actor:0,title,options,pve};
}
function offerMa(g:Game,b:TrialBinding){
  const w=maWindow(g,b);
  if(!w)return;
  if(w.skillId==="sk-16327"){
    menu(g,"炼狱",[{label:"对所有其他角色造成火焰伤害",priority:2,steps:[]}],{kind:"fire"});
  }else{
    const options:Option[]=w.hand?[{label:"随机获得一张手牌",priority:2,steps:[]}]:[];
    for(const card of w.equipment)options.push({label:g.scenario.cards[card].name,card,priority:2,steps:[]});
    menu(g,"反馈",options,{kind:"take"});
  }
}
export function enterTraining(g:Game){
  if(g.turn.seat!==0)return;
  const ma=binding(g,maMian.versionKey);
  if(ma){
    if(g.turn.phase==="prepare")trickery(g,ma,g.sequence);
    if(g.turn.phase==="end")offerMa(g,ma);
    return;
  }
  const night=binding(g,ye.yeCha.versionKey),flame=binding(g,luo.luoSha.versionKey);
  if(night || flame){
    const b=night??flame!;
    if(g.turn.phase==="prepare")(night?ye.demonPath:luo.demonPath)(g,b,g.sequence);
    // Probe eligibility with a disposable watch. A decline only changes that
    // watch, and never emits a skill or consumes a card.
    if(g.turn.phase==="play" && (night?ye.demonArrows:luo.commandBeasts)(g,{...b},g.sequence,false))
      menu(g,night?"魔箭":"驭兽",[{label:night?"万箭齐发":"南蛮入侵",priority:2,steps:[]}],{kind:"raid"});
    return;
  }
  if(g.turn.phase!=="end")return;
  const niu=binding(g,niuTou.versionKey),bai=binding(g,baiWuChang.versionKey);
  const after=niu?levy(g,niu,g.sequence):bai?baiLevy(g,bai,g.sequence):undefined;
  if(after)g.afterLevy=after;
}

// Pause before popping a damage receipt. For 暴敛 wait for all nested draw
// reactions to drain back to the phase continuation.
export function beforeTrainingStep(g:Game){
  if(g.suspendedTraining?.depth===g.stack.length){
    const {prompt}=g.suspendedTraining;
    delete g.suspendedTraining;
    if(g.players[prompt.actor].life!=="dead"){g.prompt=prompt;return}
  }
  const top=g.stack[g.stack.length-1];
  const ma=binding(g,maMian.versionKey);
  if(ma && top?.kind==="afterDamage" && top.actor===0)offerMa(g,ma);
  const a=g.afterLevy;
  if(!a || a.depth!==g.stack.length)return;
  delete g.afterLevy;
  const niu=binding(g,niuTou.versionKey),bai=binding(g,baiWuChang.versionKey);
  if(niu){
    const w=executionWindow(g,niu,{...a,actor:0});
    if(w)menu(g,"枭首",w.targets.map(target=>({label:g.players[target].general!.name,target,priority:2,steps:[]})),{kind:"execute",a});
  }
  if(bai && offerRequisition(g,bai,a))
    menu(g,"强征",[{label:"各随机获得一张手牌",priority:2,steps:[]}],{kind:"requisition",a});
}

// Rebuild at the fork's revision. Only the validated command index crosses
// the boundary. Neither a hand id nor a mutable private window is accepted.
export function answerTraining(g:Game,q:PickPrompt,index:number,previous:Game){
  const m=q.pve!,accept=index!==q.options.length-1,o=q.options[index];
  const b={...g.guardian!,cursor:g.revision};
  if(m.kind==="loss"){
    settleLoss(g,previous,m.begin,m.saved,accept);
    return;
  }
  if(m.kind==="raid"){
    const raid=b.versionKey===ye.yeCha.versionKey?ye.demonArrows:luo.commandBeasts;
    if(raid(g,b,g.sequence,accept))return;
  }else if(m.kind==="execute"){
    const w=executionWindow(g,b,{...m.a,actor:0});
    if(w && executeNiu(g,b,w,0,g.sequence,accept?o.target!:null))return;
  }else if(m.kind==="requisition"){
    const w=offerRequisition(g,b,m.a);
    if(w && answerRequisition(g,b,w,0,g.sequence,accept))return;
  }else{
    const w=maWindow(g,b);
    if(w && answerMa(g,b,w,0,!accept?"decline":m.kind==="fire"?"all":o.card??"hand"))return;
  }
  throw Error("Stale training choice");
}

// One movement group per atomic command or effect. Both the receipt and any
// interrupted response stay private, and are rebuilt on replay.
export function trainingLoss(g:Game,begin:number){
  if(g.turn.seat===0 || g.result!==null)return;
  const night=binding(g,ye.yeCha.versionKey),flame=binding(g,luo.luoSha.versionKey);
  const saved=night?JSON.stringify(ye.lossWindow(g,night,begin)):flame?luo.saveLoss(g,flame,begin):undefined;
  if(!saved)return;
  if(g.prompt)g.suspendedTraining={depth:g.stack.length,prompt:g.prompt};
  menu(g,night?"丹术":"魔炎",[{label:"进行判定",priority:2,steps:[]}],{kind:"loss",begin,saved});
}

function settleLoss(g:Game,previous:Game,begin:number,saved:string,accept:boolean){
  const b={...previous.guardian!,cursor:previous.revision};
  // The sealed roster has neither 鬼才 nor 鬼道. No legal retrial is skipped.
  if(b.versionKey===ye.yeCha.versionKey){
    const t=ye.alchemy(g,b,begin,saved,accept,previous);
    if(!t)throw Error("Invalid alchemy receipt");
    if(typeof t==="object"){
      for(const seat of t.seats.slice())
        if(!ye.settleAlchemy(g,b,t,seat,null))throw Error("Invalid alchemy order");
    }
    return;
  }
  const watch:luo.FlameWatch=b;
  const result=luo.ignite(g,watch,begin,saved,accept,previous);
  if(!result)throw Error("Invalid flame receipt");
  if(result!=="judge")return;
  for(const seat of seatOrder(g,g.turn.seat))
    if(!luo.settleFlame(g,watch,watch.pending!,seat,null))throw Error("Invalid flame order");
  if(!watch.pending)return;
  // Compile the mandatory target options while the trusted judgement is
  // live. The ordinary pick handler consumes exactly one continuation.
  const options:Option[]=[];
  for(const p of g.players){
    const branch:Game={...g,stack:[]};
    if(luo.chooseVictim(branch,{...watch},watch.pending,0,p.seat))
      options.push({label:p.general!.name,target:p.seat,steps:branch.stack.reverse()});
  }
  if(!options.length)throw Error("Missing flame target");
  g.prompt={kind:"pick",actor:0,title:"魔炎 · 选择目标",options};
}
