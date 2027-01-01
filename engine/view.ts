import {reserveFor} from "./skill-dsl/reserve-book.ts";
import { privateFields } from "./abilities/deposits.ts";
import { privateMasks } from "./abilities/masks.ts";
import { cardAdvice } from "./ruleset/advice.ts";
import {choiceAdvice} from "./ruleset/choice-advice.ts";
import { activeName } from "./ruleset/core.ts";
import type { CardId, General, Seat } from "./cards.ts";
import type { Action, Game, GameEvent, Option, Player, Prompt, SkillPicks, Use, Attack, Request } from "./model.ts";
import { attackRange, distances, legalMenu, turnLimit } from "./rules.ts";
import type {Conversion} from "./card-forms.ts";
import {responseRule} from "./atomic/queries.ts";
import {def} from "./zones.ts";
import { contestView, knowsTeam } from "./contest/public.ts";
import type { ContestView } from "./contest/public.ts";
import { draftOptions } from "./contest/opening.ts";

export type VisiblePlayer = Omit<Player, "hand" | "storage" | "pledges" | "heldExempt"> & { fieldCount?:number;range:number; limit:number; handSize: number; distance: number; stored: number };
export interface Perspective extends Pick<Game, "scenario" | "revision" | "turn" | "result" | "first" | "winners" | "sky" | "camp"> {
  prompt: Exclude<Prompt, { kind: "pick" }> | { kind: "pick"; actor: Seat; title: string; options: Omit<Option,"steps">[]; selected?:SkillPicks } | null;
  candidates: General[];
  masks?:ReturnType<typeof privateMasks>;
  storage: CardId[];
  viewer: Seat;
  hand: CardId[];
  players: VisiblePlayer[];
  remaining: number;
  discarded: number;
  discardPile: readonly CardId[];
  market: readonly CardId[];
  events: readonly GameEvent[];
  actions: Action[];
  conversions?: readonly Conversion[];
  response?: Readonly<{key:string; total:number; remaining:number}>;
  responseRequirements?: readonly ResponseRequirement[];
  advice?: readonly number[];
  declined?:readonly string[];
  abilityTitles: Record<string,string>;
  contest?:ContestView;
}

type ResponseRequirement = Readonly<{face:string; key:string; total:number; card:"杀"|"闪"}>;

// Explain only an available play. The displayed requirement describes
// the source's modifier, never whether an opponent can actually respond.
function requirements(g:Game,actor:Seat,actions:readonly Action[]) {
  const p=g.players[actor],evade=responseRule(p,"evade"),duel=responseRule(p,"duel");
  if(!evade && !duel)return;
  const rows=new Map<string,ResponseRequirement>();
  for(const a of actions){
    if(a.type!=="play")continue;
    const {name,effect}=def(g,a);
    if(rows.has(name))continue;
    const rule=effect.kind==="challenge" ? duel
      : effect.kind==="attack" && effect.aim==="other" ? evade : undefined;
    if(rule)rows.set(name,{face:name,key:rule.key,total:Number(rule.value),card:effect.kind==="challenge"?"杀":"闪"});
  }
  return rows.size?[...rows.values()]:undefined;
}

// Only the reviewed roster has immutable response modifiers. The current
// request owns the remainder. Area attacks do not use the Slash/duel rule.
function responseProgress(g:Game,q:Prompt) {
  if(q.kind!=="evade" && q.kind!=="duel")return;
  if(q.kind==="duel" && q.invasion)return;
  if(q.kind==="evade"){
    const e=def(g,q.attack).effect;
    if(e.kind!=="attack" || e.aim!=="other")return;
  }
  const rule=responseRule(g.players[q.source],q.kind);
  if(!rule)return;
  const remaining=(q.kind==="evade"?q.attack.needed:q.needed)??1;
  return {key:rule.key,total:Number(rule.value),remaining};
}

/** A prompt may nest the source of a response (including a counter
 * chain or a delegated defense). Show the public face template only. */
function cover(q:Prompt,veil:{card:number;face:number}):Prompt {
  const id=(n:number)=>n===veil.card?veil.face:n;
  const mask=<T extends Use|Attack>(use:T):T=>({...use,card:id(use.card),
    ...(use.materials?{materials:use.materials.map(id)}:{})});
  const request=<T extends Request>(r:T):T=>{
    if(r.kind==="evade")return {...r,card:id(r.card),attack:mask(r.attack)};
    if(r.kind==="duel" && r.card!=null)return {...r,card:id(r.card)};
    return r;
  };
  if(q.kind==="counter")return {...q,use:mask(q.use),chain:q.chain?.map(mask)};
  if(q.kind==="assist")return {...q,request:request(q.request)};
  if(q.kind==="evade" || q.kind==="duel")return request(q);
  if(q.kind==="pick")return {...q,options:q.options.map(o=>o.card===veil.card?{...o,card:veil.face}:o)};
  return q;
}

