import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string;cue:string}>;
export type PhasePrice=Readonly<{
  skip:readonly ("judge"|"draw"|"play"|"discard")[];
  reply:"allow"|"block";label:string;cue:string;
}>;
export type PhaseExchange=Base&Readonly<{
  phaseCost:"exchange";at:"prepare";
  choose:readonly ["optional","subset","ordered",string];
  prices:readonly PhasePrice[];overlap:"turnOver"|"reject";
  target:readonly ["other","legal","anyDistance","excludePrevious"|"allowPrevious"];
  use:readonly ["virtual",readonly ("杀"|"火杀"|"雷杀")[],"preserveAttackQuota",string];
}>;
export type Settlement=Base&Readonly<{
  phaseCost:"settle";at:"end";
  when:readonly ["damageDealt","ownTurn","atLeast","hp",number];
  choose:readonly ["optional",string];then:readonly ["recover",number,"restore"];
}>;
export type PhaseProgram=PhaseExchange|Settlement;
function check(ok:unknown):asserts ok{if(!ok)invalid("phase price or settlement");}
function tuple(x:unknown,...pattern:(string|null)[]){
  const row=list(x,pattern.length);
  check(row.length===pattern.length&&pattern.every((v,i)=>v===null||v===row[i]));
  return row;
}
function subset(x:unknown,allowed:string[]){
  const row=list(x,allowed.length);
  check(row.length&&new Set(row).size===row.length&&row.every(k=>allowed.includes(text(k,16))));
  return row;
}
function cue(x:unknown){const s=text(x,32);check(/^[a-z][a-zA-Z0-9-]*$/.test(s));return s;}
export function compilePhaseCosts(input:unknown):readonly PhaseProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),points=new Set<string>();
  for(const raw of list(input,256)){
    const a=object(raw),id=integer(a.id,2000001,2099999),v=text(a.versionKey),key=text(a.key);
    check(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    const point=v+"/"+text(a.at,16),base=cue(a.cue);
    text(a.title,32);
    check(!ids.has(id)&&!keys.has(key)&&!points.has(point));
    ids.add(id);keys.add(key);points.add(point);
    if(a.phaseCost==="exchange"){
      object(a,"at choose cue id key overlap phaseCost prices target title use versionKey");
      check(a.at==="prepare"&&(a.overlap==="turnOver"||a.overlap==="reject"));
      text(tuple(a.choose,"optional","subset","ordered",null)[3],48);
      const previous=tuple(a.target,"other","legal","anyDistance",null)[3];
      check(previous==="excludePrevious"||previous==="allowPrevious");
      const use=tuple(a.use,"virtual",null,"preserveAttackQuota",null);
      subset(use[1],["杀","火杀","雷杀"]);text(use[3],48);
      const prices=list(a.prices,5),branches=new Set([base]),labels=new Set<string>(),groups=new Set<string>();
      check(prices.length);
      for(const price of prices){
        const p=object(price,"cue label reply skip");
        const group=[...subset(p.skip,["judge","draw","play","discard"])].sort().join("/");
        const label=text(p.label,32),branch=cue(p.cue);
        check((p.reply==="allow"||p.reply==="block")&&!branches.has(branch)&&!labels.has(label)&&!groups.has(group));
        branches.add(branch);labels.add(label);groups.add(group);
      }
    }else if(a.phaseCost==="settle"){
      object(a,"at choose cue id key phaseCost then title versionKey when");
      check(a.at==="end");
      integer(tuple(a.when,"damageDealt","ownTurn","atLeast","hp",null)[4],1,10);
      text(tuple(a.choose,"optional",null)[1],48);
      integer(tuple(a.then,"recover",null,"restore")[1],1,10);
    }else invalid("unknown phase cost");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function phaseCostOperations(a:PhaseProgram){
  const ops=a.phaseCost==="exchange"?
    ["ask","phaseSubset","skipUnion","overlapCost","selectTargets","nextOpponent","orderedAttack","announce"]:
    ["ask","turnDamage","healthThreshold","heal","restoreStatus","announce"];
  return ops.sort();
}
