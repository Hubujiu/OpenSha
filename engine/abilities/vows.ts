import { enqueueEffects } from "../atomic/stack.ts";
import {applyFlag} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Seat } from "../cards.ts";
import type { Game,Player,Use } from "../model.ts";
import { has } from "./loadout.ts";
import { def,pick } from "../zones.ts";
import { zoneOptions } from "../use.ts";
import { announce,drawN,omit,show } from "./jobs.ts";

export type Vow=
  {kind:"insist";use:Use;active:boolean;payer:Seat;counted:boolean} |
  {kind:"stance";actor:Seat;target:Seat;defensive:boolean};

export function barred(g:Game,actor:Seat,target:Seat){
  if(actor===target)return false;
  return !!g.turn.bans?.some(b=>b.actor===actor && b.target===target) ||
    (g.turn.phase==="play" && actor===g.turn.seat && g.turn.flags.includes("往烈"));
}

/** Before payment. This decision belongs to the user of a card, even
 * when someone else supplied the materials. */
export function insist(g:Game,use:Use,active:boolean,payer:Seat,counted:boolean) {
  const actor=use.actor;
  if(actor!==g.turn.seat || g.turn.phase!=="play" || use.insist!=null ||
    !has(g.players[actor],"往烈"))return false;
  const apply=(value:boolean):Vow=>({kind:"insist",use:{...use,insist:value},active,payer,counted});
  const effect=def(g,use).effect;
  const aggressive=effect.kind==="attack" || effect.kind==="challenge" || effect.kind==="invasion";
  const shield=use.target!=null && !!g.players[use.target].oranges;
  pick(g,actor,"往烈",[
    {label:"不可响应 · 本阶段只可对自己用牌",priority:aggressive && !shield?1:-1,steps:[apply(true)]},
    {label:"正常使用",steps:[apply(false)]},
  ]);
  return true;
}

/** Capture the targets of the current use before applying its restriction.
 * A use with several recipients counts once. */
export function rememberUse(g:Game,u:Use,list:readonly Seat[]) {
  if(g.turn.seat!==u.actor || g.turn.phase!=="play")return;
  g.turn.played=(g.turn.played??0)+1;
  if(list.some(t=>t!==u.actor))g.turn.directed=(g.turn.directed??0)+1;
  if(u.insist){
    announce(g,u.actor,"往烈");
    if(!g.turn.flags.includes("往烈"))applyFlag(g,atom.flag("往烈"));
  }
}

export function offerStance(g:Game,p:Player,t:Player,u:Use) {
  if(u.stance || p.life!=="alive" || p===t)return false;
  const defensive=has(t,"拒战") && !t.yin;
  if(!defensive && !(p.yin && has(p,"拒战")))return false;
  const actor=defensive?t.seat:p.seat,target=defensive?p.seat:t.seat;
  const flip:Vow={kind:"stance",actor,target,defensive};
  const opts=defensive?[{label:"各摸一张",priority:1,steps:[show(actor,"拒战"),drawN(actor,1),drawN(target,1),flip]}]:
    zoneOptions(g,actor,target,true,false).map(o=>({...o,steps:[show(actor,"拒战"),...o.steps,flip]}));
  if(!opts.length)return false;
  enqueueEffects(g,{kind:"target",use:{...u,stance:true}});
  pick(g,actor,defensive?"拒战 · 阳":"拒战 · 阴",[...opts,omit]);
  return true;
}
export function changeStance(g:Game,e:Extract<Vow,{kind:"stance"}>){
  const {actor,target,defensive}=e;
  g.players[actor].yin=defensive;
  const ban=defensive?{actor:target,target:actor}:{actor,target};
  g.turn.bans=[...g.turn.bans??[],ban];
}
