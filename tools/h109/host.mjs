// Deterministic pilot decisions. Only an authenticated host runs these hooks,
// inside the action fork, prior to both identity ledger checks.
import * as a from "./abilities/h109a.ts";
import * as b from "./abilities/h109b.ts";
import * as c from "./abilities/h109c.ts";
import assert from "node:assert/strict";
const others=(g,i)=>g.players.filter(p=>p.life==="alive" && p.seat!==i);
const slash=(g,p)=>p.hand.find(id=>{
  const e=g.scenario.cards[id].effect;
  return e.kind==="attack" && e.aim==="other";
});
export function openHost(g){
  const p=g.players.find(p=>p.general?.versionKey);
  if(!p)return;
  const args=[g,p.seat,p.general.versionKey,g.scenario.id+"/"+g.seed];
  assert.ok(a.bindA(...args)||b.bindB(...args)||c.bindC(...args));
  if(g.h109b)b.openingB(g,g.h109b.binding,g.sequence);
}
export function onPhase(g){
  if(g.h109a && g.turn.phase==="prepare" && a.laishouDeath(g,g.sequence))
    throw Error("Direct death requires a supported kernel transition");
  if(g.h109a && g.turn.phase==="end")a.jieyu(g,g.h109a.owner,g.sequence,false);
  const r=b.bindingB(g);
  if(r && g.turn.phase==="end"){
    const id=slash(g,g.players[r.owner]);
    if(id!==undefined)b.punishB(g,r,r.owner,g.sequence,id);
  }
}
function thirteen(g,hand){
  const sums=new Map([[0,[]]]);
  for(const id of hand)for(const [n,cards] of [...sums]){
    const total=n+g.scenario.cards[id].rank;
    if(total===13)return [...cards,id];
    if(total<13 && !sums.has(total))sums.set(total,[...cards,id]);
  }
}
export function onPlay(g){
  if(g.prompt?.kind!=="play")return;
  const i=g.prompt.actor,p=g.players[i],targets=others(g,i),t=targets[0]?.seat;
  if(!p.general?.versionKey || t===undefined)return;
  const r=b.bindingB(g);
  switch(p.general.name){
    case "关银屏":{
      const target=targets.find(q=>q.hp>=p.hp)?.seat;
      b.roarB(g,r,i,g.sequence,target==null?{kind:"range"}:{kind:"fire",target});
      break;
    }
    case "SP徐庶":
      if(b.recommendB(g,r,i,g.sequence,"red") && b.choicesB(g,r,i)?.includes(i))
        assert.ok(b.chooseB(g,r,i,g.sequence,i));
      break;
    case "糜竺":{
      const cards=thirteen(g,p.hand);
      if(cards)b.aidB(g,r,i,g.sequence,{cards,target:targets.find(q=>q.hp<q.maxHp)?.seat??t});
      break;
    }
    case "张星彩":if(c.qiangwu(g,i,true))offerDance(g,i);break;
    case "马忠":{
      const id=slash(g,p);
      if(id!==undefined)c.fuman(g,i,t,id);
      break;
    }
    case "孙乾":offerPact(g,i);break;
    case "霍峻":offerSidai(g,i);break;
    case "来敏":revealGroup(g,i);break;
  }
}
export function beforeEffect(g){
  const e=g.stack.at(-1),r=b.bindingB(g);
  // Growth is an unsupported ledger operation. Stop this fork, never let
  // lethal damage through by silently skipping a compulsory prevention.
  if(g.h109a && e?.kind==="applyDamage" && e.hit.target===g.h109a.owner){
    const seat=e.hit.target,p=g.players[seat],ledger=g.changes[seat];
    const hp=p.hp,cap=p.maxHp,start=ledger.length,depth=g.stack.length;
    if(a.laishou(g)){
      const event=g.events.at(-1);
      assert.equal(g.stack.length,depth-1);
      assert.equal(event.type,"skill");
      assert.equal(event.actor,seat);
      // Only public vitals and provenance, never the action, cards or fork.
      throw Error("来寿 requires an audited maximum-HP increase",{cause:{
        seat,hp,cap,incoming:e.hit.damage,afterHp:p.hp,afterCap:p.maxHp,life:p.life,
        changes:ledger.slice(start),origin:event.origin
      }});
    }
  }
  if(g.h109a && e?.kind==="attack")a.sidaiCost(g,e.target,null);
  if(g.h109a && e?.kind==="afterDamage")a.sidaiAfter(g);
  if(r && e?.kind==="afterDamage"){
    b.finishB(g,r,g.sequence);
    b.awakenB(g,r,g.sequence);
    if(g.turn.seat===r.owner && g.turn.phase==="play" && g.h109b.roar===g.turn.number){
      const card=g.players[r.owner].hand[0];
      if(card!==undefined)b.snowB(g,r,r.owner,g.sequence,[card]);
    }
  }
  if(r && e?.kind==="time")b.finishB(g,r,g.sequence);
  if(g.h109c && e?.kind==="next")c.fumanEnd(g,g.turn.seat);
  if(g.h109a && e?.kind==="next")a.endA(g,g.turn.seat);
}
export function onStep(g,e){
  const r=b.bindingB(g);
  if(r && e.kind==="resume" && g.prompt?.kind==="play" && g.prompt.actor===r.owner &&
      g.h109b.roar===g.turn.number && g.h109b.marked.some(id=>b.markedB(g,r,id)) && g.h109b.offered!==g.turn.number){
    if(!b.inheritB(g,r,r.owner,g.sequence,true)){g.h109b.offered=g.turn.number;offerSnow(g,r)}
  }
  if(g.h109c){
    const i=g.h109c.owner;
    c.fumanUse(g);
    if(e.type==="discard")c.shenxian(g,i,true);
    if(e.kind==="time" && e.point==="成为目标后" && e.use.target===i && g.players[i].hand.length)
      c.qianya(g,i,others(g,i)[0]?.seat,[g.players[i].hand[0]]);
  }
}

