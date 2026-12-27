import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {qualification,nameHash,normalizedName} from "./index.mjs";
const notice="https://www.sanguosha.cn/pc/news-detail-2438.html";
const image="https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png";
const row=(id,name,edition="经典",key="classic",claim="transfer-pending",lane="H1",review="normal")=>({
  unit_key:"msgs-"+id,version_key:"msgs-"+id+"-"+key,hero:name,version:edition,faction:"魏",original_batch:"C15",proposed_lane:lane,existing_scope:"active-C11-onward",claim_state:claim,voice_work_items:"4",reference_url:"https://wiki.biligame.com/msgs/"+name,wiki_revision:"123",special_review:review
});
const rosterHead=Object.keys(row(1,"甲")),handoffHead=["unit_key","version_key","hero","version","original_batch","proposed_lane","claim_state","portrait_work","reference_state","reference_url","wiki_revision","source_sha256"];
const csv=(head,rows)=>head.join(",")+"\n"+rows.map(r=>head.map(k=>r[k]).join(",")).join("\n")+"\n";
const blob=s=>createHash("sha1").update("blob "+Buffer.byteLength(s)+"\0").update(s).digest("hex");
const src=(path,content)=>({ref:"a".repeat(40),path,blob:blob(content),content});
const rosterPath="docs/tasks/hero-bundles/roster.csv",handoffPath="docs/tasks/hero-portraits/handoff/pending-656.csv";
function fixture(rows,opts={}){
  const names=["甲","界甲","势·甲",...Array.from({length:257},(_,i)=>"测试-"+i)];
  const official={schema:"opensha.official-s12-name-cells/1",notice,image,season:"2026 S12",sourceSection:"2v2排位赛将池",officialTotal:260,observedImageSha256:"b".repeat(64),
    cells:names.map((name,i)=>({group:"fixture",row:1+Math.floor(i/8),col:1+i%8,nameSha256:i===259?null:nameHash(name)}))};
  return {roster:src(rosterPath,csv(rosterHead,rows)),handoff:src(handoffPath,csv(handoffHead,rows.map(r=>({...r,portrait_work:"未开画",reference_state:"文件已核",source_sha256:"c".repeat(64)})))),official,wiki:[],ranked:[],productionPaths:[],...opts};
}
function observation(r,sections=[{version:"经典",access:"non-mode-specific-acquisition"}]){
  return {unitKey:r.unit_key,referenceUrl:r.reference_url,rosterRevision:r.wiki_revision,latestRevision:r.wiki_revision,currentDate:"2026-12-01",historyDate:"2026-12-01",labels:["身份","国战"],sections,
    historyUrl:"https://wiki.biligame.com/msgs/index.php?action=history&title="+encodeURIComponent(r.hero),revisionUrl:"https://wiki.biligame.com/msgs/index.php?oldid="+r.wiki_revision+"&title="+encodeURIComponent(r.hero),revisionBody:"login-required"};
}
function record(r,changes=[{season:"2026 S12",url:notice,change:"正式将池 "+r.hero}],overrides={}){
  const d={versionKey:r.version_key,name:r.hero,version:r.version,page:r.reference_url,revision:Number(r.wiki_revision),eligibility:{changes},...overrides};
  return src("docs/tasks/hero-bundles/ranked/"+r.version_key+".json",JSON.stringify(d));
}
test("formatting separators only; prefixes, case, other named variants never alias",()=>{
  assert.equal(normalizedName("谋 · 甲"),"谋甲");
  assert.equal(nameHash("势甲"),nameHash("势・ 甲"));
  for(const a of ["界甲","SP甲","神甲","谋甲","兴甲","sp甲"])assert.notEqual(nameHash(a),nameHash("甲"));
  const rows=[row(1,"甲"),row(2,"界甲"),row(3,"兴甲"),row(4,"势甲")];
  const q=qualification(fixture(rows));
  assert.deepEqual(q.rows.map(r=>r.rankS12.status),["s12-name-candidate-only","s12-name-candidate-only","unknown-not-seen","s12-name-candidate-only"]);
  assert.ok(q.rows.every(r=>r.currentRank==="unknown-not-evaluated"&&!r.formalAcceptance));
});
test("global logo and portrait handoff are not definitive, and explicit other-mode restriction overrides",()=>{
  const a=row(1,"甲"),b=row(1,"甲","国战","guozhan"),c=row(2,"界甲");
  const q=qualification(fixture([a,b,c],{wiki:[observation(a,[{version:"经典",access:"non-mode-specific-acquisition"},{version:"国战",access:"explicit-other-mode-only",restriction:"Guozhan only"}]),observation(c,[{version:"经典",access:"explicit-other-mode-only",restriction:"Dou Dizhu only"}])]}));
  assert.deepEqual(q.rows.map(r=>r.identity.status),["source-indicated-classic","restricted-at-source","restricted-at-source"]);
  assert.equal(q.rows[1].rankS12.status,"same-name-other-edition-unverified");
  assert.equal(q.summary.formalAcceptance,0);
});
test("missing labels, missing edition, stale render, wrong revision and URL remain unknown",()=>{
  const rows=[row(1,"甲"),row(2,"界甲"),row(3,"兴甲"),row(4,"势甲"),row(5,"神甲")];
  const wiki=[{...observation(rows[0]),labels:[]},observation(rows[1],[]),{...observation(rows[2]),historyDate:"2026-12-02"},{...observation(rows[3]),latestRevision:"112"},{...observation(rows[4]),revisionUrl:"https://example.invalid"}];
  const q=qualification(fixture(rows,{wiki}));
  assert.deepEqual(q.rows.map(r=>r.identity.status),["unknown-no-identity-label","unknown-version-section","unknown-stale-or-mismatched","unknown-stale-or-mismatched","unknown-stale-or-mismatched"]);
});
test("S12 actual formal image and exact recorded local classic crosswalk both required",()=>{
  const a=row(1,"甲"),b=row(1,"甲","国战","guozhan"),c=row(2,"界甲"),d=row(3,"兴甲"),e=row(4,"势甲");
  const q=qualification(fixture([a,b,c,d,e],{ranked:[record(a),record(c,[{season:"2025 S4",url:notice,change:"新增"}]),record(d),record(e,undefined,{revision:999})]}));
  assert.deepEqual(q.rows.map(r=>r.rankS12.status),["s12-official-name-and-pinned-local-classic-crosswalk","same-name-other-edition-unverified","s12-name-candidate-only","unknown-s12-crosswalk-not-confirmed-in-image","unknown-record-mismatch"]);
  assert.equal(q.rows[1].rankS12.record,null);
});
test("pool image other section, duplicate name/cell and wrong source never accept",()=>{
  let a=row(1,"甲"),s=fixture([a]);s.official.sourceSection="2v2巅峰赛将池";assert.throws(()=>qualification(s),/wrong official pool/);
  s=fixture([a]);s.official.cells[4].nameSha256=s.official.cells[0].nameSha256;assert.throws(()=>qualification(s),/duplicate official name/);
  s=fixture([a]);s.official.cells[4].row=1;s.official.cells[4].col=1;assert.throws(()=>qualification(s),/duplicate pool cell/);
});
test("protected, mixed claims, special reviews and existing delivery paths are excluded as whole units",()=>{
  const rows=[row(1,"甲"),row(2,"乙"),row(2,"乙","国战","guozhan","reserved-existing"),row(3,"丙","经典","classic","claimed-batch-01"),row(3,"丙","国战","guozhan"),row(4,"丁","经典","classic","transfer-pending","H1","special"),row(5,"戊"),row(5,"戊","国战","guozhan")];
  const q=qualification(fixture(rows,{productionPaths:[{pr:3,head:"a".repeat(40),after:"b".repeat(40),files:["docs/tasks/hero-bundles/deliveries/msgs-5.json"]}]}));
  assert.deepEqual(q.queue.map(r=>r.versionKey),["msgs-1-classic"]);
  assert.equal(q.summary.omitted["protected-group"],1);assert.equal(q.summary.omitted["claimed-or-mixed"],1);
  assert.equal(q.summary.omitted["special-review"],1);assert.equal(q.summary.omitted["existing-delivery-path"],1);
});
test("handoff mismatch or stale exact source blob fails closed",()=>{
  const a=row(1,"甲"),b=row(1,"甲","国战","guozhan"),s=fixture([a,b]);
  s.handoff=src(handoffPath,s.handoff.content.replace("文件已核","待确认"));
  assert.equal(qualification(s).queue.length,0);
  s.roster.content=s.roster.content+"\n";
  assert.throws(()=>qualification(s),/invalid pinned source/);
});

test("actual S12 image cell digest index preserves known anchors and one unresolved cell",()=>{
  const official=JSON.parse(readFileSync(new URL("./snapshots/20261227-2130/official-s12-cells.json",import.meta.url),"utf8"));
  assert.equal(official.cells.length,260);assert.equal(official.cells.filter(c=>c.nameSha256===null).length,1);
  for(const name of ["程昱","SP蔡文姬","界吴懿","谋郭攸之"]){
    assert.equal(official.cells.filter(c=>c.nameSha256===nameHash(name)).length,1);
  }
  assert.equal(official.cells.filter(c=>c.nameSha256===nameHash("吴懿")).length,0);
  let r=row(1,"程昱");
  const q=qualification(fixture([r],{official,ranked:[record(r)]}));
  assert.equal(q.rows[0].rankS12.status,"s12-official-name-and-pinned-local-classic-crosswalk");
});
