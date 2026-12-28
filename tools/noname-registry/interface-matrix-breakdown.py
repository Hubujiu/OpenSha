# SPDX-License-Identifier: GPL-3.0-only
"""Read verified artifact only: distinguish callable paths from all AST member paths."""
from pathlib import Path
from collections import defaultdict,Counter
import csv,hashlib,json,sys
src,out=map(Path,sys.argv[1:]);out.mkdir(parents=True,exist_ok=True)
expected={"api-aggregation.csv":"86a50a2ddd8d3abe65c0afad5f3f9799d8c6bd270ecf37a5e32b19d998296f03","definitions.csv":"d071ee8d300138861f5c27f0afcf30e90244689a489c836ddf32c1593b41ec08","occurrences.csv":"e5a5267d5f0090e83c55f3fd055a65556e5c883c849212facaa814ca33845a30","skill-role-api.csv":"208d75afe823ff6817a084008f25371c325698b3d020b5382ef00baff88a3437","summary.json":"84d1631187ed9ab90eed1cf026a499753bb70d1c5bb1a30d2fd35b14b2eacf0d"}
for path,digest in expected.items():
    assert hashlib.sha256((src/path).read_bytes()).hexdigest()==digest,path
roots=set(["player","trigger","event","game","get","lib","_status","ui","ai"])
qualified={"named-root","named-parameter","const-alias"}
def csvrows(name):
    with (src/name).open(encoding="utf-8",newline="") as f:
        yield from csv.DictReader(f)
def write(name,fields,rows):
    with (out/name).open("w",encoding="utf-8",newline="") as f:
        w=csv.DictWriter(f,fields);w.writeheader();w.writerows(rows)
