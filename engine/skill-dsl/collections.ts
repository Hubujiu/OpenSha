import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
type Families=readonly ("基本"|"锦囊"|"延时"|"装备")[];
export type Visit=Base&Readonly<{
  collection:"visit";at:"prepare";
  start:readonly ["living","optional",string];
  seats:readonly ["clockwise","exceptOwner","ceilLiving",number,number];
  reveal:readonly ["each","hand","one",string];
  take:readonly ["suits",readonly number[],"receive","exemptWhileHeld","turn"];
  otherwise:"discard";cue:string;
}>;
export type Discount=Base&Readonly<{
  collection:"discount";at:"play";limit:"phase";
  draw:readonly ["owner",number,string];
  cost:readonly ["owned","discard",number,"equipmentExits","match",string];
  offer:readonly ["absent",Families,"virtual","杀","withinReach","preserveAttackQuota",string];
  distance:readonly ["absent",Families,"unlimited",readonly ("锦囊"|"延时")[],"phase"];
  cues:readonly [string,string,string,string];
}>;
export type CollectionProgram=Visit|Discount;
function check(x:unknown):asserts x{if(!x)invalid("ordered collection");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const row=list(input,pattern.length);
  check(pattern.length===row.length&&pattern.every((s,i)=>s===null||s===row[i]));
  return row;
}
function distinct(input:unknown,limit:number){
  const items=list(input,limit);
  check(items.length>0&&new Set(items).size===items.length);
  return items;
}
function families(input:unknown){
  for(const k of distinct(input,4))check(["基本","锦囊","延时","装备"].includes(text(k,8)));
}
function cue(x:unknown){check(/^[a-z][a-zA-Z0-9-]*$/.test(text(x,32)));}
export function compileCollections(input:unknown):readonly CollectionProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw),id=integer(a.id,1900001,1999999),v=text(a.versionKey),key=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(a.title,32);
    const point=v+"/"+text(a.at,20);
    check(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.collection==="visit"){
      object(a,"at collection cue id key otherwise reveal seats start take title versionKey");
      check(a.at==="prepare"&&a.otherwise==="discard");
      text(tuple(a.start,"living","optional",null)[2],48);
      const seats=tuple(a.seats,"clockwise","exceptOwner","ceilLiving",null,null);
      integer(seats[3],1,integer(seats[4],1,9));
      text(tuple(a.reveal,"each","hand","one",null)[3],48);
      const take=tuple(a.take,"suits",null,"receive","exemptWhileHeld","turn");
      for(const k of distinct(take[1],4))integer(k,0,3);
      cue(a.cue);
    }else if(a.collection==="discount"){
      object(a,"at collection cost cues distance draw id key limit offer title versionKey");
      check(a.at==="play"&&a.limit==="phase");
      const draw=tuple(a.draw,"owner",null,null);
      integer(draw[1],1,20);cue(draw[2]);
      const cost=tuple(a.cost,"owned","discard",null,"equipmentExits","match",null);
      integer(cost[2],1,20);text(cost[5],32);
      const offer=tuple(a.offer,"absent",null,"virtual","杀","withinReach","preserveAttackQuota",null);
      families(offer[1]);text(offer[6],48);
      const distance=tuple(a.distance,"absent",null,"unlimited",null,"phase");
      families(distance[1]);families(distance[3]);
      // Other families require an independent range authority.
      check(list(distance[3],2).every(k=>k==="锦囊"||k==="延时"));
      const cues=distinct(a.cues,4);
      check(cues.length===4&&!cues.includes(draw[2]));
      cues.forEach(cue);
    }else invalid("unknown collection");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function collectionOperations(a:CollectionProgram){
  const ops=a.collection==="visit"?
    ["ask","selectTargets","visitSeats","selectCards","revealOne","routeBySuit","exemptHeld","announce"]:
    ["draw","countExits","discountPrice","selectCards","payCards","absentFamily","distanceScope","offerAttack","announce"];
  return ops.sort();
}
