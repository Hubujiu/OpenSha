import type {Effect,Game,Use} from "../model.ts";
import type {General} from "../cards.ts";
import {canTake,canGift} from "../ruleset/permissions.ts";
import {declarations,responses,seatOrder,has} from "../rules.ts";
import {commit,zoneOptions} from "../use.ts";
import {resolveEffect} from "../effects.ts";
import {answer} from "../responses.ts";
import {heal,lose} from "../damage.ts";
import {trialVitals} from "../health.ts";
import {draw,emit,def,randomIndex} from "../zones.ts";
import {owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";
import {muted} from "./loadout.ts";
import {eligible} from "./filters.ts";
import {exactSeat} from "./h111.ts";

const dong="msgs-2602-classic",zhao="msgs-4116-classic";
type State={owner:number;versionKey:string;matchId:string;phase?:number;
  pending?:{target:number;seq:number;gift:boolean};marks:number;removed:number;
  offered?:number;pool?:General[];seq?:number;replaced?:boolean};
type Board=Game & {h111a?:State};
function valid(g:Board,a:number,k:string){
  return [dong,zhao].includes(k) && Number.isSafeInteger(a) && g.players[a]?.seat===a && !g.draft &&
    !g.result && !g.scenario.contest && !!(g.scenario.training || g.scenario.identity) && exactSeat(g,a,k);
}
export function bindA(g:Board,owner:number,versionKey:string,matchId:string){
  if(g.h111a || !valid(g,owner,versionKey) || typeof matchId!=="string" || !matchId.trim() ||
    g.players[owner].life!=="alive" || g.players[owner].concealed)return false;
  g.h111a={owner,versionKey,matchId,marks:0,removed:0};
  return true;
}
function live(g:Board,key:string,name:string){
  const s=g.h111a;
  if(!s || s.replaced || s.versionKey!==key || !valid(g,s.owner,key))return;
  const p=g.players[s.owner];
  if(p.life==="alive" && !muted(p) && !p.concealed && !p.pressure && p.withheld!==name)return s;
}
function fire(g:Board,s:State,name:string,skillId:string){
  const origin={versionKey:s.versionKey,skillId,sourceId:"printed",branchId:"base"};
  const event={type:"skill" as const,actor:s.owner,name,origin};
  emit(g,event);
}
// Private paired checkpoint. Only compare with an independently trusted game.
export function saveA(g:Board){
  const s=g.h111a;
  if(s && valid(g,s.owner,s.versionKey))return JSON.stringify(["H111A/1",g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.rng,s,g.prompt,g.stack,g.players.map(p=>[p.life,p.hp,p.maxHp,p.hand,p.equipment]),g.drawPile]);
}
export function restoreA(g:Board,raw:string){
  if(typeof raw==="string" && saveA(g)===raw)return g;
}
function balance(g:Board,s:State,target:number){
  const t=g.players[target];
  const equal=t.hand.length===t.hp;
  if(equal)draw(g,g.players[s.owner],1);
  const gift=equal && target!==s.owner && owned(g.players[s.owner]).some(c=>canGift(g,s.owner,c));
  g.h111a={...s,pending:gift?{target,seq:g.sequence,gift:true}:undefined};
}
// Trusted end command, after clearing the play prompt and before discard.
export function bingzheng(g:Board,actor:number,seq:number,target:number|null,mode:"draw"|"discard"){
  const s=live(g,dong,"秉正");
  if(!s || s.pending || s.owner!==actor || seq!==g.sequence || g.prompt ||
    g.turn.seat!==actor || g.turn.phase!=="play")return false;
  const phase=g.events.findLast(e=>e.type==="phase" && e.phase==="play" && e.actor===actor && e.turn===g.turn.number);
  if(!phase || phase.seq===s.phase)return false;
  const next={...s,phase:phase.seq};
  if(target===null){g.h111a=next;return false}
  const t=g.players[target];
  if(!Number.isSafeInteger(target) || t?.life!=="alive" || t.hand.length===t.hp ||
    (mode!=="draw" && mode!=="discard") || mode==="discard" &&
    !t.hand.some(id=>canTake(g,target,target,false,id)))return false;
  fire(g,s,"秉正","sk-2668");
  if(mode==="draw"){
    draw(g,t,1);
    balance(g,next,target);
  }else g.h111a={...next,pending:{target,seq:g.sequence,gift:false}};
  return true;
}
export function bingChoices(g:Board,actor:number){
  const s=live(g,dong,"秉正"),q=s?.pending;
  if(!s || !q || q.seq!==g.sequence || g.prompt || g.turn.phase!=="play" || g.turn.seat!==s.owner ||
    actor!==(q.gift?s.owner:q.target) || g.players[q.target].life!=="alive")return;
  const p=g.players[actor];
  return {gift:q.gift,cards:q.gift?owned(p).filter(id=>canGift(g,actor,id)):
    p.hand.filter(id=>canTake(g,actor,actor,false,id))};
}
export function finishBing(g:Board,actor:number,seq:number,id:number|null){
  const s=g.h111a,menu=bingChoices(g,actor);
  if(!menu || !s?.pending || g.sequence!==seq || (id===null?!menu.gift:!menu.cards.includes(id)))return false;
  const target=s.pending.target;
  if(menu.gift){
    g.h111a={...s,pending:undefined};
    if(id!==null)resolveEffect(g,{kind:"gift",actor,target,cards:[id]});
  }else{
    payment(g,cost(actor,"秉正",[id!]));
    balance(g,s,target);
  }
  return true;
}

function canAdd(g:Game,u:Use,t:number){
  const p=g.players[t],c=def(g,u),e=c.effect;
  if(!Number.isSafeInteger(t) || p?.life!=="alive" || !eligible(g,u,c,t))return false;
  if(e.kind==="challenge")return t!==u.actor && (!has(p,"空城") || !!p.hand.length);
  if(e.kind==="remove")return t!==u.actor && (c.name!=="顺手牵羊" || !has(p,"谦逊"));
  if(e.kind==="fireAttack")return !!p.hand.length;
  if(e.kind==="status")return true;
  return false;
}
// Called before dispatching the owner's 成为目标时 frame. Rebuild only the
// affected target frames, retaining the unique payment and close-of-use job.
export function sheyan(g:Board,actor:number,seq:number,mode:"add"|"remove"|"pass",target:number){
  const s=live(g,dong,"舍宴"),e=g.stack.at(-1);
  if(!s || s.owner!==actor || seq!==g.sequence || g.prompt || e?.kind!=="time" ||
    e.point!=="成为目标时" || e.use.target!==actor || !["add","remove","pass"].includes(mode))return false;
  const u=e.use,c=def(g,u);
  if(c.family!=="锦囊" || !(u.materials??[u.card]).every(id=>g.resolving.includes(id)))return false;
  const match=(v:Use)=>v.actor===u.actor && v.card===u.card && v.as===u.as;
  const pending=g.stack.flatMap(x=>x.kind==="target" && match(x.use)?[x.use]:[]);
  if(!pending.some(v=>v.target===actor))return false;
  if(mode==="pass"){g.stack.pop();resolveEffect(g,e);return true}
  const exists=pending.some(v=>v.target===target);
  if(mode==="remove"?(!exists || pending.length<2):exists || !canAdd(g,u,target) ||
    (c.effect.kind==="remove" && !zoneOptions(g,u.actor,target,c.effect.obtain).length))return false;
  const selected=new Set(pending.map(v=>v.target));
  if(mode==="add")selected.add(target);else selected.delete(target);
  const chosen=seatOrder(g,g.turn.seat).filter(a=>selected.has(a));
  const jobs=new Map<number,Use>();
  for(const t of chosen)jobs.set(t,{...(pending.find(v=>v.target===t)??u),target:t,chosen});
  const newStack:Effect[]=[];
  const replaced=new Set<string>();
  for(const x of g.stack.slice(0,-1)){
    if((x.kind!=="target" && x.kind!=="time") || !match(x.use)){newStack.push(x);continue}
    if(x.kind==="time" && x.point==="使用结算结束后"){
      newStack.push({...x,use:{...x.use,chosen}});continue;
    }
    if(x.kind==="time" && x.point==="成为目标时"){
      const use=jobs.get(x.use.target!);
      if(use)newStack.push({...x,use});
      continue;
    }
    const k=x.kind==="target"?"target":x.point;
    if(replaced.has(k))continue;
    replaced.add(k);
    for(const t of chosen.slice().reverse())newStack.push({...x,use:jobs.get(t)!});
  }
  g.stack=newStack;
  fire(g,s,"舍宴","sk-2669");
  if(mode==="add"){
    const use=jobs.get(target)!;
    g.stack.push({kind:"time",point:"成为目标时",use},{kind:"time",point:"指定目标时",use});
  }
  resolveEffect(g,{...e,use:jobs.get(actor)??u});
  return true;
}

// Count a paid Slash's successful damage once, even if the amount exceeds one.
export function fangHit(g:Board){
  const s=live(g,zhao,"芳魂"),e=g.stack.at(-1);
  if(!s || g.prompt || e?.kind!=="afterDamage" || e.reaction || e.source!==s.owner || e.amount<=0 ||
    e.card==null || !g.resolving.includes(e.card))return false;
  const close=g.stack.findLast(x=>x.kind==="time" && x.point==="使用结算结束后" &&
    x.use.actor===s.owner && x.use.card===e.card);
  if(close?.kind!=="time")return false;
  const effect=def(g,close.use).effect;
  if(effect.kind!=="attack" || effect.aim!=="other")return false;
  g.stack.pop();
  g.h111a={...s,marks:s.marks+1};
  fire(g,s,"芳魂","sk-17527");
  resolveEffect(g,e);
  return true;
}
export function fanghun(g:Board,actor:number,seq:number,card:number,target:number|null){
  const s=live(g,zhao,"芳魂"),q=g.prompt;
  if(!s || s.pool || s.owner!==actor || s.marks<1 || !q || q.actor!==actor || g.sequence!==seq ||
    g.turn.lockedHand===actor || !g.players[actor].hand.includes(card))return false;
  const e=g.scenario.cards[card].effect;
  const as=e.kind==="evade"?"杀":e.kind==="attack" && e.aim==="other"?"闪":undefined;
  if(!as)return false;
  const spend=()=>{
    g.h111a={...s,marks:s.marks-1,removed:s.removed+1};
    fire(g,s,"芳魂","sk-17527");
    g.prompt=null;
  };
  const before=g.stack.length;
  if(q.kind==="play"){
    if(as!=="杀" || g.turn.seat!==actor || g.turn.phase!=="play" || target===null ||
      !declarations(g,q,card).some(a=>a.type==="play" && a.as===as && a.target===target && !a.extra?.length))return false;
    spend();
    commit(g,{actor,card,as,target});
  }else{
    if(target!==null || !(q.kind==="duel" || q.kind==="evade" || q.kind==="assist" || q.kind==="borrow"))return false;
    const [reply]=responses(g,q,[{card,as}]);
    if(reply?.type!=="respond")return false;
    spend();
    answer(g,q,reply);
  }
  // Resume sits below settlement. Response settlement is performed by resolveReply.
  const at=g.stack.findIndex((x,i)=>i>=before && ((x.kind==="settle" && x.card===card) ||
    (x.kind==="resolveReply" && x.reply?.card===card)));
  if(at<0)throw Error("Missing 芳魂 settlement");
  g.stack.splice(at,0,{kind:"draw",actor,count:1});
  return true;
}
// Only a trusted, version-vetted pool may supply replacement generals.
// Selection cannot be rolled back after drawing. Never expose it to peers.
export function fuhan(g:Board,actor:number,seq:number,pool:readonly General[]|null){
  const s=live(g,zhao,"扶汉"),e=g.events.at(-1);
  if(!s || s.owner!==actor || s.pool || s.offered===g.turn.number || !s.marks && !s.removed ||
    g.prompt || g.turn.seat!==actor || g.sequence!==seq || e?.type!=="turn" || e.actor!==actor ||
    e.seq!==seq || e.turn!==g.turn.number || g.players[actor].faceDown)return;
  if(pool===null){g.h111a={...s,offered:g.turn.number};return}
  if(!g.scenario.training || pool.length<5 || new Set(pool.map(h=>h.name)).size!==pool.length ||
    pool.some(h=>h.faction!=="蜀" || !h.name || g.players.some(p=>p.general?.name===h.name)))return;
  const bag=pool.slice(),picks:General[]=[];
  for(let i=0;i<5;i++)picks.push(bag.splice(randomIndex(g,bag.length),1)[0]);
  fire(g,s,"扶汉","sk-4117");
  g.h111a={...s,marks:0,removed:s.removed+s.marks,offered:g.turn.number,seq:g.sequence,pool:picks};
  return picks.map(h=>h.name);
}
export function chooseHan(g:Board,actor:number,index:number){
  const s=live(g,zhao,"扶汉");
  if(!g.scenario.training || !s?.pool || s.owner!==actor || s.seq!==g.sequence || s.offered!==g.turn.number ||
    g.turn.seat!==actor || g.prompt || !Number.isSafeInteger(index) || !s.pool[index])return false;
  const p=g.players[actor],cap=Math.min(s.removed,g.players.length);
  g.h111a={...s,pool:undefined,replaced:true};
  p.general=s.pool[index];
  if(p.maxHp>cap)lose(g,{kind:"loseMaxHp",target:actor,amount:p.maxHp-cap});
  while(p.maxHp<cap){
    const delta={kind:5,amount:1};
    p.maxHp=trialVitals({hp:p.hp,cap:p.maxHp,life:0},delta,true).cap;
    g.changes[actor].push(delta);
  }
  if(g.players.every(t=>t.life==="dead" || t.hp>=p.hp))heal(g,p,1);
  return true;
}
