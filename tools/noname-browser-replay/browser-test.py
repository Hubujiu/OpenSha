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
  cmd=[chrome,"--headless","--no-sandbox","--disable-gpu","--disable-background-networking","--disable-component-update","--disable-sync","--disable-default-apps","--disable-extensions","--no-first-run","--no-default-browser-check","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--virtual-time-budget=90000","--user-data-dir="+profile,"--dump-dom",url+query]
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
i=choice[0];choice_value=entries[i]["value"]
assert choice_value["globalIdAfter"]==choice_value["globalIdBefore"]+1 and isinstance(choice_value["time"],int)
assert entries[i-3]["kind"]=="Math.random" and entries[i-2]["kind"]=="Date.constructor" and entries[i-1]["kind"]=="Math.random","native choice entropy order not observed"
save("replay-tape.json",tape)
kind,replayed=browser("?mode=replay&tape=replay-tape.json")
if kind!="BROWSER_REPLAY_OK":raise RuntimeError("same tape actual browser mismatch: "+str(replayed))
for k in ["receipt","actual","dynamic","timerProbe","intervalProbe","seedState","fullApplicationBootstrap"]:assert record[k]==replayed[k],"record/replay changed "+k
assert record["transport"]["nativeFires"]>=4 and record["transport"]["replayedFires"]==0
assert replayed["transport"]["nativeFires"]==0 and replayed["transport"]["replayedFires"]==record["transport"]["nativeFires"]
assert record["transport"]["scheduled"]==replayed["transport"]["scheduled"]
assert record["transport"]["nativeIntervalFires"]==6 and record["transport"]["replayedIntervalFires"]==0
assert replayed["transport"]["nativeIntervalFires"]==0 and replayed["transport"]["replayedIntervalFires"]==6
assert record["intervalProbe"]["elapsed"]==["0:01","0:02"] and len(record["intervalProbe"]["watch"])==3
assert record["timerProbe"]["callbacks"]==["foreground","menu-a","menu-b"]
assert record["timerProbe"]["afterGlobalId"]==record["timerProbe"]["beforeGlobalId"]+2
assert entries[-1]["kind"]=="host-timer-pending" and entries[-1]["value"]==[]
schedules=[(j,e["value"]) for j,e in enumerate(entries) if e["kind"]=="host-timer-schedule"]
actual_onfree=[(j,v) for j,v in schedules if "/noname/library/init/index.js:" in v["source"]["site"]]
assert len(actual_onfree)>=3 and [v["delay"]["value"] for j,v in actual_onfree][:3]==["500","100","100"],actual_onfree
assert any(e["kind"]=="host-timer-cancel" and e["value"]["token"] is not None for e in entries)
assert any(v["args"]==[{"type":"string","value":"foreground"},{"type":"number","value":"7"}] for j,v in schedules)
intervals=[(j,v) for j,v in schedules if v["api"]=="setInterval"]
assert len(intervals)==3
elapsed_i,elapsed=next((j,v) for j,v in intervals if v["delay"]["value"]=="1000")
watch_i,watch=next((j,v) for j,v in intervals if v["delay"]["value"]=="30000")
args_i,args_timer=next((j,v) for j,v in intervals if v["delay"]["value"]=="700")
assert elapsed["source"]["site"].startswith("/native-interval-source.mjs:") and watch["source"]["site"].startswith("/native-interval-source.mjs:")
assert elapsed["args"]==watch["args"]==[] and args_timer["args"]==[{"type":"string","value":"fixture-interval"},{"type":"number","value":"7"}]
interval_evidence=[]
for j,v in intervals:
 fires=[e for e in entries if e["kind"]=="host-timer-fire" and e["value"]["token"]==v["token"]]
 assert [e["value"]["occurrence"] for e in fires]==[1,2]
 assert all(e["value"]["api"]=="setInterval" and e["value"]["handle"]==v["handle"] and e["value"]["args"]==v["args"] for e in fires)
 cancels=[e for e in entries if e["kind"]=="host-timer-cancel" and e["value"]["token"]==v["token"]]
 assert len(cancels)==1 and cancels[0]["value"]["targetApi"]=="setInterval" and cancels[0]["value"]["occurrence"]==2
 assert cancels[0]["value"]["api"]==("clearTimeout" if v["handle"]==elapsed["handle"] else "clearInterval")
 interval_evidence.append({"site":v["source"]["site"],"token":v["token"],"handle":v["handle"],"delay":v["delay"],"args":v["args"],"occurrences":[1,2],"clear":cancels[0]["value"]["api"]})