function revealGroup(g,i){
  if(!a.luanqun(g,i,g.sequence))return;
  const seats=g.h109a.group.seats;
  for(const n of seats)assert.ok(a.showA(g,n,g.players[n].hand[0]));
  const shown=g.h109a.group.shown;
  for(const n of seats)if(n!==i && a.gainA(g,i,[shown[n]]))return;
  assert.ok(a.gainA(g,i,[]));
}

// Use the native follow-up selector to declare the uncounted attack.
// The launch is revalidated against the fork before committing all basics.
const title="伺怠 · 选择目标";
function offerSidai(g,i){
  const targets=a.sidaiTargets(g,i);
  if(!targets.length)return;
  const materials=g.players[i].hand.filter(id=>g.scenario.cards[id].family==="基本");
  const options=targets.map(target=>({label:String(target),steps:[{kind:"launch",
    use:{actor:i,target,as:"杀",card:materials[0],materials}}]}));
  options.push({label:"放弃",steps:[{kind:"resume"}]});
  g.prompt={kind:"pick",title,actor:i,options};
}
export function pickHost(g,q,index){
  if(q.title===pactTitle){
    const t=q.options[index].target;
    if(t===undefined)return false;
    g.prompt={kind:"play",actor:q.actor};
    assert.ok(c.shuomeng(g,q.actor,t,g.players[q.actor].hand[0],g.players[t].hand[0]));
    return true;
  }
  if(q.title!==title && q.title!==snowTitle && q.title!==danceTitle)return false;
  const step=q.options[index].steps[0];
  if(step.kind!=="launch")return false;
  g.prompt={kind:"play",actor:q.actor};
  if(q.title===danceTitle){
    assert.ok(c.danceSlash(g,q.actor,step.use.card,step.use.target,c.saveC(g)));
    return true;
  }
  if(q.title===snowTitle){
    assert.ok(b.useSnowB(g,b.bindingB(g),q.actor,g.sequence,step.use.card,step.use.target));
    return true;
  }
  assert.ok(a.sidai(g,q.actor,g.sequence,step.use.target));
  return true;
}

// Both players commit their first private card independently in this fixture.
// The menu contains seats only. The resulting comparison is public.
const pactTitle="说盟 · 拼点并结束出牌";
function offerPact(g,i){
  if(!g.players[i].hand.length)return;
  const options=others(g,i).filter(p=>p.hand.length).map(p=>({target:p.seat,label:String(p.seat),steps:[]}));
  if(!options.length)return;
  options.push({label:"继续出牌",steps:[{kind:"resume"}]});
  g.prompt={kind:"pick",actor:i,title:pactTitle,options};
}
const snowTitle="雪恨 · 转化杀";
function offerSnow(g,r){
  const i=r.owner;
  if(g.prompt?.kind!=="play" || g.prompt.actor!==i)return;
  const options=b.actionsB(g,r).filter(x=>x.type==="play" && x.as==="杀" && b.markedB(g,r,x.card))
    .map(x=>({label:String(x.target),steps:[{kind:"launch",use:{actor:i,card:x.card,as:x.as,target:x.target}}]}));
  if(!options.length)return;
  options.push({label:"放弃",steps:[{kind:"resume"}]});
  g.prompt={kind:"pick",actor:i,title:snowTitle,options};
}

const danceTitle="枪舞 · 不计次的杀";
function offerDance(g,i){
  const rank=g.h109c.dance.rank;
  const options=g.players[i].hand.flatMap(id=>g.scenario.cards[id].rank>rank?
    c.danceChoices(g,i,id).filter(x=>x.type==="play" && !x.extra).map(x=>({
      label:g.scenario.cards[id].name+"→"+x.target,steps:[{kind:"launch",use:{actor:i,card:id,target:x.target}}]})):[]);
  if(!options.length)return;
  options.push({label:"放弃",steps:[{kind:"resume"}]});
  g.prompt={kind:"pick",actor:i,title:danceTitle,options};
}
