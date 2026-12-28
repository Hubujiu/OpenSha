import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import type {Suit} from "../cards.ts";

const timing=["prepare","replaceDraw","injured","judged","beforeEvasion","targeted"] as const;
const guards=["livingSource","processingCosts"] as const;
export type EventPoint=typeof timing[number];
export type EventGuard=typeof guards[number];
export type Subject="owner"|"source";
export type FaceClass="slash"|"duel";
export type Selection=
  | readonly ["button",string,number]
  | readonly ["seats","otherHands",number,number,number,number]
  | readonly ["zone",Subject,"obtain"|"discard",boolean]
  | readonly ["price","hand"|"owned",number,number]
  | readonly ["cardSeat","hand"|"owned","afterPaymentReach",number];

export type EventBody=readonly EventInstruction[];
export type EventInstruction=
  | readonly ["choose",Subject,string,Selection,string,EventBody,EventBody]
  | readonly ["announce"|"again"|"nextPoint"]
  | readonly ["judge",readonly Suit[],EventBody,EventBody]
  | readonly ["claim","costs"|"judgement"]
  | readonly ["arrangeTop",number,"living"|"constant","survey"|"normal"]
  | readonly ["turnBonus",readonly FaceClass[],number]
  | readonly ["draw",Subject,number|"normal"|"amount",number]
  | readonly ["damage",Subject,Subject,number,"normal"|"fire"|"thunder"]
  | readonly ["take",Subject|"seats","randomHand"|"selected","obtain"|"discard"]
  | readonly ["distribute",number,"all"|"others",number]
  | readonly ["pay",Subject,"single"|"batch"]
  | readonly ["resolveStrike","normal"|"hit"]
  | readonly ["resumeUse","selected"|"original"];

export type EventProgram=Readonly<{
  id:number;key:string;versionKey:string;point:EventPoint;when:readonly EventGuard[];
  preference?:number;body:EventBody;
}>;
export type CompiledEvent=EventProgram & Readonly<{
  blocks:readonly EventBody[];
  bonus?:Extract<EventInstruction,readonly ["turnBonus",...unknown[]]>;
}>;

function member<const T extends string>(x:unknown,xs:readonly T[]):T{
  if(typeof x!=="string" || !(xs as readonly string[]).includes(x))invalid("event operand "+xs.join("|"));
  return x as T;
}
function choices<T extends string>(x:unknown,xs:readonly T[],empty=false):T[]{
  const values=list(x,xs.length).map(a=>member(a,xs));
  if(new Set(values).size!==values.length || !empty&&!values.length)invalid("event alternatives");
  return values;
}
type Scope={
  source:boolean;costs:boolean;point:EventPoint;judged:boolean;judging:boolean;
  chooser?:Subject;select?:Selection;canRepeat:boolean;
};
type Limit={left:number;bonus?:CompiledEvent["bonus"]};

function participant(x:unknown,s:Scope):Subject{
  const who=member(x,["owner","source"]);
  if(who==="source"&&!s.source)invalid("missing event source");
  return who;
}
function words(x:unknown,s:Scope,empty=false){
  const label=empty&&x===""?"":text(x,96);
  const rest=label.replaceAll("{skill}","").replaceAll(s.costs?"{costs}":"{skill}","")
    .replaceAll(s.judged?"{pip}":"{skill}","");
  if(/[{}]/.test(rest))invalid("unbound event label");
  return label;
}
function arity(a:unknown[],size:number){
  if(a.length!==size)invalid("event arity");
}
function select(input:unknown,s:Scope):Selection{
  const a=list(input,6),op=text(a[0]);
  switch(op){
    case "button":arity(a,3);return [op,words(a[1],s),integer(a[2],-16,16)];
    case "seats":{
      arity(a,6);
      const min=integer(a[2],1,2);
      return [op,member(a[1],["otherHands"]),min,integer(a[3],min,2),integer(a[4],-16,16),integer(a[5],-16,16)];
    }
    case "zone":
      arity(a,4);
      if(typeof a[3]!=="boolean")invalid("zone");
      return [op,participant(a[1],s),member(a[2],["obtain","discard"]),a[3]];
    case "price":arity(a,4);return [op,member(a[1],["hand","owned"]),integer(a[2],1,2),integer(a[3],-16,16)];
    case "cardSeat":
      arity(a,4);
      if(s.point!=="targeted")invalid("missing incoming use");
      return [op,member(a[1],["hand","owned"]),member(a[2],["afterPaymentReach"]),integer(a[3],-16,16)];
    default:invalid("event selection "+op);
  }
}