assert any(e["kind"]=="host-timer-cancel" and e["value"]["api"]=="clearInterval" and e["value"]["targetApi"]=="setTimeout" and e["value"]["occurrence"]==0 for e in entries),"cross clear of actual timeout missing"
variants={}
bad=clone(tape);bad["entries"][i-3]["value"]["value"]=.99 if choice_value["index"]==0 else .01;variants["replay-random.json"]=rehash(bad)
bad=clone(tape);bad["entries"][i-2]["value"]["value"]+=17;variants["replay-clock.json"]=rehash(bad)
bad=clone(tape);events=[j for j,e in enumerate(bad["entries"]) if e["kind"]=="native-event-change"];assert len(events)>1;a,b=events[:2];bad["entries"][a],bad["entries"][b]=bad["entries"][b],bad["entries"][a];variants["replay-order.json"]=rehash(bad)
bad=clone(tape);bad["entries"].pop(i-3);variants["replay-missing.json"]=rehash(bad)
bad=clone(tape);bad["entries"].append({"ordinal":len(bad["entries"]),"kind":"extra","value":None});variants["replay-extra.json"]=rehash(bad)
delay_i=actual_onfree[0][0]
bad=clone(tape);bad["entries"][delay_i]["value"]["delay"]["value"]="501";variants["replay-delay.json"]=rehash(bad)
bad=clone(tape);bad["entries"][delay_i]["value"]["source"]["site"]="/wrong.js:1:1";variants["replay-source.json"]=rehash(bad)
bad=clone(tape);bad["entries"][delay_i]["value"]["callback"]["text"]+=" ";variants["replay-callback.json"]=rehash(bad)
arg_i=next(j for j,v in schedules if len(v["args"])==2)
bad=clone(tape);bad["entries"][arg_i]["value"]["args"][1]["value"]="8";variants["replay-args.json"]=rehash(bad)
cancel_i=next(j for j,e in enumerate(entries) if e["kind"]=="host-timer-cancel" and e["value"]["token"] is not None)
bad=clone(tape);bad["entries"][cancel_i]["value"]["token"]+=100;variants["replay-cancel.json"]=rehash(bad)
fire_i=next(j for j,e in enumerate(entries) if e["kind"]=="host-timer-fire")
bad=clone(tape);bad["entries"][fire_i]["value"]["token"]+=1000;variants["replay-fire.json"]=rehash(bad)
second_elapsed=next(j for j,e in enumerate(entries) if e["kind"]=="host-timer-fire" and e["value"]["token"]==elapsed["token"] and e["value"]["occurrence"]==2)
bad=clone(tape);bad["entries"][second_elapsed]["value"]["occurrence"]=1;variants["replay-interval-duplicate.json"]=rehash(bad)
bad=clone(tape);bad["entries"][second_elapsed]["value"]["occurrence"]=3;variants["replay-interval-gap.json"]=rehash(bad)
bad=clone(tape);bad["entries"][second_elapsed]["value"]["handle"]+=10000;variants["replay-interval-handle.json"]=rehash(bad)
bad=clone(tape);bad["entries"][elapsed_i]["value"]["delay"]["value"]="1001";variants["replay-interval-delay.json"]=rehash(bad)
bad=clone(tape);bad["entries"][watch_i]["value"]["source"]["site"]="/wrong-interval.js:1:1";variants["replay-interval-source.json"]=rehash(bad)
bad=clone(tape);bad["entries"][args_i]["value"]["args"][1]["value"]="8";variants["replay-interval-args.json"]=rehash(bad)
elapsed_cancel=next(j for j,e in enumerate(entries) if e["kind"]=="host-timer-cancel" and e["value"]["token"]==elapsed["token"])
bad=clone(tape);bad["entries"][elapsed_cancel]["value"]["api"]="clearInterval";variants["replay-cross-cancel.json"]=rehash(bad)
first_elapsed=next(j for j,e in enumerate(entries) if e["kind"]=="host-timer-fire" and e["value"]["token"]==elapsed["token"] and e["value"]["occurrence"]==1)
first_args=next(j for j,e in enumerate(entries) if e["kind"]=="host-timer-fire" and e["value"]["token"]==args_timer["token"] and e["value"]["occurrence"]==1)
bad=clone(tape);bad["entries"][first_elapsed]["value"],bad["entries"][first_args]["value"]=bad["entries"][first_args]["value"],bad["entries"][first_elapsed]["value"];variants["replay-interval-order.json"]=rehash(bad)
# Distinct pending callbacks: exchange the first two probe fires' delivery identities, preserving ordinals.
probe_start=next(j for j,e in enumerate(entries) if e["kind"]=="host-probe-input")
probe_fires=[j for j,e in enumerate(entries) if j>probe_start and e["kind"]=="host-timer-fire"]
assert len(probe_fires)>=4
bad=clone(tape);a,b=probe_fires[:2];bad["entries"][a]["value"],bad["entries"][b]["value"]=bad["entries"][b]["value"],bad["entries"][a]["value"];variants["replay-fire-order.json"]=rehash(bad)
negative={}
for name,bad in variants.items():
 save(name,bad);kind,result=browser("?mode=replay&tape="+name)
 assert kind=="BROWSER_REPLAY_FAIL",(name,kind)
 error=result["error"];assert any(x in error for x in ["replay mismatch at","source call order mismatch","unconsumed tape entries","seed state diverged","recorded fire without exact pending callback","unexpected source timeout schedule"]),(name,error)
 negative[name]=error[:160]
