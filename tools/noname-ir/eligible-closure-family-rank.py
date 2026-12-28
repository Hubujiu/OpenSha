# SPDX-License-Identifier: GPL-3.0-only
"""Rank complete printed, identity-eligible closures by shared capability family gaps.
No source parser or runtime execution: exact registry/closure and matrix artifacts only.
Matched shape is not verified context/admission; unknown never collapses into a capability family.
"""
import csv,hashlib,json,sys,itertools
from pathlib import Path
from collections import defaultdict,Counter
inputs,meta,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
def read(root,name,digest):
    b=(root/name).read_bytes();assert hashlib.sha256(b).hexdigest()==digest,name;return json.loads(b)
reg=read(inputs,"registry.json","050fcff9694a101857607bb57584b234e1996a1fa40d2c4a154c256dc169ca41")
closure=read(inputs,"closure.json","db669155c88bff5a63a69fdf521e46f9f9288dfcc122d9e96bfdf7618885d0ee")
shapes=read(inputs,"call-shapes.json","8cef6be1d6030ddec3c445df14f2ccde1ac8be22d5f6c1e488961db5de9c4134")
issues=read(inputs,"source-issues.json","5be7415b954452e4b66cabcde01119084135ce0d8a107f299129032c2ed1a46f")
metadata=read(meta,"metadata-fields.json","7e66a3e4207d2fbf89bbff08a299ad63932383523cada50f3d9b6956bea97b03")
triggers=read(meta,"trigger-references.json","50924e08331d3f3082baef96c4a99589b4a5113bff854e270995434ae8b46f34")
envelopes=read(meta,"trigger-envelopes.json","2aadfa37355e37bee4bd0672439825cf838c812711c38f6fb5eef19d148beeb5")
assert reg["upstream"]["commit"]==closure["upstream"]["commit"]=="8bacf20aa4be118c50b573678a53b12bf7e34280"
assert closure["registrySha256"]=="050fcff9694a101857607bb57584b234e1996a1fa40d2c4a154c256dc169ca41"
nodes={n["key"]:n for n in closure["nodes"]};assert len(nodes)==9936
heroes={h["canonicalId"]:h for h in reg["characters"]};assert len(heroes)==2589
mfile=inputs/"occurrences.csv";assert hashlib.sha256(mfile.read_bytes()).hexdigest()=="e5a5267d5f0090e83c55f3fd055a65556e5c883c849212facaa814ca33845a30"
def loc(r):return tuple(r[k] for k in ["key","path","line","column","endLine","endColumn","api"])
shape_index={loc(r):r for r in shapes};assert len(shape_index)==11120
def matcher(s):
    # Only source syntax domain requests. Actual runtime context facts are still held.
    if not s:return None
    p=s["potential"];api=s["api"]
    if p=="awaited-content-literal-1-or-2":return api+"/literal-owner-1-or-2/ordinary"
    if p=="explicit-1-or-2-conditional-context-hold" and api=="player.loseMaxHp":return api+"/literal-nonlethal-cap"
    if p=="unfiltered-hej-zone":return api+"/unfiltered-hej/current-authority"
    if p=="raw-card-type-shape-physical-visibility-hold" and api=="get.type2":return api+"/physical-explicit-false/current-authority"
    # get.type(obj, method?, player=false): old two-argument false shape is NOT the verified raw overload.
    # Its exact three-argument shape must be re-scanned by the source importer.
    if api=="player.chooseBool" and p=="simple-bool-shape-bridge-hold" and s["argCount"]==1 and s["awaited"] and [c["method"] for c in s["chain"]]==["forResult"]:return api+"/local-explicit-human-forResult"
    if api in ["get.owner","get.position"] and s["argCount"]==1 and not s["chain"] and s["receiver"]=="get" and s["qualification"]!="const-alias":return api+"/physical-current-authority"
    return None
