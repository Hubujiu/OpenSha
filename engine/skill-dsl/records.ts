import {integer,invalid,list,text} from "./data.ts";

export type Evidence="actualDamage"|"discardLoss"|"closing";
export type RecordOp=
  | readonly ["sampleOwned","recipient"]
  | readonly ["moveCard","recipient","owner"]
  | readonly ["revealCard","owner"]
  | readonly ["useEquipment","owner"]
  | readonly ["announce",string]
  | readonly ["shield","recipient",1]
  | readonly ["schedule","ownClose","nextRecipientClose",readonly ["matchHand","owner","recipient",number,string]];
export type RecordChoice=readonly ["recordChoice",Evidence,"others"|"nonParticipants","any"|"obtainable",
  string,string|null,readonly RecordOp[]];

function member<const T extends string>(x:unknown,values:readonly T[]):T{
  if(typeof x!=="string"||!values.includes(x as T))invalid("record selector");
  return x as T;
}
export function compileRecord(raw:unknown):RecordChoice{
  const args=list(raw,7);
  if(args.length!==7||args[0]!=="recordChoice")invalid("record arity");
  const evidence=member(args[1],["actualDamage","discardLoss","closing"]);
  const filter=member(args[2],["others","nonParticipants"]),pool=member(args[3],["any","obtainable"]);
  if(filter==="nonParticipants"&&evidence!=="actualDamage")invalid("unbound source exclusion");
  const body:RecordOp[]=[],rows=list(args[6],16),seen=new Set<string>();
  let card:"absent"|"sampled"|"owned"|"revealed"|"used"="absent";
  for(const [index,item] of rows.entries()){
    const op=list(item,4),name=text(op[0]);
    if(seen.has(name))invalid("repeated record operation");
    seen.add(name);
    if(name==="announce"&&op.length===2){
      const branch=text(op[1],48);
      if(!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(branch))invalid("record branch");
      body.push([name,branch]);
    }else if(name==="sampleOwned"&&op.length===2&&op[1]==="recipient"&&pool==="obtainable"){
      card="sampled";body.push([name,op[1]]);
    }else if(name==="moveCard"&&op.length===3&&op[1]==="recipient"&&op[2]==="owner"&&card==="sampled"){
      card="owned";body.push([name,op[1],op[2]]);
    }else if(name==="revealCard"&&op.length===2&&op[1]==="owner"&&card==="owned"){
      card="revealed";body.push([name,op[1]]);
    }else if(name==="useEquipment"&&op.length===2&&op[1]==="owner"&&card==="revealed"&&index===rows.length-1){
      card="used";body.push([name,op[1]]);
    }else if(name==="shield"&&op.length===3&&op[1]==="recipient"){
      if(op[2]!==1)invalid("shield unit");
      body.push([name,op[1],op[2]]);
    }else if(name==="schedule"&&op.length===4&&op[1]==="ownClose"&&op[2]==="nextRecipientClose"){
      const action=list(op[3],5);
      if(action.length!==5||action[0]!=="matchHand"||action[1]!=="owner"||action[2]!=="recipient")
        invalid("scheduled action");
      body.push([name,op[1],op[2],[action[0],action[1],action[2],integer(action[3],1,162),text(action[4],48)]]);
    }else invalid("unbound record operation");
  }
  // A closed wire channel may only assert effects covered by its independent
  // receipt. An observed damage packet owns its sample locally, through the
  // immediate-use check. The other two channels cannot read a private card.
  if(!seen.has("announce")||seen.size<2||
    evidence==="actualDamage"&&(card!=="used"||seen.has("schedule")||seen.has("shield"))||
    evidence!=="actualDamage"&&(pool!=="any"||card!=="absent"||
      seen.has("schedule")!==(evidence==="closing")||seen.has("shield")!==(evidence==="discardLoss")))
    invalid("record evidence coverage");
  const pass=args[5]===null?null:text(args[5],48);
  if(pass===null&&evidence!=="actualDamage")invalid("unverified required selection");
  return ["recordChoice",evidence,filter,pool,text(args[4],48),pass,body];
}

export function recordOperations(r:RecordChoice):string[]{
  const names=new Set(["recordChoice","selectTargets"]);
  for(const op of r[6]){
    names.add(op[0]);
    if(op[0]==="schedule")for(const k of [op[3][0],"draw","selectCards","payCards"])names.add(k);
  }
  return [...names];
}
