// Offline audit only. A public trigger, a delivery address and an approved
// recording are separate facts. No private game state or audio reaches the UI.
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {rankedPairs,rankedEntries} from "../standard/ranked.ts";

const root=new URL("../",import.meta.url);
const bundles="docs/tasks/hero-bundles/";
const read=path=>JSON.parse(readFileSync(new URL(path,root),"utf8"));
const resultLines=read(bundles+"ranked-result-lines.json");
const history={
  "msgs-1990-classic":[["2026 S12",2438,"正式将池 神话再临 曹仁"]],
  "msgs-3004-classic":[["2026 S12",2438,"正式将池 SP孙尚香"]],
  "msgs-3338-classic":[["2019 第19赛季",629,"换上陈群"],["2019 第22赛季",681,"移除陈群"]],
  "msgs-3170-classic":[["2018 第8赛季",441,"换上曹休"],["2018-09-28 公告",471,"移除曹休；公告标题与内文赛季编号不同"]],
  "msgs-1532-classic":[["2019 第23赛季",699,"换上孙资刘放"],["2020 S2",758,"移除孙资刘放"]],
  "msgs-2846-classic":[["2019 第18赛季",611,"换上郭淮"],["2019 第21赛季",665,"移除郭淮"]],
  "msgs-3956-classic":[["2020 S1",736,"换上戏志才"],["2021 S3",967,"移除戏志才"]],
  "msgs-3776-classic":[["2020 S3",770,"换上杜畿"],["2020 S5",807,"移除杜畿"]],
  "msgs-263-classic":[["2026 S5 调整",2304,"常规2v2移除钟会；仅证明调整前曾入池"]],
  "msgs-2468-classic":[["2019 第14赛季",538,"换上赵统赵广"],["2021 S3",967,"移除赵统赵广"]],
  "msgs-2797-classic":[["2020 S12",920,"换上邓芝"],["2021 S2",954,"移除邓芝"]],
  "msgs-2828-classic":[["2024 S1",1722,"新增毛玠"]],
  "msgs-13406-classic":[["2026 S3",2264,"新增吴班"]],
  "msgs-2762-classic":[["2021 S1",939,"换上糜竺"]],
  "msgs-3990-classic":[["2018 第5赛季",406,"换上李通"],["2020 S1",736,"移除李通"]],
  "msgs-2153-classic":[["2019 第21赛季",665,"换上界荀彧"]],
  "msgs-1065-classic":[["2019 第21赛季",665,"换上界典韦"],["2019 第24赛季",717,"移除界典韦"]],
  "msgs-2048-classic":[["2026 S12",2438,"正式将池 界限突破 · 界郭嘉"]],
  "msgs-3521-classic":[["2023 S7",1552,"换上谋马超"]],
  "msgs-3525-classic":[["2022 S9",1302,"换上谋黄忠"]],
  "msgs-2973-classic":[["2025 S2",2000,"新增界周仓"],["2025 S7",2087,"移除界周仓"]],
  "msgs-3998-classic":[["2026 S12",2438,"正式将池 程昱"]],
  "msgs-3833-classic":[["第十三赛季",526,"换上 SP曹仁"],["2020 S8",851,"移除 SP曹仁"]],
  "msgs-3807-classic":[["2026 S12",2438,"正式将池 SP蔡文姬"]],
  "msgs-12409-classic":[["2023 S5",1511,"换上"],["2026 S12",2438,"正式将池 界吴懿"]],
  "msgs-17464-classic":[["2026 S10",2394,"新增"],["2026 S12",2438,"正式将池 谋·郭攸之"]],
  "msgs-4743-classic":[["2023 S2",1426,"换上"],["2023 S6",1529,"移除"]],
  "msgs-4367-classic":[["2024 S2",1756,"新增"]],
  "msgs-13237-classic":[["2025 S4",2037,"新增"]],
  "msgs-3670-classic":[["2023 S2",1426,"移除"],["2024 S5",1826,"移除"],["2024 S9",1900,"新增"]],
};
function skillSource(key,id){
  if(key==="msgs-3004-classic" && id==="sk-3007")return "derived";
  if(key==="msgs-263-classic" && id==="sk-273")return "sk-265";
  return "printed";
}
const digest=/^[0-9a-f]{64}$/;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const text=s=>typeof s==="string"&&s.trim().length>0;

