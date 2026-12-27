import assert from "node:assert/strict";
import test from "node:test";
import {digest,parseRoster,indexRecords,evaluate,report,pngSize,imageSize,wavDuration,readLocal} from "./index.mjs";

const commit="a".repeat(40),state="b".repeat(64);
const row={unit_key:"unit-1",version_key:"unit-1-classic",hero:"测试甲",version:"经典",faction:"蜀",reference_url:"fixture:source",wiki_revision:"10"};
const v=row.version_key,skill={skillId:"sk-1",title:"测试技",source:"fixture:skill",revision:11,role:"printed"};
const bytes=x=>Buffer.from(JSON.stringify(x));
const record=x=>({data:x,sha256:digest(bytes(x))});
const key=a=>JSON.stringify([a.versionKey,a.kind,a.sourceId,a.skillId??"",a.branchId]);
function png(width,height,marker){
  // Structural test stub, never a delivered or visually reviewed portrait.
  const chunk=(kind,payload)=>{const b=Buffer.alloc(12+payload.length);b.writeUInt32BE(payload.length);b.write(kind,4);payload.copy(b,8);return b;};
  const h=Buffer.alloc(13);h.writeUInt32BE(width);h.writeUInt32BE(height,4);h[8]=8;h[9]=6;
  return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",h),chunk("IDAT",Buffer.from([marker])),chunk("IEND",Buffer.alloc(0))]);
}
function wav(marker){
  // A non-musical PCM byte fixture for data-format tests.
  const b=Buffer.alloc(44+3200);b.write("RIFF");b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(b.length-44,40);b.writeInt16LE(marker,48);return b;
}
function make(){
  // In-memory fictional test only, not a real project review or completion.
  const assets=new Map(),add=(path,b)=>{assets.set(path,b);return {path,sha256:digest(b)};};
  const evidence=add("qa/log",Buffer.from("fixture evidence")),rights={approved:true,basis:"fixture permission",permitsGameUse:true,permitsDistribution:true,evidence};
  const files={master:add("art/master.png",png(1024,1536,1)),foreground:add("art/foreground.png",png(1024,1536,2)),paper:add("art/paper.png",png(1024,1536,3)),render:add("art/render.png",png(112,160,4))};
  const sourceHash=digest(Buffer.from("fixture source"));
  const voices=["intro","death","win","skill"].map(kind=>({address:{versionKey:v,kind,sourceId:kind==="skill"?"printed":"hero",...(kind==="skill"?{skillId:"sk-1"}:{}),branchId:"base"},subtitle:"测试"+kind,trigger:"fixture "+kind}));
  const delivery={unit_key:row.unit_key,versionKey:v,name:row.hero,version:row.version,faction:row.faction,source:row.reference_url,revision:10,owner:"producer",history:"测试背景",historyUrl:"fixture:history",sex:"男",hp:4,maxHp:4,skills:[skill],art:{referenceSha256:sourceHash},voice:voices};
  const cues=voices.map((line,i)=>{const audio=add("art/voice/"+i+".wav",wav(i+1));return {...line,audio,rights,listened:{passed:true,audioSha256:audio.sha256,subtitle:line.subtitle,clear:true,evidence},triggerMode:"public-event"};});
  const eligibility={identity:{applicable:true,reason:"fixture allowed",source:"fixture:mode"},ranked:{applicable:true,reason:"fixture allowed",source:"fixture:mode"}};
  const makeMode=mode=>({kind:"actual-game",versionKey:v,candidateCommit:commit,mode,selectedVersionKey:v,displayedName:row.hero,portraitSha256:files.render.sha256,terminal:true,result:"fixture result",moves:5,trace:evidence,applicationEvidence:evidence,restore:{passed:true,before:state,after:state},lean:{passed:true,moves:5,evidence},skillCases:[{skillId:"sk-1",kind:"actual-rule",branches:[{branchId:"base",positive:true,negative:true,rejectedBefore:state,rejectedAfter:state,evidence}]}],playback:cues.map((c,i)=>({address:c.address,kind:"actual-audio",versionKey:v,candidateCommit:commit,mode,audioSha256:c.audio.sha256,displayedSubtitle:c.subtitle,publicEvent:true,started:true,ended:true,durationMs:200,eventId:mode+"-run-"+i,cancelSilent:true,hiddenSilent:true,restoreSilent:true,wrongSourceSilent:true,evidence}))});
  const receipt={schema:"opensha-hero-acceptance/1",evidenceKind:"real",versionKey:v,candidateCommit:commit,deliverySha256:record(delivery).sha256,reviewerId:"reviewer",sourceReview:{reviewed:true,name:row.hero,version:row.version,faction:row.faction,source:row.reference_url,revision:10,profileApproved:true,linesApproved:true,evidence,skills:[skill],skillBranches:{"sk-1":["base"]},skillSourceIds:{"sk-1":["printed"]},eligibility},portrait:{referenceSha256:sourceHash,files,rights,visualReview:{passed:true,referenceSha256:sourceHash,candidateSha256:files.master.sha256,name:row.hero,fileHashes:Object.fromEntries(Object.entries(files).map(([k,f])=>[k,f.sha256])),checks:Object.fromEntries(["identity","pose","clothing","weapon","composition","background","style","layers","cardPreview"].map(k=>[k,true])),evidence}},cues,modes:{identity:makeMode("identity"),ranked:makeMode("ranked")}};
  const review=()=>record(receipt),trust=()=>[{reviewerId:receipt.reviewerId,receiptSha256:review().sha256,versionKey:v,candidateCommit:commit}];
  const options=()=>({candidate:commit,trust:trust(),read:p=>{if(!assets.has(p))throw Error("missing");return assets.get(p);}});
  return {assets,delivery,receipt,review,trust,options,go(){return evaluate(row,record(delivery),review(),options());}};
}
function fails(edit,code){
  const f=make();edit(f);const out=f.go();assert.equal(out.status,"pending");assert.ok(out.issues.some(x=>x.startsWith(code)),JSON.stringify(out));
}
test("fictional control exercises all structural paths, never a project acceptance",()=>{assert.equal(make().go().status,"pass");});
test("missing delivery and review cannot pass",()=>{
  const f=make();
  assert.equal(evaluate(row,null,null,f.options()).status,"pending");
  assert.ok(evaluate(row,record(f.delivery),null,f.options()).issues.includes("review:missing"));
});
test("other candidate, stale delivery, wrong reviewer and unapproved receipt block",()=>{
  fails(f=>f.receipt.candidateCommit="c".repeat(40),"review:untrusted");
  fails(f=>f.delivery.history="changed","review:untrusted");
  fails(f=>f.receipt.reviewerId=f.delivery.owner,"review:untrusted");
  const f=make();assert.equal(evaluate(row,record(f.delivery),f.review(),{...f.options(),trust:[]}).status,"pending");
});
test("author self declaration or simulated receipt never passes",()=>fails(f=>f.receipt.evidenceKind="simulated","review:untrusted"));
test("identity name and independent skill inventory cannot be substituted",()=>{
  fails(f=>{f.delivery.name="wrong";f.receipt.deliverySha256=record(f.delivery).sha256;},"source:roster-mismatch");
  fails(f=>f.receipt.sourceReview.skills=[],"source:skill-inventory");
});
test("unverified mode and missing ranked match fail; verified scope exclusions deferred",()=>{
  fails(f=>delete f.receipt.sourceReview.eligibility.ranked,"scope:ranked");
  fails(f=>delete f.receipt.modes.ranked,"ranked:real-match");
  const f=make();for(const mode of ["identity","ranked"])f.receipt.sourceReview.eligibility[mode].applicable=false;
  assert.equal(f.go().status,"deferred");
});
test("wrong or missing exact skill branch proof blocks",()=>{
  fails(f=>f.receipt.modes.identity.skillCases[0].branches=[],"identity:skill-branches");
  fails(f=>f.receipt.modes.identity.skillCases[0].branches[0].rejectedAfter="c".repeat(64),"identity:skill:sk-1:base");
});
test("representative hero or simulated match cannot pass",()=>{
  fails(f=>f.receipt.modes.identity.selectedVersionKey="other","identity:real-match");
  fails(f=>f.receipt.modes.identity.kind="simulation","identity:real-match");
});
test("portrait content hash, dimension, visual review and rights are independent gates",()=>{
  fails(f=>f.assets.delete("art/master.png"),"portrait:master:missing");
  fails(f=>f.receipt.portrait.visualReview.checks.pose=false,"portrait:visual-review");
  fails(f=>f.receipt.portrait.rights.approved=false,"portrait:rights");
  fails(f=>{const b=png(100,100,5);f.assets.set("art/master.png",b);f.receipt.portrait.files.master.sha256=digest(b);f.receipt.portrait.visualReview.candidateSha256=digest(b);f.receipt.portrait.visualReview.fileHashes.master=digest(b);},"portrait:master-size");
  fails(f=>f.receipt.portrait.files.foreground={...f.receipt.portrait.files.master},"portrait:layers-duplicate");
});
test("missing, changed, silent and unauthorized voice do not pass",()=>{
  fails(f=>f.assets.delete("art/voice/3.wav"),"voice:file:");
  fails(f=>f.receipt.cues[3].rights.approved=false,"voice:rights:");
  fails(f=>{const b=wav(0);f.assets.set("art/voice/3.wav",b);f.receipt.cues[3].audio.sha256=digest(b);},"voice:file:");
  fails(f=>f.receipt.cues[3].subtitle="wrong","voice:listening:");
});
test("skill public event, exact playback, live output and muted paths must all be proved",()=>{
  fails(f=>{f.receipt.cues[3].triggerMode="audition-only";f.receipt.cues[3].auditionOnlyReason="fixture";f.receipt.cues[3].auditionOnlyReviewed=true;},"voice:no-public-skill");
  fails(f=>f.receipt.modes.identity.playback.pop(),"identity:playback-inventory");
  fails(f=>f.receipt.modes.identity.playback[3].kind="memory-event","identity:playback:");
  fails(f=>f.receipt.modes.identity.playback[3].audioSha256=f.receipt.cues[0].audio.sha256,"identity:playback:");
  fails(f=>f.receipt.modes.identity.playback[3].durationMs=1,"identity:playback:");
  fails(f=>f.receipt.modes.identity.playback[3].hiddenSilent=false,"identity:playback-negatives:");
});
test("path traversal and truncated media rejected",()=>{
  fails(f=>f.receipt.cues[0].audio.path="../x","voice:file:");
  assert.equal(pngSize(png(1024,1536,1).subarray(0,40)),null);
  assert.equal(wavDuration(wav(5).subarray(0,60)),null);
  assert.equal(wavDuration(wav(0)),null);
});
test("duplicate rows or records and empty scope fail closed",()=>{
  const h="unit_key,version_key,hero,version,faction,reference_url,wiki_revision",line="a,b,\"a,b\",经典,群,s,1";
  assert.equal(parseRoster(h+"\n"+line)[0].hero,"a,b");
  assert.throws(()=>parseRoster(h+"\n"+line+"\n"+line),/duplicate/);
  assert.throws(()=>parseRoster(h),/empty roster/);
  const f=make();assert.throws(()=>indexRecords([bytes(f.delivery),bytes(f.delivery)],"delivery"),/duplicate/);
  assert.throws(()=>report({roster:[],deliveries:new Map(),receipts:new Map(),candidate:commit}),/empty roster/);
});
test("scope report counts each row, unknown version not silently ignored",()=>{
  const f=make(),other={...row,version_key:"unit-2-classic",hero:"测试乙"};
  const options=f.options(),deliveries=indexRecords([bytes(f.delivery)],"delivery"),receipts=indexRecords([bytes(f.receipt)],"receipt");
  const rows=report({roster:[row,other],deliveries,receipts,...options});
  assert.deepEqual(rows.map(r=>r.status),["pass","pending"]);
  assert.throws(()=>report({roster:[other],deliveries,receipts,...options}),/unexpected version/);
});

