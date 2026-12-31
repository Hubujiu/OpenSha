import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
type Benefit=readonly ["draw"|"heal",number,string,string];
export type Distinct=Base&Readonly<{
  suitRule:"distinct";at:"discardEnd";count:readonly ["phaseScraps","distinct",number];
  options:readonly Benefit[];
}>;
export type Payment=Base&Readonly<{
  suitRule:"payment";at:"play";select:readonly ["living","includingSelf"|"other","onceEach",string];
  pay:readonly ["target","hand","discardOne",string];
  prohibit:readonly ["owner","printedSuit","use","turn",string];
  when:readonly ["paidSuit",number,"turnOverOwner","loseHpTarget",number,string];
  again:readonly ["playableHand","unusedTarget"];
}>;
export type SuitProgram=Distinct|Payment;
function check(ok:unknown):asserts ok{if(!ok)invalid("printed suit program");}
function tuple(x:unknown,...pattern:(string|null)[]){
  const row=list(x,pattern.length);
  check(row.length===pattern.length&&pattern.every((v,i)=>v===null||v===row[i]));
  return row;
}
function cues(values:unknown[]){
  check(new Set(values).size===values.length&&values.every(v=>/^[a-z][a-zA-Z0-9-]*$/.test(text(v,32))));
}
export function compileSuits(input:unknown):readonly SuitProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw),id=integer(a.id,2200001,2299999),v=text(a.versionKey),key=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    const point=v+"/"+text(a.at,24);
    text(a.title,32);
    check(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.suitRule==="distinct"){
      object(a,"at count id key options suitRule title versionKey");
      check(a.at==="discardEnd");
      integer(tuple(a.count,"phaseScraps","distinct",null)[2],1,4);
      const options=list(a.options,2),seen=new Set<string>();
      check(options.length>0);
      cues(options.map(b=>{
        const [op,n,label,branch]=tuple(b,null,null,null,null);
        check((op==="draw"||op==="heal")&&!seen.has(op));
        seen.add(op);integer(n,1,9);text(label,48);
        return branch;
      }));
    }else if(a.suitRule==="payment"){
      object(a,"again at id key pay prohibit select suitRule title versionKey when");
      check(a.at==="play");
      const select=tuple(a.select,"living",null,"onceEach",null);
      check(select[1]==="includingSelf"||select[1]==="other");text(select[3],48);
      text(tuple(a.pay,"target","hand","discardOne",null)[3],48);
      const lock=tuple(a.prohibit,"owner","printedSuit","use","turn",null);
      const hit=tuple(a.when,"paidSuit",null,"turnOverOwner","loseHpTarget",null,null);
      integer(hit[1],0,3);integer(hit[4],1,9);
      cues([lock[4],hit[5]]);
      tuple(a.again,"playableHand","unusedTarget");
    }else invalid("unknown suit rule");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function suitOperations(a:SuitProgram){
  return a.suitRule==="distinct"?
    ["phaseScraps","distinctSuits","ask","announce",...a.options.map(row=>row[0])].sort():
    ["ask","selectTargets","unusedTarget","discardFromHand","blockSuit","penalizeSuit",
      "loseHp","playableHand","announce"].sort();
}
