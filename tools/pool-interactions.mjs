import assert from "node:assert/strict";

// Keep the original block index even for a single failing seed. Both
// the public policy and the cold-restore schedule depend on this index.
export function matrixCases(blocks,seeds){
  const rows=Array.from(blocks,(block,index)=>({
    block,seed:index+10000,varied:index%2===1,cold:index%9===0,
  }));
  if(!seeds.length)return rows;
  const selected=new Set(seeds);
  assert.equal(selected.size,seeds.length,"Duplicate matrix seed");
  const result=rows.filter(row=>selected.has(String(row.seed)));
  assert.equal(result.length,seeds.length,"Unknown matrix seed");
  return result;
}

// Historical five-seat regression fixtures, in seat order. Page numbers here
// abbreviate version keys. The selection policy never reads these fixtures.
const crafted=[
 // retained equipment transfers, discard claims, debtor/recipient seats
 [2153,3101,3004,2797,2468],[1602,3004,2797,3776,3101],[3439,2973,2938,1602,17464],
 [2797,3101,3439,2200,3170],[2762,3986,17464,2797,141],[3670,2475,1166,2797,1602],
 [141,2047,2048,3956,2153],[13676,2731,1602,3776,3439],[2200,3170,1065,2468,3004],
 // interrupted judgment, delays, black or hand transformations
 [2027,12405,1166,3956,3338],[2047,2048,1166,3956,363],[1379,2731,1166,2027,14396],
 [12405,13237,355,2468,4084],[14396,1379,2731,3300,3338],[1990,3300,3338,1532,14393],
 // lethal nesting, conditional healing, chain damage
 [3956,3807,2136,2017,13676],[3956,3807,2136,1536,1065],[3004,2136,1602,3602,3956],
 [3807,1536,3956,1541,3521],[263,3120,3990,1642,13406],[458,4647,2047,2153,3956],
 [2078,2086,228,141,351],[2136,1536,1065,13676,2017],[4743,4367,3602,2828,2762],
 // concurrent targets, gates, record queues and nested cleanup
 [3521,3525,1556,1541,4084],[363,3521,3170,1541,1556],[1379,3439,3998,4084,3776],
 [3998,3776,3101,4084,1642],[2973,2938,3998,1379,3439],[458,4647,3998,3776,14393],
 [3521,3525,2973,12409,13406],[2611,12848,3664,1532,2846],[2611,3602,2846,12848,2762],
 [17464,1532,14393,13676,2731],[12409,3345,3670,3986,1642],[2224,3300,2200,4084,3833],
 [3833,2200,3807,2731,14393],[561,359,1931,1416,1016],[679,2122,1932,367,2828],
 [12848,1532,4084,1556,3521]
];
const anchors=crafted.map(row=>row.map(page=>"msgs-"+page+"-classic"));
const baseline=new Set(anchors.flat());

function random(seed){
  let state=seed|0;
  return n=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return Math.floor((state/4294967296)*n);
  };
}

// Count each anchor just once. For every open seat, favor versions which
// have shared the fewest tables with the versions already in this row.
function supplements(keys){
  const used=new Map(),pick=random(913081);
  const pair=(a,b)=>a<b?a+"|"+b:b+"|"+a;
  function remember(row){
    for(let i=0;i<row.length;i++)for(let j=0;j<i;j++){
      const key=pair(row[i],row[j]);
      used.set(key,(used.get(key)??0)+1);
    }
  }
  anchors.forEach(remember);
  return Array.from({length:160},(_,i)=>{
    const row=[keys[i%keys.length]];
    while(row.length<5){
      let best=Infinity;
      const tied=[];
      for(const key of keys){
        if(row.includes(key))continue;
        const score=row.reduce((sum,k)=>sum+(used.get(pair(key,k))??0),0);
        if(score<best){
          best=score;
          tied.length=0;
        }
        if(score===best)tied.push(key);
      }
      // A singleton still consumes one draw to keep later tie breaks stable.
      row.push(tied[pick(tied.length)]);
    }
    remember(row);
    return row;
  });
}

// Only the acting player's public decision surface is supplied. In particular
// the baseline move is the exact action returned by chooseBotAction(view).
function selector(mode,seed){
  const roll=random(seed);
  return (view,normalAction)=>{
    const {actions,prompt}=view;
    assert(actions.includes(normalAction),"Expected the bot action from this decision");
    if(mode===0||view.turn.number===0)return normalAction;
    if(prompt.kind==="pick"&&roll(100)<[0,17,55,34][mode]){
      let options=actions.filter(a=>a.type==="choose"&&
        !/^(取消|不|放弃|拒|跳过|结束)/.test(prompt.options[a.index]?.label??""));
      if(!options.length||roll(9)===0)options=actions;
      return options[roll(options.length)];
    }
    if(prompt.kind==="play"&&roll(100)<[0,10,22,48][mode]){
      const skills=actions.filter(a=>a.type==="activate"&&!view.declined?.includes(a.name));
      const cards=actions.filter(a=>a.type==="play"||a.type==="recast");
      const options=skills.length&&roll(4)>0?skills:cards;
      if(options.length)return options[roll(options.length)];
    }
    // Preserve the draw even on a play prompt, where we keep the bot move.
    if(mode>=2&&roll(100)<13&&prompt.kind!=="play")return actions[roll(actions.length)];
    return normalAction;
  };
}

export function interactionCases(poolKeys){
  // Append-only catalog additions must not reroll historical encounters.
  const keys=poolKeys.slice(0,baseline.size);
  assert(keys.length===baseline.size&&[...baseline].every(k=>keys.includes(k)),
    "Expected the historical interaction pool prefix");
  const mix=supplements(keys),cases=[];
  function add(row,seed,mode){
    const id=cases.length;
    cases.push({id,pool:row.slice(),seed,select:selector(mode,seed+id*1337)});
  }
  let index=0;
  for(let epoch=0;epoch<6;epoch++){
    for(const [i,row] of anchors.entries()){
      add(row,cases.length===0?8347:9007+epoch*137+i*41,epoch===0?0:1+epoch%3);
      if((i+epoch)%3!==2)add(mix[index++],22009+cases.length*13,epoch%4);
    }
  }
  assert.equal(index,mix.length);
  return cases;
}
