import {createHash} from "node:crypto";
import {readFileSync,readdirSync,realpathSync,statSync} from "node:fs";
import {resolve,relative,isAbsolute,sep,join} from "node:path";
import {execFileSync} from "node:child_process";
import {parseArgs} from "node:util";

const modes=["identity","ranked"], roles=["master","foreground","paper","render"];
const lifecycle=["intro","death","win"];
const text=x=>typeof x==="string"&&x.trim().length>0;
const sha=x=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const commit=x=>typeof x==="string"&&/^[0-9a-f]{40}$/.test(x);
export const digest=b=>createHash("sha256").update(b).digest("hex");
const list=x=>Array.isArray(x)?x:[];
const key=a=>JSON.stringify([a?.versionKey,a?.kind,a?.sourceId,a?.skillId??"",a?.branchId]);
const role=s=>s?.role??(s?.derived===true?"derived":"printed");
const descriptor=s=>[s?.skillId,s?.title??s?.name,s?.source??s?.url,String(s?.revision),role(s)];
function normalize(d){
  if(!d)return null;
  return {...d,versionKey:d.versionKey??d.version_key,name:d.name??d.hero,source:d.source??d.page,
    sex:d.sex??d.gender,history:d.history??d.profile,historyUrl:d.historyUrl??d.historySource??d.profile_source??(d.historyKind?d.source:undefined),
    art:{...d.art,referenceSha256:d.art?.referenceSha256??d.portrait?.reference_sha256},
    voice:Array.isArray(d.voice)?d.voice:d.lines};
}
const canonical=x=>JSON.stringify(x);
const sameSet=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(k=>b.includes(k));
function assert(ok,message){if(!ok)throw Error(message);}

