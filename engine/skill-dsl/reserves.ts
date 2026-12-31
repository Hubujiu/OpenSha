import type {Suit} from "../cards.ts";
import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {checkProgramLayout} from "./channels.ts";

type Base=Readonly<{id:number;key:string;title:string;versionKey:string}>;
export type Ranking=readonly ["hand","min"|"max","all"|"other"];
export type Named=Base&Readonly<{
  trigger:"closing";select:readonly ["unusedName","basic","trick","delay"];put:readonly ["one","owned","private","self"];
  when:readonly ["otherTurn","committed","recordedName"];consume:readonly ["discard","cancelTargets","draw",number];
  priority:string;cues:readonly [string,string]}>;
export type Balance=Base&Readonly<{
  trigger:"afterDamage";compare:readonly ["hand","livingSource"];less:readonly ["drawTo","sourceHand",number,"total"|"batch"];
  more:readonly ["discardAtLeast","hand","sourceHand",number,"damage","source",number];cues:readonly [string,string]}>;
export type Prevention=Base&Readonly<{
  trigger:"beforeHit";choice:readonly ["source","other","optIn"];inspect:readonly ["privateHand","takeAll",Suit,"resume"];
  prevent:readonly ["cancelHit","exclude",Suit,"untilTurnEnd",string];prompt:readonly [string,string];cues:readonly [string,string]}>;
export type Escrow=Base&Readonly<{
  trigger:"playStart";put:readonly ["all","owned","public","other",Suit];when:readonly ["slashDamage","holder","livingSource"];
  claim:readonly ["takeOne","source"];close:readonly ["holderDeath","return","owner"];prompt:string;cues:readonly [string,string,string]}>;
export type Delegation=Base&Readonly<{
  trigger:"targeted";when:readonly ["otherUse","oncePerTarget"];select:Ranking;give:readonly ["draw",number];cues:readonly [string]}>;
export type Alternation=Base&Readonly<{
  trigger:"alternate";select:Ranking;give:readonly ["oncePerPlay","giftOne","damage",number];
  onDeath:readonly ["fill","living",number];receive:readonly ["injuredByOther","optIn","privateHand","giftOne"];
  delayed:readonly ["turnEnd","stillOwned","fill","self",number];cues:readonly [string,string,string,string]}>;
export type ReserveProgram=Named|Balance|Prevention|Escrow|Delegation|Alternation;

function ok(x:unknown):asserts x {if(!x)invalid("reserve");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function ranking(input:unknown){
  const [,dir,scope]=tuple(input,"hand",null,null);
  ok((dir==="min"||dir==="max")&&(scope==="all"||scope==="other"));
}
function cues(input:unknown,n:number){
  const xs=list(input,n);
  ok(xs.length===n&&new Set(xs).size===n&&xs.every(x=>/^[a-z][a-zA-Z0-9_-]*$/.test(text(x,32))));
}
function suit(x:unknown){ok(["♠","♥","♣","♦"].includes(text(x,1)));}
export function compileReserves(input:unknown):readonly ReserveProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),events=new Set<string>(),flags=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1300001,1399999),key=text(p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(p.title,32);
    const token=v+"/"+text(p.trigger);
    ok(!ids.has(id)&&!keys.has(key)&&!events.has(token));
    ids.add(id);keys.add(key);events.add(token);
    switch(p.trigger){
      case "closing":
        object(row,"consume cues id key priority put select title trigger versionKey when");
        tuple(p.select,"unusedName","basic","trick","delay");tuple(p.put,"one","owned","private","self");
        tuple(p.when,"otherTurn","committed","recordedName");
        integer(tuple(p.consume,"discard","cancelTargets","draw",null)[3],1,8);
        text(p.priority,32);cues(p.cues,2);break;
      case "afterDamage":{
        object(row,"compare cues id key less more title trigger versionKey");
        tuple(p.compare,"hand","livingSource");
        const less=tuple(p.less,"drawTo","sourceHand",null,null);
        integer(less[2],1,16);ok(less[3]==="batch"||less[3]==="total");
        const more=tuple(p.more,"discardAtLeast","hand","sourceHand",null,"damage","source",null);
        integer(more[3],1,8);integer(more[6],1,8);cues(p.cues,2);break;
      }
      case "beforeHit":{
        object(row,"choice cues id inspect key prevent prompt title trigger versionKey");
        tuple(p.choice,"source","other","optIn");suit(tuple(p.inspect,"privateHand","takeAll",null,"resume")[2]);
        const op=tuple(p.prevent,"cancelHit","exclude",null,"untilTurnEnd",null);
        suit(op[2]);
        const f=text(op[4],32);
        ok(/^[a-z][a-zA-Z0-9]*\/$/.test(f)&&!flags.has(f));flags.add(f);
        tuple(p.prompt,null,null).forEach(x=>text(x,64));cues(p.cues,2);break;
      }
      case "playStart":
        object(row,"claim close cues id key prompt put title trigger versionKey when");
        suit(tuple(p.put,"all","owned","public","other",null)[4]);tuple(p.when,"slashDamage","holder","livingSource");
        tuple(p.claim,"takeOne","source");tuple(p.close,"holderDeath","return","owner");
        text(p.prompt,48);cues(p.cues,3);break;
      case "targeted":
        object(row,"cues give id key select title trigger versionKey when");
        tuple(p.when,"otherUse","oncePerTarget");ranking(p.select);
        integer(tuple(p.give,"draw",null)[1],1,8);cues(p.cues,1);break;
      case "alternate":
        object(row,"cues delayed give id key onDeath receive select title trigger versionKey");
        ranking(p.select);integer(tuple(p.give,"oncePerPlay","giftOne","damage",null)[3],1,8);
        integer(tuple(p.onDeath,"fill","living",null)[2],1,16);
        tuple(p.receive,"injuredByOther","optIn","privateHand","giftOne");
        integer(tuple(p.delayed,"turnEnd","stillOwned","fill","self",null)[4],1,16);
        cues(p.cues,4);break;
      default:invalid("reserve event");
    }
  }
  return checkProgramLayout<ReserveProgram>(freezeData(JSON.parse(JSON.stringify(input))));
}

export function reserveOperations(a:ReserveProgram){
  const names=["ask","announce"];
  switch(a.trigger){
    case "closing":names.push("selectCards","deposit","recordName","cancelTargets","draw");break;
    case "afterDamage":names.push("compareHands","draw","selectCards","payCards","damage");break;
    case "beforeHit":names.push("inspectOptIn","take","suitException","preventFrom");break;
    case "playStart":names.push("selectTargets","deposit","postAll","claimOne","returnOnDeath");break;
    case "targeted":names.push("rankHands","selectTargets","draw");break;
    case "alternate":names.push("rankHands","selectTargets","selectCards","giftCards","alternate","damage","killCredit",
      "inspectOptIn","watchPossession","draw");break;
  }
  return names.sort();
}
