import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;key:string;versionKey:string;title:string;cue:string}>;
type Limit=readonly ["phase"]|readonly ["recipient",string];
type Standard=Readonly<{
  payment:readonly ["rankSum","owned",number]|readonly ["single","hand","attack"];
  target:"other";delivery:"each"|"batch";
  reward:readonly ["heal","recipient",number]|readonly ["trackUse","printed","throughRecipientEnd",readonly ["draw","owner",number]];
}>;
type Inspection=Readonly<{
  payment:readonly ["absentNames","hand","attackFamily"];target:"inspectOther";delivery:"batch";
  reward:readonly ["refill","distinctNames","optional"];
}>;
export type GiftAction=Base&Readonly<{trigger:"activate";limit:Limit}>&(Standard|Inspection);
export type GiftRequest=Base&Readonly<{
  trigger:"phase";phase:"play"|"discard";minimum:number;select:"otherOwned";
  before:readonly ["obtain","hiddenHandOrEquipment"]|readonly ["reveal","hand"];
  transfer:readonly ["giveExact","owner"|"target","owner"|"target","hpOrAvailable"|number,"owned"];
}>;
export type GiftClose=Base&Readonly<{
  trigger:"close";watch:readonly ["discard","turnSeat","thisTurn"];payment:readonly ["select","stillDiscarded",1];
  reward:readonly ["return","turnSeat",readonly ["mayUse","samePhysical","ignoreAttackCount"]];
}>;
export type GiftStart=Base&Readonly<{trigger:"deal";body:readonly (readonly ["draw"|"handLimit","maxHp"])[]}>;
export type GiftProgram=GiftAction|GiftRequest|GiftClose|GiftStart;

function ok(x:unknown):asserts x {if(!x)invalid("gift plan");}
function tuple(input:unknown,...pattern:(string|number|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function action(row:unknown,flags:Set<string>){
  const p=object(row,"cue delivery id key limit payment reward target title trigger versionKey");
  const l=list(p.limit,2);
  if(l[0]==="phase")ok(l.length===1);
  else{
    const flag=text(l[1],32);
    ok(l.length===2&&l[0]==="recipient"&&/^[\p{L}]+\/$/u.test(flag)&&!flags.has(flag));
    flags.add(flag);
  }
  if(p.target==="inspectOther"){
    ok(l[0]==="phase"&&p.delivery==="batch");
    tuple(p.payment,"absentNames","hand","attackFamily");
    tuple(p.reward,"refill","distinctNames","optional");
    return;
  }
  ok(p.target==="other"&&(p.delivery==="each"||p.delivery==="batch"));
  const pay=list(p.payment,3);
  if(pay[0]==="rankSum"){
    tuple(pay,"rankSum","owned",null);
    integer(pay[2],1,30);
  }else tuple(pay,"single","hand","attack");
  const r=list(p.reward,4);
  if(r[0]==="heal"){
    tuple(r,"heal","recipient",null);integer(r[2],1,8);
  }else{
    tuple(r,"trackUse","printed","throughRecipientEnd",null);
    integer(tuple(r[3],"draw","owner",null)[2],1,8);
  }
}
function request(row:unknown){
  const p=object(row,"before cue id key minimum phase select title transfer trigger versionKey");
  ok((p.phase==="play"||p.phase==="discard")&&p.select==="otherOwned");
  integer(p.minimum,0,162);
  const before=list(p.before,2);
  if(before[0]==="reveal")tuple(before,"reveal","hand");
  else tuple(before,"obtain","hiddenHandOrEquipment");
  const op=tuple(p.transfer,"giveExact",null,null,null,"owned");
  ok(op[1]==="owner"&&op[2]==="target"||op[1]==="target"&&op[2]==="owner");
  if(op[3]!=="hpOrAvailable")integer(op[3],1,162);
}
export function compileGifts(input:unknown):readonly GiftProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),triggers=new Set<string>(),flags=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1100001,1199999),key=text(p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(p.title,32);ok(/^[a-z][a-zA-Z0-9_-]*$/.test(text(p.cue,32)));
    const token=v+"/"+text(p.trigger)+(p.trigger==="phase"?"/"+text(p.phase):"");
    ok(!ids.has(id)&&!keys.has(key)&&!triggers.has(token));
    ids.add(id);keys.add(key);triggers.add(token);
    switch(p.trigger){
      case "activate":action(row,flags);break;
      case "phase":request(row);break;
      case "deal":{
        object(row,"body cue id key title trigger versionKey");
        const ops=list(p.body,2),seen=new Set();
        ok(ops.length>0);
        for(const op of ops){
          const [name]=tuple(op,null,"maxHp");
          ok((name==="draw"||name==="handLimit")&&!seen.has(name));seen.add(name);
        }
        break;
      }
      case "close":
        object(row,"cue id key payment reward title trigger versionKey watch");
        tuple(p.watch,"discard","turnSeat","thisTurn");
        tuple(p.payment,"select","stillDiscarded",1);
        tuple(tuple(p.reward,"return","turnSeat",null)[2],"mayUse","samePhysical","ignoreAttackCount");
        break;
      default:invalid("gift trigger");
    }
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function giftOperations(a:GiftProgram){
  const ops=new Set(["announce"]);
  if(a.trigger==="deal"){
    for(const [op] of a.body)ops.add(op==="draw"?"dealByCap":"limitByCap");
  }else{
    ops.add("ask");ops.add("selectCards");
    if(a.trigger==="close"){
      ops.add("discardHistory");ops.add("returnDiscard");ops.add("mayUsePhysical");
    }else{
      ops.add("selectTargets");ops.add("giftCards");
      if(a.trigger==="phase"){
        ops.add(a.before[0]==="reveal"?"revealHand":"blindOrGear");ops.add("giveExact");
      }else{
        ops.add("usageFlag");
        if(a.target==="inspectOther"){ops.add("inspectHand");ops.add("absentNames");ops.add("distinctRefill");}
        else{
          ops.add(a.payment[0]==="single"?"singleAttack":"rankSum");
          ops.add(a.reward[0]==="trackUse"?"trackUse":"heal");
        }
      }
    }
  }
  return [...ops].sort();
}
