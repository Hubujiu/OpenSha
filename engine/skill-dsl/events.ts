import {compileRecord} from "./records.ts";
import type {RecordChoice} from "./records.ts";
import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {eventDraw,fixedAmount,handGoal} from "./quantities.ts";
import type {EventBase,HandStat,PaidCards,Quantity} from "./quantities.ts";
import type {Suit} from "../cards.ts";

const timing=["prepare","replaceDraw","injured","judged","beforeEvasion","targeted","end","recorded"] as const;
const guards=["livingSource","processingCosts","unclaimed"] as const;
export type EventPoint=typeof timing[number];
export type EventGuard=typeof guards[number];
export type Subject="owner"|"source";
export type FaceClass="slash"|"duel";
export type Selection=
  | readonly ["button",string,number]
  | readonly ["living","all"|"others",number,number]
  | readonly ["seats","otherHands",number,number,number,number]
  | readonly ["zone",Subject,"obtain"|"discard",boolean]
  | readonly ["price","hand"|"owned",number,number]
  | readonly ["cardSeat","hand"|"owned","afterPaymentReach",number];

export type EventBody=readonly EventInstruction[];
export type EventInstruction=RecordChoice
  | readonly ["choose",Subject,string,Selection,string,EventBody,EventBody]
  | readonly ["announce"|"again"|"nextPoint"]
  | readonly ["announce",string]
  | readonly ["turnOver","owner"]
  | readonly ["giveUpTo","hand",number,"others",string,string,string]
  | readonly ["judge",readonly Suit[],EventBody,EventBody]
  | readonly ["claim","costs"|"availableCosts"|"judgement"]
  | readonly ["arrangeTop",number,"living"|"constant","survey"|"normal"]
  | readonly ["turnBonus",readonly FaceClass[],number]
  | readonly ["draw",Subject|"recipient",number|"normal"|"amount",number]
  | readonly ["drawTo",Subject|"recipient","maxHp"|"hp",number]
  | readonly ["ifHandBelow",Subject|"recipient","hp"|"maxHp"|number,EventBody]
  | readonly ["damage",Subject,Subject,number,"normal"|"fire"|"thunder"]
  | readonly ["take",Subject|"seats","randomHand"|"selected","obtain"|"discard"]
  | readonly ["distribute",number,"all"|"others",number,"freeOrder"?]
  | readonly ["pay",Subject,"single"|"batch"]
  | readonly ["resolveStrike","normal"|"hit"]
  | readonly ["resumeUse","selected"|"original"];

export type EventProgram=Readonly<{
  id:number;key:string;versionKey:string;point:EventPoint;when:readonly EventGuard[];
  preference?:number;body:EventBody;
  title?:string;witness?:string;repeat?:"point";
}>;
type EventSourceBody=readonly EventSourceOp[];
type Recipient=Subject|"recipient";
type EventSourceOp=Exclude<EventInstruction,readonly ["choose"|"judge"|"drawTo"|"ifHandBelow",...unknown[]]>
  | readonly ["choose",Subject,string,Selection,string,EventSourceBody,EventSourceBody]
  | readonly ["judge",readonly Suit[],EventSourceBody,EventSourceBody]
  | readonly ["draw",Recipient,Exclude<Quantity<EventBase|PaidCards>,number>]
  | readonly ["drawTo",Recipient,"maxHp"|"hp"|HandStat,Quantity]
  | readonly ["ifHandBelow",Recipient,"hp"|"maxHp"|Quantity<HandStat>,EventSourceBody];
export type EventSource=Omit<EventProgram,"body">&Readonly<{body:EventSourceBody}>;
export type CompiledEvent=EventProgram & Readonly<{
  blocks:readonly EventBody[];
  record?:RecordChoice;
  allocation?:Readonly<{amount:number;others:boolean}>;
  closing?:Readonly<{tag:string;draw:number;flip:boolean}>;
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
  chooser?:Subject;select?:Selection;canRepeat:boolean;qualified:boolean;
};
type Limit={left:number;allocation?:CompiledEvent["allocation"];bonus?:CompiledEvent["bonus"]};

