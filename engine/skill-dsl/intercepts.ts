import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;versionKey:string;key:string;title:string;scope:"identity"|"pool"|"revision"}>;
type Choice=Readonly<{prompt:readonly [string,string,string,number]}>;
export type HitGuard="slash"|"direct"|"weapon"|"useFrame"|"adjacent"|"supply";
type Impact=Choice&Readonly<{when:readonly HitGuard[]}>;
type BillOp=readonly ["announce",string]|readonly ["payCards","target"]|
  readonly ["discardSlot","owner","weapon"]|readonly ["adjustHit",number];
export type Intercept=Base&(
  | Readonly<{timing:"distance";locked:boolean;body:readonly [
      readonly ["distanceCredit","lostHp"|number],readonly ["announce","wound"|"opening",string]]}>
  | Impact&Readonly<{timing:"enhance";body:readonly ["payOr","hand","weaponRange"|number,string,string,string,
      readonly BillOp[],readonly BillOp[]]}>
  | Impact&Readonly<{timing:"replace";body:readonly ["judge",string,"notHeart"|"black"|"red",
      readonly ["loseMaxHp","target",number]]}>
  | Choice&Readonly<{timing:"prepare";body:readonly [
      readonly ["draw",number],readonly ["announce",string],readonly ["payCards","owned"|"hand",string],
      readonly ["selectTargets","other",number,string],
      readonly ["banMaterials","colour","turn",readonly ("play"|"respond")[]]]}>);
export type InterceptAt<T extends Intercept["timing"]>=Extract<Intercept,{timing:T}>;

function check(ok:unknown):asserts ok {if(!ok)invalid("intercept");}
function tuple(x:unknown,n:number,op?:string){
  const xs=list(x,n);
  check(xs.length===n&&(!op||xs[0]===op));
  return xs;
}
function branch(x:unknown){check(/^[a-z][a-zA-Z0-9_-]*$/.test(text(x,32)));}
function charges(xs:unknown,paid:boolean,weapon:boolean){
  const seen=new Set<string>();
  for(const raw of list(xs,4)){
    const op=list(raw,3),tag=text(op[0]);
    check(!seen.has(tag));seen.add(tag);
    switch(tag){
      case "payCards":check(paid&&op.length===2&&op[1]==="target");break;
      case "discardSlot":check(weapon&&op.length===3&&op[1]==="owner"&&op[2]==="weapon");break;
      case "adjustHit":check(op.length===2);integer(op[1],1,8);break;
      case "announce":check(op.length===2);branch(op[1]);break;
      default:invalid("bill operation");
    }
  }
  check(seen.has("announce")&&seen.has("payCards")===paid&&(!seen.has("discardSlot")||paid)&&
    (paid||seen.has("adjustHit")));
}
function read(value:unknown):Intercept{
  const {timing}=object(value);
  const common="body id key "+(timing==="distance"?"locked":"prompt")+" scope timing title";
  const a=object(value,common+(timing==="enhance"||timing==="replace"?" versionKey when":" versionKey"));
  integer(a.id,600001,699999);
  const v=text(a.versionKey,80),key=text(a.key);
  check(/^msgs-[0-9]+-[a-z0-9-]+$/.test(v)&&key.startsWith(v+"/")&&/^sk-\d+$/.test(key.slice(v.length+1)));
  text(a.title,32);check(["identity","pool","revision"].includes(text(a.scope)));
  if(timing!=="distance"){
    const p=tuple(a.prompt,4);
    if(p[0]!=="")text(p[0],64);
    text(p[1],48);text(p[2],48);integer(p[3],0,8);check(p[1]!==p[2]);
  }
  if(timing==="enhance"||timing==="replace"){
    const guards=list(a.when,6);
    check(new Set(guards).size===guards.length&&guards.every(x=>["slash","direct","weapon","useFrame","adjacent","supply"].includes(text(x))));
    if(timing==="enhance"){
      const b=tuple(a.body,8,"payOr");
      check(b[1]==="hand");
      const weapon=guards.includes("weapon");
      if(b[2]==="weaponRange")check(weapon);else integer(b[2],1,16);
      b.slice(3,6).forEach(s=>text(s,48));
      charges(b[6],true,weapon);charges(b[7],false,weapon);
    }else{
      const b=tuple(a.body,4,"judge");branch(b[1]);
      check(guards.includes("supply")&&["red","black","notHeart"].includes(text(b[2])));
      const c=tuple(b[3],3,"loseMaxHp");check(c[1]==="target");integer(c[2],1,8);
    }
  }else if(timing==="prepare"){
    const b=tuple(a.body,5);
    integer(tuple(b[0],2,"draw")[1],1,8);
    branch(tuple(b[1],2,"announce")[1]);
    const c=tuple(b[2],3,"payCards");check(c[1]==="hand"||c[1]==="owned");text(c[2],48);
    const t=tuple(b[3],4,"selectTargets");check(t[1]==="other");integer(t[2],1,8);text(t[3],48);
    const gate=tuple(b[4],4,"banMaterials"),kinds=list(gate[3],2);
    check(gate[1]==="colour"&&gate[2]==="turn"&&kinds.length&&new Set(kinds).size===kinds.length&&
      kinds.every(k=>k==="play"||k==="respond"));
  }else if(timing==="distance"){
    check(typeof a.locked==="boolean");
    const b=tuple(a.body,2),n=tuple(b[0],2,"distanceCredit")[1];
    if(n!=="lostHp")integer(n,1,8);
    const cue=tuple(b[1],3,"announce");check(cue[1]==="opening"||cue[1]==="wound");branch(cue[2]);
  }else invalid("intercept timing");
  return a as unknown as Intercept;
}
export function compileIntercepts(input:unknown):readonly Intercept[]{
  plainData(input);
  const rows=list(input,256).map(read);
  for(const keys of [rows.map(a=>a.id),rows.map(a=>a.key),rows.map(a=>a.versionKey+"/"+a.timing)])
    check(new Set<string|number>(keys).size===rows.length);
  return freezeData(JSON.parse(JSON.stringify(rows)));
}
export function interceptOperations(a:Intercept){
  if(a.timing==="distance")return ["distanceCredit","announce"];
  if(a.timing==="prepare")return ["ask",...a.body.map(op=>op[0])];
  return ["ask","hitGuard",...a.timing==="replace"?["judge","announce",a.body[3][0]]:
    ["payOr","selectCards",...a.body[6].map(op=>op[0]),...a.body[7].map(op=>op[0])]];
}
