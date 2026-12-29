// Independent denominators. Never use a prose title or the number of authored
// rows to decide which skills are in scope.
import assert from "node:assert/strict";
import {productHeroes} from "../../standard/product-heroes.ts";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {versions} from "../../engine/abilities/h108.ts";
import {profilesA} from "../../engine/abilities/h108a.ts";
import {bHeroes} from "../../engine/abilities/h108b.ts";
import {h108c} from "../../engine/abilities/h108c.ts";
import {basePack,pilotRoster,roster,trials,seizable} from "../../engine/generated.ts";
import {actors,laboratory} from "../../standard/lab.ts";
import {skillTitle} from "../../ui/labels.ts";
import {heroSkillText} from "../../ui/hero-skill-text.ts";
import {mapped,learned,derived} from "../skill-audit.mjs";

export function unique(items, key, context) {
  const map=new Map();
  for (const item of items) {
    const k=key(item);
    assert(k!==undefined && !map.has(k),context+" duplicate or missing key "+k);
    map.set(k,item);
  }
  return map;
}

export function same(actual,expected,context) {
  const a=new Set(actual), b=new Set(expected);
  const extra=[...a].filter(x=>!b.has(x)), missing=[...b].filter(x=>!a.has(x));
  assert(!extra.length && !missing.length,context+" missing ["+missing.join(", ")+"] extra ["+extra.join(", ")+"]");
}

// Non-awakening paths read separately from the append-only spent history.
// Each edge uses audit IDs, including the acquired-only variants.
const temporary = [
  ["xinfu_guhuo","chanyuan","resent","质疑真实蛊惑者获得，体力为 1 时静默其他技能。","bluff.bluff loadout.has"],
  ["ol_wuqian","wushuang","breaches","无前支付后至本回合结束，随 breaches 清除。","rage.rage loadout.learned"],
  ["jilue","wansha","finalBlow","极略的完杀支付后至回合交接，救援期间另实施压制。","endurance.decide loadout.learned"],
  ["drlt_jueyan","rejizhi","benefit","决堰选择宝物栏，至奖励清除。","slots.breakSlot slots.wisdom loadout.learned"],
];
const awakenings = {志继:"reguanxing",若愚:"rejijiang"};
const printed = new Map([...mapped].filter(([id])=>!Object.hasOwn(learned,id)).map(([k,v])=>[v,k]));
const acquired = new Map(Object.entries(derived).map(([k,v])=>[v,k]));
assert.equal(printed.size,mapped.size-Object.keys(learned).length,"Ambiguous unqualified skill");
const localKey=name=>assertKey(printed.get(name),name);
function assertKey(value,name) {
  assert(value,"Unmapped runtime skill "+name);
  return value;
}

function profileNames(row,lists) {
  const key=row.versionKey;
  const profile=[...profilesA,...bHeroes,...h108c].find(p=>p.versionKey===key);
  assert.equal(profile.revision,row.revision,key);
  if ("skillIds" in profile) {
    assert.deepEqual(profile.skillIds,row.printed,key);
    return profile.skillIds.map(id=>lists["h108b.names"][id]);
  }
  if (Array.isArray(profile.skills))return profile.skills;
  const reverse=new Map(Object.entries(profile.skills).map(([k,v])=>[v,k]));
  same(reverse.keys(),row.printed,key);
  return row.printed.map(id=>reverse.get(id));
}