test("H2 snake-case delivery schema normalizes without weakening source and role checks",()=>{
  const f=make(),d=f.delivery;
  Object.assign(d,{version_key:d.versionKey,hero:d.name,page:d.source,gender:d.sex,profile:d.history,profile_source:d.historyUrl,portrait:{reference_sha256:d.art.referenceSha256},lines:d.voice});
  for(const k of ["versionKey","name","source","sex","history","historyUrl","art","voice"])delete d[k];
  d.voice="pending recording";d.skills=[{skillId:"sk-1",name:"测试技",url:"fixture:skill",revision:11,derived:false}];
  f.receipt.deliverySha256=record(d).sha256;
  assert.equal(f.go().status,"pass");
  d.name="wrong alias";f.receipt.deliverySha256=record(d).sha256;
  assert.ok(f.go().issues.includes("source:conflicting-alias"));
});

test("valid WebP card metadata accepted; wrong RIFF length and fake chunk rejected",()=>{
  const b=Buffer.alloc(30);b.write("RIFF");b.writeUInt32LE(22,4);b.write("WEBPVP8 ",8);b.writeUInt32LE(10,16);b.set([157,1,42],23);b.writeUInt16LE(112,26);b.writeUInt16LE(160,28);
  assert.deepEqual(imageSize(b),{width:112,height:160,alpha:false});
  const f=make();f.assets.set("art/render.png",b);const h=digest(b);f.receipt.portrait.files.render.sha256=h;f.receipt.portrait.visualReview.fileHashes.render=h;
  for(const m of Object.values(f.receipt.modes))m.portraitSha256=h;
  assert.equal(f.go().status,"pass");
  b.writeUInt32LE(20,4);assert.equal(imageSize(b),null);
});

