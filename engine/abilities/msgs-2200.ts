// SP庞德 classic. The table supplies measured range, never another seat's hand faces.
export const pang="msgs-2200-classic";
export const pangSkills=[{id:"sk-2201",title:"马术"},{id:"sk-2202",title:"决死"}]
  .map(s=>({...s,key:pang+"/"+s.id}));
export const deathKey=pangSkills[1].key;
export const riding={id:22201,title:"马术",bindTo:{skill:{name:pangSkills[0].key}},
  point:"@distance",requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:-1}}} as const;
export function slash(name:string){
  return name==="杀" || name==="雷杀" || name==="火杀";
}
export type Window2200={
  version:string;mode:string;revealed:boolean;alive:boolean;phase:string;actor:number;owner:number;
  revision:number;hand:readonly {id:number;name:string}[];
  others:readonly {seat:number;alive:boolean;range:boolean;cards:number}[];
};
export function options2200(w:Window2200){
  if(w.version!==pang || !["identity","happy"].includes(w.mode) || !w.revealed ||
    !w.alive || w.actor!==w.owner || w.phase!=="play")return [];
  return w.hand.filter(c=>slash(c.name)).flatMap(c=>w.others.filter(
    t=>t.seat!==w.actor && t.alive && t.range && t.cards>0
  ).map(t=>({skill:deathKey,actor:w.actor,revision:w.revision,cost:c.id,target:t.seat})));
}
export function confirm2200(w:Window2200,a:ReturnType<typeof options2200>[number]|null){
  return a && options2200(w).find(x=>x.skill===a.skill && x.actor===a.actor &&
    x.revision===a.revision && x.target===a.target && x.cost===a.cost);
}
// Evaluate after the target's actual discard and resulting triggers (e.g. armor).
export function outcome2200(discard:string,hp:number,targetHp:number,canDuel:boolean){
  if(slash(discard))return "slash";
  if(hp>targetHp)return "higher";
  return canDuel?"duel":"blocked";
}
