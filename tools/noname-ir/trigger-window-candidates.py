# SPDX-License-Identifier: GPL-3.0-only
# Artifact-only join of exact source metadata and narrow call-shape closure candidates.
import hashlib,json,sys
from collections import defaultdict,Counter
from pathlib import Path
meta,shapes,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
def read(root,name,expected):
    b=(root/name).read_bytes();assert hashlib.sha256(b).hexdigest()==expected,name;return json.loads(b)
fields=read(meta,"metadata-fields.json","7e66a3e4207d2fbf89bbff08a299ad63932383523cada50f3d9b6956bea97b03")
triggers=read(meta,"trigger-references.json","50924e08331d3f3082baef96c4a99589b4a5113bff854e270995434ae8b46f34")
candidates=read(shapes,"shape-closure-candidates.json","f5129f8dc54360975079c34a60479027f2339bb746eeaa9daf96ebdde13f3822")
calls=read(shapes,"call-shapes.json","8cef6be1d6030ddec3c445df14f2ccde1ac8be22d5f6c1e488961db5de9c4134")
assert len(fields)==33359 and len(triggers)==9053 and len(candidates)==185 and len(calls)==11120
windows={
("player","phaseJieshuBegin"):{"native":"end","grade":"historical-native-differential-exact-biyue-only","nativeProof":"tools/noname-native/differential-receipt.json","nativeObserved":"7 actual offers/draw/decline on native plain identity biyue; source AST static, not original runtime","nativeAnchor":"engine/game.ts:140–146; engine/ruleset/core.ts:51; tools/noname-native/lowering-receipt.json","holds":["source Before/Begin actual ordering/skip","new exact skill ownership","forced/frequent source decision","actual source logSkill semantics"]},
("player","useCard"):{"native":"使用时","grade":"historical-native-differential-exact-jizhi-only","nativeProof":"tools/noname-native/differential-receipt.json","nativeObserved":"6 actual ordinary trick windows, 1 delayed negative; jizhi exact source only","nativeAnchor":"engine/use.ts:130–138; engine/generated.ts useTimings; tools/noname-native/lowering-receipt.json","holds":["source useCard marker relative paid physical material and targets","effective family/card modifier and response/cancel scope","source logSkill/AI/ordering"]},
("player","phaseZhunbeiBegin"):{"native":"prepare","grade":"native-hook-static-no-new-domain-proof","nativeAnchor":"engine/game.ts:140–146,156–163; engine/zones.ts:7; source GameEvent.loop Before/Begin","holds":["source actual phase Begin/skip/omission","native hook before body ordering and interruptions","source logSkill and usage context"]},
("player","phaseUseBegin"):{"native":"play","grade":"native-hook-static-no-new-domain-proof","nativeAnchor":"engine/game.ts:140–146,156–179; engine/zones.ts:7","holds":["actual source phaseUseBegin distinct Before and skipped/out","native before play legal command window","source activation/ownership/logSkill"]},
("player","damageEnd"):{"native":"伤害后","grade":"native-hook-static-no-new-domain-proof","nativeAnchor":"engine/generated.ts ruleTimings; engine/damage.ts; engine/triggers.ts","holds":["source damage target/source/cause and cancellation/zero damage ordering","native actual marker event equivalence not established"]},
("player","gainAfter"):{"native":"获得牌后","grade":"native-hook-static-aggregate-not-source-event-equivalence","nativeAnchor":"engine/movement.ts:38–41; engine/zones.ts:69–79","holds":["source exact gained physical cards/source and multi-card event vs native aggregate","draw/receive distinction, async gain and nested triggers","no broad actor alias"]},
("global","gainAfter"):{"native":"获得牌后","grade":"native-hook-static-aggregate-not-source-event-equivalence","nativeAnchor":"engine/movement.ts:38–41; engine/zones.ts:69–79","holds":["all gain event actors and exact custody/order witness","global owner eligibility and source multi-player gain aliases"]}
}
by_key=defaultdict(list);meta_by_key=defaultdict(list);calls_by_id={r["occurrenceId"]:r for r in calls};assert len(calls_by_id)==len(calls)
for r in triggers:by_key[r["key"]].append(r)
for r in fields:meta_by_key[r["key"]].append(r)
groups={}
for pair,window in windows.items():
    refs=[r for r in triggers if (r["role"],r["event"])==pair]
    direct=[r for r in refs if r["shape"]=="single-literal"]
    # Preserve unmatched metadata, do not infer compiled rule equivalence.
    group={"role":pair[0],"event":pair[1],"evidence":window,"allReferenceOccurrences":len(refs),"allDefinitions":len({r["key"] for r in refs}),"singleLiteralDefinitions":len({r["key"] for r in direct}),"shapeCounts":dict(Counter(r["shape"] for r in refs)),"candidates":[]}
    for c in candidates:
        exact=[r for r in by_key[c["key"]] if (r["role"],r["event"])==pair and r["shape"]=="single-literal"]
        if len(exact)!=1 or len(by_key[c["key"]])!=1:continue
        # Only actual root printed single trigger marker, never infer nested trigger from root.
        metadata={r["field"]:r["shape"] for r in meta_by_key[c["key"]]}
        bound=[calls_by_id[i] for i in c["matchingRootOccurrences"] if calls_by_id[i]["key"]==c["key"]];assert all(x["potential"]=="awaited-content-literal-1-or-2" for x in bound)
        if not bound:continue
        holds=list(window["holds"])
        for f in ["filter","usable","cost","ai","check","priority","firstDo","lastDo","round","direct","logTarget","forced","frequent","subSkill","group","inherit","sourceSkill","derivation","locked","silent","forceDie","forceOut","onremove","enable"]:
            if f in metadata:holds.append("source-metadata:"+f)
        if "forced" not in metadata and "frequent" not in metadata:holds.append("implicit-source-activation")
        if c["closureIssues"]:holds.append("closure-resolution")
        if c["unmatchedCalls"] or c["unresolved"] or c["rawWrites"] or c["otherReads"]:holds.append("other-AST-dependencies")
        group["candidates"].append({"key":c["key"],"qualified":c["qualified"],"source":c["source"],"closureDefinitions":c["closureDefinitions"],"closureIssues":c["closureIssues"],"matchingCalls":c["matchingCalls"],"unmatchedCalls":c["unmatchedCalls"],"unresolved":c["unresolved"],"rawWrites":c["rawWrites"],"otherReads":c["otherReads"],"unmappedCallExamples":c["unmappedCallExamples"],"metadata":metadata,"exactTriggerSource":exact[0]["source"],"operationOccurrences":[{"occurrenceId":r["occurrenceId"],"api":r["api"],"args":r["args"],"role":r["role"],"callSha256":r["callSha256"],"callRange":r["callRange"]} for r in bound],"holds":holds,"admitted":False})
    group["candidates"].sort(key=lambda c:(len(c["closureIssues"]),c["unmatchedCalls"],c["unresolved"],c["rawWrites"],c["otherReads"],c["closureDefinitions"],c["key"]))
    groups[":".join(pair)]=group
summary={"schema":"opensha/noname-phase-window-candidate-join/1","sourceMetadataArtifact":18023155680,"sourceShapeArtifact":18022121240,"nativeBase":"b4d4f4d220772b09362a5d91a15752358bebba99","windows":[{**g,"candidates":len(g["candidates"]),"topCandidates":g["candidates"][:8]} for g in groups.values()],"admitted":0,"scope":"Original exact source single marker and shape/closure intersection. Existing native evidence prior exact skill only; generic window and new source domain proof still mandatory. No syntax or runtime widening."}
(out/"window-candidates.json").write_text(json.dumps(groups,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
(out/"window-summary.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
for g in groups.values():
    print("WINDOW_JOIN "+json.dumps({**g,"candidates":len(g["candidates"])},ensure_ascii=False,separators=(",",":")))
    for c in g["candidates"][:5]:
        print("WINDOW_CANDIDATE "+json.dumps({k:c[k] for k in ["key","qualified","closureDefinitions","closureIssues","matchingCalls","unmatchedCalls","unresolved","rawWrites","otherReads","metadata","unmappedCallExamples"]},ensure_ascii=False,separators=(",",":")))