test("unauthorized candidate voice media is never read; probe intercepts all denied path accesses",()=>{
  const expectBaseline=process.env.VOICE_RIGHTS_EXPECT_BASELINE==="1";
  let attempts=0;
  for(const [caseId,edit] of [
    ["unapproved",f=>{f.receipt.cues[3].rights={...f.receipt.cues[3].rights,approved:false};}],
    ["distribution missing",f=>{f.receipt.cues[3].rights={...f.receipt.cues[3].rights,permitsDistribution:false};}],
    ["missing rights evidence",f=>{f.receipt.cues[3].rights={...f.receipt.cues[3].rights,evidence:{path:"qa/missing-rights",sha256:"1".repeat(64)}};}],
    ["wrong rights evidence hash",f=>{f.assets.set("qa/wrong-rights",Buffer.from("fixture rights bytes"));f.receipt.cues[3].rights={...f.receipt.cues[3].rights,evidence:{path:"qa/wrong-rights",sha256:"2".repeat(64)}};}],
  ]){
    const f=make();edit(f);const path=f.receipt.cues[3].audio.path,o=f.options();let deniedReads=0;
    const out=evaluate(row,record(f.delivery),f.review(),{...o,read(p,kind){
      if(p===path){deniedReads++;throw Error("read spy blocked candidate media before content read");}
      return o.read(p,kind);
    }});
    assert.equal(out.status,"pending",caseId);assert.ok(out.issues.some(x=>x.startsWith("voice:rights:")),caseId);
    assert.equal(deniedReads,expectBaseline?1:0,caseId);attempts+=deniedReads;
  }
  console.log(JSON.stringify({baseline:expectBaseline,rightsNegativeCases:4,unauthorizedCandidateReadAttempts:attempts,actualAudioBytesRead:0}));
});