function read(input:unknown,s:Scope,budget:Limit,depth=0):EventBody{
  if(depth>8)invalid("event depth");
  const ops=list(input,64);
  const body:EventInstruction[]=[];
  let paid=false,claimed=false;
  for(const [index,item] of ops.entries()){
    if(--budget.left<0)invalid("event node budget");
    const a=list(item,7),op=text(a[0]);
    const last=index+1===ops.length;
    const width=(n:number)=>arity(a,n);
    const who=(x:unknown)=>participant(x,s);
    switch(op){
      case "choose":{
        width(7);
        const chooser=who(a[1]),selection=select(a[3],s);
        const scope={...s,judging:false};
        const accept=read(a[5],{...scope,chooser,select:selection},budget,depth+1);
        const decline=read(a[6],{...scope,select:undefined,chooser:undefined},budget,depth+1);
        if(!accept.length || !last)invalid("empty choice or implicit continuation");
        if((selection[0]==="price" || selection[0]==="cardSeat")&&!accept.some(x=>x[0]==="pay"))
          invalid("unpaid choice");
        body.push([op,chooser,words(a[2],s,true),selection,words(a[4],s),accept,decline]);break;
      }
      case "announce":width(1);body.push([op]);break;
      case "nextPoint":
        width(1);
        if(!last || !s.canRepeat || !s.select)invalid("unbounded point iteration");
        body.push([op]);break;
      case "again":
        width(1);
        if(!last || !claimed || !s.judging || s.point!=="prepare")invalid("unbounded judgement iteration");
        body.push([op]);break;
      case "judge":{
        width(4);
        if(s.judged || !last)invalid("judgement context");
        const branch={...s,judged:true,judging:true,select:undefined,chooser:undefined};
        body.push([op,choices(a[1],["♠","♥","♣","♦"] as const),read(a[2],branch,budget,depth+1),read(a[3],branch,budget,depth+1)]);
        break;
      }
      case "claim":{
        width(2);
        const source=member(a[1],["costs","judgement"]);
        if(claimed || (source==="judgement"?!s.judged:!s.costs))invalid("claim provenance");
        if(s.judging && (index!==0 || source!=="judgement"))invalid("claim after settlement");
        claimed=true;body.push([op,source]);break;
      }
      case "arrangeTop":
        width(4);body.push([op,integer(a[1],1,16),member(a[2],["living","constant"]),member(a[3],["survey","normal"])]);break;
      case "turnBonus":{
        width(3);
        if(budget.bonus)invalid("duplicate turn bonus");
        const edit:CompiledEvent["bonus"]=[op,choices(a[1],["slash","duel"]),integer(a[2],1,8)];
        budget.bonus=edit;body.push(edit);break;
      }
      case "draw":{
        width(4);
        const n=a[2]==="normal"&&s.point==="replaceDraw"?"normal":
          a[2]==="amount"&&s.point==="injured"?"amount":integer(a[2],0,32);
        body.push([op,who(a[1]),n,integer(a[3],-16,16)]);break;
      }
      case "damage":
        width(5);body.push([op,who(a[1]),who(a[2]),integer(a[3],1,32),member(a[4],["normal","fire","thunder"])]);break;
      case "take":{
        width(4);
        const from=a[1]==="seats"&&s.select?.[0]==="seats"?"seats":who(a[1]);
        const mode=member(a[2],["randomHand","selected"]),operation=member(a[3],["obtain","discard"]);
        if(mode==="selected" && (s.select?.[0]!=="zone" || s.select[1]!==from || s.select[2]!==operation))
          invalid("zone binding");
        body.push([op,from,mode,operation]);break;
      }
      case "distribute":
        width(4);body.push([op,integer(a[1],1,16),member(a[2],["all","others"]),integer(a[3],-16,16)]);break;
      case "pay":{
        width(3);
        const target=who(a[1]),mode=member(a[2],["single","batch"]);
        if(paid || target!==s.chooser || !s.select || !(s.select[0]==="cardSeat" ||
            s.select[0]==="price" && (mode==="batch" || s.select[2]===1)))invalid("payment binding");
        paid=true;body.push([op,target,mode]);break;
      }
      case "resolveStrike":
        width(2);if(s.point!=="beforeEvasion" || !last)invalid("attack continuation");
        body.push([op,member(a[1],["normal","hit"])]);break;
      case "resumeUse":{
        width(2);
        const mode=member(a[1],["selected","original"]);
        if(s.point!=="targeted" || !last || mode==="selected" && (s.select?.[0]!=="cardSeat" || !paid))
          invalid("use continuation");
        body.push([op,mode]);break;
      }
      default:invalid("event instruction "+op);
    }
  }
  if(!["choose","judge",s.point==="targeted"?"resumeUse":"resolveStrike"].includes(body.at(-1)?.[0]??"") &&
    (s.point==="targeted" || s.point==="beforeEvasion"))invalid("dropped incoming card");
  return body;
}

/** Blocks are immutable subtrees of the validated program. A suspension
 * stores just a block number, never an executable callback. */
export function compileEvents(input:unknown):readonly CompiledEvent[]{
  plainData(input,65536);
  const ids=new Set<number>(),keys=new Set<string>();
  const result=list(input,2048).map(row=>{
    const x=object(row);
    object(row,"body id key point "+(Object.hasOwn(x,"preference")?"preference ":"")+"versionKey when");
    const id=integer(x.id,300000,399999),key=text(x.key),versionKey=text(x.versionKey);
    if(ids.has(id)||keys.has(key)||!/^[a-z][a-z0-9._-]*$/.test(versionKey)||
        key.includes("/")&&!key.startsWith(versionKey+"/"))invalid("event identity");
    ids.add(id);keys.add(key);
    const point=member(x.point,timing),when=choices(x.when,guards,true);
    if(when.length && point!=="injured")invalid("unbound event guard");
    const preference=x.preference===undefined?undefined:integer(x.preference,-1,1);
    const budget:Limit={left:128};
    const body=read(x.body,{point,source:when.includes("livingSource"),costs:when.includes("processingCosts"),
      judged:point==="judged",judging:false,canRepeat:point==="injured"},budget);
    if(!body.length)invalid("empty event");
    const blocks:EventBody[]=[];
    function record(sequence:EventBody){
      blocks.push(sequence);
      for(const op of sequence){
        if(op[0]==="choose"){record(op[5]);record(op[6]);}
        if(op[0]==="judge"){record(op[2]);record(op[3]);}
      }
    }
    record(body);
    return {id,key,versionKey,point,when,body,blocks,...(preference===undefined?{}:{preference}),
      ...(budget.bonus?{bonus:budget.bonus}:{})};
  });
  return freezeData(result);
}
