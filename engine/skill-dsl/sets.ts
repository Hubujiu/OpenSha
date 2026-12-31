import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {fixedAmount,seatCeiling,selectionPrice} from "./quantities.ts";
import type {LostHP,PaidCards,Quantity} from "./quantities.ts";

// A selector binds physical cards first. Its seat quota can then depend on
// the immutable price. Effects always visit chosen seats clockwise.
export type Price=readonly ["selectCards",number|"loss","all"|"exact","discard"|"payable",string];
export type Seats=readonly ["selectTargets","equipped"|"linked"|"wounded",number,"all"|"cards","index"|"turn",string];
export type SetInstruction=
  | readonly ["resetEach",readonly ("release"|"faceUp")[]]
  | readonly ["each","heal"|"draw",number]
  | readonly ["each","damage",number,"normal"|"fire"|"thunder",boolean]
  | readonly ["priceColor","black"|"red","loseHp",number]
  | readonly ["searchRank",number];
type Base=Readonly<{id:number;key:string;title:string;versionKey:string}>;
export type SetAction=Base&Readonly<{
  form:"activate";once:boolean;price:Price|null;seats:Seats|null;
  cue:string|readonly ["priceColor",string,string];body:readonly SetInstruction[];
}>;
export type RankUse=Base&Readonly<{
  form:"rankUse";track:"physicalSingle";reply:"counter";
  body:readonly (readonly ["multiple","ignoreCount"]|readonly ["divisor","draw",number])[];
  cues:readonly [string,string,string];
}>;
export type Exchange=Base&Readonly<{
  form:"close";actor:"turn";threshold:number;prompt:string;
  body:readonly [readonly ["draw",number],readonly ["giveAll","hand","owner"],readonly ["returnEqual","owned"|"hand"]];
  cues:readonly [string,string];
}>;
export type SetProgram=SetAction|RankUse|Exchange;
type PriceSource=readonly ["selectCards","loss"|Quantity<LostHP>,Price[2],Price[3],string];
type SeatsSource=readonly ["selectTargets",Seats[1],Quantity,Seats[3]|Exclude<Quantity<PaidCards>,number>,Seats[4],string];
export type SetSource=RankUse|Exchange|(Omit<SetAction,"price"|"seats">&Readonly<{
  price:PriceSource|null;seats:SeatsSource|null;
}>);
function ok(value:unknown):asserts value{if(!value)invalid("selection program");}
function cue(value:unknown){ok(/^[a-z][a-zA-Z0-9_-]*$/.test(text(value,32)));}
function validateAction(raw:unknown){
  const {once,price,seats,cue:branch,body}=object(raw,"body cue form id key once price seats title versionKey");
  ok(typeof once==="boolean"&&(price!==null||seats!==null));
  let min=0;
  if(price!==null){
    const a=list(price,5);ok(a.length===5&&a[0]==="selectCards");
    const size=selectionPrice(a[1]);
    a[1]=size;
    min=size==="loss"?1:size;
    ok(a[1]==="loss"?a[2]==="exact":a[2]==="all");
    ok(a[3]==="discard"||a[3]==="payable");text(a[4],32);
  }
  let where="";
  if(seats!==null){
    const t=list(seats,6);ok(t.length===6&&t[0]==="selectTargets");
    where=text(t[1]);ok(["equipped","linked","wounded"].includes(where));
    const n=fixedAmount(t[2],8);
    t[2]=n;t[3]=seatCeiling(t[3],price!==null);
    ok(t[3]==="all"||t[3]==="cards"&&min>=n);
    ok(t[4]==="index"||t[4]==="turn");text(t[5],32);
  }
  if(typeof branch==="string")cue(branch);
  else{
    const arr=list(branch,3);ok(price!==null&&arr.length===3&&arr[0]==="priceColor"&&arr[1]!==arr[2]);
    cue(arr[1]);cue(arr[2]);
  }
  let pending=false,usedSeats=false;
  const ops=list(body,16),names=new Set<string>();
  ok(ops.length);
  for(const rawOp of ops){
    const a=list(rawOp,5),op=text(a[0]);
    ok(!names.has(op));names.add(op);
    switch(op){
      case "resetEach":{
        ok(a.length===2&&!!where&&!pending);
        const flags=list(a[1],2);
        ok(flags.length&&new Set(flags).size===flags.length&&
          flags.every(f=>f==="faceUp"||f==="release"&&where==="linked"));
        usedSeats=true;break;
      }
      case "each":
        ok(where&&((a.length===3&&(a[1]==="draw"||a[1]==="heal"))||
          a.length===5&&a[1]==="damage"&&["normal","fire","thunder"].includes(text(a[3]))&&typeof a[4]==="boolean"));
        integer(a[2],1,8);pending=true;usedSeats=true;break;
      case "priceColor":
        ok(price!==null&&a.length===4&&(a[1]==="black"||a[1]==="red")&&a[2]==="loseHp");
        integer(a[3],1,8);pending=true;break;
      case "searchRank":
        ok(price!==null&&a.length===2&&!pending&&!where&&ops.length===1);
        integer(a[1],1,13);break;
      default:invalid("unknown set instruction");
    }
  }
  ok(!where||usedSeats);
}
function cues(value:unknown,width:number){
  const all=list(value,width);ok(all.length===width&&new Set(all).size===all.length);all.forEach(cue);
}
export function compileSets(input:unknown):readonly SetProgram[]{
  plainData(input);
  const plans:unknown[]=JSON.parse(JSON.stringify(list(input,256)));
  const ids=new Set<number>(),keys=new Set<string>(),routes=new Set<string>();
  for(const row of plans){
    const r=object(row),v=text(r.versionKey),k=text(r.key),id=integer(r.id,800001,899999);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&k.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(k.slice(v.length+1)));
    ok(!ids.has(id)&&!keys.has(k));ids.add(id);keys.add(k);text(r.title,32);
    if(r.form==="activate"){validateAction(row);continue;}
    const route=text(r.form)+"/"+v;
    ok(!routes.has(route));routes.add(route);
    if(r.form==="rankUse"){
      object(row,"body cues form id key reply title track versionKey");
      ok(r.track==="physicalSingle"&&r.reply==="counter");cues(r.cues,3);
      const body=list(r.body,2);ok(body.length&&new Set(body.map(op=>list(op,3)[0])).size===body.length);
      for(const raw of body){
        const op=list(raw,3);
        if(op[0]==="multiple")ok(op.length===2&&op[1]==="ignoreCount");
        else{ok(op.length===3&&op[0]==="divisor"&&op[1]==="draw");integer(op[2],1,8);}
      }
    }else if(r.form==="close"){
      object(row,"actor body cues form id key prompt threshold title versionKey");
      ok(r.actor==="turn");text(r.prompt,48);integer(r.threshold,1,16);cues(r.cues,2);
      const [draw,give,back]=list(r.body,3).map(op=>list(op,3));
      ok(draw?.length===2&&draw[0]==="draw");integer(draw[1],1,8);
      ok(give?.length===3&&give[0]==="giveAll"&&give[1]==="hand"&&give[2]==="owner");
      ok(back?.length===2&&back[0]==="returnEqual"&&(back[1]==="owned"||back[1]==="hand"));
    }else invalid("selection subscription");
  }
  return freezeData(plans as SetProgram[]);
}

export function setOperations(a:SetProgram){
  const ops=["announce"];
  if(a.form==="rankUse")return [...ops,"rememberRank",...a.body.flatMap(op=>op[0]==="multiple"?[op[0]]:[op[0],"draw"])];
  if(a.form==="close")return [...ops,"ask","ifHandBelow","draw","giftCards","returnEqual","selectCards"];
  ops.push("ask","confirmAction");
  if(a.price)ops.push("selectCards","payCards");
  if(a.seats)ops.push("selectTargets","seatOrder");
  if(typeof a.cue!=="string")ops.push("priceColor");
  for(const op of a.body){
    if(op[0]==="each")ops.push(op[1]);
    else if(op[0]==="resetEach")ops.push(...op[1]);
    else if(op[0]==="priceColor")ops.push(op[0],op[2]);
    else ops.push(op[0]);
  }
  return [...new Set(ops)];
}