function twoVersionFixtures({distinct=false,untrusted=false,pending=false}={}){
  // Structural in-memory complete controls only. No actual hero receipt,
  // reviewer authorization, audio file, or playback is created.
  const one=make(),two=make(),v2="unit-2-classic",row2={...row,unit_key:"unit-2",version_key:v2,hero:"测试乙"};
  const remap=x=>JSON.parse(JSON.stringify(x).replaceAll("unit-1","unit-2").replaceAll("测试甲","测试乙"));
  const d2=remap(two.delivery),r2=remap(two.receipt);
  r2.deliverySha256=record(d2).sha256;
  const events=r2.modes.identity.playback.concat(r2.modes.ranked.playback).filter(x=>x.address.kind==="skill");
  if(distinct)for(const e of events)e.eventId+="-version-two";
  if(pending)events[0].started=false;
  const deliveries=new Map([[v,record(one.delivery)],[v2,record(d2)]]),receipts=new Map([[v,one.review()],[v2,record(r2)]]);
  const trust=[...one.trust(),...(!untrusted?[{versionKey:v2,candidateCommit:commit,reviewerId:r2.reviewerId,receiptSha256:record(r2).sha256}]:[])];
  const read=one.options().read;
  return {roster:[row,row2],deliveries,receipts,candidate:commit,trust,read,one,two:{row:row2,delivery:d2,receipt:r2},events};
}
test("cross-version reuse of an otherwise passing public skill event cannot count two heroes",()=>{
  const baseline=process.env.GLOBAL_SKILL_EVENT_EXPECT_BASELINE==="1",f=twoVersionFixtures();
  assert.deepEqual(f.roster.map(r=>evaluate(r,f.deliveries.get(r.version_key),f.receipts.get(r.version_key),f).status),["pass","pass"]);
  const rows=report(f),reverse=report({...f,roster:f.roster.slice().reverse()});
  assert.deepEqual(rows,reverse.reverse());
  assert.deepEqual(rows.map(r=>r.status),baseline?["pass","pass"]:["pending","pending"]);
  if(!baseline){
    const expected=f.events.map(e=>"voice:cross-version-skill-event:"+digest(Buffer.from(e.eventId))).sort();
    assert.deepEqual(rows[0].issues,expected);assert.deepEqual(rows[1].issues,expected);
    for(const r of rows)for(const e of f.events)assert.ok(!r.issues.some(x=>x.includes(e.eventId)),"raw event ID leaked");
  }
  console.log(JSON.stringify({baseline,individuallyQualified:2,sharedSkillEventIds:f.events.length,batchPass:rows.filter(r=>r.status==="pass").length,batchPending:rows.filter(r=>r.status==="pending").length,actualMedia:false}));
});
test("different public skill IDs and shared lifecycle multi-viewer IDs remain valid",()=>{
  const f=twoVersionFixtures({distinct:true});
  // Non-skill lifecycle rows intentionally retain equal event IDs across
  // different version viewers. Their one-event/multiple-viewer case is legal.
  assert.deepEqual(report(f).map(r=>r.status),["pass","pass"]);
});
test("untrusted or independently pending claimant cannot poison a qualified event receipt",()=>{
  for(const opts of [{untrusted:true},{pending:true}]){
    const f=twoVersionFixtures(opts),rows=report(f);
    assert.deepEqual(rows.map(r=>r.status),["pass","pending"]);
    assert.ok(rows.every(r=>!r.issues.some(x=>x.startsWith("voice:cross-version-skill-event:"))));
  }
});

