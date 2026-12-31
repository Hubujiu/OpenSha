import {freezeData,integer,invalid,list,object,plainData,text} from "./data.ts";
export type Price=readonly ["free"]|readonly ["hp",number,string,number]|
  readonly ["discardSlot","weapon"|"armor"|"offensive"|"defensive"|"treasure",string,number];
export type Filter="comparable"|"higherHp"|"afterCostRange";
export type Outcome="paid"|"win"|"notWin"|"different"|"loss"|"tie";
export type Role="owner"|"target"|"chosen"|"winner"|"loser";
type Damage=readonly ["damage",Role,Role,number];
export type ChallengeOp=Damage|
  readonly ["chooseInRange",Role,string,readonly Damage[]]|
  readonly ["preventFrom","target","throughNextTurn",string]|
  readonly ["discardRandom","owner","owned"];
export type ChallengeSource=Readonly<{
  id:number;versionKey:string;key:string;title:string;timing:"play";frequency:"play"|"target";
  prices:readonly Price[];filters:readonly Filter[];prompt:string;priority:number|null;
  compare:Readonly<{channel:0|1|2;settle:"payment"|"processing";title:string;rankPriority:boolean}>|null;
  announce:string|readonly [string,string];body:readonly (readonly [Outcome,readonly ChallengeOp[]])[];
}>;
export type ChallengeProgram=ChallengeSource&Readonly<{skillId:string}>;
function choice<const T extends string>(x:unknown,values:readonly T[]):T{
  if(typeof x!=="string"||!values.includes(x as T))invalid("challenge enum");
  return x as T;
}
function branch(x:unknown){
  const s=text(x,32);
  if(!/^[-a-zA-Z0-9_]+$/.test(s))invalid("origin branch");
  return s;
}
function price(x:unknown):Price{
  const a=list(x,4);
  if(a[0]==="free"&&a.length===1)return ["free"];
  if(a.length!==4)invalid("challenge price");
  if(a[0]==="hp")return ["hp",integer(a[1],1,8),branch(a[2]),integer(a[3],-8,8)];
  if(a[0]==="discardSlot")return ["discardSlot",choice(a[1],["weapon","armor","offensive","defensive","treasure"]),
    branch(a[2]),integer(a[3],-8,8)];
  return invalid("price type");
}
function readOps(x:unknown,when:Outcome,channel:number):readonly ChallengeOp[]{
  const participant=(v:unknown,nested=false)=>{
    const who=choice(v,["owner","target","chosen","winner","loser"]);
    if(who==="chosen"&&!nested || (who==="winner"||who==="loser")&&!["win","loss","different"].includes(when))
      invalid("unbound participant");
    return who;
  };
  const readDamage=(data:unknown,nested:boolean):Damage=>{
    const a=list(data,4);
    if(a.length!==4||a[0]!=="damage"||a[1]===a[2])invalid("challenge damage");
    return ["damage",participant(a[1],nested),participant(a[2],nested),integer(a[3],1,16)];
  };
  const rows=list(x,16);
  if(!rows.length)invalid("empty outcome");
  return rows.map((entry,i):ChallengeOp=>{
    const a=list(entry,4);
    if(a[0]==="damage")return readDamage(a,false);
    if(a[0]==="chooseInRange"&&a.length===4&&i===rows.length-1){
      const steps=list(a[3],8).map(v=>readDamage(v,true));
      if(!steps.length||!steps.some(s=>s[1]==="chosen"||s[2]==="chosen"))invalid("unused choice");
      return [a[0],participant(a[1]),text(a[2],48),steps];
    }
    // Wire channel 2 carries a scoped source relation and an RNG receipt.
    if(a[0]==="preventFrom"&&a.length===4&&channel===2&&a[1]==="target"&&a[2]==="throughNextTurn")
      return [a[0],a[1],a[2],branch(a[3])];
    if(a[0]==="discardRandom"&&a.length===3&&channel===2&&a[1]==="owner"&&a[2]==="owned")
      return [a[0],a[1],a[2]];
    return invalid("challenge instruction");
  });
}
export function compileChallenges(input:unknown):readonly ChallengeProgram[]{
  plainData(input,65536);
  const ids=new Set<number>(),keys=new Set<string>(),channels=new Set<number>();
  const result=list(input,2048).map((row):ChallengeProgram=>{
    const a=object(row,"announce body compare filters frequency id key prices priority prompt timing title versionKey");
    const id=integer(a.id,500000,599999),key=text(a.key),versionKey=text(a.versionKey),skillId=key.slice(versionKey.length+1);
    if(!/^msgs-[1-9]\d*-[a-z0-9-]+$/.test(versionKey)||!key.startsWith(versionKey+"/")||
       !/^sk-[1-9]\d*$/.test(skillId)||keys.has(key)||ids.has(id))invalid("challenge authority");
    keys.add(key);ids.add(id);
    const filters=list(a.filters,3).map(x=>choice(x,["comparable","higherHp","afterCostRange"]));
    if(new Set(filters).size!==filters.length)invalid("duplicate filter");
    const frequency=choice(a.frequency,["play","target"]),prices=list(a.prices,6).map(price);
    const types=prices.map(p=>p[0]==="discardSlot"?p[1]:p[0]);
    if(!types.length||new Set(types).size!==types.length)invalid("duplicate or missing price");
    let compare:ChallengeProgram["compare"]=null;
    if(a.compare!==null){
      const c=object(a.compare,"channel rankPriority settle title");
      const channel=integer(c.channel,0,2) as 0|1|2,settle=choice(c.settle,["payment","processing"]);
      if((channel===0)!==(settle==="payment")||typeof c.rankPriority!=="boolean"||channel&&channels.has(channel))
        invalid("comparison evidence");
      if(channel)channels.add(channel);
      compare={channel,settle,title:text(c.title,48),rankPriority:c.rankPriority};
    }
    const announce=typeof a.announce==="string"?branch(a.announce):
      (()=>{
        const pair=list(a.announce,2);
        if(pair.length!==2||!compare||compare.channel!==0)invalid("comparison branches");
        return [branch(pair[0]),branch(pair[1])] as const;
      })();
    if(!!compare!==filters.includes("comparable")||!!compare!==(types.length===1&&types[0]==="free")||
       !!compare===(announce==="price")||!compare&&types.includes("free"))invalid("selection and payment");
    const seen=new Set<string>();
    const body=list(a.body,6).map(raw=>{
      const pair=list(raw,2),when=choice(pair[0],["paid","win","notWin","different","loss","tie"]);
      const results=when==="different"?["win","loss"]:when==="notWin"?["loss","tie"]:[when];
      if(pair.length!==2||(when==="paid")===!!compare||results.some(k=>seen.has(k)))invalid("outcome overlap");
      for(const k of results)seen.add(k);
      return [when,readOps(pair[1],when,compare?.channel??0)] as const;
    });
    if(!body.length)invalid("empty challenge");
    return {id,key,versionKey,skillId,title:text(a.title,48),timing:choice(a.timing,["play"]),frequency,
      prices,filters,compare,announce,body,prompt:a.prompt===""?"":text(a.prompt,48),
      priority:a.priority===null?null:integer(a.priority,-8,8)};
  });
  return freezeData(result);
}
export function challengeOperations(a:ChallengeSource):string[]{
  const ops=new Set(["selectTargets","announce","mark"]);
  for(const p of a.prices)if(p[0]!=="free")ops.add(p[0]==="hp"?"loseHp":"payCards");
  for(const f of a.filters)ops.add(f);
  if(a.compare)for(const s of ["selectCards","revealCard","compareRanks","payCards"])ops.add(s);
  for(const [,body] of a.body)for(const op of body){
    ops.add(op[0]);
    if(op[0]==="chooseInRange")for(const child of op[3])ops.add(child[0]);
  }
  return [...ops];
}
