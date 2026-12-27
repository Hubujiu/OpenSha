import type { Action, Game, Use } from "../model.ts";
import { canDuel, declarations, sameAction } from "../rules.ts";
import { isLord } from "../contest/events.ts";
import { permissions } from "../ruleset/permissions.ts";
import { def } from "../zones.ts";
import { drawN } from "./jobs.ts";
import { forbidden, forcedStrike } from "./filters.ts";
import { muted } from "./loadout.ts";

// Identity (red text), 13510@37709 / 13564@43141 / 13563@29277.
export const versionKey="msgs-13510-classic";
export const guan={wusheng:versionKey+"/sk-13564",yijue:versionKey+"/sk-13563"};
const printed={kind:"skill",versionKey,sourceId:"printed"} as const;
export const cues={
  focus:{...printed,skillId:"sk-13564",branchId:"focus"},
  convert:{...printed,skillId:"sk-13564",branchId:"convert"},
  spare:{...printed,skillId:"sk-13563",branchId:"spare"},
} as const;
type Hook={key:string;owner:number;seq:number};
type State={owner:number;last:number;spentAt?:number;phase?:number;turn?:number;target?:number;
  count:number;spared:number[];bans:{seat:number;turn:number}[]};
export function startGuan(owner:number):State{
  return {owner,last:-1,count:0,spared:[],bans:[]};
}
// E1 authenticates the seat. The host serializes this state and supplies
// monotone event serials and a phase instance, including extra play phases.
function enabled(g:Game,s:State,key:string){
  const p=g.players[s.owner],locked=key===guan.yijue;
  return g.result===null && p && p.life!=="dead" && !p.concealed && !muted(p) &&
    (locked || !p.pressure) && p.withheld!==(locked?"义绝":"武圣");
}
function fresh(s:State,h:Hook,key:string){
  return s.owner===h.owner && h.key===key && Number.isSafeInteger(h.seq) && h.seq>s.last;
}
export function openFocus(g:Game,s:State,h:Hook,phase:number,target:number|null){
  if(!fresh(s,h,guan.wusheng) || !enabled(g,s,h.key) || g.turn.seat!==s.owner ||
    g.turn.phase!=="play" || g.turn.skipped.includes("play") ||
    s.phase===phase && s.turn===g.turn.number)return;
  if(target!==null && (target===s.owner || g.players[target]?.life!=="alive" || isLord(g,g.players[target])))return;
  s.last=h.seq;
  s.turn=g.turn.number;
  s.phase=phase;
  s.count=0;
  if(target===null){delete s.target;return {}}
  s.target=target;
  return {address:cues.focus};
}

// Replace just the range/quota checks on each slash target. 义绝 cancels
// the target on designation for every card without refunding its cost.
export function slashGate(g:Game,s:State,phase:number,target:number){
  const selected=g.turn.seat===s.owner && g.turn.phase==="play" && s.turn===g.turn.number &&
    s.phase===phase && s.target===target;
  return {waive:selected && s.count<3,exclude:selected && s.count>=3};
}
export function cancelled(g:Game,s:State,actor:number,target:number){
  return actor===s.owner && s.bans.some(b=>b.turn===g.turn.number && b.seat===target);
}

export function wushengOptions(g:Game,s:State,phase:number,viewer:number,key:string):Action[]{
  const q=g.prompt,p=g.players[s.owner],out:Action[]=[];
  if(key!==guan.wusheng || viewer!==s.owner || !enabled(g,s,key) || !q || q.actor!==viewer ||
    q.kind==="draft" || q.kind==="pick" || q.kind==="discard" || s.spentAt===g.revision ||
    g.turn.lockedHand===viewer || q.kind==="play" && (g.turn.seat!==viewer || g.turn.phase!=="play"))return [];
  const permit=permissions(g,viewer);
  for(const card of p.hand){
    if(g.scenario.training && forcedStrike(g,p,card))continue;
    for(const a of declarations(g,q,card)){
      if((a.type!=="play" && a.type!=="respond") || !a.as)continue;
      const e=def(g,a).effect;
      if(e.kind!=="attack" || e.aim!=="other")continue;
      if(a.type==="play" && a.target!==null &&
        [a.target,...a.extra??[]].some(t=>slashGate(g,s,phase,t).exclude))continue;
      out.push(a);
    }
    // Declarations above enforce ordinary targeting. Add the single
    // designated opponent when range or the general slash limit hid it.
    const target=s.target;
    if(q.kind!=="play" || target==null || !slashGate(g,s,phase,target).waive ||
      !canDuel(g.players[target]) || g.turn.flags.includes("天义败"))continue;
    for(const as of ["杀","火杀","雷杀"]){
      const face=def(g,{card,as});
      if(forbidden(g,p,g.players[target],face,[card]) || permit && !permit("use",face,{card}))continue;
      const action:Action={actor:viewer,at:g.revision,type:"play",card,as,target};
      if(!out.some(a=>sameAction(a,action)))out.push(action);
    }
  }
  return out;
}

// Transactionally commit this action with the native one-card debit.
export function convert(g:Game,s:State,h:Hook,phase:number,choice:Action|null){
  if(!choice || !fresh(s,h,guan.wusheng))return;
  const action=wushengOptions(g,s,phase,h.owner,h.key).find(a=>sameAction(a,choice));
  if(!action)return;
  s.last=h.seq;
  s.spentAt=g.revision;
  return {action,address:cues.convert};
}

// Once per committed slash, including printed and externally supplied ones.
export function designated(g:Game,s:State,h:Hook,phase:number,u:Use){
  if(!fresh(s,h,guan.wusheng) || u.actor!==s.owner || s.target==null ||
    ![u.target,...u.extra??[]].includes(s.target) || !slashGate(g,s,phase,s.target).waive)return;
  const e=def(g,u).effect;
  if(e.kind!=="attack" || e.aim!=="other")return;
  s.last=h.seq;
  s.count++;
  return drawN(s.owner,2);
}

// After damage adjustments, before shield and health are debited. Excludes
// direct HP loss. The permanent once set and turn-only cancellation differ.
export function yijue(g:Game,s:State,h:Hook,source:number|null,target:number,amount:number){
  const p=g.players[target];
  if(!fresh(s,h,guan.yijue) || !enabled(g,s,h.key) || source!==s.owner || g.turn.seat!==s.owner ||
    target===source || p?.life!=="alive" || !Number.isSafeInteger(amount) ||
    amount<p.hp+p.shield || s.spared.includes(target))return;
  s.last=h.seq;
  s.spared.push(target);
  s.bans.push({seat:target,turn:g.turn.number});
  return {prevent:true,address:cues.spare};
}
