// SPDX-License-Identifier: GPL-3.0-only
// A conditional lowering candidate only. In particular, this is not an
// installed rule, an admitted source skill, a command or a safe runtime guard.
// Native currently has no capAtLeast Guard. The caller must prove the
// obligation before installing a corresponding Program in an audited pack.
export const schema='opensha/noname-atomic-vitals/1';
export function proposeNonlethalMaxHp(input){
 if(!input||Object.getPrototypeOf(input)!==Object.prototype||Object.keys(input).sort().join(' ')!=='api n schema who')throw Error('Unsupported maxHp projection: fields');
 if(input.schema!==schema||input.api!=='player.loseMaxHp')throw Error('Unsupported maxHp projection: API');
 if(!Number.isSafeInteger(input.n)||input.n<1||input.n>255)throw Error('Unsupported maxHp projection: literal positive integer');
 const who=input.who==='owner'?'owner':input.who==='eventTarget'?'target':null;
 if(!who)throw Error('Unsupported maxHp projection: subject');
 return {kind:'conditional-native-program',program:{act:{effect:{loseMaxHp:{who,n:input.n}}}},
   obligation:{kind:'nonlethal-finite-vitals',who,strictlyGreaterCap:input.n},admitted:false};
}