defs={r["key"]:r for r in csvrows("definitions.csv")}
assert len(defs)==9936
# Explicit source/native anchor mapping candidates, not asserted equivalent.
P="apps/core/noname/library/element/player.js:"
G="apps/core/noname/get/index.js:"
L="engine/ruleset/language.ts:"
M="engine/model.ts:"
C="engine/ruleset/core.ts:"
K="engine/kernel.ts:"
partial={
"player.draw":(P+"7894",L+"21;"+M+"190","draw Quantity; source overload/event ownership/trigger lifecycle not all mapped"),
"player.loseHp":(P+"9142",L+"21;"+M+"190","loseHp; scope actual actor/amount and dying semantics required"),
"player.loseMaxHp":(P+"9163",L+"21;"+M+"190","loseMaxHp; source overload/negative and lifecycle"),
"player.damage":(P+"8929",L+"21;"+M+"190","damage Quantity+element; source/target/card/nature and prevent/replace timing"),
"player.recover":(P+"9046",L+"21;"+M+"190","heal Quantity; source/card attribution and trigger sequencing"),
"player.countCards":(P+"5538",L+"47;"+C+"9;"+M+"56","public hand or trusted typed zone count subset; arbitrary zone/filter not mapped"),
"player.getCards":(P+"5464",M+"56;"+K+"21","trusted explicit physical zones; filtering/viewer/DOM ordering not general"),
"player.isDamaged":(P+"13096",L+"14;"+C+"51","injured guard includes alive unlike source; nohp boundary"),
"player.isAlive":(P+"13080",L+"14;"+C+"51","living guard; dying/death status semantics require evidence"),
"player.isLinked":(P+"13284",L+"14;"+C+"51","linked guard; source linked2 variant held"),
"player.isTurnedOver":(P+"13294",L+"14;"+C+"51","faceDown guard; source class/status correspondence"),
"player.hasSkill":(P+"13709",L+"14;"+C+"51","hasSkill guard; source expansion, disabled/global/temp and arguments unresolved"),
"player.getAttackRange":(P+"12694",C+"183","reach query; source mod composition not general"),
"player.getHandcardLimit":(P+"12806",C+"183","handLimit query; source base/mod/final sequence not general"),
"player.chooseCard":(P+"6579",M+"167;"+M+"176;"+L+"26","typed prompt/payment; arbitrary filters/count/owner/visibility not general"),
"player.chooseTarget":(P+"6740",M+"167;"+M+"176;"+L+"26","typed prompt target; source filter/count/optional not general"),
"player.chooseControl":(P+"6918",M+"167;"+M+"176;"+L+"26","typed choice; source control result and cancellation shapes vary"),
"player.chooseButton":(P+"6451",M+"167;"+M+"176","typed pick; dynamic and complex dialogs not generic"),
"player.gain":(P+"8577",M+"190;"+K+"21","gain effect; source physical custody, multi-card/animations/visibility"),
"player.lose":(P+"8830",M+"190;"+K+"21","physical transfer/lose; source ownership, destinations and nested triggers"),
"player.discard":(P+"8084",M+"190;"+K+"21","discard effect; source multi-card/discardability and source actor"),
"player.give":(P+"8818",M+"190","gift effect; source gain and public/private visibility"),
"player.equip":(P+"9569",M+"190;"+K+"21","equipment effect; replacement/slot ownership and trigger semantics"),
"player.judge":(P+"9821",M+"190","judge effect; source callback evaluation and replace ordering"),
"player.useCard":(P+"7657",M+"176;"+M+"190","typed use/launch; virtual cards, materials and target filters held"),
"player.addSkill":(P+"11284",M+"56;"+L+"14","typed skill state/guard; lifecycle/ownership not generic rule action"),
"player.addTempSkill":(P+"11981",M+"56;"+L+"14","typed skill state exists; exact expiry/registration and source grant held"),
"player.removeSkill":(P+"11849",M+"56;"+L+"14","typed skill state exists; source removal hooks/lifecycle held"),
"player.addMark":(P+"4822",L+"21;"+L+"52","typed marker; source counted storage value is not same as Boolean mark"),
"player.countMark":(P+"4872",L+"14;"+L+"52","typed marked/unmarked guard; counted source storage not general"),
"player.getHistory":(P+"12296",K+"21;"+L+"56","typed logs/frames; source event history and filter semantics not equivalent"),
"get.type":(G+"3359",M+"56;"+L+"56","native card catalog families; source modifier/delay type and argument overload"),
"get.name":(G+"3421",L+"56;"+K+"21","typed card identity; source cardname mod and virtual faces"),
"get.suit":(G+"3436",K+"21","native physical card face; source composite/modified suit"),
"get.color":(G+"3466",K+"21","native physical suit/color; source array and effective card semantics"),
"get.number":(G+"3502",K+"21","native physical card number; source composite/mod semantics"),
"get.owner":(G+"4623",K+"21;"+M+"56","physical custody witness; source pending destiny/judging ownership"),
"get.position":(G+"3906",K+"21;"+M+"56","typed zone; source player seat overload/pending movement"),
"get.cards":(G+"3626",M+"190;"+K+"21","source physically removes cards, may wash/end, optional putBack; not pure query"),
"get.event":(G+"3856",L+"56;"+K+"21","typed current signal/window only; native arbitrary GameEvent not exposed"),
"get.player":(G+"3859",L+"56;"+K+"21","typed event actor/owner, exact source identity needed"),
}
families={
"physical-query":{"player.countCards","player.getCards","player.getExpansions","get.owner","get.position","get.type","get.type2","get.name","get.suit","get.color","get.number"},
"vitals":{"player.draw","player.drawTo","player.recover","player.damage","player.loseHp","player.loseMaxHp","player.gainMaxHp","player.changeHp","player.changeHujia","player.isDamaged","player.isAlive","player.isDead"},
"physical-transfer":{"player.gain","player.lose","player.discard","player.give","player.equip","player.addJudge","player.addToExpansion","get.cards","game.cardsDiscard","game.cardsGotoOrdering","game.cardsGotoPile"},
"choice":{"player.chooseCard","player.chooseTarget","player.chooseControl","player.chooseButton","player.chooseBool","player.chooseToUse","player.chooseToRespond","player.chooseToDiscard","player.choosePlayerCard","player.chooseCardTarget","player.chooseToCompare"},
"skill-lifecycle":{"player.addSkill","player.addSkills","player.addTempSkill","player.addTempSkills","player.removeSkill","player.removeSkills","player.hasSkill","player.awakenSkill","player.restoreSkill","player.addAdditionalSkill","player.removeAdditionalSkill"},
"storage-mark-history":{"player.storage","player.getStorage","player.addMark","player.removeMark","player.countMark","player.markAuto","player.unmarkAuto","player.getHistory","player.hasHistory","player.getStat","game.getGlobalHistory","game.getAllGlobalHistory"},
"event-context":{"event.name","event.player","event.card","event.result","event.targets","event.target","event.cards","event.skill","event.getParent","trigger.num","trigger.player","trigger.card","trigger.getParent","_status.event","_status.currentPhase","get.event","get.player"},
"presentation-ai":{"get.translation","get.attitude","get.value","get.effect","get.damageEffect","get.prompt","get.prompt2","get.cnNumber","game.log","player.line","player.logSkill","ui.selected"}
}
def status(r):
    if r["qualification"] not in qualified or r["root"] not in roots:return ("unknown","","","dynamic/derived/untyped reference held")
    if r["access"] in ("write","read-write","delete"):return ("no-direct-typed-rule-api","","engine/ruleset/language.ts:1","arbitrary source member mutation forbidden in typed rule; other host-specific capability may exist")
    if r["api"] in partial and r["access"]=="call":
        s,n,b=partial[r["api"]];return ("partial",s,n,b)
    return ("unknown","","","no independently established source/native mapping")
