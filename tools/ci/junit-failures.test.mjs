import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {summarizeJUnit,readJUnitSummary,reportJUnitFailures} from "./junit-failures.mjs";
const xml=rows=>'<?xml version="1.0" encoding="UTF-8"?>\n<testsuites><testsuite>'+rows+'</testsuite></testsuites>';
const fail=(name,msg,kind="failure",body="private stack body")=>'<testcase classname="tests\\identity-modes.test.ts" name="'+name+'"><'+kind+' message="'+msg+'">'+body+'</'+kind+'></testcase>';
test("known NSH failure attributes, all failing cases not stack or success/skipped",()=>{
 const content=xml('<testcase classname="ok" name="pass" />'+fail("a failed replacement write keeps the previous data and reports the in-memory match","expected false to be true")+
 fail("second &quot;case&quot;","expected &lt;left&gt; &amp; &#x4e2d;", "error")+
 '<testcase classname="ok" name="skipped"><skipped/></testcase>');
 const r=summarizeJUnit(content);
 assert.deepEqual(r,{count:2,omitted:0,rows:[{class:"tests\\identity-modes.test.ts",name:"a failed replacement write keeps the previous data and reports the in-memory match",kind:"failure",message:"expected false to be true"},{class:"tests\\identity-modes.test.ts",name:'second "case"',kind:"error",message:"expected <left> & 中"}]});
 assert.ok(!JSON.stringify(r).includes("private stack"));
});
test("bounded multi-failure summaries, Unicode code points, duplicate failure within case and absent message",()=>{
 const long="expected roster "+("中🐉".repeat(500))+" not this";
 let rows=Array.from({length:14},(_,i)=>fail("case"+i,long)).join("");
 rows+='<testcase name="missing" classname="test"><failure/><error message="second"/></testcase>';
 const r=summarizeJUnit(xml(rows));assert.equal(r.count,15);assert.equal(r.rows.length,12);assert.equal(r.omitted,3);
 assert.equal(Array.from(r.rows[0].message).length,351);assert.ok(r.rows[0].message.endsWith("…"));assert.ok(!r.rows[0].message.includes("\ufffd"));
 const m=summarizeJUnit('<testsuite><testcase classname="test" name="x"><failure/><error message="again"/></testcase></testsuite>');
 assert.equal(m.count,1);assert.equal(m.rows[0].message,"[missing]");
});
test("body, CDATA, comments, passing and malformed/DTD XML are not parsed as cases",()=>{
 assert.equal(summarizeJUnit(xml('<testcase classname="ok" name="pass"> <![CDATA[<failure message="not real"/>]]><!-- <failure/> --></testcase>')).count,0);
 for(const bad of ['<!DOCTYPE x [<!ENTITY y SYSTEM "file:///secret">]><testsuite/>','<testsuite><testcase><failure message="bad"></testcase></testsuite>','<testsuite/><testsuite/>','<testsuite><testcase name="dup" name="a"/></testsuite>','<testsuite><testcase><failure message="&unknown;"/></testcase></testsuite>','<testsuite><failure /></testsuite>','<testsuites>','<testsuite>'+('x'.repeat(8*1024*1024))+'</testsuite>'])assert.throws(()=>summarizeJUnit(bad),/unrecognized JUnit report/);
});
test("read-only diagnostic fallback survives missing, corrupt, oversized and output errors",()=>{
 const dir=mkdtempSync(join(tmpdir(),"junit-summary-"));
 try{
   const path=join(dir,"report.xml"),logs=[];
   reportJUnitFailures(path,s=>logs.push(s));assert.equal(readJUnitSummary(path),null);assert.match(logs.pop(),/unavailable/);
   writeFileSync(path,"<testsuite>");reportJUnitFailures(path,s=>logs.push(s));assert.match(logs.pop(),/unavailable/);
   writeFileSync(path,Buffer.from([0xff,0xfe]));assert.equal(readJUnitSummary(path),null);
   writeFileSync(path,Buffer.alloc(8*1024*1024+1));assert.equal(readJUnitSummary(path),null);
   writeFileSync(path,xml(fail("sensitive","token=secretValue user@example.test https://example.test/hidden C:\\Users\\private\\a.txt ::alert&#10;hidden-stack")));
   reportJUnitFailures(path,s=>logs.push(s));const all=logs.join("\n");
   assert.ok(!/secretValue|user@example|example.test\/hidden|Users\\\\private|hidden-stack|::alert/.test(all));assert.ok(all.includes("[secret]")&&all.includes("[email]")&&all.includes("[url]")&&all.includes("[path]"));
   assert.doesNotThrow(()=>reportJUnitFailures(path,()=>{throw Error("writer fail");}));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
