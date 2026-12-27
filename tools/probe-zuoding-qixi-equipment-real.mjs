// Diagnostic only, no rule or state mutation. Actual legal Game actions use
// the unchanged printed() effective-suit authority, not the alias face card.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {has} from "../engine/abilities/loadout.ts";
import {huomoSkill,zuodingSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver);
const counts={games:0,steps:0,convertedSpade:0,convertedSpadeMiss:0,convertedNonSpade:0,convertedNonSpadeNoQueue:0,rawRewrittenSpade:0,rawRewrittenFalseQueue:0,ordinaryEffectiveSpade:0,ordinarySpadeQueue:0,draftedGanning:0,draftedXiaoqiao:0,equipSpade:0,equipSpadeMiss:0};
const samples={},rows=[],unavailable=[];
function conversion(p,g,a){
 const raw=g.scenario.cards[a.card];
 if(a.as==="过河拆桥"&&raw.name!==a.as&&has(p,"奇袭"))return "奇袭";
 if(a.as==="杀"&&raw.name==="闪"&&has(p,"龙胆"))return "龙胆";
 if(a.as==="火杀"&&raw.name==="杀"&&p.equipment.weapon!==undefined&&g.scenario.cards[p.equipment.weapon].name==="朱雀羽扇")return "朱雀羽扇";
 return null;
}
function eligible(g,hero,a){
 return a.type==="play"&&a.target!=null&&!a.extra?.length&&hero?.life==="alive"&&g.turn.phase==="play"&&
  g.turn.seat===a.actor&&hero.seat!==a.actor&&g.players[a.target]?.life==="alive"&&
  (!(g.zhongHurt??[]).includes(hero.seat)||!(g.zhongHurt??[]).includes(a.target));
}
function classify(g,hero,a){
 if(!eligible(g,hero,a)||a.via||a.materials?.length)return null;
 const p=g.players[a.actor],raw=g.scenario.cards[a.card],eff=printed(g,p,a.card),skill=conversion(p,g,a);
 if(skill==="奇袭"&&eff.suit==="♠"&&!p.hand.includes(a.card)&&Object.values(p.equipment).includes(a.card))return {kind:"equipSpade",skill,raw:raw.suit,effective:eff.suit};
 if(skill)return {kind:eff.suit==="♠"?"convertedSpade":"convertedNonSpade",skill,raw:raw.suit,effective:eff.suit};
 if(!a.as&&raw.suit==="♠")return {kind:eff.suit==="♠"?"ordinaryEffectiveSpade":"rawRewrittenSpade",skill:eff.suit==="♠"?null:"effective-suit",raw:raw.suit,effective:eff.suit};
 return null;
}
for(let seed=1;seed<=48;seed++){
 let m=newMatch(mode,seed),steps=0,selected=false,observed=0;
 if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){unavailable.push(seed);continue;}
 while(m.state.prompt&&steps<5000){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver),p=g.players[q.actor];
  const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)};
  const idx=v.candidates.findIndex(h=>h.versionKey===ver);
  let a,classification;
  if(g.draft&&idx>=0){a=v.actions[idx];selected=true;assert.deepEqual(v.candidates[idx].skills,[huomoSkill.key,zuodingSkill.key]);}
  else if(g.draft){
   const already=g.players.map(p=>p.general?.name),priority=!counts.convertedSpade?["甘宁","小乔","赵云"]:["小乔","甘宁","赵云"];
   const preferred=priority.map(name=>v.candidates.findIndex(h=>h.name===name&&!already.includes(name))).find(i=>i>=0);
   if(preferred!==undefined){a=v.actions[preferred];if(v.candidates[preferred].name==="甘宁")counts.draftedGanning++;if(v.candidates[preferred].name==="小乔")counts.draftedXiaoqiao++;}
   else a=chooseBotAction(plain);
  }else if(q.kind==="play"&&hero?.life==="alive"&&hero.seat!==q.actor){
   const options=v.actions.map(a=>({a,c:classify(g,hero,a)})).filter(x=>x.c);
   const best=["equipSpade","convertedSpade","rawRewrittenSpade","convertedNonSpade","ordinaryEffectiveSpade"].filter(k=>!counts[k]).map(k=>options.find(x=>x.c.kind===k)).find(Boolean);
   const equip=!counts.equipSpade&&p.general?.name==="甘宁"?v.actions.find(a=>a.type==="play"&&!a.as&&!a.via&&g.scenario.cards[a.card].effect.kind==="equipment"&&printed(g,p,a.card).suit==="♠"):undefined;
   if(best?.c?.kind==="equipSpade"){a=best.a;classification=best.c;}else if(equip)a=equip;else if(best){a=best.a;classification=best.c;}else a=chooseBotAction(plain);
  }else a=chooseBotAction(plain);
  const before=project(g);
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("SUIT_GAME_ERROR "+JSON.stringify({seed,rev:g.revision,action:command(a),error:String(e)}));throw e;}
  steps++;
  if(classification){
   const z=project(m.state),source=z.pilot.zhongQueued.find(x=>x.token===a.at&&x.source===a.actor&&x.card===a.card);
   const check=z.pilot.zhongChecked.find(x=>x.token===a.at&&x.source===a.actor&&x.card===a.card),events=m.state.events.filter(e=>e.seq>g.sequence);
   const play=events.find(e=>e.type==="play"&&e.actor===a.actor&&e.card===a.card&&e.as===a.as);assert.ok(play);
   const payment=z.transfers.find(m=>m.id===a.card&&m.dst===2);assert.ok(payment);assert.deepEqual(restore(mode,encode(m)).state,m.state);
   const k=classification.kind;counts[k]++;observed++;
   const item={seed,revision:g.revision,actor:{seat:p.seat,general:p.general?.versionKey??p.general?.name},owner:hero.seat,target:a.target,skill:classification.skill,physical:a.card,physicalName:g.scenario.cards[a.card].name,raw:classification.raw,effective:classification.effective,declaredFace:a.as??g.scenario.cards[a.card].name,command:command(a),payment,publicPlay:play,priorHurt:before.pilot.zhongHurt,queued:!!source,checked:check??null,pending:z.pilot.zhongSources.some(x=>x.token===a.at)};
   samples[k]??=item;
   if(k==="equipSpade"&&!source)counts.equipSpadeMiss++;
   if(k==="convertedSpade"&&!source)counts.convertedSpadeMiss++;
   if(k==="convertedNonSpade"&&!source)counts.convertedNonSpadeNoQueue++;
   if(k==="rawRewrittenSpade"&&source)counts.rawRewrittenFalseQueue++;
   if(k==="ordinaryEffectiveSpade"&&source)counts.ordinarySpadeQueue++;
   console.log("ZUODING_EQUIPMENT_SUIT_ACTUAL "+JSON.stringify(item));
  }
 }
 assert.ok(selected&&m.state.result!==null);assert.deepEqual(restore(mode,encode(m)).state,m.state);
 counts.games++;counts.steps+=steps;rows.push({seed,steps,observed});
 if(counts.equipSpade)break;
}
console.log("ZUODING_EQUIPMENT_SUIT_SUMMARY "+JSON.stringify({counts,samples,rows,unavailable,missing:["equipSpade"].filter(k=>!counts[k]),scope:"actual legal actions and observed current runtime; expected trigger for effective suit inferred from frozen source plus official historical conversion mechanism; no new implementation or proof"}));