families={
"physical-query":set("player.countCards player.getCards player.getExpansions player.hasCard player.hasCards player.countDiscardableCards player.countGainableCards get.owner get.position get.type get.type2 get.name get.suit get.color get.number get.subtype get.nature".split()),
"role-query":set("player.isIn player.isAlive player.isDead player.isDamaged player.isHealthy player.isLinked player.isTurnedOver player.getHp player.getDamagedHp player.getAttackRange player.getHandcardLimit player.hp player.maxHp player.identity player.group player.sex player.isOut player.isDying".split()),
"draw-vitals":set("player.draw player.drawTo player.recover player.damage player.loseHp player.loseMaxHp player.gainMaxHp player.changeHp player.changeHujia".split()),
"physical-transfer":set("player.gain player.lose player.discard player.give player.equip player.addJudge player.addToExpansion get.cards game.cardsDiscard game.cardsGotoOrdering game.cardsGotoSpecial game.cardsGotoPile".split()),
"choice-result":set("player.chooseCard player.chooseTarget player.chooseControl player.chooseButton player.chooseBool player.chooseToUse player.chooseToRespond player.chooseToDiscard player.choosePlayerCard player.chooseCardTarget player.chooseToCompare player.chooseToGive player.chooseToMove player.chooseUseTarget".split()),
"skill-lifecycle":set("player.addSkill player.addSkills player.addTempSkill player.addTempSkills player.removeSkill player.removeSkills player.hasSkill player.hasSkills player.hasZhuSkill player.awakenSkill player.restoreSkill player.addAdditionalSkill player.removeAdditionalSkill player.getSkills".split()),
"storage-mark-history":set("player.storage player.getStorage player.addMark player.removeMark player.countMark player.hasMark player.markAuto player.unmarkAuto player.getHistory player.hasHistory player.getStat game.getGlobalHistory game.getAllGlobalHistory".split()),
"event-context":set("event.name event.player event.card event.result event.targets event.target event.cards event.skill event.getParent event.source event.num trigger.num trigger.player trigger.card trigger.source trigger.target trigger.getParent _status.event _status.currentPhase get.event get.player".split()),
"card-use-conversion":set("player.useCard player.respond player.canUse player.canCompare player.hasUseTarget player.getUseValue player.getCardUsable get.autoViewAs get.card".split()),
"turn-schedule":set("player.skip player.insertPhase player.phase player.link player.turnOver player.isPhaseUsing game.phaseNumber game.roundNumber".split()),
"source-presentation":set("get.translation get.prompt get.prompt2 get.cnNumber game.log player.line player.popup".split()),
"source-logSkill":{"player.logSkill"},
"source-ai":set("get.attitude get.value get.effect get.damageEffect get.recoverEffect get.useful get.unuseful get.order get.useValue".split()),
"seat-query":set("game.hasPlayer game.countPlayer game.filterPlayer game.findPlayer game.players game.dead player.getNext player.getPrevious".split()),
"definition-registry":set("lib.skill lib.filter lib.card lib.character get.info get.tag get.mode get.config".split())
}
family_by_api=defaultdict(set)
for family,apis in families.items():
    for api in apis:family_by_api[api].add(family)
def group(api):
    fs=family_by_api.get(api)
    if not fs:return None
    # Multiple actual semantic families stay explicit, never pick one to lower apparent gap.
    return fs
def new_node():return {"domainProposals":set(),"families":set(),"hard":Counter(),"refs":0,"unknownPaths":set(),"metaFields":set(),"occMatched":0,"occMissing":0,"missingAPI":set()}
per=defaultdict(new_node);n=0
for i in issues:
    if i.get("key") in nodes:per[i["key"]]["hard"]["source-definition-issue"]+=1
    elif i.get("path"):
        for k,v in nodes.items():
            if v["source"]["path"]==i["path"]:per[k]["hard"]["source-file-issue"]+=1
with mfile.open(encoding="utf-8",newline="") as f:
    for r in csv.DictReader(f):
        n+=1;k=r["key"];d=nodes[k];assert d["source"]["propertySha256"]==r["propertySha256"] and d["source"]["blob"]==r["blob"]
        a=per[k];a["refs"]+=1;qual=r["qualification"];acc=r["access"];api=r["api"]
        # Static syntax await is an actual composition requirement, not an API to map.
        if qual=="syntax-only":a["families"].add("event-composition");continue
        if qual in ("unknown-receiver","dynamic-member","derived-receiver") or r["role"]=="<dynamic-role>":
            a["hard"][qual]+=1;a["unknownPaths"].add(api);continue
        if acc in ("write","read-write","delete","alias"):
            a["hard"]["raw-write-or-alias"]+=1;a["unknownPaths"].add(api);continue
        s=shape_index.get(loc(r));domain=matcher(s) if acc=="call" else None
        if domain:
            a["domainProposals"].add(domain);a["occMatched"]+=1;continue
        fs=group(api)
        if fs:
            a["families"].update(fs);a["occMissing"]+=1;a["missingAPI"].add(api)
        else:
            a["hard"]["unclassified-static-path"]+=1;a["unknownPaths"].add(api)