def category(r):
    if r["qualification"] not in qualified:return r["category"]
    if r["access"]=="call":
        if r["api"]=="get.cards":return "write-candidate"
        if r["api"] in ("player.markAuto","player.unmarkAuto"):return "write-candidate"
        if r["api"] in ("get.translation","get.prompt","get.prompt2","get.cnNumber"):return "presentation-candidate"
        if r["api"] in ("get.attitude","get.value","get.effect","get.damageEffect","get.recoverEffect","get.useValue"):return "ai-query-candidate"
        if r["api"]=="player.logSkill":return "control-candidate"
    return r["category"]
aggs=defaultdict(lambda:{"count":0,"skills":set(),"roles":set(),"access":Counter(),"qual":Counter(),"root":None,"example":None,"callSkills":set(),"callRoles":set(),"roleSkills":defaultdict(set)})
groups=defaultdict(lambda:{"count":0,"apis":set(),"skills":set(),"roles":set()})
family=defaultdict(lambda:{"count":0,"apis":set(),"skills":set(),"roles":set()})
mapped=Counter();classified=Counter();tallies=Counter();role_coverage=defaultdict(set);calls_by_root=defaultdict(lambda:{"count":0,"apis":set(),"skills":set()})
rows=0
for r in csvrows("occurrences.csv"):
    rows+=1;assert r["key"] in defs;d=defs[r["key"]]
    assert all(r[k]==d[k] for k in ["qualified","parent","path","blob","definitionLine","propertySha256"]),r["key"]
    assert int(r["line"])>=int(d["definitionLine"])
    api,acc,qual,root,skill,role=(r[k] for k in ["api","access","qualification","root","key","role"])
    ms=status(r);mapped[ms[0]]+=1;classified[category(r)]+=1
    if qual not in qualified or root not in roots or acc=="control":
        g="held:"+qual
    else:
        direct=api.count(".")==1 and api.startswith(root+".")
        if acc=="call":g=("direct-root-method" if direct else "nested-qualified-call")+(":const-alias" if qual=="const-alias" else ":named")
        else:g="member-noncall:"+acc+(":const-alias" if qual=="const-alias" else ":named")
        a=aggs[api];a["root"]=root;a["count"]+=1;a["skills"].add(skill);a["roles"].add(role);a["access"][acc]+=1;a["qual"][qual]+=1;a["roleSkills"][role].add(skill)
        if a["example"] is None:a["example"]={k:r[k] for k in ["key","path","blob","line","column","role"]}
        role_coverage[role].add(skill)
        if acc=="call":
            a["callSkills"].add(skill);a["callRoles"].add(role)
            z=calls_by_root[root];z["count"]+=1;z["apis"].add(api);z["skills"].add(skill)
        for name,apis in families.items():
            if api in apis:
                z=family[name];z["count"]+=1;z["apis"].add(api);z["skills"].add(skill);z["roles"].add(role)
    z=groups[g];z["count"]+=1;z["apis"].add(api);z["skills"].add(skill);z["roles"].add(role)
