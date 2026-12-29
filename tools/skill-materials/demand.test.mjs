import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {families} from './rule-families.mjs';
import {byClause,partition,deriveDemand,orderByMissing,selectFamily,renderDemand} from './demand.mjs';
import {auditCapabilityLinks,readCapabilityInputs} from './capabilities.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
const sources=[...read('skills'),...read('unlinked')];
const generals=read('generals');
const inputs=readCapabilityInputs(),{mechanisms,versions}=auditCapabilityLinks(inputs);
const analyze=(e=inputs.evidence,s=sources,m=mechanisms)=>deriveDemand(s,e,m,generals);
const d=analyze();

test('rule demand indexes every revision, including reused, historical and unlinked texts',()=>{
  assert.equal(d.admission,'material-only');
  assert.equal(d.reviewStatus,'unreviewed');
  assert.equal(d.rows.length,versions.total);
  assert.equal(new Set(d.rows.map(r=>r.id)).size,d.rows.length);
  assert.equal(d.summary.generals,generals.filter(g=>g.inclusion==='included').length);
  assert.equal(d.summary.historical,sources.filter(s=>s.historical).length);
  assert.equal(d.summary.derived,sources.filter(s=>s.derived).length);
  assert.equal(d.summary.unlinked,read('unlinked').length);
  assert(d.summary.referenceVersions>0&&d.summary.texts<d.rows.length);
  for(const r of d.rows.filter(r=>r.missing)){
    assert.equal(r.missing,'source-unavailable');
    assert.deepEqual([r.clauses,r.needs,r.blocked],[[],[],[]]);
  }
  const lookup=new Map(d.rows.map(x=>[x.id,x]));
  for(const r of inputs.evidence.analyzed){
    const row=lookup.get(r.id);
    assert.deepEqual(row.flags,r.flags);
    for(const [field,pairs] of Object.entries(r.facts)){
      const ids=new Map(pairs);
      for(const [tag,ns] of pairs)
        assert.deepEqual(row.clauses.filter(c=>c[field]?.includes(tag)).map(c=>c.position),ns);
      for(const c of row.clauses)for(const tag of c[field]??[])assert(ids.get(tag)?.includes(c.position));
    }
  }
});

test('type evidence, missing context and distant clauses stay separate',()=>{
  const facts=Object.fromEntries(Object.keys(inputs.evidence.analyzed[0].facts).map(k=>[k,[]]));
  facts.condition=[['locked',[0]]];facts.trigger=[['play',[1]]];
  facts.cost=[['discard',[2]]];facts.atom=[['card.draw',[1,3]]];
  assert.deepEqual(byClause(facts),[
    {position:0,condition:['locked']},{position:1,trigger:['play'],atom:['card.draw']},
    {position:2,cost:['discard']},{position:3,atom:['card.draw']},
  ]);
});

test('duplicate, omitted and invented operations cannot enter the partition',()=>{
  assert.equal(partition(families).size,mechanisms.length);
  for(const tag of [families[0].atoms[0],'unknown']){
    const copy=structuredClone(families);
    copy.at(-1).atoms.push(tag);
    assert.throws(()=>partition(copy),/Ambiguous family|Incomplete evidence partition/);
  }
  assert.throws(()=>partition(families.slice(1)),/Incomplete/);
  assert.throws(()=>analyze(undefined,undefined,mechanisms.slice(1)),/Incomplete/);
  assert.throws(()=>analyze(undefined,[...sources,sources[0]]),/Duplicate/);
  assert.throws(()=>selectFamily(d,'unregistered'),/Unknown family/);
});

test('no changed revision, invented citation, duplicate label or executable approval is accepted',()=>{
  for(const edit of [r=>r.revision++,r=>r.facts.atom[0][1]=[9000],r=>r.facts.atom.push(r.facts.atom[0]),
    r=>r.admission='installed',r=>r.reviewStatus='approved']){
    const e=inputs.evidence;
    const first=structuredClone(e.analyzed[0]);edit(first);
    assert.throws(()=>analyze({...e,analyzed:[first,...e.analyzed.slice(1)]}),
      /Mismatched analysis identity|Unsupported evidence|Unsupported source witness/);
  }
});

test('co-occurrences count versions once, and a planning estimate never upgrades a witness',()=>{
  assert.equal(d.summary.gap,versions.selectingGap);
  assert.equal(d.summary.lowering,versions.selectingLoweringOnly);
  assert.equal(d.summary.either,d.summary.gap+d.summary.lowering-d.summary.both);
  const before=JSON.stringify(d.rows);
  const order=orderByMissing(d.rows);
  assert.deepEqual(order,d.order);
  assert.equal(JSON.stringify(d.rows),before);
  assert.equal(order.at(-1).remaining,0);
  for(const group of d.groups){
    const {rows}=selectFamily(d,group.id);
    assert.equal(rows.length,group.versions);
    assert.equal(rows.filter(r=>r.blocked.includes(group.id)).length,group.gaps);
    assert(group.cooccurs.every(([,n])=>n<=rows.length));
    for(const atom of group.atoms){
      assert.equal(atom.versions,mechanisms.find(m=>m.tag===atom.tag).counts.selected);
      assert.equal(atom.rules.length>0,atom.evidence==='candidate');
      assert.equal(atom.operations.length>0,atom.evidence!=='gap');
    }
  }
  assert.equal(renderDemand(d),renderDemand(analyze(undefined,[...sources].reverse())));
});

test('the next family is selected again after each change of the remaining dependencies',()=>{
  const rows=[['a'],['a'],['b','a'],['c'],['a','b'],[]].map(blocked=>({blocked}));
  assert.deepEqual(orderByMissing(rows),[
    {family:'a',only:2,affected:4,remaining:3},
    {family:'b',only:2,affected:2,remaining:1},
    {family:'c',only:1,affected:1,remaining:0},
  ]);
  assert.deepEqual(orderByMissing([]),[]);
});