kind,result=browser("?mode=replay&tape=replay-tape.json&mutate=1")
assert kind=="BROWSER_REPLAY_FAIL" and "choice-input" in result["error"],result
negative["changed-scripted-input"]=result["error"][:160]
kind,result=browser("?mode=record&unsupported=1");assert kind=="BROWSER_REPLAY_FAIL" and "unsupported controlled scheduler API requestAnimationFrame" in result["error"],result
negative["unsupported-raf"]=result["error"][:160]
kind,result=browser("?mode=replay&tape=replay-tape.json&early-clear=1")
assert kind=="BROWSER_REPLAY_FAIL" and "host-timer-cancel" in result["error"],result
negative["actual-early-interval-clear"]=result["error"][:160]
kind,result=browser("?mode=record&leave-pending=1")
assert kind=="BROWSER_REPLAY_FAIL" and "unconsumed pending host callbacks" in result["error"],result
assert any(t["api"]=="setInterval" and t["occurrence"]==2 for t in result["pending"]),result
negative["actual-pending-interval"]={ "error":result["error"],"pending":result["pending"] }
kind,result=browser("?mode=record&overflow=1")
assert kind=="BROWSER_REPLAY_FAIL" and "interval occurrence budget exhausted" in result["error"],result
negative["actual-interval-budget"]=result["error"][:160]
kind,prefix_record=browser("?mode=record&bounded=1")
if kind!="BROWSER_REPLAY_OK":raise RuntimeError("actual bounded record failed: "+str(prefix_record))
prefix=prefix_record["receipt"];b=prefix["boundary"];pe=prefix["entries"]
assert prefix["applicationCleanup"] is False and prefix["fullMatchAccepted"] is False and b["stopOrdinal"]==len(pe)-1
assert b["evidence"]["kind"]=="fixture-native-root-finished" and b["evidence"]["finished"] is True and b["evidence"]["fullMatch"] is False
assert pe[-1]["kind"]=="host-timer-boundary" and pe[-1]["value"]=={"evidence":b["evidence"],"pending":b["pending"]}
assert not any(e["kind"]=="final-trace" for e in pe),"prefix must stop at captured boundary"
assert len(b["pending"])==1
p=b["pending"][0];assert p["api"]=="setInterval" and p["occurrence"]==2 and p["delay"]=={"type":"number","value":"30000"}
schedule=next(e["value"] for e in pe if e["kind"]=="host-timer-schedule" and e["value"]["token"]==p["token"])
assert all(p[k]==schedule[k] for k in ["api","token","handle","delay","args","source","callback"])
assert not any(e["kind"]=="host-timer-cancel" and e["value"]["token"]==p["token"] for e in pe),"no manufactured source clear"
assert rehash(clone(prefix))["digest"]==prefix["digest"]
save("replay-boundary.json",prefix)
kind,prefix_replay=browser("?mode=replay&bounded=1&tape=replay-boundary.json")
if kind!="BROWSER_REPLAY_OK":raise RuntimeError("actual bounded replay mismatch: "+str(prefix_replay))
for k in ["receipt","actual","dynamic","timerProbe","intervalProbe","seedState","fullApplicationBootstrap"]:assert prefix_record[k]==prefix_replay[k],"prefix replay changed "+k
assert prefix_record["transport"]["nativeIntervalFires"]==6 and prefix_replay["transport"]["replayedIntervalFires"]==6
prefix_variants={}
for field,newvalue in [("occurrence",1),("handle",p["handle"]+100),("token",p["token"]+100),("args",[{"type":"number","value":"1"}])]:
 bad=clone(prefix);bad["entries"][-1]["value"]["pending"][0][field]=newvalue;prefix_variants["replay-boundary-"+field+".json"]=rehash(bad)
