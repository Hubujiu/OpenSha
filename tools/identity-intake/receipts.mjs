import assert from 'node:assert/strict';

// Keep the exported report format flat. The Lean decoder receives a tagged
// union so an unused field (e.g. a health price AND a card price) cannot
// silently disappear during projection.
export function reportedReceipt(w){
  const {point,event,branch='',versionKey,key,program,seed,trace,revision,actor,command,sha256,...data}=w;
  const row=(kind,names)=>{
    assert.deepEqual(Object.keys(data).sort(),names.split(' ').sort(),'Unexpected receipt fields');
    assert.equal(Object.hasOwn(w,'branch'),point!=='recruit','Unexpected receipt branch');
    return {event,branch,outcome:{[kind]:data}};
  };
  switch(point){
    case 'injured':
      if(data.attack!==null)assert.deepEqual(Object.keys(data.attack??{}).sort(),['card','claimed','source'],
        'Unexpected attack receipt fields');
      return row('injured','hit amount effect target cards attack');
    case 'retrial':return row('retrial','old card zone');
    case 'recruit':return row('recruit','effect helper need cards');
    case 'play':
      if(Object.hasOwn(data,'cards'))return row('contest','target cards');
      if(Object.hasOwn(data,'hp'))return row('health','target price hp');
      return row('equipment','target price card');
    default:throw Error('No physical evidence contract for '+point);
  }
}

// Only the trace and its absolute move index enter this projection. In
// particular no card, seat, quantity or alleged cost comes from a witness.
// An injury can have several replies, so inspect the latest damage per seat
// in this turn, even when it predates the immediately preceding answer.
export function physicalFrame(moves,index){
  const prior=moves[index-1].next,{action,next}=moves[index];
  const {actor,prompt,owner,phase,count,demand,aidedTarget,pointOffer,resolving}=prior;
  const people=prior.people.map(({hand,equipment,role,life,hp,cap},seat)=>{
    let damage=null;
    for(let i=index-1;i>=0&&moves[i].next.turn===prior.turn;i--){
      const delta=moves[i].next.people[seat].changes.findLast(d=>d.kind===0);
      if(delta){damage=delta.amount;break}
    }
    return {hand,equipment,role,life,hp,cap,damage,priorChanges:prior.people[seat].changes,changes:next.people[seat].changes};
  });
  return {actor,prompt,owner,phase,count,demand,aidedTarget,pointOffer,resolving,people,action,
    recent:moves.slice(Math.max(0,index-3),index).reverse().map(m=>m.action),
    pile:prior.draw.length+prior.discard.length,priorTransfers:prior.transfers,transfers:next.transfers,
    flags:prior.flags,afterFlags:next.flags};
}
