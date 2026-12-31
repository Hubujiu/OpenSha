import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {checkProgramLayout} from "./channels.ts";

type Base=Readonly<{id:number;key:string;versionKey:string;title:string}>;
type DrawRow<Who extends string>=readonly [Who,number,string,number];
export type Recovery=Base&Readonly<{
  watch:"healed";when:readonly ["actual","turnSeat","play"];menu:readonly [DrawRow<"healed">,DrawRow<"self">];
  remember:readonly ["healed","drew","unique"]}>;
export type Growth=Base&Readonly<{
  watch:"prepare";require:readonly ["anyWounded","living",string];grow:readonly ["raiseCap",number,"heal",number];
  revoke:string;grant:Readonly<{key:string;title:string;watch:"equipmentExit";select:DrawRow<"draw">;origin:"derived"}>}>;
export type Conversion=Base&Readonly<{
  watch:"conversion";form:readonly ["basic","play","reply"];cost:readonly ["owned",number,"contains","basic","reverse"];
  wire:Readonly<{choice:number;play:number;reply:number}>;receipt:readonly ["first","maskRest"];count:"committed"}>;
export type Discount=Base&Readonly<{
  watch:"prepare";require:readonly ["atLeast",number,string];override:readonly ["materialCount",number]}>;
export type ProgressProgram=Recovery|Growth|Conversion|Discount;

function ok(x:unknown):asserts x {if(!x)invalid("progression");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function drawRow(input:unknown,who:string){
  const [,n,label,priority]=tuple(input,who,null,null,null);
  integer(n,1,8);text(label,64);integer(priority,0,9);
}
function skill(version:string,value:unknown){
  const key=text(value);
  ok(key.startsWith(version+"/")&&/^sk-[1-9]\d*$/.test(key.slice(version.length+1)));
  return key;
}
export function compileProgress(input:unknown):readonly ProgressProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),events=new Set<string>(),tags=new Set<number>(),codes=new Set<number>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1400001,1499999),key=skill(v,p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v));
    text(p.title,32);
    const token=v+"/"+text(p.watch);
    ok(!ids.has(id)&&!keys.has(key)&&!events.has(token));
    ids.add(id);keys.add(key);events.add(token);
    switch(p.watch){
      case "healed":{
        object(row,"id key menu remember title versionKey watch when");
        tuple(p.when,"actual","turnSeat","play");
        const [healed,self]=tuple(p.menu,null,null);
        drawRow(healed,"healed");drawRow(self,"self");tuple(p.remember,"healed","drew","unique");
        break;
      }
      case "conversion":{
        object(row,"cost count form id key receipt title versionKey watch wire");
        tuple(p.form,"basic","play","reply");tuple(p.receipt,"first","maskRest");ok(p.count==="committed");
        integer(tuple(p.cost,"owned",null,"contains","basic","reverse")[1],1,2);
        const w=object(p.wire,"choice play reply"),choice=integer(w.choice,1,999999);
        ok(!codes.has(choice));codes.add(choice);
        for(const t of [w.play,w.reply]){
          const tag=integer(t,8,255);
          ok(!tags.has(tag));tags.add(tag);
        }
        break;
      }
      case "prepare":{
        const [condition,n,source]=tuple(p.require,null,null,null);
        ok(skill(v,source)!==key);
        if(condition==="anyWounded"){
          object(row,"grant grow id key require revoke title versionKey watch");
          ok(n==="living"&&p.revoke===source);
          const grow=tuple(p.grow,"raiseCap",null,"heal",null);
          integer(grow[1],1,1);integer(grow[3],1,1);
          const grant=object(p.grant,"key origin select title watch"),learn=skill(v,grant.key);
          ok(learn!==p.revoke&&!keys.has(learn)&&grant.watch==="equipmentExit"&&grant.origin==="derived");
          keys.add(learn);text(grant.title,32);drawRow(grant.select,"draw");
        }else{
          object(row,"id key override require title versionKey watch");
          ok(condition==="atLeast");integer(n,1,255);
          integer(tuple(p.override,"materialCount",null)[1],1,2);
        }
        break;
      }
      default:invalid("progression event");
    }
  }
  return checkProgramLayout<ProgressProgram>(freezeData(JSON.parse(JSON.stringify(input))));
}

export function bindProgress(input:unknown){
  const xs=compileProgress(input);
  for(const a of xs)if(a.watch==="prepare"){
    const source=xs.find(x=>x.key===a.require[2]);
    if(!source||source.versionKey!==a.versionKey)invalid("missing progression source");
    if("grant" in a)ok(source.watch==="healed");
    else ok(source.watch==="conversion"&&a.override[1]<source.cost[1]);
  }
  return xs;
}

export function progressOperations(a:ProgressProgram){
  const names=["announce"];
  if(a.watch==="healed")names.push("ask","draw","trackRecipient","actualRecovery");
  else if(a.watch==="conversion")names.push("selectCards","materialSets","conversionTag","maskSecondary","countPayment");
  else if("grant" in a)names.push("livingRecipient","raiseCap","heal","grantAndRevoke","eachGearExit","ask","draw");
  else names.push("testProgress","overridePrice");
  return names.sort();
}
