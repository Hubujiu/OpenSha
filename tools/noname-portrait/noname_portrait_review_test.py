# SPDX-License-Identifier: GPL-3.0-only
"""Generated geometric shapes only; no actual warrior assets or rights claims."""
import argparse, copy, json, tempfile, unittest
from pathlib import Path
from PIL import Image, ImageDraw
from noname_portrait_gate import digest, git_blob, validate_portrait
from noname_portrait_review import prepare, render, write_private, receipt_digest
from noname_portrait_review import pinned

def fixture(root, num=2):
    root=Path(root);root.mkdir(exist_ok=True)
    source="1"*40;profile="opensha-full-card-1024x1536-112x160"
    rows=[];requests=[];refs=[];outs=[]
    for n in range(num):
        ref=root/f"reference-{n}.jpg";out=root/f"candidate-{n}.png"
        # Original abstract composition, created in-memory for tests.
        for path,size,fmt in [(ref,(800,1200),"JPEG"),(out,(1024,1536),"PNG")]:
            im=Image.new("RGB",size,(245,237,218));d=ImageDraw.Draw(im)
            w,h=size;d.rectangle((int(w*.15),int(h*.17),int(w*.82),int(h*.83)),fill=(60+50*n,115,148))
            d.ellipse((int(w*.28),int(h*.23),int(w*.72),int(h*.51)),fill=(210,130+40*n,70));im.save(path,format=fmt)
        r={"sourceCommit":source,"characterPack":"demo","characterId":f"shape-{n}","profileId":profile,
           "referencePath":f"apps/core/image/character/shape-{n}.jpg","referenceBlobSha":git_blob(ref.read_bytes()),
           "referenceSha256":digest(ref.read_bytes()),"candidateSha256":digest(out.read_bytes()),
           "referenceAuthorizationId":f"reference-fixture-{n}","outputAuthorizationId":f"output-fixture-{n}",
           "referenceLocalFile":ref.name,"candidateLocalFile":out.name,"protectedBounds":[150,200,900,1300],
           "syntheticFixture":True,"noSkin":True,"taskKey":digest(f"demo-{n}".encode()),
           "styleVersion":"synthetic-geometric-demo","styleSpecSha256":"d"*64}
        rows.append({**{k:r[k] for k in ("sourceCommit","characterPack","characterId","noSkin")},"state":"static-reference-path","candidatePath":r["referencePath"],"assetBlobSha":r["referenceBlobSha"],"pathPresent":True})
        refs.append({**r,"rootId":"demo-reference","purpose":"local-reference-review","userAttested":True,"localReviewAllowed":True})
        outs.append({**r,"rootId":"demo-output","purpose":"local-output-review","userAttested":True,"localReviewAllowed":True});requests.append(r)
    return {"schema":"opensha-noname-portrait-metadata/1","sourceCommit":source,"rows":rows},{"schema":"opensha-portrait-local-review-batch/1","referenceRoot":str(root),"candidateRoot":str(root),"referenceRootId":"demo-reference","candidateRootId":"demo-output","requests":requests,"referenceGrants":refs,"outputGrants":outs}

class Tests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.dir=Path(self.temp.name);self.index,self.batch=fixture(self.dir)
    def tearDown(self):
        self.temp.cleanup()
    def test_demo_private_and_exact_two(self):
        m=prepare(self.index,None,self.batch,demo=True)
        self.assertEqual(len(m["rows"]),2);self.assertTrue(m["syntheticDemo"])
        self.assertNotEqual(m["rows"][0]["evidence"]["candidateSha256"],m["rows"][1]["evidence"]["candidateSha256"])
        page=render(m);self.assertNotIn(str(self.dir),page);self.assertNotIn("reference-fixture-0",page)
        path=self.dir/"review.html";write_private(path,page);self.assertEqual(path.stat().st_mode&0o777,0o600)
        with self.assertRaises(FileExistsError):write_private(path,"overwrite")
    def test_missing_queue_and_grants_read_zero(self):
        reads=[]
        def spy(*args):reads.append(args);return {"status":"read","bytes":b""}
        with self.assertRaises(ValueError):prepare(self.index,{"schema":"opensha-portrait-queue/1","rows":[]},self.batch,reader=spy)
        b=copy.deepcopy(self.batch);b["referenceGrants"]=[]
        with self.assertRaises(ValueError):prepare(self.index,None,b,reader=spy,demo=True)
        self.assertEqual(reads,[])
    def test_swapped_file_rejected(self):
        b=copy.deepcopy(self.batch);b["requests"][0]["candidateLocalFile"]="candidate-1.png"
        with self.assertRaisesRegex(ValueError,"candidate-sha256-mismatch"):prepare(self.index,None,b,demo=True)
    def test_pinned_inputs(self):
        f=self.dir/"config.json";f.write_text("{}")
        self.assertEqual(pinned(f,digest(b"{}")),{})
        with self.assertRaisesRegex(ValueError,"digest mismatch"):pinned(f,"0"*64)
    def test_demo_not_production(self):
        mock_queue={"schema":"opensha-portrait-queue/1","rows":[{**self.batch["requests"][0],"status":"hold-visual-review","nextStage":"visual-review","stageIndex":4,"accepted":[{"stage":s} for s in ["reference-rights","reference-hash","artifact","geometry"]],"rightsGrant":"reference-fixture-0","outputGrant":"output-fixture-0"}]}
        # Even with forged queue-like data, marked synthetic image must not enter production page.
        b=copy.deepcopy(self.batch);b["requests"]=b["requests"][:1]
        with self.assertRaisesRegex(ValueError,"stage/identity/style/rights"):prepare(self.index,mock_queue,b)
    def test_geometry_digest_binding_without_actual_rights_claim(self):
        # Simulated actual-shaped inputs are still abstract synthetic test-only files.
        b=copy.deepcopy(self.batch);b["requests"]=b["requests"][:1];b["referenceGrants"]=b["referenceGrants"][:1];b["outputGrants"]=b["outputGrants"][:1]
        r=b["requests"][0];r["syntheticFixture"]=False;b["outputGrants"][0]["syntheticFixture"]=False
        g=validate_portrait(self.index,r,b["referenceRoot"],b["candidateRoot"],b["referenceRootId"],b["candidateRootId"],b["referenceGrants"],b["outputGrants"])
        self.assertTrue(g["geometryAccepted"])
        task={**r,"canonicalId":"demo/shape-0","status":"hold-visual-review","nextStage":"visual-review","stageIndex":4,"accepted":[{"stage":s} for s in ["reference-rights","reference-hash","artifact","geometry"]],"rightsGrant":"reference-fixture-0","outputGrant":"output-fixture-0","geometryReceiptSha256":"0"*64}
        queue={"schema":"opensha-portrait-queue/1","rows":[task]}
        with self.assertRaisesRegex(ValueError,"independently retained"):prepare(self.index,queue,b)
        task["geometryReceiptSha256"]=receipt_digest(g)
        actual_shape_fixture=prepare(self.index,queue,b)
        self.assertEqual(actual_shape_fixture["rows"][0]["evidence"]["geometryReceiptSha256"],receipt_digest(g))
        # This output is never saved, presented, signed, or treated as actual artwork.
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--demo-output");a,other=p.parse_known_args()
    if a.demo_output:
        with tempfile.TemporaryDirectory() as d:
            i,b=fixture(Path(d));write_private(a.demo_output,render(prepare(i,None,b,demo=True)))
    else:
        unittest.main(argv=["tests",*other])
