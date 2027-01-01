// Reproduce five-seat tables and public menu choices without copying
// internal game states. Each epoch covers every unordered version pair.
import assert from "node:assert/strict";

// Emit one row per parent, including forced moves. The chosen entry is
// already in the complete transcript. Keep every other command in the
// actor's order so omitted, duplicated or swapped siblings are detectable.
export function siblingRow(revision,actions,chosen,siblings){
  assert.ok(Number.isInteger(chosen)&&chosen>=0&&chosen<actions.length,"Missing selected command");
  assert.equal(siblings.length,actions.length-1,"Incomplete sibling set");
  const unique=new Set();
  for(const [i,action] of actions.entries()){
    assert.equal(action.stamp,revision,"Wrong menu revision");
    const key=JSON.stringify(action);
    assert.ok(!unique.has(key),"Duplicate public command");
    unique.add(key);
    if(i===chosen)continue;
    const row=siblings[i<chosen?i:i-1];
    assert.deepEqual(row.action,action,"Reordered sibling");
    assert.equal(row.next.revision,revision+1,"Wrong sibling revision");
  }
  return JSON.stringify({revision,actions,chosen,siblings});
}

// Every corruption is submitted with the unmodified complete game.
// Require the intended refusal, not a later EOF or parse error.
export function checkSiblingStream(id,rows,reject){
  function change(i,edit,reason){
    const row=JSON.parse(rows[i]);
    edit(row);
    reject([...rows.slice(0,i),JSON.stringify(row)],"menu "+i+": "+reason);
  }
  // Delete one unselected option *and* its successor. The remaining
  // commands still match, the elected one is unchanged and the counts
  // agree. Only an independent reconstruction can detect the omissions.
  function omit(i,where){
    change(i,r=>{
      const j=r.actions.findIndex(where);
      assert(j>=0&&j!==r.chosen);
      r.actions.splice(j,1);
      r.siblings.splice(j<r.chosen?j:j-1,1);
      if(j<r.chosen)r.chosen--;
      assert.equal(r.siblings.length+1,r.actions.length);
    },"public commands differ from legal domain");
  }
  if(id===66){
    // An ordinary attack is still available at revision 6. Leave the
    // helper in play and try to add the same activation after it is spent.
    const before=JSON.parse(rows[6]);
    const call=before.actions.find(a=>a.kind===1&&a.name==="激将");
    assert(call);
    change(10,r=>{
      assert(!r.actions.some(a=>a.name===call.name));
      const i=r.actions.length-1;
      assert(r.chosen<i);
      const action={...call,stamp:r.revision};
      r.actions.splice(i,0,action);
      r.siblings.splice(i-1,0,{...r.siblings.at(-1),action});
    },"public commands differ from legal domain");
    return;
  }
  if(id===514){
    const {actions,chosen}=JSON.parse(rows[150]);
    // Four possible targets give four singletons, six pairs and four
    // triples, independently for the printed attack and each conversion.
    for(const name of ["","杀","火杀","雷杀"]){
      const attacks=actions.filter(a=>a.kind===2&&a.name===name&&a.choice===(name?2469:0));
      assert(attacks.every(a=>a.costs.length===1&&a.costs[0]===5));
      assert.deepEqual([1,2,3].map(n=>attacks.filter(a=>a.targets.length===n).length),[4,6,4]);
    }
    assert.equal(actions[chosen].name,"火杀");
    omit(150,a=>a.name==="雷杀"&&a.targets.length===3);
    return;
  }
  if(id===589){
    const {actions}=JSON.parse(rows[152]);
    // This time the last hand card is an evade. Only the conversion
    // supplies an attack, and only the two other survivors are targets.
    for(const name of ["杀","火杀","雷杀"]){
      const attacks=actions.filter(a=>a.kind===2&&a.name===name);
      assert(attacks.every(a=>a.choice===2469&&a.costs.length===1&&a.costs[0]===44));
      assert.deepEqual(attacks.map(a=>a.targets),[[2],[2,3],[3]]);
    }
    omit(152,a=>a.name==="火杀"&&a.targets.length===2);
    return;
  }
  if(id!==46)return;
  reject(rows.slice(0,1),"truncated menu stream");
  reject([...rows,rows[0]],"trailing menu rows");
  change(0,r=>r.revision++,"wrong menu revision");
  change(5,r=>r.chosen++,"wrong selected command");
  change(5,r=>r.siblings.pop(),"incomplete menu");
  change(5,r=>r.siblings.push(r.siblings[0]),"incomplete menu");
  change(5,r=>r.actions[2]=r.actions[1],"invalid menu shape");
  change(5,r=>r.siblings.reverse(),"wrong sibling command 1");
  change(5,r=>r.siblings[0].next.evidenceVersion=1,"unknown or mixed replay evidence version");
  change(5,r=>delete r.siblings[0].next.pilot.paymentTracks,"missing replay evidence paymentTracks");
  change(5,r=>r.siblings[0].next.revision++,"sibling 1: menu kernel rejected transition");
  change(5,r=>r.siblings[0].next.journal.pop(),"sibling 1: menu kernel rejected transition");
  change(5,r=>r.siblings[0].next.atlasRank=1,"sibling 1: menu history rejected transition");
  // Shorten both lists together. The frame fixes the exact ballot width.
  change(13,r=>{r.actions.pop();r.siblings.pop()},"invalid menu shape");
  omit(5,a=>a.kind===2&&a.costs[0]===132&&a.targets[0]===3);
  omit(5,a=>a.kind===1);
  omit(43,a=>a.kind===6&&a.costs[0]===14);
  omit(83,a=>a.kind===1&&a.name==="木牛流马");
  // A matching pair of extra command fields must also be rejected.
  change(5,r=>{
    r.actions.at(-1).choice++;
    r.siblings.at(-1).action.choice++;
  },"public commands differ from legal domain");
}

