import assert from "node:assert/strict";

// assertEffectShape has already checked the *whole* value (including nested
// fields). Select the unique declaration from that validated union. Never
// attribute a delivery to all shapes of an overloaded kind, or to whichever
// one happens to be first in the TypeScript union.
export function shapeReader(effects){
  const byKind=new Map(effects.map(e=>[e.kind,e.shapes]));
  return value=>{
    const {kind}=value,shapes=byKind.get(kind);
    assert(shapes?.length,"Unknown observed Effect "+kind);
    const keys=Object.keys(value);
    const matches=shapes.filter(s=>s.required.every(k=>Object.hasOwn(value,k))&&
      keys.every(k=>(s.required.includes(k)||s.optional.includes(k))&&
        (typeof value[k]!=="string"||!s.literalFields[k]||s.literalFields[k].includes(value[k]))));
    assert.equal(matches.length,1,"Expected a unique checked "+kind+" shape for "+keys.join(","));
    return {kind,shape:matches[0].id};
  };
}

// Walk observed ticket identities. Push, cancel, peek, immediate admission
// and terminal unwinding provide no evidence of a live stack delivery.
export function deliveries(run){
  const byShape=new Map();
  let index=0,live=0,terminal=0;
  for(const [game,fixture] of run.games.entries()){
    assert.equal(fixture.first,index,"Gap between game segments");
    assert(fixture.paths>0);
    for(let i=0;i<fixture.paths;i++,index++){
      const {revision,pending,steps}=run.paths[index];
      assert(Number.isSafeInteger(revision)&&revision>=0&&revision<=fixture.moves);
      const kinds=new Map();
      function remember({ticket,job}){
        assert(!kinds.has(ticket),"Reused delivery ticket");
        kinds.set(ticket,job.kind);
      }
      pending.forEach(remember);
      for(const [offset,{edit,expected,unwind,delivered}] of steps.entries()){
        if(edit!=="pop"){
          const {push,insert,replace}=edit;
          for(const frame of push?.jobs??insert?.jobs??[])remember(frame);
          if(replace)remember(replace.job);
          assert(!unwind&&!delivered&&!expected.delivered.length);
          continue;
        }
        assert.equal(expected.delivered.length,1);
        const kind=kinds.get(expected.delivered[0]);
        assert(kind,"Missing delivered ticket");
        kinds.delete(expected.delivered[0]);
        if(unwind){assert(!delivered);terminal++;continue}
        assert(delivered,"Missing live delivery");
        assert.equal(kind,delivered.kind,"Delivery identity changed");
        const {shape}=delivered;
        const row=byShape.get(shape)??{kind,shape,count:0,games:new Set(),
          first:{game,revision,segment:index,offset}};
        assert.equal(row.kind,kind);
        row.count++;row.games.add(game);
        byShape.set(shape,row);live++;
      }
    }
  }
  assert.equal(index,run.paths.length);
  assert.equal(live+terminal,run.counts.pop);
  const rows=[...byShape.values()].map(x=>({...x,games:[...x.games]}));
  return {live,terminal,kinds:new Set(rows.map(r=>r.kind)).size,shapes:rows.length,rows};
}

export function joinCoverage(map,run,probes){
  const observed=deliveries(run);
  const actual=new Map(observed.rows.map(r=>[r.shape,r]));
  const tested=new Map(probes.map(p=>[p.shape,p]));
  assert.equal(tested.size,probes.length,"Duplicate shape probe");
  const effects=map.effects.map(e=>{
    const shapes=e.shapes.map(s=>{
      const probe=tested.get(s.id),delivery=actual.get(s.id);
      assert.equal(probe?.kind,e.kind,"Missing shape probe for "+s.id);
      tested.delete(s.id);
      if(delivery){
        assert.equal(delivery.kind,e.kind,"Wrong kind for shape "+s.id);
        actual.delete(s.id);
      }
      return {...s,probe:probe.label,delivery};
    });
    const seen=shapes.filter(s=>s.delivery);
    return {...e,shapes,liveShapes:seen.length,liveDeliveries:seen.reduce((n,s)=>n+s.delivery.count,0)};
  });
  assert(!tested.size&&!actual.size,"Unknown shapes in Effect report");
  const {rows,...totals}=observed;
  return {...map,effects,runtime:{...totals,fixtures:run.games,probeShapes:probes.length}};
}

// A synthetic admission does not prove a real delivery. Require every
// declared shape, even when a sibling of the same kind was already popped.
export function requireLiveShapes(map){
  const missing=map.effects.flatMap(e=>e.shapes.filter(s=>!s.delivery).map(s=>s.id));
  assert.equal(missing.length,0,"Missing live delivery "+missing.join(", "));
  assert.equal(map.runtime.shapes,map.runtime.probeShapes);
}
