import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

export type StockFamily="basic"|"trick"|"equipment";
type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
export type Exchange=Base&Readonly<{
  stockRule:"exchange";at:"finishPlay";limit:"game";
  pay:readonly ["all","hand","equipment"];
  take:readonly ["random","equal",StockFamily,string];
  bonus:readonly ["distinctNames","turnLimit",number];
}>;
export type Gather=Base&Readonly<{
  stockRule:"gather";at:"play";limit:"phase";
  pay:readonly ["discard","hand",1,string];
  take:readonly ["random","otherGroups",readonly StockFamily[],string];
  repeat:readonly ["allUsed",1|2,string];
}>;
export type StockProgram=Exchange|Gather;
const allowed=(x:unknown):x is StockFamily=>x==="basic"||x==="trick"||x==="equipment";
function check(ok:unknown):asserts ok{if(!ok)invalid("pile search program");}
function tuple(x:unknown,...pattern:(string|number|null)[]){
  const row=list(x,pattern.length);
  check(row.length===pattern.length&&pattern.every((v,i)=>v===null||v===row[i]));
  return row;
}
function cue(value:unknown){
  const s=text(value,32);
  check(/^[a-z][a-zA-Z0-9-]*$/.test(s));
  return s;
}
export function compileStocks(input:unknown):readonly StockProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const row of list(input,256)){
    const a=object(row),id=integer(a.id,2500001,2599999),v=text(a.versionKey),k=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&k.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(k.slice(v.length+1)));
    const point=v+"/"+text(a.at,24);
    text(a.title,32);
    check(!ids.has(id)&&!keys.has(k)&&!points.has(point));
    ids.add(id);keys.add(k);points.add(point);
    if(a.stockRule==="exchange"){
      object(a,"at bonus id key limit pay stockRule take title versionKey");
      check(a.at==="finishPlay"&&a.limit==="game");
      tuple(a.pay,"all","hand","equipment");
      const take=tuple(a.take,"random","equal",null,null);
      check(allowed(take[2]));cue(take[3]);
      integer(tuple(a.bonus,"distinctNames","turnLimit",null)[2],1,9);
    }else if(a.stockRule==="gather"){
      object(a,"at id key limit pay repeat stockRule take title versionKey");
      check(a.at==="play"&&a.limit==="phase");
      text(tuple(a.pay,"discard","hand",1,null)[3],48);
      const take=tuple(a.take,"random","otherGroups",null,null),xs=list(take[2],3);
      check(xs.length===3&&xs.every(allowed)&&new Set(xs).size===3);
      const again=tuple(a.repeat,"allUsed",null,null);
      integer(again[1],1,2);check(cue(take[3])!==cue(again[2]));
    }else invalid("unknown pile search");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function stockOperations(a:StockProgram){
  return (a.stockRule==="exchange"?
    ["finishPlay","exchangePrice","stockSupply","spendLimit","sampleStock","extractStock","restoreSkipped","turnLimit","announce"]:
    ["selectCards","payCards","otherGroups","sampleStock","extractStock","restoreSkipped","trackMaterials","repeatOnUse","announce","ask"]).sort();
}
export const stockClass=(family:StockFamily)=>family==="basic"?0:family==="trick"?1:3;
export const stackGroup=(family:number)=>family===2?1:family;
export const enough=(a:Exchange,spent:boolean,owned:number,groups:readonly number[])=>
  !spent&&owned>0&&groups.filter(x=>stackGroup(x)===stockClass(a.take[2])).length>=owned;
export const otherGroups=(a:Gather,paid:number)=>a.take[2].map(stockClass).filter(x=>x!==stackGroup(paid));
export const extraLimit=(a:Exchange,names:readonly string[])=>a.bonus[2]*new Set(names).size;
export const limitMark=(a:Exchange)=>"pileLimit/"+a.id;
export const repeatMark=(a:Gather)=>a.key+"/second";
export const keepStock=(pending:readonly number[],materials:readonly number[])=>pending.filter(id=>!materials.includes(id));
export const needsUse=(a:Gather,repeat:boolean,got:readonly number[])=>a.repeat[1]===2&&!repeat?got:[];
