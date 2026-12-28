import { expect,test } from "nsh/test";
import { compileSkillBundles,identitySkillBundles,skillKey } from "../engine/abilities/skill-bundles.ts";
import { actOn,askOwner,definePack,when } from "../engine/ruleset/pack.ts";
import type { Definition } from "../engine/ruleset/pack.ts";
import { encode,newMatch,restore,submit,trySubmit } from "../engine/match.ts";
import { legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { identity } from "../standard/identity.ts";

// Synthetic IDs. The same external ID and caption have different editions.
const a="msgs-999999-trial",b="msgs-999999-alt";
const manifest=[a,b].map(versionKey=>({versionKey,skillIds:["trial_gain"]}));
const bind=(key:string)=>({skill:{name:skillKey(key,"trial_gain")}});
const draw=actOn({draw:{who:"owner",n:1}});
const first:Definition={id:82001,title:"试策",bindTo:bind(a),point:"主动发动",
  requireAll:[{handAtLeast:{who:"owner",n:1}}],body:askOwner(draw)};
const second:Definition={id:82002,title:"试策",bindTo:bind(b),point:"主动发动",
  body:actOn({loseHp:{who:"owner",n:1}})};
const moduleFor=(versionKey:string,r:Definition)=>({versionKey,rulePack:definePack([r])});
const one=moduleFor(a,first),two=moduleFor(b,second);
const compiled=compileSkillBundles(manifest,[one,two]);

function table(bundle=compiled,key=a){
  return {cards:identity(5).cards.filter(c=>c.effect.kind!=="program"),attackLimit:1,baseRange:1,id:"skill-trial",initialHand:1,drawCount:0,
    rulePack:bundle.rulePack,seats:[key,b].map((v,team)=>({team,maxHp:4,
      general:{name:"试将",gender:"男" as const,faction:"群" as const,hp:4,skills:[],portable:bundle.portable(v)}}))};
}

test("[trial_gain] exact version executes only its own action and restores the pending choice",()=>{
  const m=newMatch(table(),7);
  const actions=legalActions(m.state).filter(x=>x.type==="activate");
  expect(actions.map(x=>x.name)).toEqual(["rule#82001"]);
  const pending=submit(m,actions[0]);
  expect(perspective(pending.state,1).prompt).toMatchObject({kind:"pick",options:[],title:"选择中"});
  expect(perspective(pending.state,1).actions).toEqual([]);
  const reversed=compileSkillBundles([...manifest].reverse(),[two,one]);
  expect(reversed.rulePack).toBe(compiled.rulePack);
  const saved=encode(pending),back=restore(table(reversed),saved);
  const yes=legalActions(back.state).find(x=>x.type==="choose" && x.index===0)!;
  const no=legalActions(back.state).find(x=>x.type==="choose" && x.index===1)!;
  expect(trySubmit(back,{...yes,actor:1}).accepted).toBe(false);
  expect(submit(back,no).state.players[0].hand).toEqual(m.state.players[0].hand);
  const done=submit(back,yes);
  expect(trySubmit(done,yes).accepted).toBe(false);
  expect(done.state.players[0].hand).toHaveLength(2);
  expect(perspective(done.state,1).players[0].handSize).toBe(2);
  expect("hand" in perspective(done.state,1).players[0]).toBe(false);
  expect(restore(table(),encode(done)).state.players[0].hand).toEqual(done.state.players[0].hand);
  expect(()=>restore(table(compiled,b),saved)).toThrow();
  const changed=compileSkillBundles(manifest,[moduleFor(a,{...first,body:askOwner(second.body!)}),two]);
  expect(()=>restore(table(changed),saved)).toThrow();
  const alt=newMatch(table(compiled,b),7);
  const use=legalActions(alt.state).find(x=>x.type==="activate")!;
  expect(use).toMatchObject({name:"rule#82002"});
  expect(submit(alt,use).state.players[0].hp).toBe(3);
});

test("[trial_gain] empty hand, hidden and silenced owners cannot invoke",()=>{
  for(const state of [{concealed:true},{silenced:true},{}]){
    const m=newMatch({...table(),initialHand:Object.keys(state).length?1:0},7);
    Object.assign(m.state.players[0],state);
    expect(legalActions(m.state).some(x=>x.type==="activate")).toBe(false);
  }
});

test("bundle validation rejects collisions, unsupported effects and nested foreign references",()=>{
  const reject=(d:Partial<Definition>)=>expect(()=>compileSkillBundles(manifest,
    [moduleFor(a,{...first,...d}),two])).toThrow();
  reject({id:second.id});
  reject({id:1});
  reject({bindTo:bind(b)});
  reject({bindTo:{general:{name:"试将"}}});
  reject({bindTo:{skill:{name:"试策"}}});
  reject({body:askOwner(actOn("announce"))});
  reject({body:when("plainTurn",draw,actOn({signal:{name:"other"}}))});
  reject({body:askOwner(draw,when({marked:{n:second.id}},draw))});
  reject({body:when({hasSkill:{who:"owner",name:skillKey(b,"trial_gain")}},draw)});
  expect(()=>compileSkillBundles(manifest,[{...one,rulePack:one.rulePack.replace('"draw"','"unknown"')},two])).toThrow();
  expect(()=>compileSkillBundles(manifest,[one,one,two])).toThrow();
  expect(()=>compileSkillBundles(manifest,[one])).toThrow();
  expect(()=>compileSkillBundles([manifest[0]],[one,two])).toThrow();
  expect(()=>compileSkillBundles([...manifest,manifest[0]],[one,two])).toThrow();
  for(const skillIds of [["trial_gain","trial_gain"],["trial_gain","missing"],["TRIAL_GAIN"],["trial/gain"]])
    expect(()=>compileSkillBundles([{versionKey:a,skillIds}],[one])).toThrow();
  expect(()=>compiled.portable("试将")).toThrow();
});

test("[trial_gain] real identity draft dispatches a guarded event once, including replay",()=>{
  const base=identity(5),seed=1;
  const versionKey="msgs-1379-classic";
  const registry=new Map([[versionKey,{versionKey,legacyName:"大乔"}]]);
  const rows=[{versionKey,skillIds:["trial_gain"]}];
  const modules=[moduleFor(versionKey,{...first,bindTo:bind(versionKey),point:"prepare",
    requireAll:[{isTurn:{who:"owner"}}],body:draw})];
  const trial=identitySkillBundles(registry,rows,modules);
  expect(trial.source(first.id)).toBe(skillKey(versionKey,"trial_gain"));
  expect(()=>identitySkillBundles(new Map(),rows,modules)).toThrow();
  expect(()=>identitySkillBundles(new Map([[versionKey,{versionKey:b,legacyName:"大乔"}]]),rows,modules)).toThrow();
  const cfg={...base,rulePack:trial.rulePack};
  let control=newMatch(base,seed),m=newMatch(cfg,seed);
  while(m.state.draft){
    const pick=legalActions(m.state)[0];
    m=submit(m,pick);
    control=submit(control,pick);
  }
  const seat=m.state.first;
  expect(m.state.players[seat].hand.length).toBe(control.state.players[seat].hand.length+1);
  expect(restore(cfg,encode(m)).state.journal).toEqual(m.state.journal);
  expect(()=>restore(base,encode(m))).toThrow();
});

test("[trial_gain] identity authorization uses an explicit registry alias, never the caption",()=>{
  const versionKey="msgs-1379-classic",legacyName="大乔";
  const rows=[{versionKey,skillIds:["trial_gain"]}];
  const registry=new Map([[versionKey,{versionKey,legacyName}],[b,{versionKey:b,legacyName}]]);
  const active={...first,bindTo:bind(versionKey)};
  const module=moduleFor(versionKey,active);
  expect(()=>identitySkillBundles(registry,[...rows,manifest[1]],[module,two])).toThrow();
  expect(()=>identitySkillBundles(registry,rows,[moduleFor(versionKey,{...active,
    requireAll:[{hasSkill:{who:"owner",name:skillKey(versionKey,"trial_gain")}}]})])).toThrow();
  const {rulePack}=identitySkillBundles(registry,rows,[module]);
  const cfg={...identity(5),rulePack};
  let m=newMatch(cfg,1);
  while(m.state.draft)m=submit(m,legalActions(m.state)[0]);
  const seat=m.state.first,hand=m.state.players[seat].hand.length;
  const pending=submit(m,legalActions(m.state).find(x=>x.type==="activate" && x.name==="rule#82001")!);
  const done=submit(pending,legalActions(pending.state)[0]);
  expect(restore(cfg,encode(done)).state.players[seat].hand.length).toBe(hand+1);
});
