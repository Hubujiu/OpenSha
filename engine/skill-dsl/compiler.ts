import type { Edit, Guard, Operation, Program, Who } from "../ruleset/language.ts";
import { readPack } from "../ruleset/pack.ts";
import { compilerLimits as limits } from "./language.ts";
import { integer, invalid, list, object, plainData, variant } from "./data.ts";

export type CompileContext = {id:number;point:string;replace?:Edit|null};

function join(first:Program,rest:Program):Program {
  return first==="skip" ? rest : rest==="skip" ? first : {seq:{first,rest}};
}

function countNodes(body:Program,levels:number):number {
  if (levels<1) invalid("lowered program depth");
  if (body==="skip" || "act" in body) return 1;
  if ("seq" in body) return 1+countNodes(body.seq.first,levels-1)+countNodes(body.seq.rest,levels-1);
  const pair="branch" in body ? body.branch : body.ask;
  return 1+countNodes(pair.yes,levels-1)+countNodes(pair.no,levels-1);
}

export function programSize(body:Program):number {
  return countNodes(body,Infinity);
}

function bindTarget<T>(value:T,target:number|undefined):T {
  if (target===undefined || !value || typeof value!=="object") return value;
  if (Array.isArray(value)) return value.map(item=>bindTarget(item,target)) as T;
  return Object.fromEntries(Object.entries(value).map(([key,item])=>[
    key,key==="who" && item==="target" ? {seat:{index:target}} : bindTarget(item,target),
  ])) as T;
}

// These guards already check the candidate's life in Guard.test. An extra
// branch would duplicate every remaining seat on both failure paths.
function requiresLivingTarget(test:unknown):boolean {
  if (test==="plainTurn") return false;
  const [tag,data]=variant(test);
  if (tag==="all") return list(object(data,"items").items,limits.predicateItems).some(requiresLivingTarget);
  return (tag==="living" || tag==="injured" || tag==="hasSkill") && object(data).who==="target";
}

// Share the work limit across card cases, missions and skill rows. Counting
// just the resulting nodes misses nested, fully checked zero-effect loops.
export function libraryCompiler(){
  const work={remaining:limits.libraryVisits};
  return (source:unknown,context:CompileContext)=>lowerProgram(source,context,work);
}

export function compileProgram(source:unknown,context?:CompileContext):Program {
  return lowerProgram(source,context);
}

function lowerProgram(source:unknown,context?:CompileContext,work?:{remaining:number}):Program {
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
    if(work&&--work.remaining<0)invalid("library expansion budget");
    if (++visited>limits.sourceNodes || depth>limits.depth) invalid("source program budget");
  };
  const checked=(body:Program)=>{
    // Check each expansion before a constant predicate or empty loop can
    // erase it. The final pack decoder only sees the surviving program.
    if (countNodes(body,limits.loweredDepth)>limits.loweredNodes) invalid("lowered program budget");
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
    if (tag==="choose") {
      const d=object(payload,"cases otherwise"),cases=list(d.cases,limits.predicateItems);
      if(!cases.length)invalid("empty choice");
      const fallback=lower(d.otherwise,depth+1,target);
      return cases.reduceRight<Program>((tail,entry)=>{
        const c=object(entry,"body test");
        return conditional(c.test,lower(c.body,depth+1,target),tail,depth+1,target);
      },fallback);
    }
    if (tag==="forSeats" || tag==="firstSeat") {
      const d=object(payload,tag==="forSeats"?"body seats":"body otherwise seats test");
      const seats=list(d.seats,limits.seats).map(s=>integer(s,0,limits.seats-1));
      if (new Set(seats).size!==seats.length) invalid("duplicate seat");
      if(tag==="firstSeat"){
        if(!seats.length)invalid("empty candidate list");
        const fallback=lower(d.otherwise,depth+1,target);
        const test=requiresLivingTarget(d.test)?d.test:{all:{items:[{living:{who:"target"}},d.test]}};
        return seats.reduceRight<Program>((tail,seat)=>{
          return conditional(test,lower(d.body,depth+1,seat),tail,depth+1,seat);
        },fallback);
      }
      if (!seats.length) lower(d.body,depth+1,target);
      return seats.reduceRight<Program>((tail,seat)=>checked(join(lower(d.body,depth+1,seat),tail)),"skip");
    }
    if(tag==="scale"){
      const d=object(payload,"cap from offset op who");
      if(d.op!=="draw"&&d.op!=="heal"&&d.op!=="loseHp"&&d.op!=="loseMaxHp")invalid("scaled operation");
      const cap=integer(d.cap,1,limits.scale),offset=integer(d.offset,-limits.scale,limits.scale);
      const src=d.from==="amount"?undefined:variant(d.from);
      if(src&&src[0]!=="hand"&&src[0]!=="hp")invalid("measure");
      const who=src?object(src[1],"who").who as Who:undefined;
      // Compile clamp(0, measurement + offset, cap) into pure tests followed
      // by ONE command. A draw, payment or interrupt cannot alter its amount.
      let result:Program="skip";
      for(let n=1;n<=cap;n++){
        const threshold=n-offset;
        const test=!src?{amountAtLeast:{n:Math.max(0,threshold)}}:
          src[0]==="hand"?{handAtLeast:{who,n:Math.max(0,threshold)}}:
          {not:{test:{hpAtMost:{who,n:threshold-1}}}};
        const step={act:{effect:{[d.op]:{who:d.who,n}}}};
        result=conditional(test,lower(step,depth+1,target),result,depth+1,target);
      }
      return src?conditional({living:{who}},result,"skip",depth+1,target):result;
    }
    if (tag==="branch") {
      const d=object(payload,"no test yes");
      return conditional(d.test,lower(d.yes,depth+1,target),lower(d.no,depth+1,target),depth+1,target);
    }
    if (tag==="ask" || tag==="invoke") {
      const d=object(payload,tag==="invoke"?"body":"no yes");
      validateLeaf({ask:{yes:"skip",no:"skip"}});
      if (tag==="invoke") {
        const announce:Program={act:{effect:"announce"}};
        validateLeaf(announce);
        return checked({ask:{yes:join(announce,lower(d.body,depth+1,target)),no:"skip"}});
      }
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
