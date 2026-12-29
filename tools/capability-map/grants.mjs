import assert from 'node:assert/strict';
import {has,publicSkills} from '../../engine/abilities/loadout.ts';
import {querySkills,recruitment,responseCount} from '../../engine/atomic/queries.ts';
import {exact,index} from './shared.mjs';

// The holder need not be the skill's source. A successful challenge to a
// bluff has the opposite result: only a truthful card marks the challenger.
const conditionals={
  无双:{source:'无前',state:{breaches:[1]},condition:'无前的破防目标表非空'},
  完杀:{source:'极略',state:{finalBlow:true,spent:["拜印"]},condition:'极略已支付完杀'},
  集智:{source:'决堰',state:{benefit:'treasure'},condition:'决堰获得宝物栏收益'},
  缠怨:{source:'蛊惑',sourceOwner:'于吉',state:{resent:true},condition:'质疑者核实声明为真'},
};

export function grantBindings(inv,profiles){
  const byId=index(profiles,p=>p.id,'profile');
  const acquired=index(profiles.filter(p=>!p.initial),p=>p.key,'granted profile');
  exact(acquired.keys(),inv.derivedGrants.map(g=>g.key),'Granted profiles');
  exact(Object.keys(conditionals),inv.derivedGrants.filter(g=>!g.requiresSpent).map(g=>g.key),'Conditional grants');
  return inv.derivedGrants.map(g=>{
    const {key}=g,profile=acquired.get(key);
    const details=g.requiresSpent?{source:g.requiresSpent,state:{spent:[g.requiresSpent]},condition:'来源技能已发动并记录'}:
      conditionals[key];
    if(!g.requiresSpent){
      assert.equal(g.trigger?.source,details.source,"Temporary grant source "+key);
      assert.ok(Object.hasOwn(details.state,g.trigger.when),"Temporary grant condition "+key);
    }
    const source=byId.get((details.sourceOwner??profile.owner)+'/'+details.source);
    assert(source,'Missing grant source for '+profile.id);
    const revoked=g.revoke??(key==='怀柔'?'决堰':null);
    const printed=profiles.filter(p=>p.owner===profile.owner&&p.initial).map(p=>p.key);
    const base={seat:0,hp:3,general:{name:profile.owner,versionKey:profile.version??undefined,skills:printed}};
    const active={...base,...details.state};
    assert(!has(base,key)&&!publicSkills(base).includes(key),'Premature grant '+key);
    assert(has(active,key)&&publicSkills(active).includes(key),'Inactive grant '+key);
    if(revoked)assert(has(base,revoked)&&!has(active,revoked)&&!publicSkills(active).includes(revoked),'Not revoked '+revoked);
    // These two unqualified skills share a query with a printed bearer.
    // Exercise that query on both loadouts before attaching its ID.
    if(key==='无双'){
      for(const request of ['duel','evade']){
        assert.equal(responseCount(base,request),1);
        assert.equal(responseCount(active,request),2);
      }
      profile.queryRule=querySkills(active,'responseCount',{request:'evade'}).find(q=>q.key===key).id;
    }
    if(key==='激将'){
      assert.equal(recruitment(base,true,'slash'),undefined);
      const query=recruitment(active,true,'slash');
      assert.equal(query.key,key);
      profile.queryRule=query.id;
    }
    profile.grantedBy=source.id;
    return {...g,holder:profile.id,from:source.id,condition:details.condition,revoked};
  });
}
