# SPDX-License-Identifier: GPL-3.0-only
import hashlib,json,subprocess,os,tempfile,pathlib,shutil,time
root=pathlib.Path.cwd()
catalog=root/'result/catalog.private.json'; raw=catalog.read_bytes(); data=json.loads(raw); s=data['stats']; cs=data['characters']; ss=data['skills']; old=data['oldMap']
checks=[]
def check(c,name):
 assert c,name
 checks.append(name)
check(s['commit']=='8bacf20aa4be118c50b573678a53b12bf7e34280','source exact commit')
check(s['tree']=='295b698d6407be077fbb1d3b25c6d5237e4f1490','source exact tree')
check(s['packs']==26 and s['parseStats']['registrations']==26 and s['parseStats']['skillFiles']==65,'all registered packs and split skill files')
check(len(cs)==len({c['key']for c in cs})==len({c['id']for c in cs})==2589,'canonical unique ID')
check(len(ss)==len({q['key']for q in ss})==len({q['id']for q in ss})==6223,'skill unique IDs')
check(sum(s['identityCounts'].values())==2589,'identity counts exhaustive')
check(s['identityCounts']['excluded-unseen-or-ai-ban']==27 and s['identityCounts']['excluded-identity-filter']==2,'hidden and explicit disabled not eligible')
check(s['identityCounts']['hold-dynamic-or-conflicting-filter']==2,'dynamic mode conditions held')
check(s['referencedPrintedSkillIds']==4916 and s['referencedMissingTopLevelDefinitions']==0 and s['referencedAmbiguousBodies']==0,'all references resolved, no silent missing')
check(all(not r['semanticEquivalent'] for r in old),'no old name accepted')
check(len(old)==1010 and sum(r['status']=='deferred-nonclassic' for r in old)==264,'old exact roster and nonclassic deferred')
check(sum(r['prior54'] for r in old)==54,'old verified54 separately identified')
yue={q['key']:q for q in cs if q['id'] in ['yuejin','std_yuejin']}
check(len(yue)==2 and yue['sp/yuejin']['skills']!=yue['standard/std_yuejin']['skills'],'namesake Yue not coalesced')
check(any(c['key']=='sixiang/std_nanhualaoxian' and c['name'] is None for c in cs),'random display name unknown')
check(any(c['key']=='key/key_umi2' and c['identity']=='excluded-unseen-or-ai-ban' for c in cs),'unseen skillless placeholder excluded')
check(s['duplicateVisibleNameGroups']>0 and s['replacementCanonicalMembers']<len(cs),'same-label and alternate groups retain IDs')
check(s['canonicalAcceptance'] is False and s['staticOnly'] is True,'no fake runtime approval')
args=['node','map.mjs','.','code','metadata/target-files.tsv/docs/tasks/hero-bundles/roster.csv','metadata/target54-files.tsv/engine/generated.ts']
begin=time.monotonic()
with tempfile.TemporaryDirectory(dir=root,prefix='mapping-check-') as tmp:
 t=pathlib.Path(tmp);subprocess.run([*args,str(t/'repeated')],check=True,capture_output=True)
 check((t/'repeated/catalog.private.json').read_bytes()==raw,'full deterministic repeat byte-identical')
 elapsed=round(time.monotonic()-begin,3)
 shutil.copytree('code',t/'tampered')
 p=t/'tampered/apps/core/character/standard/character.js';p.write_bytes(p.read_bytes()+b'\n')
 args[3]=str(t/'tampered')
 bad=subprocess.run([*args,str(t/'bad')],capture_output=True,text=True)
 check(bad.returncode!=0 and 'standard/character.js blob' in bad.stderr and not (t/'bad/catalog.private.json').exists(),'tampered exact blob rejected before report')
result={'schema':'opensha-static-catalog-check/1','controls':checks,'passed':len(checks),'catalogSha256':hashlib.sha256(raw).hexdigest(),'repeatSeconds':elapsed,'canonicalAcceptance':False,'scope':'static mapping only; negative input is isolated altered local fixture, no source execution'}
(root/'result/static-check.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result,indent=2))