function isolatedSecond({denied=false,distinct=false}={}){
  const f=twoVersionFixtures({distinct}),v2=f.two.row.version_key,r=f.two.receipt,c=r.cues.find(x=>x.address.kind==="skill");
  // Separate every targeted path from candidate A, so an access counter can
  // discriminate B. All bytes are fixture-only in-memory stubs. The spy
  // throws before the denied path can read any contents.
  const aliases=new Map(),alias=(p,tag)=>{
    const q="second/"+tag+"/"+p;aliases.set(q,{path:p,tag});return q;
  };
  c.audio={...c.audio,path:alias(c.audio.path,"wav")};
  c.listened={...c.listened,evidence:{...c.listened.evidence,path:alias(c.listened.evidence.path,"listen")}};
  c.rights={...c.rights,approved:!denied,evidence:{...c.rights.evidence,path:alias(c.rights.evidence.path,"rights")}};
  for(const mode of ["identity","ranked"]){
    const p=r.modes[mode].playback.find(x=>x.address.kind==="skill");
    p.evidence={...p.evidence,path:alias(p.evidence.path,"playback-"+mode)};
  }
  const rr=record(r);f.receipts.set(v2,rr);f.trust=f.trust.filter(t=>t.versionKey!==v2).concat([{versionKey:v2,candidateCommit:commit,reviewerId:r.reviewerId,receiptSha256:rr.sha256}]);
  const reads={wav:0,listen:0,rights:0,"playback-identity":0,"playback-ranked":0},originalRead=f.read;
  f.read=(p,kind)=>{
    const a=aliases.get(p);
    if(!a)return originalRead(p,kind);
    reads[a.tag]++;
    if(denied)throw Error("spy prevented reading denied second-version artifact");
    return originalRead(a.path,kind);
  };
  return {f,reads};
}
test("combined rights/access and duplicate gate: denied B cannot poison A; authorized collision holds both",()=>{
 const baseline=process.env.COMBINED_PLAYBACK_EXPECT_BASELINE==="1";
 const denied=isolatedSecond({denied:true});
 const out=report(denied.f);assert.deepEqual(out.map(r=>r.status),["pass","pending"]);
 assert.ok(out[1].issues.some(x=>x.startsWith("voice:rights:")));assert.ok(out.every(r=>!r.issues.some(x=>x.startsWith("voice:cross-version-skill-event:"))));
 assert.deepEqual(denied.reads,{wav:0,listen:0,rights:0,"playback-identity":baseline?1:0,"playback-ranked":baseline?1:0});
 const eligible=isolatedSecond();
 assert.deepEqual(report(eligible.f).map(r=>r.status),["pending","pending"]);
 assert.deepEqual(eligible.reads,{wav:1,listen:1,rights:1,"playback-identity":1,"playback-ranked":1});
 const distinct=isolatedSecond({distinct:true});
 assert.deepEqual(report(distinct.f).map(r=>r.status),["pass","pass"]);
 assert.deepEqual(distinct.reads,{wav:1,listen:1,rights:1,"playback-identity":1,"playback-ranked":1});
 console.log(JSON.stringify({baseline,deniedStatuses:["pass","pending"],deniedReadAttempts:denied.reads,qualifiedCollision:["pending","pending"],differentSkillIds:["pass","pass"],actualMedia:false}));
});
