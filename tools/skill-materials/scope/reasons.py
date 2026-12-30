"""Extract the previous private clause findings without copying texts into git."""
import csv, json, pathlib, sys
work=pathlib.Path(sys.argv[1]).resolve()
assert pathlib.Path(__file__).resolve().parents[3] not in (work,*work.parents)
result={}
with (work/'report/closure-clauses.csv').open(encoding='utf-8-sig') as file:
 for row in list(csv.reader(file))[1:]:
  i,reason=row[0],row[11]
  if reason: assert result.setdefault(i,reason)==reason
assert len(result)==875
(work/'reasons.json').write_text(json.dumps(result,ensure_ascii=False))
