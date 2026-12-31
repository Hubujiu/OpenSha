import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual as same} from 'node:util';
import {selectCandidate} from '../skill-materials/programs.mjs';
import {skillActions} from '../../content/skill-actions.ts';
import {skillChallenges} from '../../content/skill-challenges.ts';
import {skillEvents} from '../../content/skill-events.ts';
import {skillQueries} from '../../content/skill-queries.ts';
import {productionCatalog} from '../../engine/skill-dsl/catalog.ts';
import {compileEvents} from '../../engine/skill-dsl/events.ts';
import {compileQueries} from '../../engine/skill-dsl/queries.ts';
import {compileHistory} from '../../engine/skill-dsl/history.ts';
import {readPack} from '../../engine/ruleset/pack.ts';
import {compileOffers} from '../../engine/skill-dsl/offers.ts';
import {compileTransfers} from '../../engine/skill-dsl/transfers.ts';
import {compileGifts} from '../../engine/skill-dsl/gifts.ts';
import {compileActions} from '../../engine/skill-dsl/actions.ts';
import {compileChallenges} from '../../engine/skill-dsl/challenges.ts';
import {compileSkillLibrary} from '../../engine/skill-dsl/library.ts';

// Captions describe reviewed forms, never a general's display name. The
// exact rule fingerprint selects the same edition as the DSL compiler.
const descriptions=new Map([
  ['damagePrice','出牌阶段限一次，可失去一点体力或弃一张武器牌，对支付后攻击范围内的另一名角色造成一点伤害。'],
  ['compareHigher','出牌阶段限一次，可与体力值大于你的角色拼点。若你赢，令其对其攻击范围内你指定的一名角色造成一点伤害，否则其对你造成一点伤害。'],
  ['refillByCap','每受到一点伤害，可令一名角色将手牌补至其体力上限，最多补至五张。'],
  ['claimAvailableThenDraw','受到伤害后，可获得仍可取得的伤害牌并摸一张牌。'],
  ['requestDodge','主公技，需要打出闪时，可请求其他魏势力角色代为打出闪。'],
  ['takePerPoint','每受到一点伤害，可获得仍存活的伤害来源的一张手牌或装备牌。'],
  ['replaceWithOwned','判定牌生效前，可用一张手牌或装备区里的牌替换判定牌。'],
]);
const reviews=JSON.parse(readFileSync(new URL('../../content/skill-materials/program-reviews.json',import.meta.url)));
const forms=new Map(reviews.patterns.map(p=>[p.ruleFingerprint,p.form]));

// Match the compiled operations covered by both witnesses.mjs and
// IdentityReceipt.lean. Labels and a known trigger alone do not establish
// that all guards, payments and effects can be witnessed.
function injury(a,when,repeat,selection,accept){
  const pick=a.body?.[0];
  return a.point==='injured'&&same(a.when,when)&&a.repeat===repeat&&
    a.body?.length===1&&pick?.length===7&&pick[0]==='choose'&&pick[1]==='owner'&&
    same(pick[3]?.slice(0,selection.length),selection)&&same(pick[5],accept)&&same(pick[6],[])&&
    same(a.blocks,[a.body,accept,[]]);
}

function query(a,point,value,conditions){
  return a.point===point&&a.value===value&&a.conditions?.length===Object.keys(conditions).length&&
    Object.entries(conditions).every(([fact,allowed])=>a.conditions.some(c=>c.fact===fact&&same(c.allowed,allowed)));
}

function comparison(a){
  const [win,other]=a.body??[],pick=win?.[1]?.[0];
  return a.compare?.settle==='payment'&&a.compare.channel===0&&
    same(a.announce,['win','not-win'])&&same(a.filters,['comparable','higherHp'])&&same(a.prices,[['free']])&&
    a.body?.length===2&&win?.[0]==='win'&&win[1]?.length===1&&
    pick?.length===4&&pick[0]==='chooseInRange'&&pick[1]==='target'&&
    same(pick[3],[['damage','target','chosen',1]])&&same(other,['notWin',[['damage','target','owner',1]]]);
}