export function registry({lists}) {
  const expected=new Map(), heroes=[], grants=[], suppressions=[];
  const addHero=(key,pool,general,ids,revision=null)=>{
    const hero={key,name:general.name,pool,revision,printed:ids,acquired:[]};
    heroes.push(hero);
    for (const [i,id] of ids.entries()) {
      const runtimeKey=general.skills[i],entry=expected.get(id);
      assert.equal(runtimeKey.includes("/")?id:localKey(runtimeKey),id,key+" "+runtimeKey);
      if (!entry) expected.set(id,{id,runtimeKey,name:runtimeKey.includes("/")?skillTitle(id):runtimeKey,owners:[key],pool});
      else {
        assert.equal(entry.runtimeKey,runtimeKey,id);
        assert(!entry.owners.includes(key),"Repeated binding "+id);
        entry.owners.push(key);
      }
    }
  };
  const pilots=unique(pilotRoster,h=>h.name,"Generated pilots");
  const product=unique(productHeroes,p=>p.versionKey,"Product");
  const core=productHeroes.filter(p=>!p.extended);
  same(pilots.keys(),productHeroes.filter(p=>p.extended).map(p=>p.versionKey),"Generated pilot roster");
  assert.deepEqual(core.map(p=>p.general),roster,"Base roster drift");
  for (const {versionKey:key,general:g,extended} of productHeroes) {
    if (extended) {
      assert.equal(g.versionKey,key);
      assert(g.revision===undefined || Number.isSafeInteger(g.revision),key);
      assert.deepEqual(g.skills,pilots.get(key).skills,key);
      assert(g.skills.every(s=>s.startsWith(key+"/sk-")),key);
    }
    addHero(key,extended?"extension":"base",g,extended?[...g.skills]:g.skills.map(localKey),g.revision);
  }
  const trialNames=new Set(trials.map(g=>g.name));
  const native=unique(actors,h=>h.name,"Laboratory");
  for (const g of actors) {
    if (core.some(p=>p.general.name===g.name))continue;
    const pool=trialNames.has(g.name)?"trial":"probe";
    addHero(pool+"/"+g.name,pool,g,g.skills.map(localKey));
  }
  for (const row of versions) {
    const key=row.versionKey,ids=row.printed.map(id=>key+"/"+id);
    const names=profileNames(row,lists);
    if (product.has(key)) {
      assert.deepEqual(ids,product.get(key).general.skills,key);
      assert.equal(row.revision,product.get(key).general.revision,key);
      assert.deepEqual(names,ids.map(skillTitle),key);
    } else {
      addHero(key,"isolated",{name:row.name,skills:ids},ids,row.revision);
      ids.forEach((id,i)=>{expected.get(id).name=assertKey(names[i],id);});
    }
  }
  const byHero=unique(heroes,h=>h.key,"All versions");
  function edge(from,to,via,when,sources,donor) {
    assert(from==="mission" || expected.has(from),"Missing grant source "+from);
    assert(expected.has(to),"Missing grant target "+to);
    grants.push({from,to,via,when,sources:sources.split(" "),...(donor?{donor}:{})});
  }
  function acquire(from,to,runtimeKey) {
    const owners=[...assertKey(expected.get(from),from).owners];
    // The same execution key may already be printed elsewhere. Keep the
    // grant on the originating hero without adding a second implementation.
    for (const owner of owners) {
      const {acquired}=byHero.get(owner);
      if (!acquired.includes(to))acquired.push(to);
    }
    if (expected.has(to)) {
      assert.equal(expected.get(to).runtimeKey,runtimeKey,"Incorrect grant key "+to);
      return;
    }
    const pool=to.includes("/")?"extension":"probe";
    const name=to.includes("/")?skillTitle(to):runtimeKey;
    expected.set(to,{id:to,name,owners,pool,runtimeKey,acquired:true});
  }
  for (const [a,b] of lists["loadout.grants"]) {
    const from=a.includes("/")?a:localKey(a);
    const to=b.includes("/")?b:awakenings[a]??(a==="魂姿"&&b==="英姿"?"reyingzi":acquired.get(b)??localKey(b));
    if (b.includes("/"))assert.equal(a.split("/")[0],b.split("/")[0],"Cross-version awakening");
    acquire(from,to,b);
    edge(from,to,"spent","觉醒状态写入后，经 loadout 的持有与压制检查。","loadout.grants loadout.learned loadout.has");
  }
  for (const [from,to,via,when,sources] of temporary) {
    acquire(from,to,assertKey(expected.get(to)?.runtimeKey??learned[to]??derived[to],to));
    edge(from,to,via,when,sources);
  }
  suppressions.push(
    {from:"msgs-3004-classic/sk-3642",to:"msgs-3004-classic/sk-3641",when:"返乡后不再持有良助。"},
    {from:"drlt_poshi",to:"drlt_jueyan",when:"破势后不再持有决堰。"},
  );
  for (const [name,skills] of seizable)for (const skill of skills) {
    assert(native.get(name)?.skills.includes(skill),"Unknown 夺锐 donor "+name+" "+skill);
    edge("drlt_duorui",localKey(skill),"seized","目标原将可借。支付及失装反应完成后生效，归还时解除双方限制。","seizure.skills seizure.seizure seizure.returnSkill",name);
  }
  for (const g of [...roster,...trials])for (const skill of g.skills) {
    if (lists["masks.forbidden"].includes(skill))continue;
    edge("huashen",localKey(skill),"mask","未占用且已入化身池才可选，亮出后有效，另换或移除时结束。","masks.available masks.options masks.mask",g.name);
  }
  for (const skill of lists["events.talents"]) {
    edge("mission",localKey(skill),"talent","烽火达标后的选择，追加到当前武将技能表。","events.contestDamage events.contestEffect");
  }
  unique(grants,g=>[g.from,g.to,g.via,g.donor].join("/"),"Grant");
  const rows=[...expected.values()];
  same(rows.filter(e=>e.pool==="extension").map(e=>e.id),Object.keys(heroSkillText),"Product labels");
  same(rows.filter(e=>!e.id.includes("/")).map(e=>e.id),[...mapped.keys(),...Object.keys(derived)],"Skill audit");
  for (const [id,label] of [...mapped,...Object.entries(derived)])assert.equal(expected.get(id).name,label,id);
  const known=new Set(rows.map(r=>r.runtimeKey));
  for (const k of [...lists["loadout.locked"],...lists["masks.forbidden"]])assert(known.has(k),"Unknown loadout key "+k);
  return {heroes,expected,grants,suppressions,locked:lists["loadout.locked"],forbidden:lists["masks.forbidden"]};
}

// Enumerate the actual packs. A rule ID may have an extra guard in a restricted
// training table. Keep both bodies and the 200/400 marker namespaces.
export function installedRules() {
  const rules=[];
  const collect=(name,pack)=>{
    const labels=new Map(pack.labels.map(row=>[row.id,row.title]));
    for (const rule of pack.rules)rules.push({context:name,title:labels.get(rule.id)??null,...rule});
  };
  collect("standard",basePack);
  for(const {versionKey:key,extended} of productHeroes)if(extended){
    const source=pilotIdentity(5,key).rulePack;
    if(source!==undefined) collect(key,JSON.parse(source));
  }
  collect("lab",JSON.parse(laboratory(["曹操","刘备"]).rulePack));
  collect("lab+mask+raid",JSON.parse(laboratory(["左慈","张辽·神"]).rulePack));
  return rules;
}
