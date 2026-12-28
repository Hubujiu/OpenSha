import type {Command,Frame} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {Applied} from "../impact.ts";
import type {PhaseReceipt} from "./phase-costs.ts";
import type {PhaseExchange} from "../skill-dsl/phase-costs.ts";
import {phases} from "../generated.ts";
import {visible} from "../intent.ts";
import {prohibits} from "./queries.ts";
import {exchangeFor,settlementFor,phaseById,phaseSubset,costs,nextOpponent,
  attackMenu,healthThreshold,turnDamage} from "../skill-dsl/phase-book.ts";

type Account={mask:number;cursor:number;prior:number|null;skipped:number[];harm:number;
  hits:Applied[];program:number;menu:number[];note:PhaseReceipt|null};
const empty:Account={mask:0,cursor:0,prior:null,skipped:[],harm:0,hits:[],program:0,menu:[],note:null};
const current=(s:Frame):Account=>s.pilot.phaseAccount??empty;
const isPlan=(s:Frame)=>s.pilot.tag==="phasePlan";
const isUse=(s:Frame)=>s.pilot.tag==="phaseAttack";
const isEnd=(s:Frame)=>s.pilot.tag==="phaseSettle";
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const same=(a:number[],b:number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);

function receipt(g:Game):PhaseReceipt|null{
  if(!g.phaseReceipt)return null;
  const {seq,...r}=g.phaseReceipt,a=phaseById(r.id),event=g.events.findLast(e=>e.seq===seq);
  if(!a||g.players[r.actor]?.general?.versionKey!==a.versionKey||event?.type!=="skill"||
    event.actor!==r.actor||event.origin?.versionKey!==a.versionKey||event.origin.sourceId!=="printed"||
    a.key!==a.versionKey+"/"+event.origin.skillId||event.origin.branchId!==r.branch)
    throw Error("Detached phase announcement");
  if(r.stage==="attack"){
    const use=g.events.find(e=>e.seq>seq&&e.type==="play"&&e.actor===r.actor);
    if(use?.type!=="play"||use.target!==r.target||use.as!==r.face||use.extra?.length)
      throw Error("Detached phase attack");
  }
  return r;
}
export function phaseView(g:Game,first?:Effect):{phaseAccount?:Account}{
  const plan=g.phasePlan,version=g.players[g.turn.seat]?.general?.versionKey;
  const watch=g.players.some(p=>settlementFor(p.general?.versionKey));
  if(plan&&exchangeFor(version)?.id!==plan.id)throw Error("Foreign phase plan");
  if(!watch&&!plan&&!g.phaseReceipt&&first?.kind!=="phaseCost"&&!g.turn.dealt)return {};
  const x:Account={mask:plan?.mask??0,cursor:plan?.cursor??0,prior:plan?.prior??null,
    skipped:plan?g.turn.skipped.map(p=>phases.indexOf(p)):[],harm:g.turn.dealt??0,
    hits:watch?g.applied??[]:[],program:0,menu:[],note:receipt(g)};
  if(first?.kind==="phaseCost"){
    const q=g.prompt,a=phaseById(first.id);
    if(!a||q?.kind!=="pick"||q.actor!==g.turn.seat||a.versionKey!==version)throw Error("Invalid phase window");
    x.program=a.id;
    for(const [i,o] of q.options.entries()){
      if(first.stage!=="attack"&&i+1===q.options.length&&!o.steps.length)continue;
      const e=o.steps[0];
      if(o.steps.length!==1||e.kind!=="phaseCost"||e.id!==a.id||e.actor!==q.actor||e.stage!==first.stage)
        throw Error("Mixed phase menu");
      if(e.stage==="plan")x.menu.push(e.mask);
      else if(e.stage==="attack"&&a.phaseCost==="exchange"&&natural(e.face)&&e.face<a.use[1].length)
        x.menu.push(e.target*a.use[1].length+e.face);
      else if(e.stage!=="settle"||i!==0)throw Error("Unknown phase choice");
    }
  }
  return {phaseAccount:x};
}
function eligible(s:Frame,a:PhaseExchange,prior:number|null){
  return nextOpponent(a,s.owner,prior,s.people.flatMap((p,i)=>p.life===0&&
    !prohibits(visible(s,p,i),"杀","attack",p.hand.length)?[i]:[]));
}
function valid(s:Frame){
  const x=current(s),p=s.people[s.owner],a=exchangeFor(p?.general),b=settlementFor(p?.general);
  if(![x.mask,x.cursor,x.harm,x.program].every(natural)||x.harm&&!b||
    x.prior!==null&&(!natural(x.prior)||x.prior>=s.people.length||x.prior===s.owner||!x.cursor))return false;
  if(x.mask){
    if(!a||x.mask>=2**a.prices.length||x.skipped.some(n=>!natural(n)||n>=phases.length))return false;
    const r=costs(a,x.mask);
    if(r.overlap&&!r.flip||x.cursor>r.prices.length||s.phase>0&&x.cursor!==r.prices.length||
      r.skipped.some(k=>!x.skipped.includes(phases.indexOf(k)))||
      s.prompt===3&&x.skipped.includes(3)||s.prompt===4&&x.skipped.includes(4))return false;
  }else if(x.cursor||x.prior!==null||x.skipped.length)return false;
  if(!isPlan(s)&&!isUse(s)&&!isEnd(s))return !x.program&&!x.menu.length;
  if(s.owner!==s.actor||s.prompt!==2||p?.life!==0)return false;
  const keys=visible(s,p,s.owner);
  if(isEnd(s))return !!b&&keys.includes(b.key)&&x.program===b.id&&s.phase===5&&s.count===2&&
    healthThreshold(b,x.harm,p.hp)&&!x.menu.length;
  if(!a||!keys.includes(a.key)||x.program!==a.id||s.phase||!x.menu.length)return false;
  if(isPlan(s))return !p.status.faceDown&&!x.mask&&same(x.menu,phaseSubset(a,eligible(s,a,null).length))&&
    s.count===x.menu.length+1;
  return x.mask>0&&x.cursor<costs(a,x.mask).prices.length&&s.count===x.menu.length&&
    same(x.menu,attackMenu(a,eligible(s,a,x.prior)))&&same(s.followUps,x.menu.map((_,i)=>i));
}
function counted(s:Frame,t:Frame){
  const {hits,harm}=current(t),indices=new Set<string>();
  const watch=t.people.some(p=>settlementFor(p.general));
  if(!watch)return !hits.length&&!harm;
  if(!t.pilot.phaseAccount)return false;
  let earned=0;
  for(const r of hits){
    const k=r.target+"/"+r.index,d=t.people[r.target]?.changes[r.index];
    if(indices.has(k)||r.source!==null&&(!natural(r.source)||r.source>=t.people.length)||
      ![r.turn,r.index,r.target].every(natural)||r.turn<s.turn||r.turn>t.turn||
      d?.kind!==0||d.amount!==r.amount||r.amount<=0)return false;
    indices.add(k);
    if(r.turn===t.turn&&r.source===t.owner)earned+=r.amount;
  }
  const total=turnDamage(s.turn,t.turn,current(s).harm,earned);
  return harm===(settlementFor(t.people[t.owner]?.general)?total:0)&&
    t.people.every((p,i)=>p.changes.every((d,j)=>d.kind!==0||indices.has(i+"/"+j)));
}
export function phaseMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t)||!counted(s,t))return false;
  const x=current(s),y=current(t),p=s.people[s.owner],a=exchangeFor(p?.general),b=settlementFor(p?.general);
  if(x.program&&(c.actor!==s.actor||c.kind!==0||!natural(c.choice)||c.choice>=s.count))return false;
  const mask=isPlan(s)?x.menu[c.choice]??0:0,restore=isEnd(s)&&c.choice===0;
  const flip=!!(mask&&a&&costs(a,mask).flip);
  let note:PhaseReceipt|null=null;
  if(mask&&a)note={id:a.id,actor:s.owner,stage:"plan",choice:mask,branch:a.cue,target:null,face:null,blocked:false};
  if(restore&&b){
    const amount=Math.min(p.cap-p.hp,b.then[1]);
    if(t.people[s.owner].changes.filter(d=>d.kind===2&&d.amount===amount).length!==Number(amount>0))return false;
    note={id:b.id,actor:s.owner,stage:"settle",choice:0,branch:b.cue,target:null,face:null,blocked:false};
  }
  if(isUse(s)&&a){
    const code=x.menu[c.choice],target=Math.floor(code/a.use[1].length),face=a.use[1][code%a.use[1].length];
    const price=costs(a,x.mask).prices[x.cursor],blocked=price.reply==="block";
    if(!face||!t.modes.includes(3)||blocked&&t.prompt===5&&t.demand===1&&t.actor===target)return false;
    note={id:a.id,actor:s.owner,stage:"attack",choice:code,branch:price.cue,target,face,blocked};
  }
  if(note?(!y.note||Object.entries(note).some(([k,v])=>y.note![k as keyof PhaseReceipt]!==v)):y.note!==null)return false;
  for(const [i,q] of t.people.entries()){
    const flips=q.edits.filter(e=>e.kind===5),clears=q.edits.filter(e=>e.kind===6);
    if(flips.length!==Number(i===s.owner&&flip)||clears.length!==Number(i===s.owner&&restore)||
      [...flips,...clears].some(e=>e.value!==0))return false;
  }
  if(s.turn!==t.turn)return !mask&&!y.mask;
  if(y.mask!==(mask||x.mask)||isPlan(s)&&isPlan(t)||isEnd(s)&&isEnd(t))return false;
  if(mask)return !!a&&y.cursor===0&&y.prior===null&&isUse(t)&&
    same(y.skipped,costs(a,mask).skipped.map(p=>phases.indexOf(p)));
  if(!x.mask||!a)return true;
  const prior=note?.target??x.prior,n=x.cursor+Number(isUse(s)),limit=costs(a,x.mask).prices.length;
  return y.prior===prior&&(y.cursor===n||y.cursor===limit&&
    (t.people[s.owner].life!==0||!eligible(t,a,prior).length));
}
