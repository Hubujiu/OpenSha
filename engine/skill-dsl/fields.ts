import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";

type Base=Readonly<{id:number;key:string;title:string;versionKey:string}>;
type Release=
  | readonly ["otherPlay","one",string,string,readonly ["subtractAttack",string,number]]
  | readonly ["prepare","all",string,readonly ["drawPer",number],readonly ["extraAttackPer",string,number]];
type Listen=readonly ["evade","ownerOrTurn",string]|readonly ["afterDamage","upToPoints"]|
  readonly ["damagePoint","draw",number]|readonly ["playUse","targetsOther",number];
export type Collection=Base&Readonly<{
  form:"collect";listen:Listen;deposit:readonly ["deck"|"owned"|"hand"|"randomOther","private"|"public",string];
  cue:string;handBonus:boolean;release:Release|null;
}>;
export type Grant=Readonly<{
  key:string;title:string;limit:"phase"|"free";prompt:string;
  pay:readonly ["attached","direct"|"table"];seats:"alive"|"board";
  effect:readonly ["draw",number,string,readonly ["ifMoreHand","damage",number,string]]|
    readonly ["discardBoard",string];
}>;
type Reward=readonly ["choose",readonly ["draw",number,string,string],readonly ["heal",number,string,string]]|
  readonly ["drawPer",number,string,readonly ["swapEqual",string]];
