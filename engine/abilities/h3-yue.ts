import type {Game,Player,DamageEffect} from "../model.ts";
import {draw,emit} from "../zones.ts";
import {canPress,queueYue,press,answerYue,classicYue} from "./msgs-2224.ts";
import {yueHero,xiaoguoSkill} from "./h3-yue-binding.ts";
export type YueStep={kind:"yue";source:number;target:number}&(
 {stage:"pay";card:number|null}|{stage:"answer"}|{stage:"settle";card:number|null}|{stage:"draw";card:number});
export type YuePending={source:number;target:number;turn:number;cost:number};
export type YueReceipt=YuePending&{branch:number;gear:number;drawStart:number;drawEnd:number;drawAvailable:number;drawn:number;hitIndex:number};
const exact=(g:Game)=>!!g.scenario.identity&&g.scenario.rulePack===undefined&&g.scenario.id==="identity-pilot-1-5-"+yueHero.versionKey;
function ticket(g:Game,e:Pick<YueStep,"source"|"target">){
 const q=g.yuePending;
 if(!exact(g)||!q||q.source!==e.source||q.target!==e.target||q.turn!==g.turn.number||!canPress(g,g.players[e.source],e.target))throw Error("Expired exact Yue ticket");
 return q;
}
const cue=(g:Game,source:number,branchId:"equip"|"damage")=>emit(g,{type:"skill",actor:source,name:xiaoguoSkill.title,origin:{versionKey:yueHero.versionKey,skillId:xiaoguoSkill.id,sourceId:"printed",branchId}});
export function queueYuePilot(g:Game){if(exact(g))queueYue(g);}
export function offerYuePilot(g:Game,p:Player,target:number){
 if(!exact(g)||g.yuePending)return;
 press(g,p,target);
 const q=g.prompt;if(q?.kind!=="pick"||q.actor!==p.seat||q.title!=="骁果")return;
 q.options=q.options.map(o=>({...o,steps:[{kind:"yue",source:p.seat,target,stage:"pay",card:o.card??null}]}));
}
function settleAnswer(g:Game,source:number,target:number){
 const n=g.stack.length;
 answerYue(g,g.players[target],source);
 const q=g.prompt;
 if(q?.kind==="pick"&&q.actor===target&&q.title==="骁果 · 弃置一张装备牌"){
  q.options=q.options.map(o=>({...o,steps:[{kind:"yue",source,target,stage:"settle",card:o.card??null}]}));return;
 }
 const queued=g.stack.slice(n);
 if(queued.length!==2||queued[0]?.kind!=="damage"||queued[1]?.kind!=="logSkill"||queued[1].origin?.skillId!==xiaoguoSkill.id)throw Error("Missing exact empty-equipment outcome");
 g.stack.splice(n);
 g.stack.push({kind:"yue",source,target,stage:"settle",card:null});
}
export function resolveYue(g:Game,e:YueStep){
 const p=g.players[e.source],victim=g.players[e.target];
 if(e.stage==="pay"){
  if(!exact(g)||g.yuePending||!canPress(g,p,e.target))throw Error("Invalid 骁果 cost window");
  if(e.card===null)return;
  if(!p.hand.includes(e.card)||g.scenario.cards[e.card].family!=="基本")throw Error("Invalid 骁果 basic");
  g.yuePending={source:e.source,target:e.target,turn:g.turn.number,cost:e.card};
  g.stack.push({kind:"yue",source:e.source,target:e.target,stage:"answer"},{kind:"discard",actor:e.source,card:e.card});return;
 }
 const q=ticket(g,e);
 if(e.stage==="answer")return settleAnswer(g,e.source,e.target);
 if(e.stage==="settle"){
  if(e.card===null){cue(g,e.source,"damage");g.yueApplying=true;g.stack.push({kind:"damage",source:e.source,target:e.target,damage:1,nature:"normal",spread:false});return;}
  if(!(victim.hand.includes(e.card)&&g.scenario.cards[e.card].family==="装备")&&!Object.values(victim.equipment).includes(e.card))throw Error("Invalid 骁果 equipment");
  g.stack.push({kind:"yue",source:e.source,target:e.target,stage:"draw",card:e.card},{kind:"discard",actor:e.target,card:e.card});return;
 }
 // Preserve the original notice->one native draw after all cost reactions.
 cue(g,e.source,"equip");
 const drawStart=g.transfers.length,drawAvailable=g.drawPile.length+g.discardPile.length;
 draw(g,p,1);
 const drawEnd=g.transfers.length,drawn=g.transfers.slice(drawStart,drawEnd).filter(m=>m.src===0&&m.dst===3+4*e.source).length;
 g.yueReceipt={...q,branch:1,gear:e.card+1,drawStart,drawEnd,drawAvailable,drawn,hitIndex:0};
 delete g.yuePending;
}
export function yueDamageStart(g:Game,e:DamageEffect){
 if(!g.yueApplying)return undefined;
 const q=g.yuePending;
 if(!q||e.source!==q.source||e.target!==q.target||e.damage!==1||e.nature!=="normal"||e.spread||e.card!==undefined)throw Error("Wrong 骁果 damage witness");
 return {q,index:g.changes[e.target].length};
}
export function yueDamageEnd(g:Game,w:ReturnType<typeof yueDamageStart>){
 if(!w)return;
 const c=g.changes[w.q.target][w.index];
 if(!c||c.kind!==0||c.amount!==1)throw Error("Missing exact 骁果 applied damage");
 g.yueReceipt={...w.q,branch:2,gear:0,drawStart:0,drawEnd:0,drawAvailable:0,drawn:0,hitIndex:w.index};
 delete g.yueApplying;delete g.yuePending;
}
