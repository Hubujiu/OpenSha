// SPDX-License-Identifier: GPL-3.0-only
// Authoring-only projection. A lowered Program is NOT a command or a runtime
// capability. Only a separately reviewed, installed native rule can issue it.
export const schema='opensha/noname-atomic-operation/1';
export function lowerAtomic(input){
 if(!input||Object.getPrototypeOf(input)!==Object.prototype||Object.keys(input).sort().join(' ')!=='api n schema who')throw Error('Unsupported atomic operation: fields');
 if(input.schema!==schema)throw Error('Unsupported atomic operation: schema');
 if(!Number.isSafeInteger(input.n)||input.n<1||input.n>255)throw Error('Unsupported atomic operation: positive integer');
 const who=input.who==='owner'?'owner':input.who==='eventTarget'?'target':null;
 if(!who)throw Error('Unsupported atomic operation: subject');
 // No inference from method names alone. Contextual provenance, source
 // triggers, modifiers, animation and nonordinary draw/HP paths remain held.
 if(!['player.draw','player.loseHp'].includes(input.api))throw Error('Unsupported atomic operation: capability');
 return {act:{effect:{[input.api==='player.draw'?'draw':'loseHp']:{who,n:input.n}}}};
}
