import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string}>;
export type Cell=
  readonly ["damage","owner"|"other","owner"|"anonymous",number,"draw",number,string]|
  readonly ["obtain","handEquipmentDelay","giveBackUpTo",number,string,string]|
  readonly ["give","other",number,"orSkipNextDraw",string,string];
export type Matrix=Base&Readonly<{
  decision:"matrix";at:"play";limit:"phase";target:readonly ["other","living",string];
  select:readonly ["sealed",string];orders:readonly string[];answers:readonly string[];
  cells:readonly (readonly Cell[])[];
}>;
export type Face=Base&Readonly<{
  decision:"face";at:"beforePayment";when:readonly ["hpEquals",number];
  replace:readonly [string,string];announce:readonly ["singlePrinted",...string[]];cue:string;
}>;
export type DecisionProgram=Matrix|Face;
function ok(value:unknown):asserts value {if(!value)invalid("decision program");}
function tuple(input:unknown,...pattern:(string|null)[]){
  const xs=list(input,pattern.length);
  ok(xs.length===pattern.length&&pattern.every((x,i)=>x===null||x===xs[i]));
  return xs;
}
function labels(input:unknown){
  const xs=list(input,6).map(v=>text(v,32));
  ok(xs.length>=2&&new Set(xs).size===xs.length);
  return xs;
}
function cue(input:unknown,seen:Set<string>){
  const v=text(input,32);ok(/^[a-z][a-zA-Z0-9-]*$/.test(v)&&!seen.has(v));seen.add(v);
}
function checkCell(input:unknown,seen:Set<string>){
  const xs=list(input,7);
  if(xs[0]==="damage"){
    tuple(xs,"damage",null,null,null,"draw",null,null);
    ok(xs[1]==="other"||xs[1]==="owner");
    ok(xs[2]==="owner"||xs[2]==="anonymous");
    integer(xs[3],1,5);integer(xs[5],1,20);cue(xs[6],seen);
  }else if(xs[0]==="obtain"){
    tuple(xs,"obtain","handEquipmentDelay","giveBackUpTo",null,null,null);
    integer(xs[3],1,10);text(xs[4],64);cue(xs[5],seen);
  }else{
    tuple(xs,"give","other",null,"orSkipNextDraw",null,null);
    integer(xs[2],1,10);cue(xs[4],seen);cue(xs[5],seen);
  }
}
export function compileDecisions(input:unknown):readonly DecisionProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),events=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1700001,1799999),key=text(p.key);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(key.slice(v.length+1)));
    text(p.title,32);
    const event=v+"/"+text(p.at),seen=new Set<string>();
    ok(!ids.has(id)&&!keys.has(key)&&!events.has(event));
    ids.add(id);keys.add(key);events.add(event);
    if(p.decision==="matrix"){
      object(p,"answers at cells decision id key limit orders select target title versionKey");
      ok(p.at==="play"&&p.limit==="phase");
      text(tuple(p.target,"other","living",null)[2],64);
      text(tuple(p.select,"sealed",null)[1],32);
      const orders=labels(p.orders),answers=labels(p.answers);
      const rows=list(p.cells,orders.length);ok(rows.length===orders.length);
      for(const row of rows){
        const cells=list(row,answers.length);ok(cells.length===answers.length);
        for(const cell of cells)checkCell(cell,seen);
      }
    }else if(p.decision==="face"){
      object(p,"announce at cue decision id key replace title versionKey when");
      ok(p.at==="beforePayment");
      integer(tuple(p.when,"hpEquals",null)[1],1,9);
      const [from,to]=tuple(p.replace,null,null);
      const forms=["杀","火杀","雷杀","闪","桃","酒"];
      ok(forms.includes(text(from))&&forms.includes(text(to))&&from!==to);
      const aliases=list(p.announce,4);
      ok(aliases[0]==="singlePrinted"&&aliases[1]===to&&new Set(aliases).size===aliases.length&&
        aliases.slice(2).every(name=>to==="杀"&&(name==="火杀"||name==="雷杀")));
      cue(p.cue,seen);
    }else invalid("unknown decision form");
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}

export function decisionOperations(a:DecisionProgram){
  const ops=["announce"];
  if(a.decision==="matrix"){
    ops.push("ask","sealedMatrix","selectTargets","usageFlag");
    const kinds=new Set(a.cells.flatMap(row=>row.map(c=>c[0])));
    if(kinds.has("damage"))ops.push("assignDamage","damage","draw");
    if(kinds.has("obtain"))ops.push("blindSource","take","returnLimit","giftCards");
    if(kinds.has("give"))ops.push("deferDraw","giftCards");
  }else ops.push("conditionalFace","singlePrinted");
  return [...new Set(ops)].sort();
}