function participant(x:unknown,s:Scope):Subject{
  const who=member(x,["owner","source"]);
  if(who==="source"&&!s.source)invalid("missing event source");
  return who;
}
function words(x:unknown,s:Scope,empty=false){
  const label=empty&&x===""?"":text(x,96);
  const rest=label.replaceAll("{skill}","").replaceAll(s.costs?"{costs}":"{skill}","")
    .replaceAll(s.judged?"{pip}":"{skill}","").replaceAll(s.judged?"{card}":"{skill}","");
  if(/[{}]/.test(rest))invalid("unbound event label");
  return label;
}
function branch(value:unknown){
  const id=text(value,48);
  if(!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(id))invalid("branch id");
  return id;
}
function arity(a:unknown[],size:number){
  if(a.length!==size)invalid("event arity");
}
function select(input:unknown,s:Scope):Selection{
  const a=list(input,6),op=text(a[0]);
  switch(op){
    case "living":
      arity(a,4);return [op,member(a[1],["all","others"]),integer(a[2],-16,16),integer(a[3],-16,16)];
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
  // Payment belongs only to this branch. Choices and judgement children
  // enter read() with a fresh price scope, even when a parent already paid.
  let paid:number|undefined,claimed=false;
  for(const [index,item] of ops.entries()){
    if(--budget.left<0)invalid("event node budget");
    const a=list(item,7),op=text(a[0]);
    const last=index+1===ops.length;
    const width=(n:number)=>arity(a,n);
    const who=(x:unknown)=>participant(x,s);
    const bound=(x:unknown)=>x==="recipient"&&s.select?.[0]==="living"?"recipient" as const:who(x);
    if(s.point==="recorded"&&op!=="recordChoice")invalid("missing recorded choice");
    switch(op){
      case "recordChoice":
        if(!s.qualified||s.point!=="recorded"||ops.length!==1||depth!==0)invalid("unbound record");
        body.push(compileRecord(a));break;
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
      case "announce":
        width(s.qualified?2:1);
        body.push(s.qualified?[op,branch(a[1])]:[op]);break;
      case "turnOver":
        width(2);
        if(s.point!=="end"||a[1]!=="owner"||!last)invalid("turn over requires a closing owner");
        body.push([op,"owner"]);break;
      case "giveUpTo":{
        width(7);
        if(!s.qualified||s.chooser!=="owner"||s.point!=="injured"||!last||
            a[1]!=="hand"||a[3]!=="others")invalid("unbound hand distribution");
        const template=text(a[5],96);
        if(!template.includes("{n}")||/[{}]/.test(template.replaceAll("{n}","")))invalid("remaining gift label");
        body.push([op,"hand",integer(a[2],1,16),"others",branch(a[4]),template,words(a[6],s)]);break;
      }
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
        const source=member(a[1],["costs","availableCosts","judgement"]);
        if(claimed || (source==="judgement"?!s.judged:
            source==="costs"?!s.costs:s.point!=="injured"||s.costs||s.judged||s.judging))
          invalid("claim provenance");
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
        if(a.length===3&&typeof a[2]==="object"){
          body.push([op,bound(a[1]),...eventDraw(a[2],s.point,paid)]);
          break;
        }
        width(4);
        const n=a[2]==="normal"&&s.point==="replaceDraw"?"normal":
          a[2]==="amount"&&s.point==="injured"?"amount":integer(a[2],0,32);
        body.push([op,bound(a[1]),n,integer(a[3],-16,16)]);break;
      }
      case "drawTo":{
        width(4);
        if(s.point!=="injured"||s.judging||!last)invalid("draw-to continuation");
        const subject=bound(a[1]),goal=handGoal(a[2],subject);
        if(typeof goal==="number")invalid("draw-to stat");
        body.push([op,subject,goal,fixedAmount(a[3],32)]);break;
      }
      case "ifHandBelow":{
        width(4);
        if(!last||s.point!=="injured"||s.judging)invalid("conditional continuation");
        const subject=bound(a[1]),goal=handGoal(a[2],subject);
        const yes=read(a[3],s,budget,depth+1);
        if(!yes.length)invalid("empty condition");
        body.push([op,subject,goal,yes]);break;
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
        if(!last&&(index+2!==ops.length||list(ops[index+1],1)[0]!=="nextPoint"))
          invalid("distribution must finish before continuing");
        if(a.length===5){
          if(a[4]!=="freeOrder"||s.point!=="injured"||s.canRepeat||depth!==1||!last||
              s.select?.[0]!=="button"||s.chooser!=="owner"||index!==1||body[0][0]!=="announce")
            invalid("unbound distribution");
          const amount=integer(a[1],1,16),seats=member(a[2],["all","others"]);
          budget.allocation={amount,others:seats==="others"};
          body.push([op,amount,seats,integer(a[3],-16,16),a[4]]);
        }else{
          width(4);body.push([op,integer(a[1],1,16),member(a[2],["all","others"]),integer(a[3],-16,16)]);
        }
        break;
      case "pay":{
        width(3);
        const target=who(a[1]),mode=member(a[2],["single","batch"]);
        if(paid || target!==s.chooser || !s.select || !(s.select[0]==="cardSeat" ||
            s.select[0]==="price" && (mode==="batch" || s.select[2]===1)))invalid("payment binding");
        paid=s.select[0]==="price"?s.select[2]:1;
        body.push([op,target,mode]);break;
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

// End-of-phase replay certificates are derived from the checked choice.
// The offer has exactly two replies. Settlement may draw a bounded batch,
// then change the owner's orientation. Neither branch can suspend again.
function closingPlan(body:EventBody,witness:unknown){
  const root=body[0];
  if(body.length!==1||root?.[0]!=="choose"||root[1]!=="owner"||root[3][0]!=="button"||root[6].length)
    invalid("closing choice");
  let draw=0,flip=false;
  for(const op of root[5]){
    if(op[0]==="announce")continue;
    if(op[0]==="draw"&&op[1]==="owner"&&typeof op[2]==="number"&&op[3]===0)draw+=op[2];
    else if(op[0]==="turnOver")flip=true;
    else invalid("unaccounted closing effect");
  }
  if(!flip||draw>32)invalid("closing orientation contract");
  return {tag:branch(witness),draw,flip};
}

/** Blocks are immutable subtrees of the validated program. A suspension
 * stores just a block number, never an executable callback. */
export function compileEvents(input:unknown):readonly CompiledEvent[]{
  plainData(input,65536);
  const ids=new Set<number>(),keys=new Set<string>(),tags=new Set<string>();
  const result=list(input,2048).map(row=>{
    const x=object(row);
    const optional=["preference","repeat","title","witness"].filter(k=>Object.hasOwn(x,k));
    object(row,["body","id","key","point","versionKey","when",...optional].sort().join(" "));
    const id=integer(x.id,300000,399999),key=text(x.key),versionKey=text(x.versionKey);
    if(ids.has(id)||keys.has(key)||!/^[a-z][a-z0-9._-]*$/.test(versionKey)||
        key.includes("/")&&!key.startsWith(versionKey+"/"))invalid("event identity");
    ids.add(id);keys.add(key);
    const point=member(x.point,timing),when=choices(x.when,guards,true);
    if(when.some(guard=>guard==="unclaimed"?point!=="judged":point!=="injured"))invalid("unbound event guard");
    const title=x.title===undefined?undefined:text(x.title,48);
    const qualified=/^msgs-[1-9][0-9]*-[a-z0-9-]+\/sk-[1-9][0-9]*$/.test(key);
    if(qualified!==!!title||key.includes("/")&&!qualified)invalid("qualified event identity");
    if(x.repeat!==undefined&&(point!=="injured"||x.repeat!=="point"))invalid("event repetition");
    if((x.witness!==undefined)!==(point==="end")||point==="end"&&!qualified)invalid("event witness");
    const preference=x.preference===undefined?undefined:integer(x.preference,-1,1);
    const budget:Limit={left:128};
    const body=read(x.body,{point,source:when.includes("livingSource"),costs:when.includes("processingCosts"),
      judged:point==="judged",judging:false,canRepeat:point==="injured"&&!x.repeat,qualified},budget);
    if(!body.length)invalid("empty event");
    // A pass consumes exactly one damage point. Restrict the repeating
    // continuation to one owner menu with no effect on the pass branch.
    if(x.repeat&&(body.length!==1||body[0][0]!=="choose"||body[0][1]!=="owner"||body[0][6].length))
      invalid("per-point continuation");
    const receipt=body[0][0]==="recordChoice"?body[0]:undefined;
    if(receipt){
      if(tags.has(receipt[1]))invalid("duplicate evidence channel");
      tags.add(receipt[1]);
    }
    const closing=point==="end"?closingPlan(body,x.witness):undefined;
    if(closing){
      if(tags.has(closing.tag))invalid("duplicate closing witness");
      tags.add(closing.tag);
    }
    const blocks:EventBody[]=[];
    function record(sequence:EventBody){
      blocks.push(sequence);
      for(const op of sequence){
        if(op[0]==="choose"){record(op[5]);record(op[6]);}
        if(op[0]==="judge"){record(op[2]);record(op[3]);}
        if(op[0]==="ifHandBelow")record(op[3]);
      }
    }
    record(body);
    return {id,key,versionKey,point,when,body,blocks,
      ...(title?{title}:{}),...(receipt?{record:receipt}:{}),...(closing?{closing,witness:closing.tag}:{}),...(x.repeat?{repeat:"point" as const}:{}),
      ...(preference===undefined?{}:{preference}),
      ...(budget.allocation?{allocation:budget.allocation}:{}),...(budget.bonus?{bonus:budget.bonus}:{})};
  });
  return freezeData(result);
}
