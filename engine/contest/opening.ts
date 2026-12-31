import { offerSize } from "../draft.ts";
import { roleCode } from "../codes.ts";
import { enqueueEffects } from "../atomic/stack.ts";
import {hostStatus} from "../atomic/status-boundaries.ts";
import {applyDraw} from "../atomic/apply.ts";
import {hostCards,redrawEligible} from "../atomic/card-boundaries.ts";
import {atom} from "../atomic/commands.ts";
import {openingVoices} from "../voice-origin.ts";
import type { General,Seat } from "../cards.ts";
import type { Game,Player } from "../model.ts";
import {partners as roster,fromDraft} from "../abilities/acquisition.ts";
import {emit,randomIndex,shuffle} from "../zones.ts";
import { planFor } from "./types.ts";
import type { Contest } from "./types.ts";
import { formation } from "./grid.ts";
import { auction,settleBids } from "./auction.ts";

const kingdoms=["魏","蜀","吴","群"] as const;
const ring=(n:number,first:number)=>Array.from({length:n},(_,i)=>(i+first)%n);

export function openContest(g:Game) {
  const key=g.scenario.contest!, plan=planFor(key);
  const bid=key==="auction" ? settleBids(g.scenario.opener??0,n=>randomIndex(g,n)) : null;
  const n=g.players.length, map=ring(n,bid?.host??randomIndex(g,n));
  // Hidden factions must not be reconstructible from the public first seat.
  const privateDraw=plan.goal==="court" || plan.hidden || key==="triad";
  if(privateDraw) shuffle(g,map);
  const home=g.players.map(()=>0);
  map.forEach((s,i)=>{
    const p=g.players[s];
    p.team=plan.teams[i];
    home[s]=key==="triad" ? Math.floor(i/4) : p.team;
    if(plan.goal==="court") p.role=!i ? "主公" : p.team===0 ? "忠臣" : p.team===1 ? "反贼" : "内奸";
  });
  const leaders=plan.leaders.map(i=>map[i]);
  const lord=map[0];
  if(key==="stratagem") leaders.push(lord);
  g.first=key==="court" ? map[1] : key==="stratagem" || plan.hidden ? randomIndex(g,n) : map[0];
  const order=plan.rotation.length ? plan.rotation.map(i=>map[i]) : ring(n,g.first);
  const visible=g.players.map(p=>key==="court" ? p.seat===g.first : key==="triad" ?
    leaders.includes(p.seat) : !privateDraw);
  const zeros=()=>g.players.map(()=>0);
  const c=g.contest={
    order,cursor:0,leaders,visible,home,benches:g.players.map(():General[]=>[]),
    entering:g.players.map(()=>null),tokens:zeros(),rage:zeros(),intel:g.players.map(()=>g.players.map(()=>"")),
    cells:zeros(),damage:0,stage:0,disguise:-1,spared:false,bonus:key==="surge"?1+randomIndex(g,4):0,
    exchanges:[],bonds:key==="siege"?3:key==="pact"?1:0,betrayal:null,offers:bid?.offers??[],lastDeployment:0,
  };
  if(plan.grid) {
    // 5 by 5, two formations face each other with a free middle file.
    map.forEach((s,i)=>c.cells[s]=formation[i]);
  }
  if(key==="race") {
    for(let t=0;t<4;t++) c.tokens[map[t+4*randomIndex(g,2)]]++;
    c.tokens[g.first]++;
  }
  if(key==="stratagem") {
    c.disguise=map[2+randomIndex(g,3)];
    c.intel[map[5]][c.disguise]="反贼";
  }
  const all:General[]=[...roster];
  shuffle(g,all);
  const pool=g.players.map(():General[]=>[]);
  if(plan.kingdoms) {
    // Two distinct in-faction picks per seat before distributing spare options.
    for(const [team,faction] of kingdoms.entries()) {
      const group=all.filter(h=>h.faction===faction);
      const seats=map.filter(s=>g.players[s].team===team);
      for(let i=0;i<Math.min(seats.length*3,group.length);i++) pool[seats[i%seats.length]].push(group[i]);
    }
  } else if(key==="court") {
    // The open loyalist picks first. Their five unused offers rejoin
    // the pool before the remaining seven private hands are dealt.
    pool[g.first]=all.splice(0,6);
    g.draft={pool,order:ring(n,g.first),shared:all};
    g.prompt={kind:"draft",actor:g.first};
    return;
  } else {
    for(const s of map) pool[s]=all.splice(0,key==="surge"?6:3);
    if(key==="streak") for(const s of map) c.benches[s]=all.splice(0,plan.bench);
  }
  const picks=ring(n,g.first);
  if(key==="tandem" || key==="relay"){
    const [first,second]=picks;
    const auction=[second,first,first,second,second,first];
    const deploy=[second,first,first,second];
    g.draft={pool,shared:all.splice(0,6),order:[...auction,...deploy,...(key==="relay"?picks:[])]};
    g.prompt={kind:"draft",actor:second};
    return;
  }
  const repeat=plan.partner || (plan.bench && key!=="streak");
  g.draft={pool,order:repeat ? [...picks,...picks.slice().reverse()] : picks};
  g.prompt={kind:"draft",actor:picks[0]};
}