function voiceLines(d,versionKey,skills){
  // H1 and H2 use different delivery schemas. A missing path stays null.
  const lines=[...(d.lines??d.voice)];
  for(const kind of ["loss","draw"]){
    const address={versionKey,kind,sourceId:"hero",branchId:"base"};
    const subtitle=resultLines[versionKey]?.[kind];
    if(subtitle!==undefined)lines.push({
      workOrder:versionKey+"-ranked-"+kind,address,subtitle,take:1,approved:false,
      trigger:kind==="loss"?"公开结算，本人所属队伍落败":"公开结算，双方平局",
    });
    const matches=lines.filter(l=>l.address.kind===kind);
    assert.equal(matches.length,1,versionKey+" "+kind+" subtitle count");
    assert.deepEqual(matches[0].address,address);
  }
  return lines.map(line=>{
    const {address,subtitle,take,trigger,approved}=line;
    assert.equal(address.versionKey,versionKey);
    if(address.kind==="skill"){
      assert.equal(address.sourceId,skillSource(versionKey,address.skillId));
      assert.ok(skills.some(s=>s.skillId===address.skillId));
    }else assert.equal(address.sourceId,"hero");
    assert.ok(text(subtitle)&&text(address.branchId)&&positive(take));
    assert.equal(approved,false,"Review changed voice approvals before updating ranked evidence");
    const audio=line.audio??line.delivery?.audio??null;
    const sha256=line.sha256??line.delivery?.sha256??null;
    if(audio!==null){
      assert.ok(audio.startsWith("art/voice/hero/"+d.unit_key+"/classic/")&&digest.test(sha256));
      assert.ok(!existsSync(new URL(audio,root)),"Recording now present, verify hash, rights and playback separately");
    }
    return {workOrder:line.workOrder??line.work_item,address,trigger,subtitle,take,approved,
      audio,sha256,file:audio?"清单有地址，仓库缺文件":"未录音，无文件地址",
      subtitleReview:"待逐字复核",listening:"未验收",playback:"未验收",triggers:[]};
  });
}

function collect({seed,seat,moves,events:input},versionKey,lines,trace){
  assert.ok(Number.isSafeInteger(seed)&&Number.isInteger(seat)&&seat>=0&&seat<4);
  assert.ok(positive(moves));
  let lastSeq=0,lastMove=0;
  const events=input.map(({seq,revision,actor,origin,audio})=>{
    assert.ok(positive(seq)&&seq>lastSeq&&positive(revision)&&revision>=lastMove&&revision<=moves);
    lastSeq=seq;
    lastMove=revision;
    assert.equal(actor,seat);
    assert.equal(audio,"missing");
    const {skillId,sourceId,branchId}=origin;
    assert.deepEqual(origin,{versionKey,skillId,sourceId:skillSource(versionKey,skillId),branchId});
    const matching=lines.filter(({address:a})=>a.kind==="skill"&&a.skillId===skillId&&
      a.sourceId===sourceId&&a.branchId===branchId);
    assert.equal(matching.length,1,"Expected one exact subtitle address for "+versionKey+"/"+skillId+"/"+branchId);
    matching[0].triggers.push({trace,seq});
    return {seq,revision,actor,origin:{versionKey,skillId,sourceId,branchId},audio};
  });
  return {seed,seat,moves,events};
}

