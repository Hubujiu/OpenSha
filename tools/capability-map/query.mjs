import {expandRoutes} from './routes.mjs';
// Exact selectors never choose among homonyms. Return all matching versions,
// including source-only versions and alternative owners of a runtime key.
export const selectors=['route','skill','hero','rule','effect','authority','operation','material','tag','concept','card','mode','domain'];

export function lookup(m,selector,value){
  if(!selectors.includes(selector)||!value?.trim())throw Error('Expected a selector and a nonempty value');
  const is=(...names)=>names.some(n=>n!=null&&String(n)===value);
  switch(selector){
    case 'route':return expandRoutes(m,value);
    case 'skill':{
      const matches=m.profiles.filter(p=>is(p.id,p.title,p.key,p.product?.qualifiedKey));
      return m.skills.filter(s=>matches.some(p=>p.key===s.key)).map(s=>({
        ...s,holders:matches.filter(p=>p.key===s.key),
        versionCases:m.programs.versionCases.filter(v=>v.key===s.key&&matches.some(p=>p.key===s.key&&p.ruleIds.includes(v.id))),
      }));
    }
    case 'hero':return m.profiles.filter(p=>is(p.owner,p.version));
    case 'rule':return [
      ...m.programs.rules.filter(r=>is(r.id)).map(r=>({...r,
        bindings:m.skills.filter(s=>r.skillKeys.includes(s.key)).map(s=>({key:s.key,
          ...s.executableRules.find(b=>b.id===r.id)})),
        copies:m.programs.clones.filter(c=>c.originalId===r.id),
        editions:m.programs.editions.filter(e=>e.id===r.id),
        versionCases:m.programs.versionCases.filter(v=>v.id===r.id),
      })),
      ...m.programs.clones.filter(r=>is(r.id)),...m.programs.cards.filter(r=>is(r.id)),
      ...m.materials.rows.filter(r=>r.reviewedProgram&&!r.reviewedProgram.installed&&r.reviewedProgram.rules.some(p=>is(p.id)))
        .map(r=>({candidateOnly:true,material:r.id,...r.reviewedProgram})),
    ];
    case 'effect':return m.effects.flatMap(e=>{
      if(is(e.kind))return [{...e,versionCases:m.programs.versionCases.filter(v=>e.versionRules.includes(v.id))}];
      return e.shapes.flatMap(shape=>{
        if(is(shape.id))return [{kind:e.kind,contract:e.contract,shape,producers:e.producers,runtimeDispatch:e.runtimeDispatch}];
        return [...shape.branches,...shape.parameters??[]].filter(b=>
          is(e.kind+'.'+b.field+'.'+b.value,e.kind+'.'+b.value)).map(b=>({
            kind:e.kind,contract:e.contract,shape:shape.id,...b,fields:shape.fieldTypes,sites:shape.sites,producers:e.producers,
            runtimeDispatch:e.runtimeDispatch,
          }));
      });
    });
    case 'authority':return m.effects.filter(e=>is(e.contract.authority)).map(e=>({
      ...e.contract,shapes:e.shapes.map(s=>s.id),runtimeDispatch:e.runtimeDispatch,
    }));
    case 'operation':return m.operations.filter(o=>is(o.id,o.operation)).map(o=>({...o,
      schedulingContracts:m.effects.filter(e=>e.contract.operations.includes(o.operation)).map(e=>e.kind),
    }));
    case 'material':return m.materials.rows.filter(r=>is(r.id,r.page,r.name,r.ruleFingerprint,r.page+'@'+r.revision));
    case 'tag':return m.materials.demands.filter(d=>is(d.tag));
    case 'concept':return m.concepts.filter(c=>is(c.id,c.title));
    case 'card':return m.cards.filter(c=>is(c.name));
    case 'mode':return [...m.contests,...m.system].filter(c=>is(c.id,c.title));
    case 'domain':return [...m.domains.acquisitions,...m.domains.presence].filter(d=>is(d.kind,d.id));
  }
}
