import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
async function run(root){
 const get=async path=>import(pathToFileURL(resolve(root,path)).href),{pilotIdentity}=await get("standard/hero-pilot.ts"),{newMatch,submit,perspective,chooseBotAction}=await get("engine/index.ts"),{command}=await get("engine/kernel.ts");
 const version="msgs-3338-classic";let m=newMatch(pilotIdentity(5,version),1);
 for(let i=0;i<1800&&m.state.prompt;i++){
  const q=m.state.prompt,v=perspective(m.state,q.actor),at=v.candidates.findIndex(x=>x.versionKey===version),a=m.state.draft&&at>=0?v.actions[at]:chooseBotAction(v);
  try{m=submit(m,a);}catch(error){return {accepted:false,revision:m.state.revision,action:command(a),prompt:q.kind,title:q.title??null,error:String(error.message??error)}}
 }
 return {accepted:true,result:m.state.result,revision:m.state.revision};
}
const old=await run(process.argv[2]),candidate=await run(process.argv[3]);console.log("CHEN_GENERIC_DIAG "+JSON.stringify({old,candidate}));assert.deepEqual(candidate,old);
