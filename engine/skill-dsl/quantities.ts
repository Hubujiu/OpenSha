import {integer,invalid,list,object,plainData,variant} from "./data.ts";

// Source expressions lower to existing operands. At most one live value
// survives compilation. A variable price stays bound to the chosen cards,
// whereas a known exact payment can be folded into a constant. Event draws
// carry a signed offset until execution. A hand stat always follows the
// actual subject in the continuation, including after an interrupted draw.
export type Quantity<Ref=never>=number|Ref|
  {readonly add:readonly [Quantity<Ref>,Quantity<Ref>]}|
  {readonly subtract:readonly [Quantity<Ref>,Quantity<Ref>]}|
  {readonly min:readonly [Quantity<Ref>,Quantity<Ref>]}|
  {readonly max:readonly [Quantity<Ref>,Quantity<Ref>]};
export type PaidCards={readonly count:"paidCards"};
export type LostHP={readonly lostHp:"owner"};
export type EventBase={readonly base:"normal"|"amount";readonly offset:number};
export type HandStat={readonly stat:"hp"|"maxHp";readonly who:"owner"|"recipient"|"source"};

export type PriceCount=number|"variable";
type Scope={
  paid?:PriceCount;
  lostHp?:boolean;
  point?:string;
  subject?:HandStat["who"];
};
type Ref="paidCards"|"loss"|EventBase["base"]|HandStat["stat"];
type Form={ref?:Ref;offset:number};
const fixed=(n:number):Form=>({offset:n});

// Each form denotes ref + offset or just offset for a constant. Checking
// 31 nodes of 0..255 literals bounds every intermediate independently of
// the tighter validation applied at the destination instruction.
function combine(op:string,a:Form,b:Form):Form{
  switch(op){
    case "add":
      if(a.ref&&b.ref)invalid("multiple live quantities");
      return {ref:a.ref??b.ref,offset:a.offset+b.offset};
    case "subtract":
      if(b.ref&&a.ref!==b.ref)invalid("negative live quantity");
      return {ref:b.ref?undefined:a.ref,offset:a.offset-b.offset};
    case "min":case "max":
      if(a.ref!==b.ref)invalid("incomparable live quantities");
      return {ref:a.ref,offset:op==="min"?Math.min(a.offset,b.offset):Math.max(a.offset,b.offset)};
    default:invalid("quantity operation");
  }
}

// Both sides must be in scope, even when a subtraction would cancel
// an unauthorized read. Live references compare equal only within the
// same instruction, with its unique price, event or bound participant.
function lower(input:unknown,scope:Scope):Form{
  if(typeof input==="number")return fixed(integer(input,0,255));
  plainData(input,96);
  let left=31;
  function read(value:unknown,depth:number):Form{
    if(depth>6||--left<0)invalid("quantity budget");
    if(typeof value==="number")return fixed(integer(value,0,255));
    const row=object(value);
    if(Object.hasOwn(row,"base")){
      const {base,offset}=object(row,"base offset");
      if(base==="normal"&&scope.point==="replaceDraw"||base==="amount"&&scope.point==="injured")
        return {ref:base,offset:integer(offset,-16,16)};
      invalid("unbound event quantity");
    }
    if(Object.hasOwn(row,"stat")){
      const {stat,who}=object(row,"stat who");
      if((stat==="hp"||stat==="maxHp")&&scope.subject&&who===scope.subject)return {ref:stat,offset:0};
      invalid("unbound hand threshold");
    }
    const [op,args]=variant(row);
    if(op==="count"){
      if(args!=="paidCards"||scope.paid===undefined)invalid("unbound payment quantity");
      return scope.paid==="variable"?{ref:"paidCards",offset:0}:fixed(integer(scope.paid,1,162));
    }
    if(op==="lostHp"){
      if(args!=="owner"||!scope.lostHp)invalid("unbound health loss");
      return {ref:"loss",offset:0};
    }
    const values=list(args,2);
    if(values.length!==2)invalid("quantity arity");
    return combine(op,read(values[0],depth+1),read(values[1],depth+1));
  }
  return read(input,0);
}

function exact(form:Form,lo:number,hi:number){
  if(form.ref)invalid("unrepresentable quantity");
  return integer(form.offset,lo,hi);
}

export function fixedAmount(input:unknown,hi:number,paid?:PriceCount){
  return exact(lower(input,{paid}),1,hi);
}

export function paidAmount<T extends "selected"|"priceCount">(input:unknown,paid:PriceCount|undefined,slot:T,hi:number):number|T{
  if(paid!==undefined&&input===slot)return slot;
  const q=lower(input,{paid});
  if(q.ref==="paidCards"&&!q.offset)return slot;
  return exact(q,1,hi);
}

export function selectionPrice(input:unknown):number|"loss"{
  if(input==="loss")return input;
  const q=lower(input,{lostHp:true});
  if(q.ref==="loss"&&!q.offset)return q.ref;
  return exact(q,1,162);
}

export function seatCeiling(input:unknown,hasPrice:boolean):"all"|"cards"{
  if(input==="all")return input;
  if(hasPrice&&input==="cards")return input;
  const q=lower(input,{paid:hasPrice?"variable":undefined});
  if(q.ref==="paidCards"&&!q.offset)return "cards";
  return invalid("seat ceiling");
}

export function eventDraw(input:unknown,point:string,paid?:number):[number|"normal"|"amount",number]{
  const q=lower(input,{point,paid});
  if(q.ref==="normal"||q.ref==="amount")return [q.ref,integer(q.offset,-16,16)];
  return [exact(q,0,32),0];
}

export function handGoal(input:unknown,subject:HandStat["who"]){
  if(input==="hp"||input==="maxHp")return input;
  const q=lower(input,{subject});
  if((q.ref==="hp"||q.ref==="maxHp")&&!q.offset)return q.ref;
  return exact(q,1,255);
}