export function draftOptions(g:Game,s:Seat) {
  const d=g.draft!;
  if (g.scenario.identity?.reviewed) {
    if (s !== d.order[0]) return [];
    const row = d.pool[s];
    return row.slice(0,offerSize(roleCode[g.players[s].role!],row.length));
  }
  return d.shared?.length && g.scenario.contest!=="court" ? d.shared : d.pool[s];
}

export function contestHp(key:Contest,base:number,leader:boolean,first:boolean) {
  if(key==="surge") return 10;
  if(key==="stratagem") return base;
  if(key==="court") return base+Number(first);
  return base+(leader ? Math.max(1,planFor(key).hostBonus) : 0);
}

export function startingHp(g:Game,p:Player) {
  const base=p.partner ? Math.floor((p.general!.hp+p.partner.hp)/2) : p.general!.hp;
  return contestHp(g.scenario.contest!,base,g.contest!.leaders.includes(p.seat),g.first===p.seat);
}

export function chooseContest(g:Game,actor:Seat,index:number) {
  const draft=g.draft!, c=g.contest!, key=g.scenario.contest!, plan=planFor(key);
  const p=g.players[actor], pool=draft.pool[actor];
  const offers=draftOptions(g,actor);
  if(!fromDraft(offers[index]))throw Error("Unbound contest choice");
  const [h]=offers.splice(index,1);
  if(offers!==pool) pool.push(h);
  else if(key==="court" && draft.shared) {
    p.general=h;
    const rest=[...draft.shared,...pool];
    delete draft.shared;
    pool.length=0;
    shuffle(g,rest);
    for(const s of draft.order.slice(1)) draft.pool[s]=rest.splice(0,3);
  } else if(!p.general) p.general=h;
  else if(plan.partner) {
    p.partner=h;
    p.general={...p.general,skills:[...new Set([...p.general.skills,...h.skills])]};
  } else {
    c.benches[actor].push(h);
  }
  const voiceOrigins=plan.hidden?[]:openingVoices(g);
  emit(g,{type:"selected",actor,...(voiceOrigins.length?{voiceOrigins}:{})});
  draft.order.shift();
  if(key==="mixedFactions" && draft.order.length===g.players.length) {
    const chosen=new Set(g.players.map(q=>q.general!.name));
    const rest:General[]=roster.filter(h=>!chosen.has(h.name));
    shuffle(g,rest);
    for(const s of draft.order)draft.pool[s]=rest.splice(0,2);
  }
  if(draft.order.length) {
    g.prompt={kind:"draft",actor:draft.order[0]};
    return;
  }
  g.draft=null;
  hostCards(g,"deal");
  const seats=ring(g.players.length,g.first);
  for(const [i,s] of seats.entries()) {
    const q=g.players[s];
    q.maxHp=q.hp=startingHp(g,q);
    if(plan.hidden) q.concealed=true;
    hostStatus(g,s,"contestOpen");
    const first=key==="pact"?4+Number(q.general!.hp>=4)+Number(q.partner!.hp>=4):
      key==="auction"?auction(c.offers).firstCards:plan.firstCards;
    applyDraw(g,atom.draw(q.seat,i===0 ? first : i===seats.length-1 ? plan.lastCards : g.scenario.initialHand));
  }
  enqueueEffects(g,{kind:"start",seat:g.first});
  for(let i=seats.length-1;i>=0;i--) {
    const s=seats[i];
    if(redrawEligible(g,s))
      enqueueEffects(g,{kind:"redraw",actor:s});
  }
}