export function parseRoster(csv){
  const lines=csv.replace(/^\uFEFF/,"").trimEnd().split(/\r?\n/);
  const cells=line=>{
    const re=/(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y, a=[];
    while(true){const m=re.exec(line);assert(m,"invalid CSV");a.push(m[1]===undefined?m[2]:m[1].replaceAll('""','"'));if(!m[3])return a;}
  };
  const head=cells(lines.shift()??"");
  assert(new Set(head).size===head.length&&["unit_key","version_key","hero","version","faction","reference_url","wiki_revision"].every(k=>head.includes(k)),"invalid roster header");
  const seen=new Set();
  assert(lines.length>0,"empty roster");
  return lines.map(line=>{
    const a=cells(line);assert(a.length===head.length,"invalid roster row");
    const row=Object.fromEntries(head.map((k,i)=>[k,a[i]]));
    assert(text(row.version_key)&&!seen.has(row.version_key),"duplicate/empty roster version");seen.add(row.version_key);
    return row;
  });
}
export function indexRecords(entries,label){
  const out=new Map();
  for(const bytes of entries){
    const data=JSON.parse(bytes.toString("utf8"));
    const id=data?.versionKey??data?.version_key;
    assert(data&&typeof data==="object"&&!Array.isArray(data)&&text(id),label+": record must name one versionKey");
    assert(!out.has(id),label+": duplicate "+id);
    // Hash exact UTF-8 bytes; whitespace edits also require a new review.
    out.set(id,{data,sha256:digest(bytes)});
  }
  return out;
}
export function pngSize(b){
  if(!Buffer.isBuffer(b)||b.length<45||b.subarray(0,8).toString("hex")!=="89504e470d0a1a0a")return null;
  let i=8,width=0,height=0,idat=false,end=false,alpha=false;
  while(i+12<=b.length){
    const n=b.readUInt32BE(i),type=b.toString("ascii",i+4,i+8),next=i+12+n;
    if(next>b.length)return null;
    if(i===8){if(type!=="IHDR"||n!==13)return null;width=b.readUInt32BE(i+8);height=b.readUInt32BE(i+12);alpha=[4,6].includes(b[i+17]);}
    if(type==="tRNS")alpha=true;
    if(type==="IDAT"&&n>0)idat=true;
    if(type==="IEND"){end=n===0&&next===b.length;break;}
    i=next;
  }
  return width>0&&height>0&&idat&&end?{width,height,alpha}:null;
}
export function imageSize(b){
  const png=pngSize(b);if(png)return png;
  if(!Buffer.isBuffer(b)||b.length<30||b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WEBP"||b.readUInt32LE(4)!==b.length-8)return null;
  let i=12,canvas=null,frame=null;
  while(i+8<=b.length){
    const n=b.readUInt32LE(i+4),start=i+8,type=b.toString("ascii",i,i+4);
    if(start+n>b.length)return null;
    if(type==="VP8X"&&n===10){if(b[start]&2)return null;canvas={width:1+b.readUIntLE(start+4,3),height:1+b.readUIntLE(start+7,3),alpha:!!(b[start]&16)};}
    if(type==="VP8 "&&n>=10&&b.subarray(start+3,start+6).toString("hex")==="9d012a")frame={width:b.readUInt16LE(start+6)&16383,height:b.readUInt16LE(start+8)&16383,alpha:false};
    if(type==="VP8L"&&n>=5&&b[start]===47){const d=b.readUInt32LE(start+1);frame={width:1+(d&16383),height:1+((d>>>14)&16383),alpha:!!((d>>>28)&1)};}
    i=start+n+(n%2);
  }
  return i===b.length&&frame?.width>0&&frame?.height>0&&(!canvas||(canvas.width===frame.width&&canvas.height===frame.height))?canvas??frame:null;
}
export function wavDuration(b){
  if(!Buffer.isBuffer(b)||b.length<44||b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WAVE"||b.readUInt32LE(4)!==b.length-8)return null;
  let i=12,rate=0,channels=0,align=0,bits=0,pcm=false,samples=null;
  while(i+8<=b.length){
    const n=b.readUInt32LE(i+4),start=i+8,type=b.toString("ascii",i,i+4);
    if(start+n>b.length)return null;
    if(type==="fmt "&&n>=16){pcm=b.readUInt16LE(start)===1;channels=b.readUInt16LE(start+2);rate=b.readUInt32LE(start+4);align=b.readUInt16LE(start+12);bits=b.readUInt16LE(start+14);}
    if(type==="data"){if(samples)return null;samples=b.subarray(start,start+n);}
    i=start+n+(n%2);
  }
  if(!pcm||bits!==16||channels!==1||rate<8000||rate>96000||align!==2||!samples||samples.length%2||i!==b.length)return null;
  let peak=0;for(let j=0;j<samples.length;j+=2)peak=Math.max(peak,Math.abs(samples.readInt16LE(j)));
  const duration=samples.length/(rate*align);
  return duration>=0.1&&duration<=30&&peak>0&&peak<32768?duration:null;
}
function safePath(p){
  return text(p)&&!isAbsolute(p)&&!p.includes("\\")&&!p.includes("\0")&&!p.includes(":")&&!/[\p{Cc}]/u.test(p)&&p.split("/").every(x=>x!==""&&x!=="."&&x!=="..")&&!/^[A-Za-z]:/.test(p);
}
export function readLocal(root){
  const base=realpathSync(root);
  return p=>{
    if(!safePath(p))throw Error("invalid relative artifact path");
    const file=realpathSync(join(base,p)),rel=relative(base,file);
    if(!rel||rel===".."||rel.startsWith(".."+sep)||isAbsolute(rel))throw Error("outside evidence root");
    const stat=statSync(file);
    if(!stat.isFile()||stat.size<=0||stat.size>64*1024*1024)throw Error("artifact not a bounded nonempty file");
    return readFileSync(file);
  };
}
function indexed(items,fn){
  const map=new Map();
  for(const item of list(items)){const k=fn(item);if(!text(k)||map.has(k))return null;map.set(k,item);}
  return map;
}
export function evaluate(row,delivery,receipt,{candidate,trust,read}){
  const issues=[],check=(ok,where)=>{if(!ok)issues.push(where);return !!ok;};
  const v=row.version_key,d=normalize(delivery?.data),r=receipt?.data;
  const result=status=>({versionKey:v,name:row.hero,status,deliverySha256:delivery?.sha256??null,receiptSha256:receipt?.sha256??null,issues:[...new Set(issues)].sort()});
  if(!d){issues.push("delivery:missing");return result("pending");}
  check(![["versionKey","version_key"],["name","hero"],["source","page"],["sex","gender"]].some(([a,b])=>delivery.data[a]!=null&&delivery.data[b]!=null&&delivery.data[a]!==delivery.data[b]),"source:conflicting-alias");
  check(d.versionKey===v&&d.unit_key===row.unit_key&&d.name===row.hero&&d.version===row.version&&d.faction===row.faction&&d.source===row.reference_url&&String(d.revision)===row.wiki_revision,"source:roster-mismatch");
  check(text(d.history)&&text(d.historyUrl)&&text(d.sex)&&Number.isFinite(d.hp)&&Number.isFinite(d.maxHp)&&d.hp>0&&d.maxHp>=d.hp,"profile:missing");
  const skills=indexed(d.skills,s=>s?.skillId);
  check(skills&&skills.size>0&&[...skills.values()].every(s=>descriptor(s).every(text)&&/^\d+$/.test(String(s.revision))),"skills:invalid-or-duplicate");
  const voices=indexed(d.voice,x=>key(x?.address));
  check(voices&&voices.size>0,"voice:invalid-or-duplicate");
  if(voices){
    for(const [k,line] of voices){
      const a=line.address;
      check(a?.versionKey===v&&text(a.kind)&&text(a.sourceId)&&text(a.branchId)&&text(line.subtitle)&&text(line.trigger),"voice:invalid-address:"+k);
      if(a?.kind==="skill")check(skills?.has(a.skillId)&&(a.sourceId===role(skills?.get(a.skillId))||(role(skills?.get(a.skillId))==="derived"&&skills?.has(a.sourceId))),"voice:wrong-skill-source:"+k);
      else check(["intro","death","win","loss","draw"].includes(a?.kind)&&a?.sourceId==="hero"&&!a?.skillId,"voice:unknown-lifecycle:"+k);
    }
    for(const kind of lifecycle)check([...voices.values()].some(x=>x.address?.kind===kind),"voice:missing-"+kind);
    for(const id of skills?.keys()??[])check([...voices.values()].some(x=>x.address?.kind==="skill"&&x.address?.skillId===id),"voice:missing-skill:"+id);
  }
  if(!r){issues.push("review:missing");return result("pending");}
  const trusted=commit(candidate)&&r.candidateCommit===candidate&&r.versionKey===v&&r.deliverySha256===delivery.sha256&&r.schema==="opensha-hero-acceptance/1"&&r.evidenceKind==="real"&&text(r.reviewerId)&&text(d.owner)&&r.reviewerId!==d.owner&&trust?.some(t=>t?.receiptSha256===receipt.sha256&&t?.reviewerId===r.reviewerId&&t?.versionKey===v&&t?.candidateCommit===candidate);
  if(!check(trusted,"review:untrusted-or-stale"))return result("pending");
  const source=r.sourceReview;
  check(source?.reviewed===true&&source?.name===row.hero&&source?.version===row.version&&source?.faction===row.faction&&source?.source===row.reference_url&&String(source?.revision)===row.wiki_revision&&source?.profileApproved===true&&source?.linesApproved===true,"source:independent-review-missing");
  artifact(source?.evidence,"source:review");
  check(skills&&sameSet([...skills.values()].map(s=>canonical(descriptor(s))),list(source?.skills).map(s=>canonical(descriptor(s)))),"source:skill-inventory-mismatch");
  const expectedBranches=source?.skillBranches;
  for(const [k,line] of voices??[]){if(line.address?.kind==="skill")check(list(source?.skillSourceIds?.[line.address.skillId]).includes(line.address.sourceId),"source:voice-binding:"+k);}
  for(const id of skills?.keys()??[]){const a=expectedBranches?.[id];check(Array.isArray(a)&&a.length>0&&a.every(text)&&new Set(a).size===a.length,"source:skill-branch-inventory:"+id);}
  const eligibility=source?.eligibility;
  for(const mode of modes)check(typeof eligibility?.[mode]?.applicable==="boolean"&&text(eligibility?.[mode]?.reason)&&text(eligibility?.[mode]?.source),"scope:"+mode);
  if(!issues.length&&modes.every(m=>eligibility[m].applicable===false))return result("deferred");
  const applicable=modes.filter(m=>eligibility?.[m]?.applicable===true);
  if(!applicable.length)check(false,"scope:no-confirmed-target");
  function artifact(ref,where,kind){
    if(!check(ref&&safePath(ref.path)&&sha(ref.sha256),where+":reference"))return null;
    let b;
    try{b=read(ref.path,kind?"candidate":"evidence");}catch{check(false,where+":missing");return null;}
    if(!check(Buffer.isBuffer(b)&&b.length>0&&digest(b)===ref.sha256,where+":digest"))return null;
    if(kind==="png"&&!check(pngSize(b),where+":format"))return null;
    if(kind==="image"&&!check(imageSize(b),where+":format"))return null;
    if(kind==="wav"&&!check(wavDuration(b),where+":format-or-silent"))return null;
    return b;
  }
  const art=r.portrait;
  check(d.art?.referenceSha256===art?.referenceSha256&&sha(art?.referenceSha256),"portrait:source-hash");
  check(art?.visualReview?.passed===true&&art?.visualReview?.referenceSha256===art?.referenceSha256&&art?.visualReview?.candidateSha256===art?.files?.master?.sha256&&art?.visualReview?.name===row.hero&&roles.every(role=>art?.visualReview?.fileHashes?.[role]===art?.files?.[role]?.sha256)&&["identity","pose","clothing","weapon","composition","background","style","layers","cardPreview"].every(k=>art?.visualReview?.checks?.[k]===true),"portrait:visual-review");
  check(art?.rights?.approved===true&&text(art?.rights?.basis)&&art?.rights?.permitsGameUse===true&&art?.rights?.permitsDistribution===true,"portrait:rights");
  artifact(art?.rights?.evidence,"portrait:rights");
  artifact(art?.visualReview?.evidence,"portrait:review");
  const artHashes=[];
  for(const role of roles){
    const b=artifact(art?.files?.[role],"portrait:"+role,role==="render"?"image":"png"),size=b&&(role==="render"?imageSize(b):pngSize(b));
    if(size){
      artHashes.push(art.files[role].sha256);
      if(role==="master")check(size.width>=1024&&size.width*3===size.height*2&&size.alpha,"portrait:master-size-or-alpha");
      if(role==="foreground")check(size.alpha,"portrait:foreground-alpha");
      if(role==="render")check(size.width>=112&&size.height>=160,"portrait:render-size");
    }
  }
  check(artHashes.length===roles.length&&new Set(artHashes).size===roles.length,"portrait:layers-duplicate-or-missing");
  const cueRecords=indexed(r.cues,c=>key(c?.address));
  const playedHashes=new Set(),durations=new Map(),voiceRightsCleared=new Set();
  check(cueRecords&&voices&&sameSet([...cueRecords.keys()],[...voices.keys()]),"voice:cue-inventory-mismatch");
  for(const [k,line] of voices??[]){
    const c=cueRecords?.get(k);
    check(c?.subtitle===line.subtitle&&c?.trigger===line.trigger&&c?.listened?.passed===true&&c?.listened?.audioSha256===c?.audio?.sha256&&c?.listened?.subtitle===line.subtitle&&c?.listened?.clear===true,"voice:listening:"+k);
    const rightsOK=check(c?.rights?.approved===true&&text(c?.rights?.basis)&&c?.rights?.permitsGameUse===true&&c?.rights?.permitsDistribution===true,"voice:rights:"+k);
    // Do not open candidate voice bytes merely to diagnose additional format
    // issues when independently reviewed rights have not cleared their gate.
    const rightsProof=rightsOK&&artifact(c?.rights?.evidence,"voice:rights:"+k);
    if(rightsProof){voiceRightsCleared.add(k);artifact(c?.listened?.evidence,"voice:listen:"+k);}
    else check(false,"voice:listen:"+k+":rights-not-cleared");
    const b=rightsProof?artifact(c?.audio,"voice:file:"+k,"wav"):null;
    if(!rightsProof)check(false,"voice:file:"+k+":rights-not-cleared");
    if(b){check(!playedHashes.has(c.audio.sha256),"voice:duplicate-audio:"+k);playedHashes.add(c.audio.sha256);durations.set(k,wavDuration(b)*1000);}
    check(["public-event","audition-only"].includes(c?.triggerMode),"voice:trigger-mode:"+k);
    if(c?.triggerMode==="audition-only")check(text(c.auditionOnlyReason)&&c.auditionOnlyReviewed===true,"voice:audition-only:"+k);
  }
  for(const id of skills?.keys()??[])check([...voices??[]].some(([k,line])=>line.address?.skillId===id&&cueRecords?.get(k)?.triggerMode==="public-event"),"voice:no-public-skill:"+id);
  for(const kind of lifecycle)check([...voices??[]].some(([k,line])=>line.address?.kind===kind&&cueRecords?.get(k)?.triggerMode==="public-event"),"voice:no-public-lifecycle:"+kind);
  const events=[...voices??[]].filter(([k])=>cueRecords?.get(k)?.triggerMode==="public-event");
  const ids=new Set();
  for(const mode of applicable){
    const m=r.modes?.[mode],p=mode+":";
    check(m?.kind==="actual-game"&&m?.versionKey===v&&m?.candidateCommit===candidate&&m?.mode===mode&&m?.selectedVersionKey===v&&m?.displayedName===row.hero&&m?.portraitSha256===art?.files?.render?.sha256&&m?.terminal===true&&text(m?.result)&&Number.isInteger(m?.moves)&&m.moves>0,p+"real-match");
    check(m?.restore?.passed===true&&sha(m?.restore?.before)&&m?.restore?.before===m?.restore?.after,p+"restore");
    check(m?.lean?.passed===true&&m?.lean?.moves===m?.moves,p+"lean");
    artifact(m?.trace,p+"trace");artifact(m?.lean?.evidence,p+"lean");artifact(m?.applicationEvidence,p+"application");
    const cases=indexed(m?.skillCases,x=>x?.skillId);
    check(cases&&skills&&sameSet([...cases.keys()],[...skills.keys()]),p+"skill-inventory");
    for(const id of skills?.keys()??[]){
      const c=cases?.get(id);
      check(c?.kind==="actual-rule",p+"skill:"+id);
      const branches=indexed(c?.branches,b=>b?.branchId);
      check(branches&&sameSet([...branches.keys()],list(expectedBranches?.[id])),p+"skill-branches:"+id);
      for(const branch of list(expectedBranches?.[id])){
        const b=branches?.get(branch),label=p+"skill:"+id+":"+branch;
        check(b?.positive===true&&b?.negative===true&&sha(b?.rejectedBefore)&&b.rejectedBefore===b.rejectedAfter,label);
        artifact(b?.evidence,label);
      }
    }
    const playback=indexed(m?.playback,x=>key(x?.address));
    check(playback&&sameSet([...playback.keys()],events.map(([k])=>k)),p+"playback-inventory");
    for(const [k,line] of events){
      const x=playback?.get(k),c=cueRecords?.get(k);
      check(x?.kind==="actual-audio"&&x?.versionKey===v&&x?.candidateCommit===candidate&&x?.mode===mode&&x?.audioSha256===c?.audio?.sha256&&x?.displayedSubtitle===line.subtitle&&x?.publicEvent===true&&x?.started===true&&x?.ended===true&&Number.isFinite(x?.durationMs)&&x.durationMs>0&&Math.abs(x.durationMs-durations.get(k))<=Math.max(150,durations.get(k)*0.15)&&text(x?.eventId)&&!ids.has(x.eventId),p+"playback:"+k);
      if(text(x?.eventId))ids.add(x.eventId);
      check(x?.cancelSilent===true&&x?.hiddenSilent===true&&x?.restoreSilent===true&&x?.wrongSourceSilent===true,p+"playback-negatives:"+k);
      // A playback proof is a generic private artifact and could itself be
      // media. Do not read it for a cue whose reviewed rights did not clear.
      if(voiceRightsCleared.has(k))artifact(x?.evidence,p+"playback:"+k);
      else check(false,p+"playback:"+k+":rights-not-cleared");
    }
  }
  return result(issues.length?"pending":"pass");
}
function files(path){
  return readdirSync(path,{withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith(".json")).sort((a,b)=>a.name.localeCompare(b.name)).map(x=>readFileSync(join(path,x.name)));
}
export function report({roster,deliveries,receipts,candidate,trust,read}){
  assert(commit(candidate),"candidate must be full Git SHA");
  assert(Array.isArray(roster)&&roster.length>0,"empty roster");
  const expected=new Set(roster.map(x=>x.version_key));
  for(const k of [...deliveries.keys(),...receipts.keys()])assert(expected.has(k),"unexpected version "+k);
  const rows=roster.map(row=>evaluate(row,deliveries.get(row.version_key),receipts.get(row.version_key),{candidate,trust,read}));
  // An independently qualified public skill event is one actor/source
  // occurrence; different version receipts must not count that occurrence
  // twice. Lifecycle events can legitimately have multiple local viewers.
  // Never let an untrusted/already-pending claimant poison another receipt.
  const claimed=new Map();
  for(const [i,row] of rows.entries()){
    if(row.status!=="pass")continue;
    const receipt=receipts.get(row.versionKey).data;
    for(const mode of modes){
      if(receipt.sourceReview.eligibility[mode].applicable!==true)continue;
      for(const p of receipt.modes[mode].playback){
        if(p.address.kind!=="skill"||p.kind!=="actual-audio"||!text(p.eventId))continue;
        const owners=claimed.get(p.eventId)??new Set();owners.add(i);claimed.set(p.eventId,owners);
      }
    }
  }
  const collisions=new Map();
  for(const [eventId,owners] of claimed){
    if(owners.size<2)continue;
    const issue="voice:cross-version-skill-event:"+digest(Buffer.from(eventId,"utf8"));
    for(const i of owners){const issues=collisions.get(i)??[];issues.push(issue);collisions.set(i,issues);}
  }
  for(const [i,issues] of collisions){
    rows[i]={...rows[i],status:"pending",issues:[...new Set([...rows[i].issues,...issues])].sort()};
  }
  return rows;
}
export function main(args){
  const {values}=parseArgs({args,options:{roster:{type:"string"},"roster-sha":{type:"string"},deliveries:{type:"string"},receipts:{type:"string"},root:{type:"string"},"evidence-root":{type:"string"},candidate:{type:"string"},trust:{type:"string"},"trust-sha":{type:"string"},"require-pass":{type:"boolean"},help:{type:"boolean"}},strict:true});
  if(values.help){console.log("node tools/hero-acceptance/index.mjs --roster roster.csv --roster-sha SHA256 --deliveries DIR --receipts DIR --root CANDIDATE_CHECKOUT --candidate SHA --evidence-root PRIVATE_DIR --trust APPROVALS.json --trust-sha SHA256 [--require-pass]");return;}
  for(const k of ["roster","roster-sha","deliveries","receipts","root","evidence-root","candidate","trust","trust-sha"])assert(text(values[k]),"missing --"+k);
  // Trust registry must be pinned separately by the reviewer/coordinator.
  const trustBytes=readFileSync(values.trust);
  assert(sha(values["trust-sha"])&&digest(trustBytes)===values["trust-sha"],"untrusted review registry");
  const trust=JSON.parse(trustBytes.toString("utf8"));
  assert(Array.isArray(trust),"trust registry must be an array");
  const root=resolve(values.root),git=args=>execFileSync("git",["-C",root,...args],{encoding:"utf8",windowsHide:true}).trim();
  assert(git(["rev-parse","HEAD"])===values.candidate,"wrong candidate checkout");
  assert(!git(["status","--porcelain","--untracked-files=all"]),"dirty candidate checkout");
  const privateRead=readLocal(values["evidence-root"]),read=(p,kind)=>{
    assert(safePath(p),"invalid evidence path");
    if(kind==="evidence")return privateRead(p);
    // Verify the committed candidate bytes directly, not ignored files or symlinks.
    return execFileSync("git",["-C",root,"cat-file","blob",values.candidate+":"+p],{windowsHide:true,maxBuffer:64*1024*1024});
  };
  const rosterBytes=readFileSync(values.roster),rosterSha256=digest(rosterBytes);
  assert(sha(values["roster-sha"])&&rosterSha256===values["roster-sha"],"roster scope digest mismatch");
  const rows=report({roster:parseRoster(rosterBytes.toString("utf8")),deliveries:indexRecords(files(values.deliveries),"delivery"),receipts:indexRecords(files(values.receipts),"receipt"),candidate:values.candidate,trust,read});
  const summary={total:rows.length,pass:rows.filter(r=>r.status==="pass").length,pending:rows.filter(r=>r.status==="pending").length,deferred:rows.filter(r=>r.status==="deferred").length};
  console.log(JSON.stringify({candidate:values.candidate,rosterSha256,summary,rows},null,2));
  if(values["require-pass"]&&(summary.pending>0||summary.pass===0))process.exitCode=1;
}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}}