assert rows==297515
def flatten(z):return {"occurrences":z["count"],"distinctPaths":len(z["apis"]),"uniqueDefinitions":len(z["skills"]),"uniqueRoles":len(z["roles"])}
all_call={api for api,a in aggs.items() if a["access"]["call"]}
root_call={api for api in all_call if api.count(".")==1}
member={api for api,a in aggs.items() if sum(a["access"].values())>a["access"]["call"]}
result={"schema":"opensha/noname-actual-reference-breakdown/1","sourceArtifact":18019734860,"rows":rows,"definitions":len(defs),"distinctQualifiedPaths":len(aggs),"qualifiedCallablePaths":len(all_call),"directRootCallablePaths":len(root_call),"nestedCallablePaths":len(all_call-root_call),"noncallMemberPaths":len(member),"callAndMemberOverlap":len(all_call&member),"groups":{k:flatten(v) for k,v in sorted(groups.items())},"byRootCallable":{k:{"occurrences":v["count"],"distinctPaths":len(v["apis"]),"uniqueDefinitions":len(v["skills"])} for k,v in sorted(calls_by_root.items())},"families":{k:flatten(v) for k,v in sorted(family.items())},"mappingOccurrences":dict(mapped),"correctedCategories":dict(classified),"exactAcceptedWholeAPI":0,"roleCoverage":{k:len(v) for k,v in sorted(role_coverage.items())},"warning":"Distinct callable paths are syntactic direct/nested member call names, not proven declared interfaces or atomic primitives. Families overlap and do not imply whole definitions supported. Mapping partial strictly bounded by source/native proof; exact whole API zero."}
coverage=[]
for api,a in sorted(aggs.items(),key=lambda x:(-x[1]["count"],x[0])):
    coverage.append({"api":api,"root":a["root"],"occurrences":a["count"],"callOccurrences":a["access"]["call"],"uniqueDefinitions":len(a["skills"]),"uniqueCallDefinitions":len(a["callSkills"]),"callRoles":"|".join(sorted(a["callRoles"])),"roles":"|".join(sorted(a["roles"])),"roleDefinitions":json.dumps({k:len(v) for k,v in a["roleSkills"].items()},sort_keys=True,ensure_ascii=False),"access":json.dumps(a["access"],sort_keys=True),"qualification":json.dumps(a["qual"],sort_keys=True),"example":json.dumps(a["example"],ensure_ascii=False)})
write("qualified-api-coverage.csv",["api","root","occurrences","callOccurrences","uniqueDefinitions","uniqueCallDefinitions","callRoles","roles","roleDefinitions","access","qualification","example"],coverage)
mapped_rows=[]
for r in csvrows("api-aggregation.csv"):
    state,s,n,b=status(r)
    mapped_rows.append({**r,"reviewCategory":category(r),"mappingStatus":state,"sourceAnchor":s,"nativeAnchor":n,"limits":b})
write("interface-mapping.csv",list(mapped_rows[0]),mapped_rows)
(out/"reference-breakdown.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print("MATRIX_BREAKDOWN "+json.dumps({k:v for k,v in result.items() if k!="roleCoverage"},ensure_ascii=False,separators=(",",":")))
priority={"player.draw","player.recover","player.damage","player.loseHp","player.loseMaxHp","player.insertPhase","player.phase","player.chooseBool","player.chooseTarget","player.countCards","player.getCards","get.owner","get.position","get.cards","player.markAuto","player.unmarkAuto"}
for a in [x for x in coverage if x["callOccurrences"] and (x["api"] in priority or x in [y for y in coverage if y["callOccurrences"]][:35])]:
    print("CALL_COVERAGE "+json.dumps({k:a[k] for k in ["api","callOccurrences","uniqueCallDefinitions","uniqueDefinitions"]},separators=(",",":")))
