// Synthetic jobs exercise the stable projection in OpenSha.EffectAuthority.
// The addresses are boundary probes, independent of a kind's full wire shape.
// Derive inputs from declarations only. No TypeScript admission or stack
// implementation supplies an expected answer to the Lean checker.
import assert from "node:assert/strict";
import {effectContracts} from "../engine/atomic/effect-contracts.ts";
import {contests} from "../engine/generated.ts";

const plain={playerCount:3,cardCount:12,identity:false,training:false,contest:null};
const identity={...plain,identity:true};
const training={...plain,training:true};
const contest=key=>({...plain,contest:key});
const modes=contests.map(plan=>plan.key);
const tableName=t=>t.contest??(t.identity?"identity":t.training?"training":"plain");
const frame=(ticket,job)=>({ticket,job});
const push=(...jobs)=>({push:{jobs}});
const draw={kind:"draw",program:null,seats:[0],cards:[]};

function tables(row){
  switch(row.scope){
    case "any":return [[plain,identity,training,contest("pact")],[]];
    case "identity":return [[identity],[plain,training,contest("pact")]];
    case "training":return [[training],[plain,identity,contest("pact")]];
    case "contest":{
      const allowed=row.modes.length?row.modes:modes;
      const excluded=modes.filter(key=>!allowed.includes(key));
      return [allowed.map(contest),[plain,identity,training,contest("unknown"),...excluded.map(contest)]];
    }
    default:throw Error("Missing policy fixtures for "+row.scope);
  }
}

export function policyCases(){
  const cases=[];
  function add(label,context,pending,edits,expected){
    cases.push({domain:"stack",input:{context,pending,edits},expected,label:"policy/"+label});
  }
  // One existing frame survives both a successful push/pop and rollback.
  function accept(label,context,job){
    add(label,context,[frame(1,draw)],[push(frame(2,job)),"pop"],{accepted:true,pending:[1],delivered:[2]});
  }
  function reject(label,context,job){
    add(label,context,[frame(1,draw)],[push(frame(2,job)),"pop"],{accepted:false,pending:[1],delivered:[]});
  }

  const ids=[...new Set(effectContracts.flatMap(c=>c.programIds??[]))];
  for(const row of effectContracts){
    const {kind,programIds}=row;
    const [allowed,excluded]=tables(row);
    const programs=programIds??[null];
    const job={kind,program:programs[0],seats:[0,plain.playerCount-1],cards:[0,plain.cardCount-1]};
    assert.ok(allowed.length&&programs.length,kind);
    for(const context of allowed)for(const program of programs)
      accept(kind+"/allow/"+tableName(context)+"/"+program,context,{...job,program});
    for(const context of excluded)reject(kind+"/scope/"+tableName(context),context,job);

    const context=allowed[0];
    // Retain an in-range prefix so that checking only the first item fails.
    reject(kind+"/seat-low",context,{...job,seats:[0,-1]});
    reject(kind+"/seat-high",context,{...job,seats:[0,context.playerCount]});
    reject(kind+"/card-low",context,{...job,cards:[0,-1]});
    reject(kind+"/card-high",context,{...job,cards:[0,context.cardCount]});
    const foreign=ids.find(id=>!programIds?.includes(id));
    assert.notEqual(foreign,undefined,kind);
    reject(kind+"/foreign-program",context,{...job,program:foreign});
    if(programIds){
      reject(kind+"/missing-program",context,{...job,program:null});
      reject(kind+"/negative-program",context,{...job,program:-1});
      reject(kind+"/unknown-program",context,{...job,program:Math.max(...ids)+1});
    }
  }

  // A bad job must fail even if it is never popped. A preceding successful
  // pop is rolled back, and no ticket from that prefix can be delivered.
  const snapshot=[frame(7,draw),frame(8,draw)];
  const rollback={accepted:false,pending:[7,8],delivered:[]};
  const bad=frame(10,{...draw,seats:[-1]});
  add("push-then-erase",plain,snapshot,["pop",push(frame(9,draw),bad),{erase:{index:2}}],rollback);
  add("insert-then-filter",plain,snapshot,["pop",{insert:{index:0,jobs:[bad]}},
    {retain:{keep:[false,true]}}],rollback);
  add("replace-then-restore",plain,snapshot,["pop",{replace:{index:0,job:bad}},
    {replace:{index:0,job:snapshot[0]}}],rollback);

  // An invalid snapshot cannot be repaired by an edit or ignored on an empty run.
  const stale=[frame(7,{...draw,cards:[plain.cardCount]}),frame(8,draw)];
  add("snapshot-no-edits",plain,stale,[],rollback);
  add("snapshot-erase-invalid",plain,stale,[{erase:{index:0}}],rollback);
  add("snapshot-scope-changed",contest("duel"),[frame(7,{...draw,kind:"ward"}),frame(8,draw)],
    ["pop"],rollback);
  for(const kind of ["unknown","__proto__","toString"])reject("unregistered/"+kind,plain,{...draw,kind});

  assert.equal(new Set(cases.map(c=>c.label)).size,cases.length,"Duplicate policy label");
  return cases;
}
