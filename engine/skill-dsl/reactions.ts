import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Identity=Readonly<{id:number;key:string;versionKey:string;title:string}>;
export type Family="basic"|"trick"|"equipment";
export type Outcome=readonly ["draw","living",number,(readonly ["linked",number,string])?]|
  readonly ["discard","zones","blindOther"]|readonly ["damage","other",number];
export type Branch=readonly [cue:string,prompt:string,body:Outcome];
export type Fresh=Identity&Readonly<{on:"freshSuit";record:readonly ["single","effective","use","ownPlay"];
  release:"afterUse";cases:readonly (readonly [number,...Branch])[]}>;
export type Bond=Identity&Readonly<{on:"opening";select:readonly ["link","other","required"];
  watch:readonly ["mirror","actual","damage","heal","oncePerEvent"];cues:readonly [string,string,string]}>;
export type Test=Identity&Readonly<{on:"injuredPoint";after:"rescue";check:readonly ["judge","effective",string];
  black:Branch;red:Branch}>;
export type Cancel=Identity&Readonly<{on:"targeted";match:readonly ["trick","originalTargets",number];prompt:string;
  body:readonly [readonly ["cancel","self"],readonly ["announce",string],readonly ["draw","owner",number]]}>;
export type Restriction=Identity&Readonly<{on:"injured";after:"rescue";
  select:readonly ["family","basic","trick","equipment"];restrict:readonly ["source","hand","use","reply","discard","turnEnd"]}>;
export type ReactionProgram=Fresh|Bond|Test|Cancel|Restriction;

function ok(x:unknown):asserts x {if(!x)invalid("reaction");}
function tuple(input:unknown,...pattern:(string|number|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function cue(value:unknown){ok(/^[a-z][a-zA-Z0-9_-]*$/.test(text(value,32)));}
function branch(x:unknown,canLink:boolean){
  const [name,prompt,op]=tuple(x,null,null,null);
  cue(name);text(prompt,48);
  const body=list(op,4);
  switch(body[0]){
    case "draw":
      ok((body.length===3||canLink&&body.length===4)&&body[1]==="living");
      integer(body[2],1,8);
      if(body.length===4){
        const [,amount,extra]=tuple(body[3],"linked",null,null);
        integer(amount,1,8);cue(extra);
      }
      break;
    case "damage":integer(tuple(body,"damage","other",null)[2],1,8);break;
    case "discard":tuple(body,"discard","zones","blindOther");break;
    default:invalid("reaction operation");
  }
}
export function compileReactions(input:unknown):readonly ReactionProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),events=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1200001,1299999),key=text(p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(p.title,32);
    const token=v+"/"+text(p.on);
    ok(!ids.has(id)&&!keys.has(key)&&!events.has(token));
    ids.add(id);keys.add(key);events.add(token);
    switch(p.on){
      case "freshSuit":{
        object(row,"cases id key on record release title versionKey");
        tuple(p.record,"single","effective","use","ownPlay");ok(p.release==="afterUse");
        const rows=list(p.cases,4);
        ok(rows.length);
        let prev=0;
        for(const x of rows){
          const [n,...op]=tuple(x,null,null,null,null);
          prev=integer(n,prev+1,4);
          branch(op,false);
        }
        break;
      }
      case "opening":
        object(row,"cues id key on select title versionKey watch");
        tuple(p.select,"link","other","required");tuple(p.watch,"mirror","actual","damage","heal","oncePerEvent");
        tuple(p.cues,null,null,null).forEach(cue);break;
      case "injuredPoint":
        object(row,"after black check id key on red title versionKey");
        ok(p.after==="rescue");cue(tuple(p.check,"judge","effective",null)[2]);
        branch(p.black,true);branch(p.red,true);break;
      case "targeted":{
        object(row,"body id key match on prompt title versionKey");
        integer(tuple(p.match,"trick","originalTargets",null)[2],2,10);
        text(p.prompt,48);
        const [remove,say,draw]=tuple(p.body,null,null,null);
        tuple(remove,"cancel","self");cue(tuple(say,"announce",null)[1]);
        integer(tuple(draw,"draw","owner",null)[2],1,8);break;
      }
      case "injured":
        object(row,"after id key on restrict select title versionKey");
        ok(p.after==="rescue");tuple(p.select,"family","basic","trick","equipment");
        tuple(p.restrict,"source","hand","use","reply","discard","turnEnd");break;
      default:invalid("reaction event");
    }
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}

export function bindReactions(data:readonly ReactionProgram[]){
  const xs=compileReactions(data);
  const linked=new Set(xs.filter(x=>x.on==="opening").map(x=>x.versionKey));
  for(const x of xs)if(x.on==="injuredPoint"&&[x.red,x.black].some(([, ,op])=>op[0]==="draw"&&op[3])&&
      !linked.has(x.versionKey))invalid("unbound seat reference");
  return xs;
}

export function reactionOperations(a:ReactionProgram){
  const names=new Set(["ask","announce"]);
  function add(op:Outcome){
    names.add("selectTargets");
    names.add(op[0]==="discard"?"discardZone":op[0]);
    if(op[0]==="draw"&&op[3])names.add("linkedCount");
  }
  switch(a.on){
    case "freshSuit":names.add("firstSuit");names.add("afterUse");for(const row of a.cases)add(row[3]);break;
    case "opening":names.add("linkSeat");names.add("mirrorActual");names.add("selectTargets");break;
    case "injuredPoint":names.add("nextPoint");names.add("judge");names.add("effectiveColor");add(a.red[2]);add(a.black[2]);break;
    case "targeted":names.add("originalTargets");names.add("cancelSelf");names.add("draw");break;
    case "injured":names.add("familyChoice");names.add("restrictHand");break;
  }
  return [...names].sort();
}