function dice(seed){
  return n=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return Math.floor(seed/2**32*n);
  };
}

function shuffle(keys,roll){
  const out=keys.slice();
  for(let i=out.length-1;i>0;i--){
    const j=roll(i+1);
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}

// Explore choices the bot would rarely make. Only the public action
// list, actor's prompt and ordinary bot decision are available here.
function decide(v,normal,mode,roll){
  if(mode===0||v.turn.number===0)return normal;
  const options=v.actions,q=v.prompt;
  if(q.kind==="pick"&&roll(100)<[0,33,64,90][mode]){
    let choices=options.filter(a=>a.type==="choose"&&!/^(取消|不|放弃|拒|跳过|结束)/.test(q.options[a.index]?.label??""));
    if(!choices.length||!roll(9))choices=options;
    return choices[roll(choices.length)];
  }
  if(q.kind==="play"&&roll(100)<[0,20,52,74][mode]){
    const skills=options.filter(x=>x.type==="activate"&&!v.declined?.includes(x.name));
    const cards=options.filter(x=>x.type==="play"||x.type==="recast");
    const choices=skills.length&&roll(4)>0?skills:cards;
    if(choices.length)return choices[roll(choices.length)];
  }
  return mode>=2&&roll(100)<22&&q.kind!=="play"?options[roll(options.length)]:normal;
}

// Follow the varied policy until the specified command, select the
// witness branch (including a decision another policy would decline),
// then continue to the actual result with the ordinary bot.
const focus=new Map([
  [46,[53,0,57]], [66,[10,2,10]], [165,[8,3,9]], [193,[23,2,24]], [207,[259,1,260]],
  [228,[73,1,77]], [261,[56,0,60]], [445,[115,0,116]], [448,[53,4,56]],
  [469,[153,1,154]], [476,[125,0,127]], [493,[109,0,110]], [511,[175,0,176]],
  [514,[150,30,151]], [589,[152,7,153]],
  [739,[59,0,62]], [772,[16,0,17]], [858,[567,1,568]], [969,[64,4,66]], [1071,[234,1,235]],
  [1214,[331,0,332]], [1240,[30,0,31]], [1296,[53,0,54]], [1313,[99,2,101]],
  [1466,[32,5,33]],
]);

export function successorCases(keys,coveringBlocks,sweep){
  assert(keys.length>=5&&new Set(keys).size===keys.length,"Duplicate or missing pool version");
  const rows=[];
  let id=0;
  for(let epoch=0;epoch<4;epoch++){
    const order=shuffle(keys,dice(99187+epoch*2029));
    const blocks=coveringBlocks(keys.length,dice(9889+epoch*1543));
    const pairs=new Set(),frequency=keys.map(()=>0);
    for(const block of blocks){
      assert(block.length===5&&new Set(block).size===5&&
        block.every(i=>Number.isInteger(i)&&i>=0&&i<keys.length),"Invalid five-seat block");
      for(const i of block){
        frequency[i]++;
        for(const j of block)if(j>i)pairs.add(i*keys.length+j);
      }
      const index=id++,mode=(index%keys.length+epoch)%4,seed=38001+index;
      const item=focus.get(index);
      if(!sweep&&!item)continue;
      const roll=dice(seed*313+211);
      const [at,choice,last]=sweep?[]:item;
      const cold=sweep?[12+index%40]:Array.from({length:last-at+1},(_,i)=>at+i);
      const choose=(v,normal)=>{
        const revision=v.actions[0].at;
        if(revision===at){
          assert(v.actions[choice],"Missing witness at "+index+"/"+at);
          return v.actions[choice];
        }
        if(!sweep&&index===739&&revision===60)return v.actions[1];
        if(!sweep&&revision>at)return normal;
        return decide(v,normal,mode,roll);
      };
      // These ballots settle before an unrelated new play menu. Cold
      // restore the new phase too, and branch at the original decision.
      const prefixes=index===858||index===1214?[at]:cold;
      rows.push({id:index,epoch,seed,pool:block.map(k=>order[k]),select:choose,cold,prefixes,successors:true,last});
    }
    // An earlier complete rotation must never mask a later short one.
    assert.equal(pairs.size,keys.length*(keys.length-1)/2,"Missing pairs in epoch "+epoch);
    assert.equal(new Set(frequency).size,1,"Unbalanced seats in epoch "+epoch);
  }
  if(!sweep)assert.equal(rows.length,focus.size);
  return rows;
}

// Negative checks replace an authenticated field or an in-range choice.
// A parse failure or another ledger's unrelated refusal does not count.
export function checkSuccessor(id,history,rejectPrefix,authorize,certify){
  const state=i=>history.moves[i].next;
  const cards=i=>state(i).transfers.map(x=>x.id);
  const reject=(i,key,edit,lean,host)=>rejectPrefix(history,i,"menu-"+id+"-"+key,edit,lean,host);
  const ordered=/invalid ordered selection/,pilot=/invalid pilot continuation/;
  const reaction=/invalid reaction choice or history/;
  switch(id){
    case 46:{
      const w=state(53).pilot.suitTrack;
      assert.deepEqual([w.last,w.suits,w.pending,state(53).resolving],[1,[1,3],[0,1],[119,84]]);
      assert.deepEqual([54,55].map(i=>state(i).pilot.reaction.ref),[1,0]);
      assert.deepEqual([55,56].map(i=>state(i).pilot.suitTrack.pending),[[0],[]]);
      for(const [k,field] of [["rescued",{last:0}],["parent",{pending:[1]}],["child",{pending:[0]}]]){
        reject(53,k,({next})=>Object.assign(next.pilot.suitTrack,field),reaction,/Reaction choice or history/);
      }
      break;
    }
    case 66:{
      const s=state(9);
      assert.deepEqual([s.callAllowed,s.usage.attacks,s.prompt,s.actor,s.owner],[true,1,3,3,3]);
      rejectPrefix(history,10,"menu-66-exhausted",({action})=>{
        Object.assign(action,{name:"激将",kind:1,costs:[],targets:[]});
      },/rejected after revision 10, actor 3, action 1/,undefined,/card or skill/);
      break;
    }
    case 165:{
      assert.deepEqual([state(6).resolving,state(7).resolving,state(7).pilot.dodges],[[43,50],[43],[50]]);
      assert(state(7).discard.includes(50));
      assert.equal(history.moves[8].action.choice,3);
      // The interrupted payment can only be redeemed for its original attack.
      for(const [k,field] of [["aims",{aims:[1]}],["slash",{slash:[19]}]]){
        const moves=history.moves.slice();
        moves[5]=structuredClone(moves[5]);
        Object.assign(moves[5].next.pilot,field);
        rejectPrefix({...history,moves},8,"menu-165-"+k,()=>{},pilot);
      }
      break;
    }
    case 193:{
      const t=state(23);
      assert.deepEqual(t.people[2].equipment,[137,151,160,156,161]);
      assert.deepEqual(t.people[2].hand.slice(-2),[141,13]);
      assert.deepEqual([state(22).draw.length,t.draw.length,t.atlasRank],[136,129,5]);
      for(const i of [209,624])reject(23,"late-"+i,({next:{transfers:x}})=>{
        [x[i],x[i+1]]=[x[i+1],x[i]];
      },pilot,/equipment grant lifetime/);
      reject(23,"rank",({next})=>next.atlasRank=13,ordered,/Single-use rank history/);
      break;
    }
    case 207:
    case 493:{
      const i=id===207?259:109,t=state(i),s=state(i-1);
      assert.deepEqual(s.pilot.transfer.materials,[]);
      assert.deepEqual([t.turn-s.turn,t.owner,t.phase,cards(i)],id===207?[1,0,3,[25,61]]:[0,0,3,[93,3,26]]);
      assert(t.ticks.some(e=>e.kind===2&&e.value===2));
      const q=t.journal.find(row=>row.query?.event.point==="@drawCount")?.query;
      assert.equal(q.result,2);
      reject(i,"flip",({action})=>action.choice=1-action.choice,pilot,/Physical response allocation/);
      break;
    }
    case 228:{
      assert.deepEqual(cards(74),[27,74]);
      assert.deepEqual(state(74).ruleAnswer,{owner:4,id:3});
      assert.deepEqual([cards(75),state(75).count],[[121],4]);
      // Lean compares the pending key with the interpreter at suspension.
      // The host checks that key against the response on the following edge.
      const pending=state(74), accepted=state(75), answer=history.moves[75].action;
      assert.deepEqual(accepted.journal[0],{step:{label:{answer:{key:pending.ruleAnswer,yes:true}}}});
      certify(pending,accepted,answer);
      const missing={...pending};
      delete missing.ruleAnswer;
      assert.throws(()=>certify(missing,accepted,answer),/rejected rule answer$/);
      reject(74,"missing-answer",({next})=>delete next.ruleAnswer,
        /extension journal does not match the rule interpreter or the submitted choices/);
      reject(75,"short-menu",({next})=>next.count=3,pilot);
      reject(76,"wrong-target",({action})=>action.choice=1,pilot);
      break;
    }
    case 261:
    case 476:{
      const i=id===261?56:125;
      assert.deepEqual(cards(i),id===261?[141,63,141]:[98,60,98]);
      assert.deepEqual(state(i).ruleAnswer,{owner:state(i).owner,id:3});
      const debt={...state(i-1).pilot.group,stage:"return",count:2};
      assert.deepEqual(state(i+1).pilot.group,debt);
      assert.deepEqual(cards(i+1),id===261?[137]:[130]);
      reject(i+1,"forgiven",({next})=>delete next.pilot.group,ordered,/Ordered selection/);
      reject(i+1,"overpaid",({next})=>next.pilot.group.count++,ordered,/Ordered selection/);
      break;
    }
    case 445:
      assert.deepEqual([state(114).atlasRank,state(115).atlasRank,cards(115)],[9,5,[36,130]]);
      assert.equal(state(115).pilot.giftRewards[0].id,36);
      reject(115,"stale-rank",({next})=>next.atlasRank=9,ordered,/Single-use rank history/);
      break;
    case 448:
      assert.deepEqual([state(53).atlasRank,state(53).resolving,state(53).people[4].equipment],[2,[148],[147]]);
      assert.deepEqual([state(55).atlasRank,state(55).resolving,state(55).people[4].equipment],[13,[],[147,148,160,155]]);
      reject(53,"held",({next})=>next.atlasRank=6,ordered,/Single-use rank history/);
      reject(55,"resumed",({next})=>next.atlasRank=2,ordered,/Single-use rank history/);
      break;
    case 469:{
      assert.equal(history.moves[153].action.choice,1);
      assert.deepEqual(cards(153),[86,135,117,62]);
      const [settled]=state(153).pilot.handSettlements;
      assert.deepEqual([settled.target,settled.start,settled.stop,settled.delta],[2,0,2,2]);
      reject(153,"unattributed",({next})=>next.pilot.handSettlements=[],/rejected after revision 153,/,/Ordered selection/);
      reject(153,"wrong-draw",({action})=>action.choice=0,ordered,/Ordered selection/);
      break;
    }
    case 511:
      assert.deepEqual([state(174).followUps,state(175).modes,cards(175)],[[0],[3],[27,60]]);
      assert.deepEqual(state(175).pilot.giftRewards,[{id:27,owner:3,start:1,stop:2}]);
      reject(175,"lost-gift",({next})=>delete next.pilot.giftRewards,/invalid gift history/,/Gift history/);
      reject(175,"reassigned",({next})=>next.pilot.giftRewards[0].owner=1,/invalid gift history/,/Gift history/);
      break;
    case 514:{
      const s=state(149),t=state(150);
      assert.deepEqual([s.actor,s.people[4].hand,s.people[4].equipment],[4,[5],[144,154,161]]);
      assert.deepEqual(history.moves[150].action,
        {actor:4,stamp:150,kind:2,choice:2469,costs:[5],targets:[0,1,2],name:"火杀"});
      assert.deepEqual([t.people[4].hand,t.resolving,t.usage.attacks],[[],[5],1]);
      assert.deepEqual([s,t].map(x=>x.pilot.paymentTracks[0].uses),[7,8]);
      rejectPrefix(history,150,"menu-514-four-targets",({action})=>action.targets.push(3),
        /rejected after revision 150, actor 4, action 2/,undefined,/card or skill/);
      // A local comparison of payment shapes, separate from the replay.
      // Restore the two-card price and include either a mount or the weapon
      // itself. Listing the last hand card first must not add targets.
      const fullPrice=structuredClone(s);
      fullPrice.pilot.paymentTracks[0].discount=0;
      for(const costs of [[5,154],[154,5],[5,144],[144,5]]){
        const attack={...history.moves[150].action,costs};
        authorize(fullPrice,{...attack,targets:[0]});
        for(const targets of [[0,1],[0,1,2]])
          assert.throws(()=>authorize(fullPrice,{...attack,targets}),/card or skill/);
      }
      break;
    }
    case 589:{
      const s=state(151),t=state(152);
      assert.deepEqual(s.people.map(p=>p.life),[2,2,0,0,0]);
      assert.deepEqual(s.people[4].hand,[44]);
      assert.deepEqual(history.moves[152].action,
        {actor:4,stamp:152,kind:2,choice:2469,costs:[44],targets:[2,3],name:"雷杀"});
      assert.deepEqual([t.people[4].hand,t.resolving,t.usage.attacks],[[],[44],1]);
      assert.deepEqual([s,t].map(x=>x.pilot.paymentTracks[0].uses),[4,5]);
      rejectPrefix(history,152,"menu-589-dead-target",({action})=>action.targets.unshift(0),
        /rejected after revision 152, actor 4, action 2/,undefined,/rejected targets/);
      break;
    }
    case 739:{
      const a=state(59).pilot,b=state(60).pilot;
      assert.deepEqual([a.reserve.stage,a.candidates,b.tag,b.candidates],["cut",[1,2,4],"raidAim",[1,2,4]]);
      assert.deepEqual(cards(60),[]);
      reject(59,"duplicate",({next})=>next.pilot.candidates[1]=1,pilot,/paid distance/);
      reject(60,"reordered",({next})=>next.pilot.candidates.reverse(),pilot,/paid distance/);
      break;
    }
    case 772:
      assert.deepEqual([state(15).atlasRank,cards(16),state(16).atlasRank],[0,[151,151,4],2]);
      reject(16,"old-rank",({next})=>next.atlasRank=0,ordered,/Single-use rank history/);
      reject(16,"unpaid",({action})=>action.choice=1,ordered,/Single-use rank history/);
      break;
    case 858:{
      const t=state(567);
      assert.deepEqual([state(566).turn,t.turn,t.owner,t.phase],[101,103,1,3]);
      assert.deepEqual(t.transfers.slice(-2).map(m=>[m.id,m.src,m.dst]),[[28,0,7],[100,0,7]]);
      assert.deepEqual(t.journal.filter(o=>o.query).map(o=>o.query.view.turn),[102,103]);
      reject(567,"claim",({action})=>action.choice=0,/rejected after revision 567,/,/status ledger/);
      reject(567,"pre-draw",({next})=>next.journal.find(o=>o.query?.view.turn===103).query.view.stock--,
        pilot,/end-phase draw or close/);
      break;
    }
    case 969:{
      const t=state(64),u=state(65);
      assert.deepEqual([cards(64),t.pilot.reward.stage,t.pilot.collection.stage,t.actor],[[87,153],"aid","pending",2]);
      assert.deepEqual([cards(65),u.pilot.collection.stage,u.actor,u.pilot.collection.choices],[[16,9],"target",4,[3]]);
      for(const i of [64,65])reject(i,"lost-"+i,({next})=>delete next.pilot.collection,
        /invalid collection or discount ledger/,/ordered collection or discount/);
      break;
    }
    case 1071:{
      const t=state(234);
      assert.deepEqual([state(233).pilot.transfer.stage,history.moves[234].action.choice],["offer",1]);
      assert.deepEqual(t.deaths,[{victim:3,credit:2,start:0,stop:3}]);
      assert.deepEqual(cards(234).slice(0,3),[128,9,44]);
      reject(234,"accepted",({action})=>action.choice=0,pilot,/Physical response allocation/);
      reject(234,"uncredited",({next})=>next.deaths=[],/rejected after revision 234,/,/Physical response allocation/);
      break;
    }
    case 1214:{
      const s=state(330),t=state(331);
      assert.deepEqual([s.demand,s.actor,s.owner,history.moves[331].action.costs],[4,1,1,[73]]);
      assert.deepEqual(t.flags,[...s.flags,"msgs-3338-classic/sk-3339/基本"]);
      reject(331,"missing",({next})=>next.flags.pop(),/rejected after revision 331,/,/paid judgment/);
      reject(331,"equipment",({next})=>next.flags[1]=next.flags[1].replace("基本","装备"),
        /rejected after revision 331,/,/paid judgment/);
      break;
    }
    case 1240:
    case 1296:{
      const i=id===1240?30:53,card=i===30?98:90,s=state(i-1),t=state(i);
      assert.deepEqual([s.pilot.tag,s.followUps,s.pilot.recovery.menu[0]],["followPhysical",[],[card,0]]);
      assert.deepEqual([cards(i),t.pilot.recovery.played],[[card],[card,0]]);
      if(id===1240){
        assert.deepEqual(t.flags,[...s.flags,"msgs-3345-classic/sk-3346/use"]);
        reject(i,"lost",({next})=>next.flags.pop(),/rejected after revision 30,/,/turn use ledger/);
        reject(i,"twice",({next})=>next.flags.push(next.flags.at(-1)),/rejected after revision 30,/,/turn use ledger/);
      }else{
        assert.deepEqual([s.atlasRank,t.atlasRank],[0,4]);
        for(const rank of [0,5])reject(i,"rank-"+rank,({next})=>next.atlasRank=rank,ordered,/Single-use rank history/);
      }
      break;
    }
    case 1313:{
      const t=state(99),u=state(100);
      assert.deepEqual(cards(99),[29,37]);
      assert.deepEqual(t.pilot.delayWindow.issued,[{program:2400001,owner:1,card:37,seq:219,turn:11,move:1}]);
      assert.deepEqual([cards(100),u.transfers[2].dst,u.actor,u.count],[[37,37,37],13,4,3]);
      reject(99,"sealed",({action})=>action.choice=1,pilot);
      reject(100,"target",({next})=>next.count=2,pilot);
      reject(100,"pass",({action})=>action.choice=3,/rejected after revision 100,/,/delayed payment/);
      break;
    }
    case 1466:{
      const t=state(32),u=state(33);
      assert.deepEqual([state(31).atlasRank,cards(32),t.atlasRank,t.pilot.reserve.stage],[11,[9],11,"cut"]);
      assert.deepEqual(t.pilot.queuedDraws,[{id:800003,seat:1,count:1}]);
      assert.deepEqual(u.pilot.visits,[{id:800003,seat:1,start:2,stop:3}]);
      assert.deepEqual(cards(33),[156,152,52,9]);
      const distribution=/invalid paid selection/,host=/Paid selection/;
      reject(32,"unearned",({next})=>next.pilot.queuedDraws[0].count=2,distribution,host);
      reject(32,"lost",({next})=>delete next.pilot.queuedDraws,distribution,host);
      reject(33,"interceptor",({next})=>next.pilot.visits[0].seat=3,distribution,host);
      reject(33,"earlier",({next})=>next.pilot.visits[0].start=1,distribution,host);
      break;
    }
    default:assert.fail("Missing successor check "+id);
  }
}