const contracts=new Map([
  ['takePerPoint',['event',a=>injury(a,['livingSource'],'point',['zone','source','obtain',false],
    [['announce','base'],['take','source','selected','obtain']])]],
  ['refillByCap',['event',a=>injury(a,[],'point',['living','all'],
    [['announce','draw'],['drawTo','recipient','maxHp',5]])]],
  ['claimAvailableThenDraw',['event',a=>injury(a,[],undefined,['button'],
    [['announce','base'],['claim','availableCosts'],['draw','owner',1,0]])]],
  ['replaceWithOwned',['query',a=>query(a,'retrial','discard',{zone:['hand','equipment']})]],
  ['requestDodge',['query',a=>query(a,'recruit','魏',{lord:['yes'],need:['evade']})]],
  ['damagePrice',['challenge',a=>a.compare===null&&a.announce==='price'&&
    same(a.filters,['afterCostRange'])&&
    same(a.prices?.map(p=>p.slice(0,3)),[['hp',1,'hp'],['discardSlot','weapon','weapon']])&&
    same(a.body,[['paid',[['damage','owner','target',1]]]])]],
  ['compareHigher',['challenge',comparison]],
]);

// A contract is a precondition for taking a trial, never a substitute for
// its physical receipt. In particular a library rule only has bindTo, and
// one receipt cannot cover an arbitrary chain of executable clauses.
export function receiptContract(material,kinds,executables){
  const {ruleFingerprint,versionKey,skillId,name}=material;
  const form=forms.get(ruleFingerprint),contract=contracts.get(form);
  if(!contract||kinds.length!==1||kinds[0]!==contract[0]||!Array.isArray(executables)||executables.length!==1)return null;
  const [a]=executables;
  const [kind,supports]=contract;
  if(!a||a.versionKey!==versionKey||a.key!==versionKey+'/'+skillId)return null;
  if(kind==='challenge'&&(a.timing!=='play'||a.frequency!=='play'||a.skillId!==skillId))return null;
  if(kind==='query'){
    if(a.point==='retrial'&&a.announce!==name)return null;
  }else if(a.title!==name)return null;
  return supports(a)?form:null;
}

export class UnsupportedReceipt extends Error{
  constructor(key){
    super('No complete receipt contract for '+key);
    this.key=key;
  }
}

function empty(){
  return {importProfiles:[],importActions:[],importChallenges:[],importQueries:[],importEvents:[],importLibrary:[],importKinds:[],importLabels:[]};
}

function source(data){
  const lines=['// Generated for a reviewed identity build by tools/identity-intake/index.mjs.'];
  for(const [k,v] of Object.entries(data))lines.push('export const '+k+'='+JSON.stringify(v)+' as const;');
  return lines.join('\n')+'\n';
}

export const noImports=source(empty());

const compilers=new Map([
  ['action',['importActions',compileActions,skillActions]],['challenge',['importChallenges',compileChallenges,skillChallenges]],
  ['query',['importQueries',compileQueries,skillQueries]],['event',['importEvents',compileEvents,skillEvents]],
]);

// Existing profiles can be audited without adding a production import
// route for each program family. Never stage a new slot in this branch.
const installedOnly=new Map([
  ['history',compileHistory],['gift',compileGifts],['transfer',compileTransfers],['offer',compileOffers],
]);

