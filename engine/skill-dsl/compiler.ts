import type { Edit, Guard, Operation, Program } from "../ruleset/language.ts";
import { readPack } from "../ruleset/pack.ts";
import { compilerLimits as limits } from "./language.ts";
import { integer, invalid, list, object, plainData, variant } from "./data.ts";

export type CompileContext = {id:number;point:string;replace?:Edit|null};

function join(first:Program,rest:Program):Program {
  return first==="skip" ? rest : rest==="skip" ? first : {seq:{first,rest}};
}

export function programSize(body:Program):number {
  if (body==="skip" || "act" in body) return 1;
  if ("seq" in body) return 1+programSize(body.seq.first)+programSize(body.seq.rest);
  const pair="branch" in body ? body.branch : body.ask;
  return 1+programSize(pair.yes)+programSize(pair.no);
}

function bindTarget<T>(value:T,target:number|undefined):T {
  if (target===undefined || !value || typeof value!=="object") return value;
  if (Array.isArray(value)) return value.map(item=>bindTarget(item,target)) as T;
  return Object.fromEntries(Object.entries(value).map(([key,item])=>[
    key,key==="who" && item==="target" ? {seat:{index:target}} : bindTarget(item,target),
  ])) as T;
}

export function compileProgram(source:unknown,context?:CompileContext):Program {
  plainData(source,limits.sourceNodes);
  let visited=0;
  const validateLeaf=(body:Program,guards:Guard[]=[])=>{
    const operation=body!=="skip" && "act" in body ? body.act.effect : undefined;
    const id=context?.id ?? (operation && typeof operation==="object" && "mark" in operation ? operation.mark.n : 1);
    const point=context?.point ?? (operation && typeof operation==="object" && "takeJudgement" in operation ? "判定牌生效后" : "prepare");
    readPack(JSON.stringify({version:1,labels:[],rules:[{id,point,bindTo:"actor",
      order:{layer:0,priority:0,later:false},requireAll:guards,replace:context?.replace??null,body}]}));
  };
  const budget=(depth:number)=>{
    if (++visited>limits.sourceNodes || depth>limits.depth) invalid("source program budget");
  };
  const checked=(body:Program)=>{
    if (programSize(body)>limits.loweredNodes) invalid("lowered program budget");
    return body;
  };
  const conditional=(source:unknown,yes:Program,no:Program,depth:number,target?:number):Program=>{
    budget(depth);
    if (source==="plainTurn") return checked({branch:{test:source,yes,no}});
    const [tag,payload]=variant(source);
    if (tag==="not") {
      const d=object(payload,"test");
      return conditional(d.test,no,yes,depth+1,target);
    }
    if (tag==="all" || tag==="any") {
      const items=list(object(payload,"items").items,limits.predicateItems);
      return items.reduceRight<Program>((tail,test)=>tag==="all"
        ? conditional(test,tail,no,depth+1,target)
        : conditional(test,yes,tail,depth+1,target),tag==="all"?yes:no);
    }
    const test=bindTarget(source as Guard,target);
    validateLeaf("skip",[test]);
    return checked({branch:{test,yes,no}});
  };
  const lower=(value:unknown,depth:number,target?:number):Program=>{
    budget(depth);
    if (value==="skip") return "skip";
    const [tag,payload]=variant(value);
    if (tag==="act") {
      const d=object(payload,"effect");
      const result:Program={act:{effect:bindTarget(d.effect as Operation,target)}};
      validateLeaf(result);
      return result;
    }
    if (tag==="seq") {
      const d=object(payload,"first rest");
      return checked(join(lower(d.first,depth+1,target),lower(d.rest,depth+1,target)));
    }
    if (tag==="batch") {
      const items=list(object(payload,"items").items,limits.loweredNodes);
      return items.reduceRight<Program>((tail,item)=>checked(join(lower(item,depth+1,target),tail)),"skip");
    }
    if (tag==="repeat") {
      const d=object(payload,"body count"),count=integer(d.count,0,limits.repeat);
      const body=lower(d.body,depth+1,target);
      let result:Program="skip";
      for (let i=0;i<count;i++) result=checked(join(body,result));
      return result;
    }
    if (tag==="forSeats") {
      const d=object(payload,"body seats");
      const seats=list(d.seats,limits.seats).map(s=>integer(s,0,limits.seats-1));
      if (new Set(seats).size!==seats.length) invalid("duplicate seat");
      if (!seats.length) lower(d.body,depth+1,target);
      return seats.reduceRight<Program>((tail,seat)=>checked(join(lower(d.body,depth+1,seat),tail)),"skip");
    }
    if (tag==="branch") {
      const d=object(payload,"no test yes");
      return conditional(d.test,lower(d.yes,depth+1,target),lower(d.no,depth+1,target),depth+1,target);
    }
    if (tag==="ask") {
      const d=object(payload,"no yes");
      validateLeaf({ask:{yes:"skip",no:"skip"}});
      return checked({ask:{yes:lower(d.yes,depth+1,target),no:lower(d.no,depth+1,target)}});
    }
    return invalid("program "+tag);
  };
  const body=lower(source,0);
  if (context) {
    const pack=readPack(JSON.stringify({version:1,labels:[],rules:[{
      id:context.id,point:context.point,bindTo:"actor",order:{layer:0,priority:0,later:false},
      requireAll:[],replace:context.replace??null,body,
    }]}));
    return pack.rules[0].body;
  }
  return body;
}
