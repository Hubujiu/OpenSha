// Deterministic decision policies only in the disposable four-seat verifier.
// Never use the omniscient engine state to choose another seat's hidden card.
import assert from "node:assert/strict";
import {draw,emit,settle,def} from "./zones.ts";
import {resolveEffect} from "./effects.ts";
import {heal} from "./damage.ts";
import {useTimings} from "./model.ts";
import * as sp from "./abilities/msgs-1189.ts";
import * as cao from "./abilities/msgs-3439.ts";
import * as mao from "./abilities/msgs-2828.ts";
import * as yuan from "./abilities/msgs-328.ts";
import * as yang from "./abilities/msgs-344.ts";
import * as ruan from "./abilities/msgs-4408.ts";

function announce(g,address,name,seq){
  if(!address)return;
  const {versionKey,sourceId,skillId,branchId}=address,actor=g.h208.owner;
  assert.equal(versionKey,g.players[actor].general.versionKey);
  const origin={versionKey,sourceId,skillId,branchId};
  if(seq===undefined)return emit(g,{type:"skill",name,actor,origin});
  const i=g.events.findIndex(e=>e.seq===seq);
  assert.equal(g.events[i]?.type,"skill");
  assert.equal(g.events[i].actor,actor);
  g.events[i]={...g.events[i],origin};
}
function bind(g){
  if(g.h208)return g.h208;
  const p=g.players.find(p=>p.general?.versionKey);
  if(!p)return;
  const owner=p.seat,versionKey=p.general.versionKey;
  const id=Number(versionKey.split("-")[1]);
  const s=id===3432?z.startDan(owner):id===1637?wang.bindWang(versionKey,owner):id===1189?sp.startSp(owner):id===3439?cao.startAng(owner):
    id===2828?mao.bindMao(versionKey,owner):id===4408?ruan.bindRuan(versionKey,owner):
    {owner,versionKey,marks:[]};
  return g.h208={owner,id,s,serial:0,uses:{},seen:0};
}
function other(g,i){return g.players.find(p=>p.seat!==i && p.life==="alive")?.seat;}
export function onPhase(g){
  const h=bind(g);
  if(!h)return;
  const {id,owner:i,s}=h,phase=g.turn.phase;
  if(id===328 && phase==="end")announce(g,yuan.shangjian(g,s),"尚俭");
  if(i!==g.turn.seat || g.players[i].life!=="alive")return;
  const t=other(g,i);
  if(id===3432)danPhase(g,h,phase);
  if(id===1189 && phase==="prepare"){
    const r=sp.danqi(g,s,sp.spGuan.danqi,g.revision);
    if(r){resolveEffect(g,r.cost);announce(g,r.address,"单骑");announce(g,sp.cues.ride,"马术");}
  }
  if(id===328 && phase==="play")announce(g,yuan.qianchong(g,s,i,g.revision,"装备"),"谦冲");
  if(id===344 && phase==="play" && t!=null){
    yang.yangPhase(g,s);
    announce(g,yang.hongyi(g,s,i,g.revision,t),"弘仪");
  }
}
export function onDraw(g){
  const h=g.h208;
  if(h?.id!==4408 || h.owner!==g.turn.seat)return false;
  const {s,owner:i}=h,r=ruan.openMingcha(g,s,g.revision);
  if(!r)return false;
  announce(g,r.event.address,"明察",r.event.seq);
  const q=ruan.mingchaChoices(g,s,i),accept=q.eligible.length>0;
  return ruan.finishMingcha(g,s,g.revision,i,accept,accept?q.targets[0]??null:null).skipDraw;
}
export function beforeEffect(g){
  const h=g.h208,e=g.stack.at(-1);
  if(e?.kind==="h208Weapon"){
    g.stack.pop();
    if(h.s.points.left>1)g.stack.push(e);
    announce(g,liu.polu(g,h.s),"破橹");
    return true;
  }
  if(h?.id!==344 || e?.kind!=="damage")return false;
  const k=++h.serial,card=yang.hongyiReveal(g,h.s,k,e);
  if(card==null)return false;
  const r=yang.hongyiJudge(g,h.s,k,e,card);
  settle(g,card);
  announce(g,r.address,"弘仪");
  if(r.effect)g.stack[g.stack.lastIndexOf(e)]=r.effect;
  else g.stack.splice(g.stack.lastIndexOf(e),1);
  return !r.effect;
}
function assist(g,h,u){
  const {owner:i,s}=h,seq=++h.serial;
  const reply={key:cao.kangkai,actor:i,at:g.revision,seq};
  const r=cao.offer(g,s,reply,u,true);
  if(!r)return;
  for(const e of r.steps)resolveEffect(g,e);
  announce(g,r.address,"慷忾");
  if(i===u.target)return;
  const card=cao.giftCards(g,i,u.target)[0]??null;
  for(const e of cao.chooseGift(g,s,reply,card))resolveEffect(g,e);
  cao.revealGift(g,s,seq);
  if(s.pending?.kind==="equip")cao.equipGift(g,s,{...reply,actor:u.target},false);
}
export function onStep(g,e){
  const h=bind(g);
  if(!h || g.result)return;
  const {s,owner:i,id}=h;
  if(id===3024 && e.kind==="applyDamage" && liu.liuDamage(g,s,e.hit.card==null?undefined:{card:e.hit.card,as:e.hit.slash?"杀":undefined})){
    g.stack.push({kind:"h208Weapon"});
  }
  if(e.kind==="start" && id===344)yang.yangTurn(g,s);
  if(id===328){
    const from=s.cursor?.revision===g.revision?s.cursor.end:0;
    const events=g.events.filter(x=>x.seq>h.seen && x.actor===i);
    const use=events.find(x=>x.type==="play");
    const cause=use?(def(g,use).family==="装备"?"useEquipment":"use"):
      events.some(x=>x.type==="respond")?"respond":events.some(x=>x.type==="discard")?"discard":"other";
    yuan.yuanjiLoss(g,s,g.revision,from,e.kind==="apply" && def(g,e.use).family==="装备"?"useEquipment":cause);
    while(s.pending?.turn===g.turn.number && s.pending.left)announce(g,yuan.mingzhe(g,s,i,g.revision,s.pending.serial,true),"明哲");
  }
  if(id===1189){
    for(const x of g.events.filter(x=>x.seq>h.seen && x.actor===i && (x.type==="play" || x.type==="respond"))){
      if(x.as==="杀" && !x.materials && ["♥","♦"].includes(g.scenario.cards[x.card].suit))
        announce(g,sp.cues.convert,"武圣");
    }
  }
  h.seen=g.sequence;
  if(e.kind!=="time")return;
  const u=e.use;
  if(id===3439 && e.point===useTimings[5] && cao.canKangkai(g,i,u))assist(g,h,u);
  if(id===2828 && u.actor===i){
    if(e.point===useTimings[1] && mao.recordBingqing(g,s,++h.serial,u))h.uses[u.card]=h.serial;
    if(e.point===useTimings[11] && h.uses[u.card]){
      const k=h.uses[u.card],opts=mao.bingqingChoices(g,s,k,i);
      const r=mao.finishBingqing(g,s,g.revision,k,opts.find(x=>s.suits.length===2?x.target===i:x.target!==i)??opts[0]??null);
      if(r)announce(g,r.address,"秉清",r.seq);
      delete h.uses[u.card];
    }
  }
}
import * as z from "./abilities/msgs-3432.ts";
import * as wang from "./abilities/msgs-1637.ts";
import * as liu from "./abilities/msgs-3024.ts";

