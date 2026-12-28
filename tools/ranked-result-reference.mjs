// Public comparison only. Hash fixed tuples so object key order in delivery
// JSON or in the bot's event object cannot change the frozen comparison.
import {createHash} from "node:crypto";

export function reference(versionKey,revision,runs,prefixes){
  function tuple(r){
    const skills=r.events.map(({seq,revision,actor,origin:o,audio})=>
      [seq,revision,actor,o.versionKey,o.sourceId,o.skillId,o.branchId,audio]);
    const life=r.lifecycle.map(({seq,revision,actor,address:a,audio})=>
      [seq,revision,actor,a.versionKey,a.sourceId,a.kind,a.branchId,audio]);
    return [r.seed,r.seat,r.moves,r.winner??null,skills,life];
  }
  const bytes=JSON.stringify([runs.map(tuple),prefixes.map(tuple)]);
  return {versionKey,revision,
    games:runs.map(r=>[r.seed,r.seat,r.moves,r.winner,r.lifecycle.at(-1).address.kind,r.lifecycle.at(-1).seq]),
    prefixes:prefixes.map(p=>[p.seed,p.seat,p.moves]),
    publicSha256:createHash("sha256").update(bytes).digest("hex")};
}