/** Neither the bot nor the board receives hidden hands, the seed, future
 * draws or other players' legal actions. Private draws log counts only. */
export function perspective(g: Game, viewer: Seat): Perspective {
  if(!Number.isSafeInteger(viewer) || !g.players[viewer]) throw new Error("Unknown seat");
  const q = g.prompt && g.veil && g.oath?.actor!==viewer?cover(g.prompt,g.veil):g.prompt;
  // A draft pick can modify any seat's distance, reach or hand limit.
  // Remove private picks before querying modifiers, including the deputy.
  const publicFirst=!g.contest || g.scenario.contest==="court";
  const stats=g.draft ? {...g,players:g.players.map(p=>
    p.seat===viewer || publicFirst && p.seat===g.first ? p : {...p,general:undefined,partner:undefined})} : g;
  const measure=distances(stats);
  const view:Perspective={
    ...(g.contest ? {contest:contestView(g,viewer)} : {}),
    ...(g.camp?{camp:{...g.camp}}:{}),
    ...(g.sky?{sky:{...g.sky,fog:g.sky.fog.slice()}}:{}),
    abilityTitles:Object.fromEntries(g.rules.labels.map(l=>[activeName(l.id),l.title])),
    viewer, scenario: g.scenario, revision: g.revision, turn: g.turn, result: g.result, first: g.first, winners: g.winners,
    prompt: q?.kind === "pick" ? { kind: "pick", actor: q.actor, title: q.actor === viewer ? q.title : "选择中",
      options: q.actor !== viewer ? [] : q.options.map(({ steps, ...option }) => option),
      ...(q.actor===viewer && q.selected ? {selected:{cards:q.selected.cards.slice(),targets:q.selected.targets.slice()}} : {}) } : q,
    candidates: g.draft && (g.contest || g.scenario.identity?.reviewed ? q?.actor===viewer : viewer === g.first || g.draft.order[0] !== g.first) ?
      draftOptions(g,viewer).slice() : [],
    storage: [...g.players[viewer].storage],
    hand: [...g.players[viewer].hand], remaining: g.drawPile.length, discarded: g.discardPile.length,
    discardPile: [...g.discardPile], market: [...g.market],
    players: stats.players.map(({hand,storage,pledges,heldExempt,...p}) => {
      const known=g.contest ? knowsTeam(g,viewer,p.seat) :
        p.seat===viewer || p.seat===g.first || p.life==="dead" || g.result!==null;
      const hide=p.seat!==viewer && p.concealed && !known;
      const original=stats.players[p.seat];
      const hidden=p.seat!==viewer && (privateFields(original) || !!reserveFor("closing",original.general?.versionKey));
      return {...p,...(hidden?{fields:undefined,fieldCount:p.fields?.length}:{}),range:attackRange(stats,original),limit:turnLimit(stats,original),stored:storage.length,handSize:hand.length,distance:measure(viewer,p.seat),
        team:g.contest && !known ? -1 : p.team,role:known?p.role:undefined,
        general:hide?undefined:p.general,partner:hide?undefined:p.partner};
    }),
    events: g.events,
    ...(g.prompt?.actor === viewer ? legalMenu(g) : {actions:[]}),
  };
  if(g.scenario.identity?.reviewed && q?.actor===viewer){
    const response=responseProgress(g,q);
    if(response)view.response=response;
    if(q.kind==="play"){
      const demands=requirements(g,viewer,view.actions);
      if(demands)view.responseRequirements=demands;
    }
  }
  if(g.masks?.owner===viewer && !g.players[viewer].silenced)view.masks=privateMasks(g.masks);
  if(g.attempts?.actor===viewer && g.attempts.declined.length)view.declined=g.attempts.declined.slice();
  const choice=q?.kind==="pick"&&q.actor===viewer?choiceAdvice(view,q,g.stack.at(-1)):undefined;
  const advice=choice??cardAdvice(view,g.rules.rules);
  if(advice)view.advice=advice;
  return view;
}