function weight(g,s){
  const w=z.weizhong(g,s,z.dan.weizhong,g.events.at(-1));
  if(w){announce(g,w.address,"威重");resolveEffect(g,w.step);}
}
function danPhase(g,{owner,s},phase){
  if(phase==="prepare"){
    const r=z.juyi(g,s,z.dan.juyi,g.revision);
    if(!r)return;
    announce(g,r.address,"举义");
    for(const step of r.steps)resolveEffect(g,step);
    z.afterJuyi(g,s,g.revision);
  }
  if(phase==="end"){
    const r=z.benghuai(g,s,z.dan.benghuai,g.turn.number);
    if(!r)return;
    announce(g,r.address,"崩坏");
    resolveEffect(g,{kind:"loseMaxHp",target:owner,amount:1});
    weight(g,s);
  }
}
export function death08(g,dead){
  const h=g.h208;
  if(h?.id!==3432 || dead===h.owner)return;
  const {s,owner}=h,r=z.gongao(g,s,z.dan.gongao,g.events.at(-1));
  if(!r)return;
  const p=g.players[owner];
  p.maxHp=r.cap;
  g.changes[owner].push({kind:5,amount:1});
  announce(g,r.address,"功獒");
  emit(g,{type:"gainMaxHp",actor:owner,amount:1});
  weight(g,s);
  heal(g,p,1);
}
export function onPlay(g){
  const h=g.h208;
  if(!h || h.owner!==g.turn.seat || g.prompt?.kind!=="play")return;
  const {s,owner:i,id}=h;
  const t=g.players.find(p=>p.seat!==i && p.life==="alive" && p.hand.length)?.seat;
  if(t==null)return;
  if(id===1637 && s.marks<6){
    const r=wang.openGushe(g,s,g.revision,[t]);
    if(!r)return;
    announce(g,r.address,"鼓舌",r.seq);
    for(let n=0;s.pending;n++){
      assert.ok(n<10);
      const actor=g.players.find(p=>wang.gusheChoice(g,s,p.seat)).seat;
      const q=wang.gusheChoice(g,s,actor);
      const {event}=wang.chooseGushe(g,s,g.revision,actor,q.kind==="compare"?q.cards[0]:q.kind==="boost"?true:null);
      if(event)announce(g,event.address,"激词",event.seq);
    }
  }
  if(id===3024 && liu.choulue(g,s,i,g.revision,t)!=null){
    const r=liu.offer(g,s,t,g.revision,g.players[t].hand[0]);
    if(!r)return;
    announce(g,r.address,"筹略");
    const u=liu.choulueChoices(g,s)[0];
    // Decline copying attacks until the nested debit has an identity witness.
    if(!u || def(g,u).effect.kind==="attack"){delete s.copy;return;}
    g.prompt=null;
    g.stack.push({kind:"resume"});
    announce(g,liu.choulueUse(g,s,i,g.revision,u.target,u.extra),"筹略");
  }
}
export function applySp(g,u){
  const h=g.h208;
  if(h?.id!==1189 || h.owner!==u.actor)return;
  const mod=sp.nuzhan(g,h.owner,u,h.s.awakened);
  if(mod.free)throw Error("trick conversion needs free attack ledger");
  if(mod.bonus){
    u.bonus=(u.bonus??0)+mod.bonus;
    announce(g,sp.cues.boost,"怒斩");
  }
}
