const {createHash}=require("node:crypto"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const sourceCommit="a".repeat(40),assetBlobSha="b".repeat(40),candidatePath="apps/core/audio/skill/fixture1.mp3";
const rights={userAttested:true,redistributionScope:"pending-verification",allowDistribution:false};
// Original deterministic broadband noise with a short fade; no pitch, speech,
// music, third-party sample, hook or existing recording.
function noiseWav({silent=false,clipped=false,seconds=0.42}={}){
 const rate=16000,count=Math.round(rate*seconds),b=Buffer.alloc(44+count*2);
 b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(count*2,40);
 let state=123456789;for(let i=0;i<count;i++){state=(Math.imul(1664525,state)+1013904223)>>>0;const fade=Math.min(1,i/160,(count-i)/160),v=silent?0:clipped?(state<2147483648?32767:-32768):Math.round((state/4294967296*2-1)*4500*fade);b.writeInt16LE(v,44+i*2);}return b;
}
const digest=b=>createHash("sha256").update(b).digest("hex");
const base={sourceCommit,characterPack:"fixture",characterId:"fixture_hero",kind:"skill",skillId:"fixture",branchId:"base"};
const index={schema:"opensha-noname-voice-metadata/2",sourceCommit,rows:[{...base,state:"static-candidate",paths:[{path:candidatePath,assetBlobSha,pathPresent:true,voiceKey:"#fixture1",voiceKeySource:[{}],aliasChain:[]}],rights},{...base,skillId:"held",state:"hold",paths:[],rights},{...base,skillId:"none",state:"no-route",paths:[],rights}]};
const event=(sequence,override={})=>({...base,matchId:"fixture-match",sequence,visibility:"public",committed:true,cancelled:false,...override});
function setup(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"opensha-voice-fixture-"));const bytes=noiseWav();fs.writeFileSync(path.join(root,"fixture.wav"),bytes);
 const entry={...base,takeId:"1",candidatePath,assetBlobSha,recordingSha256:digest(bytes),format:"wav",syntheticFixture:true,localFile:"fixture.wav",authorizationId:"fixture-scope"};
 const grant={...entry,rootId:"fixture-root",purpose:"local-skill-die-playback",userAttested:true,localPlayback:true,redistribution:false};
 return {root,bytes,index,entry,grant,cleanup:()=>fs.rmSync(root,{recursive:true,force:true})};
}
module.exports={noiseWav,digest,setup,event,index,base};
