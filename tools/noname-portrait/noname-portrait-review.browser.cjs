// SPDX-License-Identifier: GPL-3.0-only
// Real headless Chromium offline test with generated abstract synthetic art only.
const {chromium}=require("playwright"),assert=require("node:assert/strict"),fs=require("node:fs"),{pathToFileURL}=require("node:url");
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
 try {
  const context=await browser.newContext({acceptDownloads:true,offline:true,viewport:{width:1240,height:900}});const page=await context.newPage();
  const external=[],errors=[];page.on("request",r=>{if(/^https?:/i.test(r.url()))external.push(r.url());});page.on("pageerror",e=>errors.push(String(e)));
  await page.goto(pathToFileURL(process.argv[2]).href);await page.locator("article").first().waitFor();
  assert.equal(await page.locator("article").count(),2);assert.equal(await page.locator("select").count(),18);
  assert.equal(await page.locator("#export").isDisabled(),true);
  await page.waitForFunction(()=>[...document.images].every(im=>im.complete&&im.naturalWidth>0));
  assert.equal(await page.locator("img").count(),6);
  const dims=await page.locator(".card").first().evaluate(x=>({w:x.clientWidth,h:x.clientHeight,fit:getComputedStyle(x).objectFit,natural:[x.naturalWidth,x.naturalHeight]}));
  assert.deepEqual(dims,{w:112,h:160,fit:"cover",natural:[1024,1536]}); // outline does not reduce the actual 112x160 slot
  assert.match(await page.locator("#mode").innerText(),/合成图演示/);
  await page.locator("#reviewer").fill("independent-fixture-reviewer");
  const checks=page.locator("select");for(let i=0;i<17;i++)await checks.nth(i).selectOption("pass");
  assert.equal(await page.locator("#export").isDisabled(),true);
  await checks.nth(17).selectOption("fail");assert.equal(await page.locator("#export").isEnabled(),true);
  const downloading=page.waitForEvent("download");await page.locator("#export").click();const d=await downloading;
  const payload=JSON.parse(fs.readFileSync(await d.path(),"utf8"));assert.equal(payload.syntheticDemo,true);
  assert.equal(payload.signed,false);assert.equal(payload.formalAcceptance,false);assert.equal(payload.distributable,false);
  assert.equal(payload.rows.length,2);assert.equal(payload.rows[0].proposedReceipt.visualVerdict,"reviewed-pass");assert.equal(payload.rows[1].proposedReceipt.visualVerdict,"reviewed-fail");
  assert.equal(payload.rows[1].proposedReceipt.checks.visibleCrop,"fail");assert.ok(payload.rows.every(r=>r.requiresIndependentSignature&&Object.keys(r.proposedReceipt.checks).length===9&&r.geometryReceiptSha256.length===64));
  const evidence=await page.evaluate(()=>JSON.parse(document.querySelector("#data").textContent).rows.map(r=>r.evidence));
  assert.ok(payload.rows.every((r,i)=>r.taskKey===evidence[i].taskKey&&r.styleSpecSha256===evidence[i].styleSpecSha256&&r.proposedReceipt.candidateSha256===evidence[i].candidateSha256&&r.proposedReceipt.referenceSha256===evidence[i].referenceSha256));
  const desktop=await page.screenshot({path:process.argv[3]});assert.ok(desktop.length>1000);
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(100);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await page.screenshot({path:process.argv[4],fullPage:true});
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({browser:browser.version(),syntheticRows:2,visibleImages:6,manualChecks:18,exportedDraftRows:2,passSelections:1,failSelections:1,externalNetworkRequests:external.length,signedApprovals:0,desktopMobileScreenshots:true}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
