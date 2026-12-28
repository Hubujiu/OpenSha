# SPDX-License-Identifier: GPL-3.0-only
import hashlib, html.parser, json, pathlib, subprocess, sys, tempfile
root=pathlib.Path(sys.argv[1]); chrome=sys.argv[2]; url=sys.argv[3]
class Result(html.parser.HTMLParser):
 def __init__(self): super().__init__();self.inside=False;self.parts=[]
 def handle_starttag(self,tag,attrs):
  if tag=="pre" and dict(attrs).get("id")=="result":self.inside=True
 def handle_endtag(self,tag):
  if tag=="pre" and self.inside:self.inside=False
 def handle_data(self,data):
  if self.inside:self.parts.append(data)
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(",",":")).encode()
def git_blob(x):return hashlib.sha1(b"blob "+str(len(x)).encode()+b"\0"+x).hexdigest()
def rehash(t):
 data=compact({"identity":t["identity"],"entries":t["entries"]})
 # Use the same JS number/string representation as the browser, not Python float formatting.
 t["digest"]=subprocess.check_output(["node","-e","const c=require('crypto');let s='';process.stdin.on('data',x=>s+=x);process.stdin.on('end',()=>process.stdout.write(c.createHash('sha256').update(JSON.stringify(JSON.parse(s))).digest('hex')))"],input=data).decode()
 return t
def clone(t):return json.loads(compact(t))
def save(name,t): (root/name).write_bytes(compact(t))
def browser(query):
 with tempfile.TemporaryDirectory(prefix="noname-replay-chrome-") as profile:
  cmd=[chrome,"--headless","--no-sandbox","--disable-gpu","--disable-background-networking","--disable-component-update","--disable-sync","--disable-default-apps","--disable-extensions","--no-first-run","--no-default-browser-check","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--virtual-time-budget=30000","--user-data-dir="+profile,"--dump-dom",url+query]
  proc=subprocess.run(cmd,capture_output=True,text=True,timeout=90,check=True)
  parser=Result();parser.feed(proc.stdout);raw="".join(parser.parts)
  if not raw:raise RuntimeError("browser result absent: "+proc.stdout[-1500:]+"\n"+proc.stderr[-1500:])
  kind,body=raw.split(" ",1);return kind,json.loads(body)
kind,record=browser("?mode=record")
if kind!="BROWSER_REPLAY_OK":raise RuntimeError("record failed: "+str(record))
assert git_blob(compact(record["actual"]))=="3cda2bb35700626168b880ec3d901cf4009c524a","three original baseline traces differ"
assert record["dynamic"]["name"]=="native-rng-clock-choice"
tape=record["receipt"];entries=tape["entries"];assert tape["fullMatchAccepted"] is False
assert rehash(clone(tape))["digest"]==tape["digest"],"digest differs from exact tape"
counts={k:sum(e["kind"]==k for e in entries) for k in sorted({e["kind"] for e in entries})}
assert counts.get("native-event-change",0)>0 and counts.get("Math.random",0)>=2
choice=[i for i,e in enumerate(entries) if e["kind"]=="choice-input" and "globalIdBefore" in e["value"]]
assert len(choice)==1
i=choice[0];v=entries[i]["value"]
assert v["globalIdAfter"]==v["globalIdBefore"]+1 and isinstance(v["time"],int)
assert entries[i-3]["kind"]=="Math.random" and entries[i-2]["kind"]=="Date.constructor" and entries[i-1]["kind"]=="Math.random","native choice entropy order not observed"
save("replay-tape.json",tape)
kind,replayed=browser("?mode=replay&tape=replay-tape.json")
if kind!="BROWSER_REPLAY_OK":raise RuntimeError("same tape actual browser mismatch: "+str(replayed))
assert record==replayed,"full recorded output changed"
variants={}
bad=clone(tape);bad["entries"][i-3]["value"]["value"]=.99 if v["index"]==0 else .01;variants["replay-random.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i-2]["value"]["value"]+=17;variants["replay-clock.json"]=rehash(bad)
bad=clone(tape);events=[j for j,e in enumerate(bad["entries"]) if e["kind"]=="native-event-change"];assert len(events)>1;a,b=events[:2];bad["entries"][a],bad["entries"][b]=bad["entries"][b],bad["entries"][a];variants["replay-order.json"]=rehash(bad)
bad=clone(tape);bad["entries"].pop(i-3);variants["replay-missing.json"]=rehash(bad)
bad=clone(tape);bad["entries"].append({"ordinal":len(bad["entries"]),"kind":"extra","value":None});variants["replay-extra.json"]=rehash(bad)
negative={}
for name,bad in variants.items():
 save(name,bad);kind,result=browser("?mode=replay&tape="+name)
 assert kind=="BROWSER_REPLAY_FAIL",(name,kind)
 error=result["error"];assert any(x in error for x in ["replay mismatch at","source call order mismatch","unconsumed tape entries"]),(name,error)
 negative[name]=error[:160]
kind,result=browser("?mode=replay&tape=replay-tape.json&mutate=1")
assert kind=="BROWSER_REPLAY_FAIL" and "choice-input" in result["error"],result
negative["changed-scripted-input"]=result["error"][:160]
print(json.dumps({"digest":tape["digest"],"entries":len(entries),"counts":counts,"baselineGitBlob":"3cda2bb35700626168b880ec3d901cf4009c524a","baselineScenarios":3,"dynamicScenario":1,"nativeHistories":[len(x["nativeHistory"]) for x in record["actual"]+[record["dynamic"]]],"negative":negative,"fullMatchAccepted":False},ensure_ascii=False))