// Validate delivery metadata without implying that any game has been played.
export function rankedSource(hero){
  const {versionKey,name,faction,hp,gender}=hero;
  const scenario=rankedPairs(versionKey);
  assert.deepEqual(hero,scenario.ranked);
  const {revision}=rankedEntries.find(r=>r.versionKey===versionKey);
  const unit=versionKey.replace(/-classic$/,"");
  const source=bundles+"deliveries/"+unit+".json";
  const identityPath=bundles+"integration/"+versionKey+".json";
  const d=read(source),identity=read(identityPath),art=d.art??d.portrait;
  assert.deepEqual([d.unit_key,d.versionKey??d.version_key,d.version,d.revision,d.name??d.hero,
    d.faction.replace("（晋）",""),d.hp,d.maxHp,d.sex??d.gender],
    [unit,versionKey,"经典",revision,name,faction,hp,hp,gender]);
  assert.equal(identity.versionKey,versionKey);
  if(identity.deliverySha256)assert.equal(createHash("sha256").update(readFileSync(new URL(source,root))).digest("hex"),identity.deliverySha256);
  const skills=d.skills.map(s=>({
    skillId:s.skillId,name:s.title??s.name,source:s.source??s.url,
    // 断索 was recovered separately, as documented in ranked-sources.md.
    revision:s.revision??(s.skillId==="sk-4745"?28522:versionKey==="msgs-2153-classic"&&s.skillId==="sk-4658"?38637:versionKey==="msgs-1065-classic"&&s.skillId==="sk-4656"?20696:versionKey==="msgs-2048-classic"&&s.skillId==="sk-3570"?20154:null),
    review:"待独立裁定",branches:[],
    ...(versionKey==="msgs-3004-classic" && s.skillId==="sk-3007" && s.role==="derived"?{derivedFrom:"sk-3642"}:{}),
    ...(versionKey==="msgs-263-classic"&&s.skillId==="sk-273"?{derivedFrom:s.parentSkillId}:{}),
  }));
  assert.deepEqual(skills.filter(s=>!s.derivedFrom).map(s=>versionKey+"/"+s.skillId),hero.skills);
  if(versionKey==="msgs-263-classic")assert.equal(skills.find(s=>s.skillId==="sk-273")?.derivedFrom,"sk-265");
  assert.ok(skills.every(s=>positive(s.revision)&&text(s.name)));
  const lines=voiceLines(d,versionKey,skills);
  if(versionKey==="msgs-3521-classic")
    lines.find(l=>l.address.skillId==="sk-3522").playback="持续距离修正，静默，不播放";
  return {d,scenario,source,identityPath,identity,art,revision,skills,voice:{lines},
    eligibility:{source:bundles+"ranked-sources.md",scope:"本地双人排位试点，仅证历届入池",
      changes:history[versionKey].map(([season,id,change])=>({season,change,
        url:"https://www.sanguosha.cn/pc/news-detail-"+id+".html"}))},
  };
}

