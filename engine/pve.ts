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
  if(versionKey!==niuTou.versionKey && !bindStage(g,b))throw Error("Invalid training stage");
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
  if(g.turn.phase!=="end")return;
  const niu=binding(g,niuTou.versionKey),bai=binding(g,baiWuChang.versionKey);
  const after=niu?levy(g,niu,g.sequence):bai?baiLevy(g,bai,g.sequence):undefined;
  if(after)g.afterLevy=after;
}

// Pause before popping a damage receipt. For 暴敛 wait for all nested draw
// reactions to drain back to the phase continuation.
export function beforeTrainingStep(g:Game){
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
export function answerTraining(g:Game,q:PickPrompt,index:number){
  const m=q.pve!,accept=index!==q.options.length-1,o=q.options[index];
  const b={...g.guardian!,cursor:g.revision};
  if(m.kind==="execute"){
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
