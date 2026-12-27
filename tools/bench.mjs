// node --expose-gc tools/bench.mjs [sample count] [number of seeds]
// Time complete, reproducible local matches with the real view, AI, submit and save path.
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { newMatch, submit, encode, restore } from "../engine/match.ts";
import { identity } from "../standard/identity.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { perspective } from "../engine/view.ts";

const trials=Number(process.argv[2]??5), seeds=Number(process.argv[3]??4);
assert.ok(Number.isInteger(trials)&&trials>0&&Number.isInteger(seeds)&&seeds>0);
const play=(mode,seed)=>{
  let game=newMatch(mode,seed), bytes=0, save="";
  while(game.state.prompt && game.state.revision<5000) {
    const view=perspective(game.state,game.state.prompt.actor);
    game=submit(game,chooseBotAction(view));
    save=encode(game);
    bytes+=Buffer.byteLength(save);
  }
  assert.notEqual(game.state.result,null);
  return {game,bytes,save};
};
const mode=identity(8), samples=[];
const warm=play(mode,393);
assert.deepEqual(restore(mode,warm.save).state,warm.game.state);
for(let n=0;n<trials;n++){
  global.gc?.();
  let bytes=0, moves=0, last=0;
  const cpu=process.cpuUsage(), t=performance.now();
  for(let i=0;i<seeds;i++){
    const r=play(mode,i);
    bytes+=r.bytes;
    moves+=r.game.state.revision;
    last+=Buffer.byteLength(r.save);
  }
  const wall=performance.now()-t, used=process.cpuUsage(cpu);
  const mem=process.memoryUsage();
  samples.push({wallMs:wall,cpuMs:(used.user+used.system)/1000,moves,
    meanWriteBytes:bytes/moves,finalSaveBytes:last/seeds,heapUsedMiB:mem.heapUsed/1048576,rssMiB:mem.rss/1048576});
}
function median(key){
  const values=samples.map(s=>s[key]).sort((a,b)=>a-b);
  return Number(((values[Math.floor((trials-1)/2)]+values[Math.floor(trials/2)])/2).toFixed(2));
}
console.log(JSON.stringify({node:process.version,scenario:mode.id,trials,seeds,
  median:Object.fromEntries(Object.keys(samples[0]).map(k=>[k,median(k)]))},null,2));