// Called only after checking the terminal replay, restoration and negative witnesses.
export function evidence(hero,run){
  const {versionKey,name,faction,hp,gender}=hero;
  const {d,scenario,source,identityPath,identity,art,revision,skills,voice:{lines},eligibility}=rankedSource(hero);
  const {winner,negatives}=run;
  assert.ok([0,1].includes(winner));
  assert.ok(negatives.length>0&&negatives.every(text));
  const complete=collect(run,versionKey,lines,"complete");
  const additional=run.additional?.map((p,i)=>({...collect(p,versionKey,lines,"additional-"+i),
    winner:p.winner,restoreAfter:p.restore.revision}));
  const prefixes=(run.prefixes??[]).map((p,i)=>collect(p,versionKey,lines,"prefix-"+i));
  for(const skill of skills){
    skill.branches=lines.filter(l=>l.address.skillId===skill.skillId).map(l=>({
      branchId:l.address.branchId,triggers:l.triggers.length,
    }));
    if(versionKey==="msgs-3521-classic" && skill.skillId==="sk-3522"){
      const query={skill:"sk-3522",revision:4,from:0,to:2,out:1,back:2};
      for(const sample of [run,...run.prefixes])assert.deepEqual(sample.silentQuery,query);
      assert.deepEqual(skill.branches,[{branchId:"distance",triggers:0}]);
      skill.silentQuery=query;
      continue;
    }
    assert.ok(skill.branches.some(b=>b.triggers>0),"No ranked skill event for "+skill.skillId);
  }
  const missingLines=["intro","death","win","loss","draw"].filter(kind=>!lines.some(l=>l.address.kind===kind));
  const unseen=lines.filter(l=>l.address.kind==="skill"&&!l.triggers.length && !skills.some(s=>s.silentQuery && s.skillId===l.address.skillId))
    .map(l=>l.address.skillId+"/"+l.address.branchId);
  const referenceSha256=art.referenceSha256??art.reference_sha256??(["msgs-263-classic","msgs-3776-classic","msgs-3956-classic","msgs-1532-classic","msgs-3170-classic","msgs-3338-classic"].includes(versionKey)?art.sha256:null);
  const candidateSha256=art.localCandidateSHA256??art.layout_sha256??art.candidate_sha256??null;
  if(["msgs-3004-classic","msgs-2797-classic","msgs-2468-classic"].includes(versionKey))assert.ok(digest.test(art.handoffSha256)&&referenceSha256==null);
  const missing=["msgs-1990-classic","msgs-3004-classic","msgs-3338-classic","msgs-3170-classic","msgs-1532-classic","msgs-2846-classic","msgs-3956-classic","msgs-3776-classic","msgs-263-classic","msgs-2468-classic","msgs-2797-classic","msgs-2828-classic","msgs-13406-classic","msgs-2762-classic","msgs-3990-classic","msgs-2153-classic","msgs-1065-classic","msgs-2048-classic","msgs-3521-classic","msgs-3525-classic","msgs-3998-classic","msgs-3833-classic","msgs-3807-classic","msgs-17464-classic"].includes(versionKey);
  assert.ok((["msgs-1990-classic","msgs-3004-classic","msgs-2468-classic","msgs-2797-classic","msgs-2048-classic","msgs-1065-classic","msgs-2153-classic"].includes(versionKey)?referenceSha256==null:digest.test(referenceSha256))&&(missing?candidateSha256===null:digest.test(candidateSha256)));
  return {
    versionKey,mode:scenario.id,status:"开发中",accepted:false,enabledByDefault:false,
    source,name,version:d.version,faction,sourceFaction:d.faction,gender,hp,maxHp:d.maxHp,
    page:d.source??d.page,revision,nameReview:"已与交付记录核对，待独立复核",
    profile:{text:d.history??d.profile,source:d.historySource??d.profile_source,review:"待复核"},
    eligibility,
    identity:{source:identityPath,mode:identity.mode,review:"身份场另查，排位不代验"},
    skills,run:{...complete,winner,...(additional?{additional}:{}),prefixes,negatives:[...negatives],
      verification:"tools/verify-ranked.mjs · 本局终局、存档恢复及 Lean 回放与反例",
      restoreAfter:complete.events[0].revision,
      perTrigger:["过期与越席拒绝且状态不变","其他座位可见该公开事件","隐将与错误版本、来源、技能不进入语音队列"],
      playback:"未验收，审批目录无音频"},
    portrait:{artist:["msgs-263-classic","msgs-3776-classic","msgs-3956-classic","msgs-1532-classic","msgs-3170-classic","msgs-3338-classic"].includes(versionKey)?art.author:art.artist,filePage:["msgs-263-classic","msgs-3776-classic","msgs-3956-classic","msgs-1532-classic","msgs-3170-classic","msgs-3338-classic"].includes(versionKey)?art.source:art.filePage??art.file,fileRevision:["msgs-263-classic","msgs-3776-classic","msgs-3956-classic","msgs-1532-classic","msgs-3170-classic","msgs-3338-classic"].includes(versionKey)?art.revision:art.fileRevision??art.file_revision,
      referenceSha256,candidateSha256,previewSha256:art.preview_sha256??null,
      ...(["msgs-3004-classic","msgs-2797-classic","msgs-2468-classic"].includes(versionKey)?{handoffSha256:art.handoffSha256,referenceVerification:"仅H1交接摘要，未取得/核验原始图像"}:{}),
      marginsLTRB:art.marginsLTRB??art.alpha_margins_ltrb,comparison:art.comparison??art.review??art.status??art.rights,
      card:missing?"无成稿，卡位待核":"112×160 仅本地对照，待实机验收",layers:"人物与纸底待分层",
      rights:"改编分发授权待核",accepted:false},
    voice:{recording:d.recording??d.voice,lines,missingLines,unseenSkillBranches:unseen,
      rights:"逐条授权及审批待核",accepted:false},
    pending:["姓名、势力及小传独立复核","技能逐分支复核","身份场独立验收",
      "立绘授权、分层与卡位验收","逐句台词、录音授权及听审",
      lines.some(l=>!l.audio)?"缺录音及文件地址":"清单音频未随仓交付",
      ...(missingLines.length?["缺台词地址 "+missingLines.join(", ")]:[]),
      ...(unseen.length?["整局及前缀未触发 "+unseen.join(", ")]:[]),
      "技能确认后实际发声、字幕同步与恢复不重播","Windows 原生实机","独立终审"],
  };
}