export type Threshold=Base&Readonly<{
  form:"threshold";timing:"before"|"after";require:readonly ["prepare",number,number];reward:Reward;
  cost:readonly ["loseMaxHp",number];grant:Grant;
}>;
export type FieldProgram=Collection|Threshold;
function ok(value:unknown):asserts value {if(!value)invalid("attached cards");}
function tuple(value:unknown,n:number,op:string){
  const row=list(value,n);ok(row.length===n&&row[0]===op);return row;
}
function cue(v:unknown){ok(/^[a-z][a-zA-Z0-9_-]*$/.test(text(v,32)));}
function key(v:string,raw:unknown){
  const k=text(raw);
  ok(k.startsWith(v+"/")&&/^sk-[1-9]\d*$/.test(k.slice(v.length+1)));
  return k;
}
function collect(raw:unknown,reserved:Set<string>){
  const p=object(raw,"cue deposit form handBonus id key listen release title versionKey");
  const l=list(p.listen,3),d=list(p.deposit,3);
  ok(d.length===3&&["public","private"].includes(text(d[1]))&&typeof p.handBonus==="boolean");
  text(d[2],48);cue(p.cue);
  const flag=(name:unknown)=>{
    const f=text(name,64);ok(/^[a-zA-Z]+\/[1-9][0-9]*\/?$/.test(f)&&!reserved.has(f));
    reserved.add(f);
  };
  switch(l[0]){
    case "evade":
      ok(l.length===3&&l[1]==="ownerOrTurn"&&d[0]==="deck");flag(l[2]);break;
    case "afterDamage":
      ok(l.length===2&&l[1]==="upToPoints"&&d[0]==="owned");break;
    case "damagePoint":
      ok(l.length===3&&l[1]==="draw"&&d[0]==="hand");integer(l[2],1,8);break;
    case "playUse":
      ok(l.length===3&&l[1]==="targetsOther"&&d[0]==="randomOther");integer(l[2],1,16);break;
    default:invalid("attachment trigger");
  }
  if(p.release!==null){
    const r=list(p.release,5);ok(r.length===5);
    if(r[0]==="otherPlay"){
      ok(r[1]==="one");text(r[2],48);cue(r[3]);
      const op=tuple(r[4],3,"subtractAttack");flag(op[1]);integer(op[2],1,8);
    }else{
      ok(r[0]==="prepare"&&r[1]==="all");cue(r[2]);
      integer(tuple(r[3],2,"drawPer")[1],1,8);
      const op=tuple(r[4],3,"extraAttackPer");flag(op[1]);integer(op[2],1,8);
    }
  }
}
function threshold(raw:unknown,v:string){
  const a=object(raw,"cost form grant id key require reward timing title versionKey");
  ok(a.timing==="before"||a.timing==="after");
  const req=tuple(a.require,3,"prepare");
  integer(req[1],1,162);integer(req[2],0,7);
  integer(tuple(a.cost,2,"loseMaxHp")[1],1,8);
  const r=list(a.reward,4);
  if(r[0]==="choose"){
    ok(r.length===3);
    const draw=tuple(r[1],4,"draw"),heal=tuple(r[2],4,"heal");
    for(const op of [draw,heal]){integer(op[1],1,8);text(op[2],32);cue(op[3]);}
    ok(draw[3]!==heal[3]);
  }else{
    ok(r.length===4&&r[0]==="drawPer");integer(r[1],1,8);cue(r[2]);text(tuple(r[3],2,"swapEqual")[1],48);
  }
  const grant=object(a.grant,"effect key limit pay prompt seats title");
  text(grant.title,32);ok(grant.limit==="phase"||grant.limit==="free");
  ok(typeof grant.prompt==="string"&&grant.prompt.length<=48);
  const pay=tuple(grant.pay,2,"attached"),e=list(grant.effect,4);
  ok(pay[1]==="direct"||pay[1]==="table");
  if(grant.seats==="alive"){
    ok(e.length===4&&e[0]==="draw");integer(e[1],1,8);cue(e[2]);
    const compare=tuple(e[3],4,"ifMoreHand");
    ok(compare[1]==="damage");integer(compare[2],1,8);cue(compare[3]);
  }else{ok(grant.seats==="board"&&e.length===2&&e[0]==="discardBoard");cue(e[1]);}
  return key(v,grant.key);
}
export function compileFields(input:unknown):readonly FieldProgram[]{
  plainData(input);
  const ids=new Set<number>(),keys=new Set<string>(),roles=new Set<string>(),flags=new Set<string>();
  for(const row of list(input,256)){
    const p=object(row),v=text(p.versionKey),id=integer(p.id,1000001,1099999),k=key(v,p.key),role=v+"/"+text(p.form);
    ok(/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(v)&&!keys.has(k)&&!ids.has(id)&&!roles.has(role));
    keys.add(k);ids.add(id);roles.add(role);text(p.title,32);
    if(p.form==="collect")collect(row,flags);
    else{
      ok(p.form==="threshold");
      const granted=threshold(row,v);ok(!keys.has(granted));keys.add(granted);
    }
  }
  return freezeData(JSON.parse(JSON.stringify(input)));
}
export function fieldOperations(a:FieldProgram){
  const ops=new Set(["announce","ask"]);
  if(a.form==="collect"){
    ops.add("deposit");
    if(a.handBonus)ops.add("fieldLimit");
    if(a.listen[0]==="evade")ops.add("afterEvade");
    if(a.listen[0]==="damagePoint"){ops.add("nextPoint");ops.add("draw");ops.add("selectCards");}
    if(a.listen[0]==="afterDamage"){ops.add("upToPoints");ops.add("selectCards");}
    if(a.listen[0]==="playUse"){ops.add("targetsOther");ops.add("selectTargets");ops.add("sampleOwned");}
    if(a.release){
      ops.add("releaseField");ops.add(a.release[4][0]);
      if(a.release[0]==="prepare")ops.add("drawPer");
      else ops.add("selectCards");
    }
  }else{
    for(const name of ["fieldThreshold","loseMaxHp","grantAction","selectCards","selectTargets","releaseField"])ops.add(name);
    if(a.reward[0]==="choose"){ops.add("draw");ops.add("heal");}
    else{ops.add("swapEqual");ops.add("drawPer");}
    if(a.grant.limit==="phase")ops.add("usageFlag");
    if(a.grant.effect[0]==="draw"){ops.add("draw");ops.add("ifMoreHand");ops.add("damage");}
    else ops.add("discardBoard");
  }
  return [...ops].sort();
}
