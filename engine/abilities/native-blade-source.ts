import type {Attack,BladeDefense,Game} from "../model.ts";
export type BladeOrigin={source:number;target:number;card:number;weapon:number;turn:number;seq:number};
export type BladeOffer=BladeOrigin&{defense:BladeDefense;cards:number[]};
export type BladeView={evade:BladeOrigin[];offer:BladeOffer[]};
function origin(g:Game,a:Attack):BladeOrigin|undefined {
 const p=g.players[a.source],weapon=p?.equipment.weapon;
 if(!g.scenario.identity||g.scenario.training||g.turn.phase!=="play"||a.source!==g.turn.seat||a.source===a.target||
    a.as||a.materials||a.virtual||(a.needed??1)!==1||g.scenario.cards[a.card]?.name!=="杀"||
    weapon===undefined||g.scenario.cards[weapon]?.name!=="青龙偃月刀"||!g.resolving.includes(a.card))return;
 const e=g.events.findLast(e=>e.type==="play"&&e.actor===a.source&&e.target===a.target&&e.card===a.card&&!e.as&&e.turn===g.turn.number);
 if(e)return {source:a.source,target:a.target,card:a.card,weapon,turn:g.turn.number,seq:e.seq};
}
export function bladeView(g:Game):BladeView {
 const q=g.prompt;
 const empty={evade:[],offer:[]};
 if(q?.kind==="evade"){
   const a=origin(g,q.attack);return a?{evade:[a],offer:[]}:empty;
 }
 if(q?.kind==="pick"&&q.title==="青龙偃月刀"&&q.blade?.defense){
   const a=origin(g,q.blade.attack),d=q.blade.defense;
   if(!a||q.actor!==a.source||d.actor!==a.target||g.scenario.cards[d.card]?.name!=="闪"||
      q.options.length<2||q.options.at(-1)?.steps.length!==0)return empty;
   const cards:number[]=[];
   for(const o of q.options.slice(0,-1)){
     const e=o.steps[0];if(o.steps.length!==1||e?.kind!=="launch"||e.use.actor!==a.source||e.use.target!==a.target||
        e.use.as||e.use.materials||e.use.virtual||o.card!==e.use.card||g.scenario.cards[e.use.card]?.name!=="杀"||
        !g.players[a.source].hand.includes(e.use.card))return empty;
     cards.push(e.use.card);
   }
   return {evade:[],offer:[{...a,defense:d,cards}]};
 }
 return empty;
}

// Zhong's first certified context begins at an actual accepted original printed
// Slash opportunity. No ordinary unrelated Blade prompt is newly authorized.
export function zhongBladeView(g:Game):BladeView {
 if(!g.players.some(p=>p.general?.versionKey==="msgs-2593-classic"))return {evade:[],offer:[]};
 const v=bladeView(g),mark="msgs-2593-classic/sk-2659/seen/";
 return {evade:v.evade.filter(a=>g.zhongJournal?.some(j=>j.form==="printed"&&j.card===a.card&&j.source===a.source&&j.sourceSeq===a.seq&&j.target===a.target&&j.draw===1)),
   offer:v.offer.filter(a=>g.turn.flags.includes(mark+a.seq))};
}
