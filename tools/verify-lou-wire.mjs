import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,chooseBotAction,perspective,submit,checkState} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {identity} from "../standard/identity.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
const candidate="0181c96fb4f4b11a1cd6178640eee6fcfc5020d0",candidateTree="38a427df1021df709037d8bdd1b3bcf065699fbe",git=(...a)=>execFileSync("git",a,{encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),candidate);assert.equal(git("rev-parse","HEAD^{tree}"),candidateTree);
const version="msgs-14393-classic",fields=["louSpent","louPending","louMenu","louResponse"];
const old=project(newMatch(identity(5),1).state);
assert.deepEqual(fields.map(k=>old.pilot[k]),[false,[],[],false]);
let m=newMatch(pilotIdentity(5,version),1),selected,pending,spent;
while(m.state.prompt&&m.state.revision<300&&(!selected||!pending||!spent)){
 const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===version);
 const a=g.draft&&i>=0?v.actions[i]:v.prompt?.kind==="pick"&&/^(灌沙|急御)/.test(v.prompt.title)?v.actions[0]:v.actions.find(a=>a.type==="activate"&&a.name.startsWith(version+"/"))??chooseBotAction(v);
 m=submit(m,a);checkState(m.state);const f=project(m.state);
 if(f.people.some(p=>p.general===version))selected??=f;
 if(f.pilot.louPending.length>0)pending??=f;
 if(f.pilot.louSpent)spent??=f;
}
assert.ok(selected&&pending&&spent);
assert.ok(pending.pilot.louPending.length>0);assert.equal(spent.pilot.louSpent,true);
for(const f of [old,selected,pending,spent])for(const k of fields)assert.ok(Object.hasOwn(f.pilot,k),"missing "+k);
const missing=[old,spent].flatMap((f,i)=>fields.map(k=>{const frame=structuredClone(f);delete frame.pilot[k];return {label:(i===0?"ordinary":"Lou")+" missing "+k,frame};}));
mkdirSync(".nsh/verify",{recursive:true});
writeFileSync(".nsh/verify/lou-wire-fixtures.json",JSON.stringify({old,selected,pending,spent,missing})+"\n");
console.log(JSON.stringify({candidate,candidateTree,ordinaryDefaults:fields.map(k=>old.pilot[k]),selectedRevision:selected.revision,pendingRevision:pending.revision,pendingCount:pending.pilot.louPending.length,spentRevision:spent.revision,negativeCount:missing.length,qualification:"actual host projections for independent Lean FromJson check"}));