function collect(record,add){
  const {hero,evidence,mode}=record.input,{versionKey,profile,skills}=hero;
  assert.equal(mode,'经典');
  assert.equal(evidence.length,skills.length);
  assert.deepEqual(profile.skills,skills.map(s=>s.key));
  const revision=evidence[0].material.generalRevision;
  const existing=productionCatalog.heroes.find(h=>h.versionKey===versionKey);
  const compiled=[],library=[];
  for(const [i,s] of skills.entries()){
    const {material:r}=evidence[i];
    assert.equal(r.mode,mode);
    assert.equal(r.versionKey,versionKey);
    assert.equal(r.generalRevision,revision);
    assert.equal(s.source.revision,revision);
    assert(!r.derived&&r.ruleFingerprint&&r.materialId);
    if(existing){
      assert.equal(existing.skills[i].key,s.key,'Changed installed slot');
      const ref=existing.skills[i].reference;
      assert.deepEqual([ref.material,ref.mode,ref.generalRevision,ref.skillRevision,ref.ruleFingerprint,ref.types],
        [r.materialId,r.mode,r.generalRevision,r.skillRevision,r.ruleFingerprint,r.types],'Reference drift');
    }else{
      assert.equal(profile.versionKey,versionKey,'New versions require qualified identities');
      assert.equal(s.key,versionKey+'/'+r.skillId,'Unqualified imported slot');
    }
    const executables=[],kinds=[];
    for(const {kind,data} of s.programs){
      assert.equal(data.versionKey,versionKey);
      if(kind==='library'){
        assert.equal(data.skills.length,1);
        assert.equal(data.skills[0].key,s.key);
        const out=compileSkillLibrary(JSON.stringify({version:2,heroes:[data]}));
        for(const rule of out.pack.rules)assert.deepEqual(rule.bindTo,{skill:{name:s.key}},'Library must bind the slot');
        if(!existing)library.push(data.skills[0]);
        kinds.push(...out.pack.rules.map(()=>kind));
        executables.push(...out.pack.rules);
      }else if(kind==='rule'){
        assert(existing,'No import path for original rule packs');
        assert.equal(data.key,s.key);
        assert.equal(data.title,r.name);
        assert.equal(data.key,versionKey+'/'+r.skillId);
        const {rules}=readPack(JSON.stringify({version:1,rules:[data.rule],labels:[]}));
        assert.equal(rules.length,1);
        assert.deepEqual(rules[0].bindTo,{skill:{name:s.key}});
        kinds.push(kind);
        executables.push(rules[0]);
      }else if(installedOnly.has(kind)){
        assert(existing,'No import path for this audited program family');
        assert.equal(data.key,s.key);
        assert.equal(data.title,r.name);
        const rebuilt=installedOnly.get(kind)([data]);
        assert.equal(rebuilt.length,1);
        assert.equal(rebuilt[0].key,versionKey+'/'+r.skillId,'Foreign qualified skill');
        if(kind==='history')assert.equal(rebuilt[0].skillId,r.skillId,'Foreign skill receipt');
        kinds.push(kind);
        executables.push(rebuilt[0]);
      }else if(compilers.has(kind)){
        const [field,compile]=compilers.get(kind);
        assert.equal(data.key,s.key);
        const [out]=compile([data]);
        assert(out.order!=='equipment','Foreign activation');
        if(!existing)add[field].push(data);
        kinds.push(kind);
        executables.push(out);
      }else throw Error('Unsupported material program '+kind);
    }
    assert(executables.length>0);
    if(existing){
      assert.deepEqual(existing.skills[i].programs.map(p=>p.kind),kinds);
      assert.deepEqual(existing.skills[i].programs.map(p=>p.executable),executables);
    }else{
      const contract=receiptContract(r,kinds,executables);
      if(!contract)throw new UnsupportedReceipt(s.key);
      const caption=descriptions.get(contract);
      assert(caption&&r.name,'Missing reviewed skill caption');
      add.importLabels.push([s.key,r.name,caption]);
      const kind=r.types.find(k=>k==='锁定技'||k==='觉醒技');
      if(kind)add.importKinds.push([s.key,r.skillPageId,r.skillRevision,kind]);
    }
    compiled.push({key:s.key,executables});
  }
  if(!existing){
    const identity={counts:[],legacyIdTemplate:'',customRules:false,forbiddenQueries:[],maxQualified:0};
    if(library.length){
      const body={versionKey,runtimeName:profile.name,skills:library};
      const {pack}=compileSkillLibrary(JSON.stringify({version:2,heroes:[body]}));
      identity.rulePack=JSON.stringify(pack);
      add.importLibrary.push(body);
    }
    add.importProfiles.push({versionKey,general:{...profile,revision},identity});
  }
  return {versionKey,installed:!!existing,revision,profile,mode,evidence,compiled,
    sourceDigest:record.input.sourceDigest,heroDigest:record.input.heroDigest};
}

// Read canonical records only after independently reconstructing the reviewed
// groups. Neither an external plan nor any checksum supplied by a caller
// constitutes authority to install code or to select the declared owners.
export function inspectCandidate(plan,record){
  assert(selectCandidate(plan,'--plan').heroes.includes(record),'Expected a regenerated complete candidate');
  return collect(record,empty());
}

// Collection and family linking must use the same compiler and the same
// checks as screening. Only compilePlan can issue a staging plan.
export function prepareImports(plan,selected){
  const records=selectCandidate(plan,'--plan').heroes.filter(g=>selected.has(g.input.hero.versionKey));
  const add=empty(),checks=records.map(record=>collect(record,add));
  // Timing tags and comparison channels are shared by a whole program
  // family. Check the joined source before assigning any new binding.
  const extraPrograms=Array.from(compilers.values()).flatMap(([field,compile,current])=>{
    if(!add[field].length)return [];
    const joined=compile([...current,...add[field]]);
    const prefix=compile(current);
    assert.deepEqual(joined.slice(0,prefix.length),prefix,'Changed installed program order');
    return joined.slice(prefix.length);
  });
  return {checks,extraPrograms,add,imports:source(add)};
}
