import assert from 'node:assert/strict';
import {distinct,exact,words} from './shared.mjs';

// The inventory intentionally scans each complete declaration, including
// its nested grant, and separately scans the granted entry. The two keys
// share an ID, but only the second entry runs behind the spent-source guard.
// Keep common operations on both paths (e.g. both 自立 and 排异 can draw).
const fieldGrant='activeField activateField useGrant runField cue';
const scopes=new Map([
  // engine/atomic/fields.ts: scheduleThreshold -> prepare -> reward ->
  // complete. Only activeField -> activateField -> useGrant pays a field,
  // selects a seat, consumes the phase flag and tests for extra damage.
  [1000004,{
    sourceKey:'msgs-263-classic/sk-265',grantKey:'msgs-263-classic/sk-273',
    common:'event.announce choice.request grant.grantAction card.draw',
    source:'filter.fieldThreshold health.max health.recover',
    grant:'cards.releaseField choice.cards choice.targets filter.ifMoreHand health.damage limit.usageFlag',
    sourceHandlers:'scheduleThreshold prepare reward complete runField cue',grantHandlers:fieldGrant,
    sourceBackend:'draw heal logSkill loseMaxHp',grantBackend:'damage draw flag logSkill',
  }],
  // fields.ts: prepare draws from the pile size; exchange selects cards
  // on both sides. useGrant uses take(...,false) to discard a board card.
  // These two host calls are not native lowerings of drawPer/discardBoard.
  [1000006,{
    sourceKey:'msgs-3120-classic/sk-3122',grantKey:'msgs-3120-classic/sk-3123',
    common:'event.announce choice.request grant.grantAction choice.cards',
    source:'filter.fieldThreshold health.max cards.drawPer cards.swapEqual',
    grant:'cards.discardBoard cards.releaseField choice.targets',
    sourceHandlers:'scheduleThreshold prepare exchange complete runField cue',grantHandlers:fieldGrant,
    sourceBackend:'logSkill loseMaxHp',grantBackend:'logSkill',
    sourceHost:'draw',grantHost:'take',
  }],
  // engine/atomic/progress.ts: prepareProgress grows, heals and changes
  // the loadout. countExits and the loss branch of runProgress belong to
  // the derived key only, including its optional draw.
  [1400002,{
    sourceKey:'msgs-3004-classic/sk-3642',grantKey:'msgs-3004-classic/sk-3007',
    common:'event.announce',
    source:'filter.livingRecipient health.raiseCap health.recover skills.grantAndRevoke',
    grant:'events.eachGearExit choice.request card.draw',
    sourceHandlers:'prepareProgress startProgress publish',
    grantHandlers:'countExits ownsGrant rewardWindow runProgress publish',
    sourceBackend:'heal logSkill',grantBackend:'draw logSkill',
  }],
]);

export function programScope(key,rule){
  const spec=scopes.get(rule.id);
  if(!spec){
    assert(!rule.requiresSpent,'Unreviewed granted program '+rule.id);
    return;
  }
  const {sourceKey,grantKey}=spec;
  const derived=key===grantKey,role=derived?'grant':'source',label=key+'#'+rule.id;
  assert(derived||key===sourceKey,'Unknown shared skill '+label);
  assert.equal(rule.requiresSpent,derived?sourceKey:undefined,'Wrong grant prerequisite '+label);
  const grantOnly=words(spec.grant);
  const sourceBackend=words(spec.sourceBackend),grantBackend=words(spec.grantBackend);
  const ownAtoms=distinct([...words(spec.common),...words(spec[role])]);
  const ownBackend=derived?grantBackend:sourceBackend;
  const ownHandlers=words(spec[role+'Handlers']);
  const handlers=[rule.dispatcher,...rule.continuations].map(h=>h.function);
  assert.equal(handlers[0],ownHandlers[0],'Changed entry '+label);
  exact(handlers,[...ownHandlers,...words(spec.grantHandlers)],'Shared handlers '+label);
  exact(rule.capabilities,[...ownAtoms,...grantOnly],'Shared operations '+label);
  exact(rule.backend,[...ownBackend,...grantBackend],'Shared backend '+label);
  return {role,sourceKey,grantKey,ownAtoms,grantOnly,ownBackend,
    grantOnlyBackend:grantBackend.filter(k=>!sourceBackend.includes(k)),
    ownHandlers,hostEffects:words(spec[role+'Host']??'')};
}
