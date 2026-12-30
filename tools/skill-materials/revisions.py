"""Fetch only public pinned MediaWiki revisions. Keep raw text outside git."""
import json, sys, time, subprocess
from pathlib import Path
from urllib.parse import urlencode
root=Path(__file__).resolve().parents[2]
work=Path(sys.argv[1]).resolve()
if work.is_relative_to(root): raise ValueError('Use a private directory outside git')
pages=work/'pages'
pages.mkdir(mode=0o700,parents=True,exist_ok=True)
ids={r['source']['revisionId']:r['source']['pageId'] for name in ('skills','unlinked')
     for r in json.loads((root/'content/skill-materials'/f'{name}.json').read_bytes())}
pending=[i for i in ids if not (pages/f'{i}.json').exists()]
for start in range(0,len(pending),50):
    group=pending[start:start+50]
    url='https://wiki.biligame.com/msgs/api.php?'+urlencode(dict(action='query',format='json',prop='revisions',revids='|'.join(map(str,group)),rvprop='ids|content|timestamp',rvslots='main',maxlag=5))
    for attempt in range(4):
        try:
            raw=subprocess.check_output(['curl','-fsS','-A','OpenShaSkillMaterials/1.0 (https://github.com/Hubujiu/OpenSha)','--max-time','60',url])
            data=json.loads(raw)['query']['pages']
            break
        except (ValueError,KeyError,subprocess.CalledProcessError):
            time.sleep(5*2**attempt)
    else:raise RuntimeError('Unable to fetch revisions')
    for page in data.values():
        for rev in page.get('revisions',[]):
            key=rev['revid']
            if key not in group or ids[key]!=page['pageid']:raise ValueError('Unexpected revision')
            target=pages/f'{key}.json'
            temp=target.with_suffix('.tmp')
            temp.write_text(json.dumps(dict(page,revisions=[rev]),ensure_ascii=False))
            temp.replace(target)
    print(len(list(pages.glob('*.json'))),len(ids),flush=True)
    time.sleep(3)
