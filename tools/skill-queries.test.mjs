import test from "node:test";
import assert from "node:assert/strict";
import {skillQueries} from "../content/skill-queries.ts";
import {heroSkillBindings} from "../content/hero-skill-bindings.ts";
import {compileQueries,queryCapabilities} from "../engine/skill-dsl/queries.ts";
import {compiledQueries,querySkills,viewAs,prohibits,responseCount,recoveryBonus,unboundedRange} from "../engine/atomic/queries.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";

const bearer=(...skills)=>({seat:0,hp:3,hand:[0],storage:[1],equipment:{weapon:2},general:{skills}});
const dark={name:"杀",suit:"♠",effect:{kind:"attack",aim:"other"}};
const light={...dark,suit:"♦"};
const as=(p,id,c=dark,physical=c,own=true,save=false)=>viewAs(p,id,c,physical,own,save).map(row=>row.value);
const first=skillQueries[0];

test("query compiler has a closed vocabulary with exact identity, scope and observation domains",()=>{
  const reject=(...items)=>assert.throws(()=>compileQueries(items),/Invalid skill DSL/);
  for(const extra of [{point:"host"},{point:"__proto__"},{point:"constructor"},{value:"unknown"},
    {when:{}},{when:{zone:[]}},{when:{zone:["hand","hand"]}},{when:{zone:["deck"]}},
    {when:{zone:["hand"],cards:["hidden"]}},{id:1},{id:1.1},{key:"foreign/skill"},
    {native:"x"},{when:{zone:[()=>false]}},{announce:"forged"}])reject({...first,...extra});
  reject(first,first);
  reject(first,{...first,id:120000,versionKey:"different"});
  reject({...first,point:"responseCount",when:{request:["duel"]},value:"999"});
  let calls=0;
  const item={...first};Object.defineProperty(item,"key",{get(){calls++;return "untrusted"}});
  reject(item);
  assert.equal(calls,0);
  assert.throws(()=>compileQueries(new Array(2)));
  const input=structuredClone(skillQueries),compiled=compileQueries(input);
  input[0].when.zone.length=0;
  assert.deepEqual(compiled,compiledQueries);
  assert.throws(()=>compiled[0].conditions[0].allowed.pop());
});

test("all installed query rules have a unique exact skill and registered operation",()=>{
  const ids=new Set();
  for(const row of compiledQueries){
    const owner=heroSkillBindings.find(h=>h.versionKey===row.versionKey);
    const skill=owner?.skills.find(s=>s.key===row.key);
    assert.ok(skill?.dslRuleIds.includes(row.id));
    assert.ok(!ids.has(row.id));ids.add(row.id);
    assert.ok(atomicCapabilities.some(c=>c.id===queryCapabilities[row.point]&&c.operation===row.point));
    const facts=Object.fromEntries(row.conditions.map(({fact,allowed})=>[fact,allowed[0]]));
    assert(querySkills([row.key],row.point,facts).includes(row));
    assert(!querySkills([row.key+"/wrong"],row.point,facts).includes(row));
    for(const cond of row.conditions){
      const missing={...facts};delete missing[cond.fact];
      assert(!querySkills([row.key],row.point,missing).includes(row));
    }
  }
});

test("view-as distinguishes printed suit, effective suit, legal zones and a rescue window",()=>{
  assert.deepEqual(as(bearer("武圣"),2,light),["杀"]);
  assert.deepEqual(as(bearer("武圣"),3,light),[]);
  assert.deepEqual(as(bearer("龙胆"),0),["闪"]);
  assert.deepEqual(as(bearer("倾国"),1),["闪"]);
  assert.deepEqual(as(bearer("倾国"),2),[]);
  const p=bearer("msgs-12405-classic/sk-12407");
  assert.deepEqual(as(p,0,light,dark),["闪"]);
  assert.deepEqual(as(p,1),[]);
  assert.deepEqual(as(p,0,dark,light),[]);
  assert.deepEqual(as(bearer("倾国"),0,light,dark),[]);
  assert.deepEqual(as(bearer("急救"),0,light,light,false,true),["桃"]);
  assert.deepEqual(as(bearer("急救"),0,light,light,true,true),[]);
  assert.deepEqual(as(bearer("急救"),0,light,light,false,false),[]);
  for(const inactive of [{silenced:true},{mountedSilence:true},{concealed:true},{withheld:"武圣"}]){
    assert.deepEqual(as({...bearer("武圣"),...inactive},0,light),[]);
  }
  assert.deepEqual(as({...bearer(),general:{skills:[],portable:["武圣"]}},0,light),[]);
});

