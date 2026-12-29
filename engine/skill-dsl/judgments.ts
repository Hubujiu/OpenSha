import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
export type PaidJudgment=Base&Readonly<{
  judgmentRule:"paid";at:"play";observe:readonly ["turn","usedOrDiscarded","delayAsTrick"];
  price:readonly ["oneHand","unusedFamily",string];
  choose:readonly ["wounded","includingSelf"|"other",string];
  judge:readonly ["target","afterReplacements","effective",string];
  reward:readonly ["black"|"red","drawTarget","lostHP"|number,"excludeTurn",string];
  fallback:readonly ["turnOverOwner",string];
}>;
export type Orientation=Base&Readonly<{
  judgmentRule:"orientation";at:"afterStatus";
  listen:readonly (readonly ["flip"|"link","either"|"on"|"off",string])[];
  grant:readonly ["optional","eventSeat","draw",number,string];
}>;
export type JudgmentProgram=PaidJudgment|Orientation;
function check(ok:unknown):asserts ok{if(!ok)invalid("judgment or orientation program");}
function tuple(x:unknown,...pattern:(string|null)[]){
  const row=list(x,pattern.length);
  check(row.length===pattern.length&&pattern.every((v,i)=>v===null||v===row[i]));
  return row;
}
function cues(values:unknown[]){
  check(new Set(values).size===values.length&&values.every(v=>/^[a-z][a-zA-Z0-9-]*$/.test(text(v,32))));
}
export function compileJudgments(input:unknown):readonly JudgmentProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw),id=integer(a.id,2300001,2399999),v=text(a.versionKey),key=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    const point=v+"/"+text(a.at,24);
    text(a.title,32);
    check(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.judgmentRule==="paid"){
      object(a,"at choose fallback id judge judgmentRule key observe price reward title versionKey");
      check(a.at==="play");
      tuple(a.observe,"turn","usedOrDiscarded","delayAsTrick");
      text(tuple(a.price,"oneHand","unusedFamily",null)[2],48);
      const choose=tuple(a.choose,"wounded",null,null);
      check(choose[1]==="includingSelf"||choose[1]==="other");text(choose[2],48);
      const judge=tuple(a.judge,"target","afterReplacements","effective",null);
      const reward=tuple(a.reward,null,"drawTarget",null,"excludeTurn",null);
      check(reward[0]==="black"||reward[0]==="red");
      if(reward[2]!=="lostHP")integer(reward[2],1,9);
      cues([judge[3],reward[4],tuple(a.fallback,"turnOverOwner",null)[1]]);
    }else if(a.judgmentRule==="orientation"){
      object(a,"at grant id judgmentRule key listen title versionKey");
      check(a.at==="afterStatus");
      const items=list(a.listen,2),seen=new Set<string>();
      check(items.length>0);
      cues(items.map(x=>{
        const [kind,state,branch]=tuple(x,null,null,null);
        check((kind==="flip"||kind==="link")&&!seen.has(kind));
        seen.add(kind);
        check(state==="either"||state==="on"||state==="off");
        return branch;
      }));
      const grant=tuple(a.grant,"optional","eventSeat","draw",null,null);
      integer(grant[3],1,9);text(grant[4],48);
    }else invalid("unknown judgment clause");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function judgmentOperations(a:JudgmentProgram){
  return (a.judgmentRule==="paid"?
    ["recordFamily","unusedFamily","selectCards","payCards","selectTargets","woundedSeat","openJudgment",
      "replaceJudgment","finalColor","drawJudgment","excludeSeat","turnOnFailure","ask","draw","announce"]:
    ["orientationEvent","reserveStatus","consumeStatus","grantStatusDraw","ask","draw","announce"]).sort();
}