bad=clone(prefix);bad["entries"][-1]["value"]["pending"][0]["callback"]["text"]+=" ";prefix_variants["replay-boundary-callback.json"]=rehash(bad)
bad=clone(prefix);bad["entries"][-1]["value"]["pending"][0]["source"]["site"]="/wrong.js:1:1";prefix_variants["replay-boundary-source.json"]=rehash(bad)
bad=clone(prefix);bad["entries"][-1]["value"]["pending"]=[];prefix_variants["replay-boundary-missing.json"]=rehash(bad)
bad=clone(prefix);bad["entries"][-1]["value"]["pending"].append(clone(p));prefix_variants["replay-boundary-extra.json"]=rehash(bad)
bad=clone(prefix);bad["boundary"]["stopOrdinal"]-=1;prefix_variants["replay-boundary-summary.json"]=rehash(bad)
bad=clone(prefix);bad["entries"].append({"ordinal":len(pe),"kind":"extra","value":None});prefix_variants["replay-boundary-tail.json"]=rehash(bad)
bounded_negative={}
for name,bad in prefix_variants.items():
 save(name,bad);kind,result=browser("?mode=replay&bounded=1&tape="+name)
 assert kind=="BROWSER_REPLAY_FAIL" and any(k in result["error"] for k in ["replay mismatch at","bounded receipt pending boundary mismatch","unconsumed tape after boundary"]),(name,result)
 bounded_negative[name]=result["error"][:160]
kind,result=browser("?mode=replay&bounded=1&early-boundary=1&tape=replay-boundary.json")
assert kind=="BROWSER_REPLAY_FAIL" and result["error"]=="cannot capture boundary with another boundary or queued host delivery",result
assert any(t["api"]=="setInterval" and t["occurrence"]==1 for t in result["pending"]),result
bounded_negative["actual-early-boundary"]={"error":result["error"],"ordinal":result["ordinal"],"pending":result["pending"]}
prefix_summary={"digest":prefix["digest"],"entries":len(pe),"boundary":b["evidence"],"stopOrdinal":b["stopOrdinal"],"pending":[{"api":p["api"],"token":p["token"],"handle":p["handle"],"occurrence":p["occurrence"],"source":p["source"]["site"],"callbackTextSha256":hashlib.sha256(p["callback"]["text"].encode()).hexdigest()}],"recordTransport":prefix_record["transport"],"replayTransport":prefix_replay["transport"],"applicationCleanup":False,"fullMatchAccepted":False,"negative":bounded_negative}
print(json.dumps({"digest":tape["digest"],"entries":len(entries),"counts":counts,"baselineGitBlob":"3cda2bb35700626168b880ec3d901cf4009c524a","baselineScenarios":3,"dynamicScenario":1,"nativeTimerProbe":record["timerProbe"],"intervalProbe":record["intervalProbe"],"intervalEvidence":interval_evidence,"boundedPrefix":prefix_summary,"recordTransport":record["transport"],"replayTransport":replayed["transport"],"seedState":record["seedState"],"nativeHistories":[len(x["nativeHistory"]) for x in record["actual"]+[record["dynamic"]]],"negative":negative,"fullMatchAccepted":False},ensure_ascii=False))