assert n==297515
trigger_by=defaultdict(list)
for t in triggers:trigger_by[t["key"]].append(t)
envelope_by={x["source"]["key"]:x for x in envelopes};assert len(envelope_by)==2
for r in metadata:
    k=r["key"];field=r["field"];a=per[k];a["metaFields"].add(field)
    if field in {"trigger","usable","forced","frequent","logTarget","filter"} and k in envelope_by:continue
    if field=="trigger":
        ts=trigger_by[k]
        if len(ts)!=1 or ts[0]["shape"]!="single-literal":
            a["hard"]["multi-or-dynamic-trigger"]+=1
        else:a["families"].add("trigger-window:"+str(ts[0]["role"])+":"+str(ts[0]["event"]))
    elif field=="usable":a["families"].add("usage-budget")
    elif field in {"forced","frequent","direct","cost","check"}:a["families"].add("source-activation")
    elif field=="logTarget":a["families"].add("source-logSkill")
    elif field=="filter":a["families"].add("source-filter-composition")
    elif field=="ai":a["families"].add("source-ai")
    elif field in {"priority","firstDo","lastDo"}:a["families"].add("trigger-order")
    elif field=="round":a["families"].add("round-budget")
    elif field in {"locked","silent","forceDie","forceOut","onremove"}:a["families"].add("skill-lifecycle")
    elif field=="enable":a["families"].add("active-use-policy")
    elif field in {"subSkill","group","inherit","sourceSkill","derivation"}:a["families"].add("dependency-composition")
for key in envelope_by:per[key]["domainProposals"].add("source-trigger-envelope/1")
hero_rows=[];all_family_users=defaultdict(set);known_one_two=defaultdict(set);qualified_users=defaultdict(set);strict_sets=Counter();eligible_count=0
for h in closure["characters"]:
    role=heroes[h["canonicalId"]];assert h["profileSource"]==role["source"]
    identity=role["mode"]["identity"];eligible=str(identity).startswith("eligible-")
    assert role["mode"]["ranked"]=="unknown-not-inferred"
    if not eligible:continue
    eligible_count+=1;keys=h["reachable"];root_resolution=[r["state"] for r in h["roots"]]
    root_ok=bool(h["roots"]) and all(x=="resolved" for x in root_resolution)
    a=set();d=set();hard=Counter();unknown=set();missing=set();matched=0;mm=0
    for key in keys:
        x=per[key];a.update(x["families"]);d.update(x["domainProposals"]);hard.update(x["hard"]);unknown.update(x["unknownPaths"]);missing.update(x["missingAPI"]);matched+=x["occMatched"];mm+=x["occMissing"]
    for x in h["issues"]:hard["closure:"+x]+=1
    if not root_ok:hard["printed-root-unresolved"]+=1
    if role["qualification"]!="static-metadata-only":hard["profile-unknown"]+=1
    default=bool(role["defaultPack"])
    # Optional eligible characters are reported independently, never assumed available.
    if not default:hard["optional-pack-not-approved"]+=1
    row={"hero":role["canonicalId"],"name":role["name"],"identity":identity,"ranked":role["mode"]["ranked"],"defaultPack":default,"profileQualification":role["qualification"],"profileSource":role["source"],"printedRoots":h["roots"],"reachableDefinitions":len(keys),"closureIssues":h["issues"],"missingFamilies":sorted(a),"domainProposals":sorted(d),"matchedOccurrences":matched,"familyMissingOccurrences":mm,"hardBlockers":dict(hard),"unknownPaths":sorted(unknown),"missingAPIExamples":sorted(missing)[:30],"unreviewedFullDeclarationFields":True,"contextAndCompositionProofRequired":True,"admitted":False}
    hero_rows.append(row)
    for fam in a:all_family_users[fam].add(role["canonicalId"])
    if default and not hard:
        for fam in a:qualified_users[fam].add(role["canonicalId"])
        strict_sets[tuple(sorted(a))]+=1
    if len(a)<=2:
        known_one_two[(tuple(sorted(a)),bool(hard))].add(role["canonicalId"])