test("pure targeting, range, response and lord recovery use only the entitled subject",()=>{
  assert(prohibits(["空城"],"杀","attack",0));
  assert(!prohibits(["空城"],"杀","attack",1));
  assert(prohibits(["谦逊"],"顺手牵羊","other",2));
  assert(!unboundedRange(["奇才"],"杀",false));
  assert(unboundedRange(["奇才"],"顺手牵羊",true));
  assert.equal(responseCount(["无双"],"duel"),2);
  assert.equal(responseCount([],"duel"),1);
  const p=bearer("救援"),q=bearer();p.general.faction=q.general.faction="吴";
  assert.equal(recoveryBonus(p,q,true),1);
  assert.equal(recoveryBonus(p,p,true),0);
  assert.equal(recoveryBonus(p,q,false),0);
  assert.equal(recoveryBonus(p,{...q,concealed:true},true),0);
});

test("only the named ruler and the current demand can recruit another live provider",async()=>{
  const {recruitment,skipPhase}=await import("../engine/atomic/queries.ts");
  const {validIntent}=await import("../engine/intent.ts");
  const player={life:0,hand:[],equipment:[],delays:[],slots:[],status:{},hp:4,cap:4};
  const actor={...player,general:"刘备",role:0},ally={...player,general:"赵云",role:1};
  const state={actor:0,owner:0,prompt:5,demand:2,callAllowed:true,people:[actor,ally],pilot:{range:0},flags:[],
    revision:0,phase:3,book:[],usage:{attacks:0},draw:[],discard:[],result:0,
    turn:1,extra:false,extras:[],ruleMarks:[],resolving:[]};
  const valid=edit=>validIntent({...state,...edit},{kind:1,name:"激将"});
  assert(valid({}));
  const play={prompt:3,demand:0};
  assert(valid(play));
  // The existence of a helper does not guarantee a legal attack.
  assert(!valid({...play,usage:{attacks:1}}));
  assert(!valid({...play,people:[actor,{...ally,slots:["defensive"]}]}));
  assert(!valid({...play,people:[actor,{...ally,life:1}]}));
  assert(!valid({...play,owner:1}));
  assert(valid({usage:{attacks:1}}));
  assert(valid({people:[actor,{...ally,slots:["defensive"]}]}));
  const {definePack,readPack}=await import("../engine/ruleset/pack.ts");
  const extra={id:751,title:"额度",point:"@cardUsableTarget",bindTo:{seat:{index:1}},
    requireAll:[{isTarget:{who:"owner"}}],replace:{fix:{n:1}}};
  const ban={id:752,title:"禁用",point:"@canUse",bindTo:"actor",
    requireAll:[{isCard:{name:"杀"}}],replace:{fix:{n:0}}};
  const book=(...rules)=>readPack(definePack(rules)).rules;
  const spent={...play,usage:{attacks:1},book:book(extra)};
  assert(valid(spent));
  assert(!valid({...spent,people:[actor,{...ally,slots:["defensive"]}]}));
  assert(!valid({...spent,book:book(extra,ban)}));
  assert(!valid({...play,book:book(ban)}));
  assert(valid({book:book(ban)}));
  assert(!valid({demand:1}));
  assert(!valid({callAllowed:false}));
  assert(!valid({people:[{...actor,role:2},ally]}));
  assert(!valid({people:[actor,{...ally,life:2}]}));
  assert(!valid({people:[actor,{...ally,general:"张辽"}]}));
  assert(!valid({people:[actor]}));
  assert(!valid({pilot:{silenced:[0]}}));
  const help=bearer("护驾");
  assert.equal(recruitment(help,true,"evade").value,"魏");
  assert.equal(recruitment(help,true,"playSlash"),undefined);
  assert.equal(recruitment(help,false,"evade"),undefined);
  assert.equal(skipPhase(bearer("克己"),[],"discard").key,"克己");
  assert.equal(skipPhase(bearer("克己"),["usedAttack"],"discard"),undefined);
  assert.equal(skipPhase({...bearer("克己"),concealed:true},[],"discard"),undefined);
  const recruit=skillQueries.find(row=>row.point==="recruit");
  for(const fields of [{value:"hidden"},{when:{lord:["yes"]}},{when:{need:["counter"]}}])
    assert.throws(()=>compileQueries([{...recruit,...fields}]),/Invalid skill DSL/);
});

test("a printed retrial carries its own versioned source and only its listed equipment and hand zones",()=>{
  const row={id:103507,key:"msgs-1178-classic/sk-3507",versionKey:"msgs-1178-classic",point:"retrial",
    when:{zone:["hand","equipment"]},value:"discard",announce:"鬼才"};
  const [clause]=compileQueries([row]);
  assert.equal(clause.announce,"鬼才");
  assert.deepEqual(clause.conditions,[{fact:"zone",allowed:["hand","equipment"]}]);
  for(const patch of [{key:"鬼才"},{key:"msgs-1166-classic/sk-3507"},{when:{zone:["storage"]}},
    {when:{}},{announce:""},{point:"prohibit",value:"yes",when:{hand:["empty"]}}]){
    assert.throws(()=>compileQueries([{...row,...patch}]),/Invalid skill DSL/);
  }
});
