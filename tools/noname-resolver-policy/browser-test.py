# SPDX-License-Identifier: GPL-3.0-only
import json, html.parser, pathlib, subprocess, sys, tempfile, hashlib
root=pathlib.Path(sys.argv[1]);chrome=sys.argv[2];url=sys.argv[3]
class Result(html.parser.HTMLParser):
 def __init__(self):super().__init__();self.inside=False;self.parts=[]
 def handle_starttag(self,tag,attrs):
  if tag=="pre" and dict(attrs).get("id")=="result":self.inside=True
 def handle_endtag(self,tag):
  if tag=="pre":self.inside=False
 def handle_data(self,data):
  if self.inside:self.parts.append(data)
def run(query):
 with tempfile.TemporaryDirectory(prefix="resolver-policy-chrome-") as profile:
  cmd=[chrome,"--headless","--no-sandbox","--disable-gpu","--disable-background-networking","--disable-component-update","--disable-sync","--disable-default-apps","--disable-extensions","--no-first-run","--no-default-browser-check","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--virtual-time-budget=15000","--user-data-dir="+profile,"--dump-dom",url+query]
  p=subprocess.run(cmd,capture_output=True,text=True,timeout=60,check=True)
  parser=Result();parser.feed(p.stdout);raw="".join(parser.parts)
  if not raw:raise RuntimeError("missing actual browser result "+p.stdout[-1000:]+"\n"+p.stderr[-1000:])
  kind,body=raw.split(" ",1);return kind,json.loads(body)
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(",",":")).encode()
def clone(x):return json.loads(compact(x))
def rehash(t):
 data=compact({"identity":t["identity"],"entries":t["entries"]})
 t["digest"]=subprocess.check_output(["node","-e","const c=require('crypto');let s='';process.stdin.on('data',x=>s+=x);process.stdin.on('end',()=>process.stdout.write(c.createHash('sha256').update(JSON.stringify(JSON.parse(s))).digest('hex')))"],input=data).decode();return t
def save(name,t):(root/name).write_bytes(compact(t))
kind,record=run("?mode=record")
assert kind=="SOURCE_POLICY_OK",record
tape=record["receipt"];entries=tape["entries"];policy=json.loads((root/"resolver-policy.json").read_bytes())
assert record["actual"]["resolvedUndefined"] is True and record["actual"]["after"]-record["actual"]["before"]>=500
assert record["transport"]["nativeFires"]==1 and record["transport"]["replayedFires"]==0 and record["transport"]["scheduled"]==1
schedules=[(i,e["value"]) for i,e in enumerate(entries) if e["kind"]=="host-timer-schedule"];assert len(schedules)==1
i,s=schedules[0];anchor=s["callback"]["nativeResolver"]
assert anchor["source"]==policy["source"] and anchor["generated"]==policy["generated"] and anchor["mode"]=="source-expression-fixture"
assert s["source"]["site"]==policy["generated"]["site"] and s["delay"]=={"type":"number","value":"500"} and s["args"]==[]
assert s["callback"]["text"]=="function () { [native code] }" and s["callback"]["name"]==""
fires=[(j,e["value"]) for j,e in enumerate(entries) if e["kind"]=="host-timer-fire"];assert len(fires)==1
j,fire=fires[0];assert fire["handle"]==s["handle"] and fire["token"]==s["token"] and fire["occurrence"]==1 and fire["args"]==[]
continuation=next(k for k,e in enumerate(entries) if e["kind"]=="resolver-fixture-after");assert i<j<continuation
assert entries[-1]["kind"]=="host-timer-pending" and entries[-1]["value"]==[] and tape["fullMatchAccepted"] is False
assert rehash(clone(tape))["digest"]==tape["digest"]
save("policy-tape.json",tape)
kind,replayed=run("?mode=replay&tape=policy-tape.json");assert kind=="SOURCE_POLICY_OK",replayed
for k in ["receipt","actual","fullLayoutAccepted","fullApp","productionAccepted"]:assert record[k]==replayed[k]
assert replayed["transport"]["nativeFires"]==0 and replayed["transport"]["replayedFires"]==1
negative={}
for variant in ["default-disabled","wrong-range","wrong-blob","wrong-site","wrong-artifact","unknown-site","unknown-native"]:
 kind,result=run("?mode=record&variant="+variant)
 expected="actual generated artifact digest mismatch" if variant=="wrong-artifact" else "unsupported native callback at"
 assert kind=="SOURCE_POLICY_FAIL" and expected in result["error"],(variant,result)
 negative[variant]=result["error"]
variants={}
bad=clone(tape);bad["entries"][j]["value"]["handle"]+=10000;variants["policy-wrong-handle.json"]=rehash(bad)
bad=clone(tape);bad["entries"][j]["value"]["token"]+=10;variants["policy-wrong-token.json"]=rehash(bad)
bad=clone(tape);bad["entries"][j]["value"]["occurrence"]=2;variants["policy-wrong-occurrence.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i]["value"]["args"]=[{"type":"number","value":"1"}];variants["policy-wrong-args.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i]["value"]["callback"]["nativeResolver"]["source"]["range"]["startLine"]+=1;variants["policy-wrong-range.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i]["value"]["callback"]["nativeResolver"]["source"]["blob"]="0"*40;variants["policy-wrong-blob.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i]["value"]["callback"]["nativeResolver"]["generated"]["sha256"]="0"*64;variants["policy-wrong-generated.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i]["value"]["callback"]["nativeResolver"]["generated"]["site"]="/wrong.js:1:1";variants["policy-wrong-site.json"]=rehash(bad)
for filename,bad in variants.items():
 save(filename,bad);kind,result=run("?mode=replay&tape="+filename)
 assert kind=="SOURCE_POLICY_FAIL" and any(k in result["error"] for k in ["pending callback/occurrence","replay mismatch at"]),(filename,result)
 negative[filename]=result["error"][:180]
print(json.dumps({"receiptDigest":tape["digest"],"entries":len(entries),"policyDigest":tape["identity"]["policyDigest"],"generatedSha256":policy["generated"]["sha256"],"generatedSite":policy["generated"]["site"],"source":policy["source"],"scheduleOrdinal":i,"fireOrdinal":j,"continuationOrdinal":continuation,"actual":record["actual"],"recordTransport":record["transport"],"replayTransport":replayed["transport"],"negative":negative,"fullLayoutAccepted":False,"fullApp":False,"productionAccepted":False}))
