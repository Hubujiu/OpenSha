import assert from 'node:assert/strict';
import {stages} from './stages.mjs';
import {distinct,exact,index,words} from './shared.mjs';

// Reviewed against the branch guards in engine/atomic. '+' selects the
// granted skill on an existing rule. These are possible stages, not an
// ordering or a claim that every play visits every listed stage.
const owners={
  challenge:{
    500001:'target',500002:'target owner peer choose',500003:'target owner peer',500004:'target owner peer',
  },
  claim:{
    2100001:'initial offer reclaim decline debitOffer debit',
    2100002:'pay targets inspect suit creditOffer credit',2100003:'redirect',
  },
  collection:{1900001:'start visit show',1900002:'pay offer target'},
  damageResponse:{2600001:'wait choose pay afterPay extra afterHit'},
  delayAction:{2400001:'offer dismiss place',2400002:'clear finish'},
  donate:{
    1100001:'cards target',1100003:'cards target',1100004:'obtain exact',1100005:'reveal exact',
    1100006:'view gift send refill',1100007:'return use',
  },
  field:{
    1000001:'store reduce',1000002:'select',1000003:'point accept deposit',
    1000004:'prepare reward','1000004+':'grant',1000005:'use sample',1000006:'prepare exchange','1000006+':'grant',
  },
  gateReply:{600005:'offer pay target'},
  giftOffer:{700001:'accept give transfer reveal equip'},
  handOrder:{300018:'pay settle close'},
  hitReply:{600003:'start collect bill',600004:'start'},
  judgment:{2300001:'price target',2300002:'status answer'},
  offer:{
    900001:'choose pay ask reply paid',900002:'open pay ask reply paid',900003:'choose pay reply',
    900004:'show reply',900005:'choose pay inspect',900006:'select confirm',
  },
  phaseCost:{2000001:'plan next attack',2000002:'settle'},
  reaction:{
    1200001:'offer resolve',1200002:'open bind mirror',1200003:'point judge offer resolve',
    1200004:'target cancel',1200005:'category impose',
  },
  reserve:{
    1300001:'name seal cut',1300002:'price',1300003:'consent reply inspect',1300004:'plan post collect claim',
    1300005:'rank',1300006:'send death fill offer show return close retain',
  },
  sequence:{1800001:'choose pay',1800002:'recall commit'},
  staged:{1500001:'show decline duel answer reward',1500002:'muster arm',1500003:'price aim settle'},
  strikeChoice:{1600001:'offer plan obtain',1600002:'offer'},
  suit:{2200001:'reward',2200002:'pay'},
};
const required={
  'seizure.window':['夺锐','止啼'],'seizure.grant':['夺锐'],
  'tribute.target':['归心'],'tribute.left':['归心'],
};

export function bindStages(effects,skills){
  const byKey=index(skills,s=>s.key,'skill');
  exact(Object.keys(owners),Object.keys(stages),'Staged effects');
  const structures=new Set();
  for(const e of effects){
    const routes=owners[e.kind];
    const relevant=skills.flatMap(s=>s.executableRules.filter(r=>r.context.includes(e.kind)).map(r=>({
      key:s.key,id:r.id,ref:r.id+(r.requiresSpent?'+':''),
    })));
    if(routes){
      exact(Object.keys(routes),relevant.map(r=>r.ref),'Stage owners '+e.kind);
      exact(Object.values(routes).flatMap(words),Object.keys(stages[e.kind]),'Program stages '+e.kind);
    }
    for(const shape of e.shapes)for(const b of shape.branches){
      const id=e.kind+'.'+b.value;
      if(b.field==='stage'){
        b.rules=relevant.filter(r=>words(routes[r.ref]).includes(b.value)).map(({id,key})=>({id,key}));
        assert(b.rules.length,'Stage has no execution context '+id);
        b.skills=distinct(b.rules.map(r=>r.key));
      }
      if(b.field==='required'){
        b.skills=required[id];
        assert(b.skills?.length,'Unknown structure '+id);
        structures.add(id);
      }
      for(const key of b.skills){
        const s=byKey.get(key);
        assert(s&&s.context.some(n=>n.split('.')[0]===e.kind),'Missing context '+id+' '+key);
        (s.variants??=[]).push({kind:e.kind,shape:shape.id,field:b.field,value:b.value});
      }
    }
  }
  exact(structures,Object.keys(required),'Structural effects');
}
