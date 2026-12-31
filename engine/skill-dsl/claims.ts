import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
type Meter=readonly [string,number];
export type Reclaim=Base&Readonly<{
  claimKind:"reclaim";at:"afterDamage";meter:Meter;
  initial:readonly ["firstTurn","choose",string];
  take:readonly ["ticket","resolving","all",string];
  draw:readonly ["optional","oneToMeter","allowZeroIfEmpty",string];
  debit:readonly ["optional",number,string];
}>;
export type Contrast=Base&Readonly<{
  claimKind:"contrast";at:"playStart";meter:Meter;
  pay:readonly ["hand","allOfSuits",number,"minusMeter",string,string];
  inspect:readonly ["other","hasHand",string,"private","discardSuit",string];
  when:readonly ["fewerDiscarded","damage",number,string];
  credit:readonly ["optional",number,string];
}>;
export type Redirect=Base&Readonly<{
  claimKind:"redirect";at:"beforeDamage";
  require:readonly ["lord","oncePerRound"];
  select:readonly ["optional","livingOther","faction","魏"|"蜀"|"吴"|"群"|"晋",string];
  resume:readonly ["preserveSource","postRedirect",string];
}>;
export type ClaimProgram=Reclaim|Contrast|Redirect;
function check(ok:unknown):asserts ok{if(!ok)invalid("damage claim or payment");}
function tuple(x:unknown,...pattern:(string|null)[]){
  const row=list(x,pattern.length);
  check(row.length===pattern.length&&pattern.every((v,i)=>v===null||v===row[i]));
  return row;
}
function meter(x:unknown){
  const row=tuple(x,null,null);text(row[0],16);
  return integer(row[1],1,4);
}
function cues(...values:unknown[]){
  check(new Set(values).size===values.length&&values.every(v=>/^[a-z][a-zA-Z0-9-]*$/.test(text(v,32))));
}
export function compileClaims(input:unknown):readonly ClaimProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw),id=integer(a.id,2100001,2199999),v=text(a.versionKey),key=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    const point=v+"/"+text(a.at,24);
    text(a.title,32);
    check(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.claimKind==="reclaim"){
      object(a,"at claimKind debit draw id initial key meter take title versionKey");
      check(a.at==="afterDamage");
      const cap=meter(a.meter),first=tuple(a.initial,"firstTurn","choose",null);
      text(tuple(a.take,"ticket","resolving","all",null)[3],48);
      const draw=tuple(a.draw,"optional","oneToMeter","allowZeroIfEmpty",null);
      const debit=tuple(a.debit,"optional",null,null);
      integer(debit[1],1,cap);cues(first[2],draw[3],debit[2]);
    }else if(a.claimKind==="contrast"){
      object(a,"at claimKind credit id inspect key meter pay title versionKey when");
      check(a.at==="playStart");
      const cap=meter(a.meter),pay=tuple(a.pay,"hand","allOfSuits",null,"minusMeter",null,null);
      integer(pay[2],cap+1,4);text(pay[4],48);
      const inspect=tuple(a.inspect,"other","hasHand",null,"private","discardSuit",null);
      text(inspect[2],48);text(inspect[5],48);
      const when=tuple(a.when,"fewerDiscarded","damage",null,null);
      integer(when[2],1,9);
      const credit=tuple(a.credit,"optional",null,null);
      integer(credit[1],1,cap);cues(pay[5],when[3],credit[2]);
    }else if(a.claimKind==="redirect"){
      object(a,"at claimKind id key require resume select title versionKey");
      check(a.at==="beforeDamage");
      tuple(a.require,"lord","oncePerRound");
      const select=tuple(a.select,"optional","livingOther","faction",null,null);
      check(["魏","蜀","吴","群","晋"].includes(text(select[3],4)));text(select[4],48);
      cues(tuple(a.resume,"preserveSource","postRedirect",null)[2]);
    }else invalid("unknown claim");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function linkClaims(programs:readonly ClaimProgram[]){
  for(const a of programs)if(a.claimKind==="contrast"){
    const owner=programs.find(b=>b.versionKey===a.versionKey&&b.claimKind==="reclaim");
    check(owner?.claimKind==="reclaim"&&owner.meter[0]===a.meter[0]&&owner.meter[1]===a.meter[1]);
  }
  return programs;
}
export function claimOperations(a:ClaimProgram){
  const ops=a.claimKind==="reclaim"?
    ["ask","openMeter","issueTicket","consumeTicket","recoverMaterial","drawInterval","draw","debitMeter","announce"]:
    a.claimKind==="contrast"?["ask","priceSuits","payCards","selectTargets","inspectSuit","comparePaid","damage","creditMeter","announce"]:
    ["ask","selectTargets","factionDelegate","redirectHit","roundLock","announce"];
  return ops.sort();
}
