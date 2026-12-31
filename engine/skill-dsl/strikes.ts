import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string;at:"designated"}>;
export type Plan=Readonly<{label:string;cue:string;reward:
  readonly ["obtain","handOrEquipment",string]|readonly ["draw",number]}>;
export type Contest=Base&Readonly<{
  strike:"eachTarget";apply:readonly ["noDodge","muteNonlocked","turnEnd"];
  contest:readonly ["sealed",string,string,string];plans:readonly Plan[];
}>;
export type Marks=Base&Readonly<{
  strike:"onlyTarget";filter:readonly ["weaponless","elemental","normal"];
  record:readonly ["use","otherTarget","singleMaterial","uniqueSuit"];
  reveal:readonly ["top","minus",number,"matchBonus",number];
  deny:readonly ["matchingSuit","thisTarget","thisUse"];expire:"afterAcceptedUse";cue:string;
}>;
export type StrikeProgram=Contest|Marks;
function ok(value:unknown):asserts value {if(!value)invalid("targeted attack program");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function cue(input:unknown){
  const value=text(input,32);ok(/^[a-z][a-zA-Z0-9-]*$/.test(value));return value;
}
export function compileStrikes(input:unknown):readonly StrikeProgram[]{
  plainData(input);
  const ids=new Set<number>(),versions=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1600001,1699999),key=text(p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(p.title,32);ok(p.at==="designated"&&!ids.has(id)&&!versions.has(v));
    ids.add(id);versions.add(v);
    if(p.strike==="eachTarget"){
      object(row,"apply at contest id key plans strike title versionKey");
      tuple(p.apply,"noDodge","muteNonlocked","turnEnd");
      const prompt=tuple(p.contest,"sealed",null,null,null);
      text(prompt[1],32);text(prompt[2],32);
      const cues=new Set([cue(prompt[3])]),labels=new Set<string>();
      const plans=list(p.plans,6);ok(plans.length>=2);
      for(const plan of plans){
        const a=object(plan,"cue label reward"),label=text(a.label,64),tag=cue(a.cue);
        ok(!cues.has(tag)&&!labels.has(label));cues.add(tag);labels.add(label);
        const reward=list(a.reward,3);
        if(reward[0]==="draw")integer(tuple(reward,"draw",null)[1],1,20);
        else text(tuple(reward,"obtain","handOrEquipment",null)[2],32);
      }
    }else if(p.strike==="onlyTarget"){
      object(row,"at cue deny expire filter id key record reveal strike title versionKey");
      tuple(p.filter,"weaponless","elemental","normal");
      tuple(p.record,"use","otherTarget","singleMaterial","uniqueSuit");
      const reveal=tuple(p.reveal,"top","minus",null,"matchBonus",null);
      integer(reveal[2],0,3);integer(reveal[4],1,4);
      tuple(p.deny,"matchingSuit","thisTarget","thisUse");
      ok(p.expire==="afterAcceptedUse");cue(p.cue);
    }else invalid("unknown attack scope");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}

export function strikeOperations(a:StrikeProgram){
  const ops=["announce","ask","bindTarget"];
  if(a.strike==="eachTarget"){
    ops.push("sealPlan","counterPlan","silenceSeat","denyEvade");
    if(a.plans.some(p=>p.reward[0]==="obtain"))ops.push("opaqueTake","take");
    if(a.plans.some(p=>p.reward[0]==="draw"))ops.push("draw");
  }else ops.push("recordSuit","normalizeStrike","reserveReveal","matchBonus","denySuit","expireSuits");
  return ops.sort();
}
