import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
import {catalog} from "../generated.ts";

/** v3 adds side-effect-free clauses over a deliberately small observation.
 * A clause cannot see a Game, a physical ID, or other players' hidden cards.
 * Each field is a disjunction. Different fields are conjoined. */
const faces=[...new Set<string>(catalog.map(row=>row[0]))];
const domains={
  zone:["hand","storage","equipment"],
  color:["red","black"],suit:["♠","♥","♣","♦"],printedColor:["red","black"],
  face:faces,shape:["attack","challenge","trick","other"],window:["rescue","other"],
  turn:["own","other"],hand:["empty","nonempty"],lord:["yes","no"],
  other:["yes","no"],faction:["魏","蜀","吴","群","hidden"],
  request:["evade","duel"],need:["evade","slash","playSlash"],
  attacked:["yes","no"],phase:["discard"],
} as const;
export type FactName=keyof typeof domains;
export type QueryFacts=Partial<{[K in FactName]:typeof domains[K][number]}>;
export type Condition=Partial<{[K in FactName]:readonly (typeof domains[K][number])[]}>;
const fields={
  viewAs:["zone","color","suit","printedColor","face","shape","window","turn"],
  prohibit:["face","shape","hand"],
  unlimitedRange:["face","shape"],
  responseCount:["request"],
  recoveryBonus:["lord","other","faction"],
  retrial:["zone","color"],recruit:["lord","need"],skipPhase:["phase","attacked"],
} as const;
export type QueryPoint=keyof typeof fields;
export type QueryRow=Readonly<{
  id:number;versionKey:string;key:string;point:QueryPoint;when:Condition;
  value:string;announce?:string;
}>;
export type CompiledQuery=Readonly<Omit<QueryRow,"when"> & {
  conditions:readonly Readonly<{fact:FactName;allowed:readonly string[]}>[];
}>;

export const queryCapabilities=freezeData({
  viewAs:"card.viewAs",prohibit:"target.prohibit",unlimitedRange:"target.range",
  responseCount:"response.count",recoveryBonus:"health.bonus",
  retrial:"judgement.replace",recruit:"response.recruit",skipPhase:"turn.skipPhase",
} as const);

export function compileQueries(input:unknown):readonly CompiledQuery[] {
  plainData(input);
  const ids=new Set<number>(),sources=new Map<string,string>();
  const rows=list(input,4096).map(item=>{
    const raw=object(item);
    object(raw,(Object.hasOwn(raw,"announce")?"announce ":"")+"id key point value versionKey when");
    const id=integer(raw.id,100000,199999),versionKey=text(raw.versionKey),key=text(raw.key);
    if(!/^[a-z][a-z0-9._-]*$/.test(versionKey)||ids.has(id)||
        key.includes("/")&&!key.startsWith(versionKey+"/")||sources.has(key)&&sources.get(key)!==versionKey)
      invalid("query ownership or id");
    ids.add(id);sources.set(key,versionKey);
    const point=text(raw.point) as QueryPoint;
    if(!Object.hasOwn(fields,point))invalid("query point");
    const value=text(raw.value);
    const values=point==="retrial"?["obtain","discard"]:point==="viewAs"?faces:point==="responseCount"?["1","2","3","4"]:
      point==="recoveryBonus"?["1","2","3","4"]:point==="recruit"?["魏","蜀","吴","群"]:["yes"];
    if(!values.includes(value))invalid("query result");
    const conditions=Object.entries(object(raw.when)).map(([name,values])=>{
      const fact=name as FactName;
      if(!(fields[point] as readonly string[]).includes(fact))invalid("query fact");
      const allowed=list(values,64).map(v=>text(v));
      if(!allowed.length || new Set(allowed).size!==allowed.length ||
         allowed.some(v=>!(domains[fact] as readonly string[]).includes(v)))invalid("query condition");
      return {fact,allowed};
    });
    if((point==="viewAs"||point==="retrial")&&!conditions.some(c=>c.fact==="zone"))invalid("material zone");
    if(point==="retrial"&&conditions.some(c=>c.fact==="zone"&&c.allowed.includes("storage")))invalid("retrial zone");
    if(point==="recruit" && !conditions.some(c=>c.fact==="need"))invalid("response demand");
    if(point==="skipPhase" && !conditions.some(c=>c.fact==="phase"))invalid("phase scope");
    const announce=Object.hasOwn(raw,"announce")?text(raw.announce,24):undefined;
    if(announce&&(point!=="viewAs"&&point!=="retrial"||!/^msgs-[0-9]+-[a-z0-9-]+\/sk-[0-9]+$/.test(key)))invalid("origin");
    return {id,versionKey,key,point,conditions,value,...(announce?{announce}:{})};
  });
  return freezeData(rows);
}

export function matchesQuery(row:CompiledQuery,facts:QueryFacts) {
  return row.conditions.every(({fact,allowed})=>{
    const observed=facts[fact];
    return observed!==undefined && allowed.includes(observed);
  });
}
