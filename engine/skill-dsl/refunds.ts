import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {checkProgramLayout} from "./channels.ts";

type Return=readonly ["return","recipient","sameCard"];
type Draw=readonly ["draw","owner",1];
export type RefundProgram=Readonly<{
  id:number;versionKey:string;key:string;title:string;refundRule:"afterDiscard";
  scope:"any"|"owner"|"other";
  batch:readonly ["compulsory","hand",1];
  limit:readonly ["round","recipient",1,"accept"];
  offer:readonly [string,string,string,string];
  settle:readonly [Return]|readonly [Return,Draw];
}>;
function check(ok:unknown):asserts ok{if(!ok)invalid("single discard grant");}
function tuple(value:unknown,...pattern:(string|number)[]){
  const xs=list(value,pattern.length);
  check(xs.length===pattern.length&&xs.every((x,i)=>x===pattern[i]));
}
export function compileRefunds(input:unknown):readonly RefundProgram[]{
  plainData(input);
  const owners=new Set<string>(),ids=new Set<number>();
  for(const row of list(input,256)){
    const a=object(row,"batch id key limit offer refundRule scope settle title versionKey");
    const v=text(a.versionKey),k=text(a.key),id=integer(a.id,2700001,2799999);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&k.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(k.slice(v.length+1)));
    check(!owners.has(v)&&!ids.has(id)&&a.refundRule==="afterDiscard");
    ids.add(id);owners.add(v);text(a.title,32);
    check(a.scope==="any"||a.scope==="owner"||a.scope==="other");
    tuple(a.batch,"compulsory","hand",1);
    tuple(a.limit,"round","recipient",1,"accept");
    const labels=list(a.offer,4);
    check(labels.length===4&&labels[1]!==labels[2]);
    labels.forEach(x=>text(x,48));
    check(/^[a-z][a-zA-Z0-9-]*$/.test(text(labels[3],32)));
    const ops=list(a.settle,2);
    check(ops.length>=1);
    tuple(ops[0],"return","recipient","sameCard");
    if(ops.length===2)tuple(ops[1],"draw","owner",1);
  }
  return checkProgramLayout<RefundProgram>(freezeData(JSON.parse(JSON.stringify(input))));
}
export const rewardsDraw=(a:RefundProgram)=>a.settle[1]?.[0]==="draw";
export const recipientAllowed=(a:RefundProgram,owner:number,recipient:number)=>
  a.scope==="any"||(a.scope==="owner")===(owner===recipient);
export const refundAvailable=(a:RefundProgram,owner:number,recipient:number,used:readonly number[])=>
  recipientAllowed(a,owner,recipient)&&!used.includes(recipient);
export const singleBatch=(a:RefundProgram,initial:number,paid:number,remaining:number)=>
  initial===a.batch[2]&&paid===initial&&remaining===0;
export const returnDebt=(a:RefundProgram,self:boolean,stock:boolean)=>1+Number(rewardsDraw(a)&&self&&stock);
export function refundOperations(a:RefundProgram){
  return ["ask","announce","completeBatch","oneDiscard","recipientCredit","discardRefund","reopenDebt",
    ...(rewardsDraw(a)?["draw","rewardAfterReturn"]:[])].sort();
}
