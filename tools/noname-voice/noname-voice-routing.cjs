// Metadata-only routing: no media I/O, download, mixer or licensing decision.
const safe=x=>typeof x==="string"&&x.length>0&&x.length<=160&&/^[\p{L}\p{N}_.:-]+$/u.test(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const idFor=x=>JSON.stringify([x.characterPack,x.characterId,x.kind,x.skillId??null]);
function createVoiceRouteIndex(index){
 if(index?.schema!=="opensha-noname-voice-metadata/2"||!/^[a-f0-9]{40}$/.test(index.sourceCommit)||!Array.isArray(index.rows))throw Error("Invalid exact voice metadata index");
 const rows=new Map(),duplicates=new Set();
 for(const row of index.rows){
   if(row.sourceCommit!==index.sourceCommit||!safe(row.characterPack)||!safe(row.characterId)||!["skill","die"].includes(row.kind)||row.kind==="skill"&&!safe(row.skillId)||row.kind==="die"&&row.skillId!==null)continue;
   const id=idFor(row);if(rows.has(id))duplicates.add(id);rows.set(id,row);
 }
 return {lookup(event){
   if(event?.sourceCommit!==index.sourceCommit||!safe(event.characterPack)||!safe(event.characterId)||!["skill","die"].includes(event.kind)||event.kind==="skill"&&!safe(event.skillId)||event.kind==="die"&&event.skillId!=null)return {status:"exact-id-mismatch",candidates:[]};
   const key=idFor(event);if(duplicates.has(key))return {status:"ambiguous",candidates:[]};
   const row=rows.get(key);if(!row)return {status:"missing",candidates:[]};
   if(row.state!=="static-candidate"||!Array.isArray(row.paths)||!row.paths.length||row.paths.some(p=>!p||p.pathPresent!==true||typeof p.path!=="string"||p.path.includes(String.fromCharCode(92))||!/^[a-f0-9]{40}$/.test(p.assetBlobSha)||!p.path.startsWith("apps/core/audio/"+row.kind+"/")||p.path.slice(("apps/core/audio/"+row.kind+"/").length).includes("/")||!p.path.toLowerCase().endsWith(".mp3")))return {status:row.state==="static-candidate"?"invalid-path-metadata":row.state,candidates:[]};
   return {status:"candidate-metadata",candidates:row.paths.map(p=>({path:p.path,assetBlobSha:p.assetBlobSha,voiceKey:p.voiceKey,audioLanguage:"unverified",hasVoiceKey:!!p.voiceKeySource?.length,aliasChain:p.aliasChain??[] })),actualPlayback:false,playbackAllowed:false,rights:{userAttested:row.rights?.userAttested===true,redistributionScope:"pending-verification",allowDistribution:false}};
 }};
}
function createVoiceRouter(index){
 const catalog=createVoiceRouteIndex(index);let matchId=null,through=0;
 function reset(id,seq=0){if(!safe(id)||!Number.isSafeInteger(seq)||seq<0)throw Error("Invalid match cursor");matchId=id;through=seq;}
 function observe(events){
  if(matchId===null)throw Error("Reset required");
  if(!Array.isArray(events))throw Error("Expected projected event array");
  // Sequence is per match. Duplicate exact projected events are allowed;
  // conflicting events at a sequence fail closed without leaking content.
  const pending=new Map(),conflicts=new Set();
  for(const e of events){
   if(!e||e.matchId!==matchId||!positive(e.sequence)||e.sequence<=through)continue;
   if(e.visibility!=="public"||e.committed!==true||e.cancelled===true){
    if(pending.has(e.sequence))conflicts.add(e.sequence);else pending.set(e.sequence,null);continue;
   }
   if(e.kind!=="skill"&&e.kind!=="die"){if(pending.has(e.sequence))conflicts.add(e.sequence);else pending.set(e.sequence,null);continue;}
   const normalized={matchId:e.matchId,sequence:e.sequence,kind:e.kind,sourceCommit:e.sourceCommit,characterPack:e.characterPack,characterId:e.characterId,skillId:e.skillId??null};
   if(pending.has(e.sequence)&&JSON.stringify(pending.get(e.sequence))!==JSON.stringify(normalized))conflicts.add(e.sequence);
   else pending.set(e.sequence,normalized);
  }
  const tickets=[];
  for(const seq of [...pending.keys()].sort((a,b)=>a-b)){
   through=Math.max(through,seq);const event=pending.get(seq);
   if(!event||conflicts.has(seq))continue;
   const result=catalog.lookup(event);if(result.status==="candidate-metadata")tickets.push({sequence:seq,kind:event.kind,characterPack:event.characterPack,characterId:event.characterId,skillId:event.skillId,...result});
  }
  return tickets;
 }
 return {reset,observe,cursor:()=>({matchId,throughSequence:through})};
}
module.exports={createVoiceRouteIndex,createVoiceRouter};