# Marginal ceiling: family fully implemented still does not repair hard blockers or verify context.
sets={fam for fam in all_family_users}
rank=[]
for fam in sorted(sets):
    c1={fam}
    single=sum(v for k,v in strict_sets.items() if k and set(k)<=c1)
    rank.append({"families":[fam],"eligibleClosureUsers":len(all_family_users[fam]),"hardFreeClosureUsers":len(qualified_users[fam]),"hardFreeResidualFamilySetCovered":single})
pairs=[]
for a,b in itertools.combinations(sorted(sets),2):
    shared=all_family_users[a]&all_family_users[b]
    if not shared:continue
    unlocked=sum(v for k,v in strict_sets.items() if k and set(k)<={a,b})
    pairs.append({"families":[a,b],"eligibleClosureUsersBoth":len(shared),"eligibleClosureUsersEither":len(all_family_users[a]|all_family_users[b]),"hardFreeResidualFamilySetCovered":unlocked})
rank.sort(key=lambda r:(-r["hardFreeResidualFamilySetCovered"],-r["hardFreeClosureUsers"],-r["eligibleClosureUsers"],r["families"]))
pairs.sort(key=lambda r:(-r["hardFreeResidualFamilySetCovered"],-r["eligibleClosureUsersBoth"],-r["eligibleClosureUsersEither"],r["families"]))
hero_rows.sort(key=lambda r:(bool(r["hardBlockers"]),len(r["missingFamilies"]),sum(r["hardBlockers"].values()),r["reachableDefinitions"],r["hero"]))
printable=[r for r in hero_rows if r["defaultPack"] and not r["hardBlockers"] and len(r["missingFamilies"])<=2]
summary={"schema":"opensha/noname-eligible-closure-family-ranking/1","source":{"commit":closure["upstream"]["commit"],"tree":closure["upstream"]["tree"]},"eligibleIdentityRoles":eligible_count,"defaultPackEligible":sum(r["defaultPack"] for r in hero_rows),"allRankedUnknown":True,"eligibleRolesWithShapeProposal":sum(bool(r["domainProposals"]) for r in hero_rows),"measuredHardBlockerFreeRoles":sum(not r["hardBlockers"] for r in hero_rows),"oneOrTwoFamilyMeasuredHardFreeRoles":len(printable),"zeroMissingFamilyMeasuredHardFreeRoles":sum(not r["missingFamilies"] and not r["hardBlockers"] for r in hero_rows),"oneOrTwoFamilyMeasuredHardFree":[{"hero":r["hero"],"printedRoots":r["printedRoots"],"missingFamilies":r["missingFamilies"],"domainProposals":r["domainProposals"]} for r in printable],"hardBlockerCounts":dict(Counter(k for r in hero_rows for k in r["hardBlockers"])),"familyRank":rank[:30],"pairRank":pairs[:30],"admitted":0,"warning":"All source domain matches are proposals requiring machine context facts, independent capability proofs, complete printed closure and composition. Family coverage is hypothetical ceiling and never resolves dynamic/unclassified/raw writes, optional pack or current rank. Metadata census is watched fields only; remaining declared fields require full AST importer independently, not proven absent. All roles remain HOLD."}
(out/"eligible-role-family-rows.json").write_text(json.dumps(hero_rows,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
(out/"eligible-family-ranking.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("ELIGIBLE_FAMILY_RANK "+json.dumps({k:v for k,v in summary.items() if k not in ["familyRank","pairRank","oneOrTwoFamilyHardFree"]},ensure_ascii=False,separators=(",",":")))
for r in rank[:15]:print("FAMILY_RANK "+json.dumps(r,separators=(",",":")))
for r in pairs[:10]:print("PAIR_RANK "+json.dumps(r,separators=(",",":")))
for r in hero_rows[:12]:print("NEAREST_ROLE "+json.dumps({k:r[k] for k in ["hero","name","defaultPack","reachableDefinitions","missingFamilies","domainProposals","hardBlockers"]},ensure_ascii=False,separators=(",",":")))
