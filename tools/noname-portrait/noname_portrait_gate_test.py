import io
import tempfile
import unittest
from pathlib import Path
from PIL import Image, ImageDraw
from noname_portrait_gate import validate_portrait, digest, git_blob, PROFILES, cover_crop

COMMIT = "a" * 40
ALPHA = "opensha-studio-alpha-1024x1536-112x160"
FULL = "opensha-full-card-1024x1536-112x160"

def picture(mode="RGBA", size=(1024,1536), box=(128,128,896,1408), empty=False, opaque=False, fmt="PNG"):
    # Original geometric test fixture, not a character portrait.
    bg=(35,40,50,255) if opaque and mode=="RGBA" else (0,0,0,0) if mode=="RGBA" else (35,40,50)
    im=Image.new(mode,size,bg)
    if not empty:
        ImageDraw.Draw(im).rectangle(box,fill=(180,60,90,255) if mode=="RGBA" else (180,60,90))
    b=io.BytesIO();im.save(b,format=fmt);return b.getvalue()


class GateTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.root=Path(self.temp.name);self.source=self.root/"source";self.output=self.root/"output"
        self.source.mkdir();self.output.mkdir()
        self.ref=picture("RGB",(800,1200),(100,100,700,1100),fmt="JPEG")
        self.candidate=picture()
        (self.source/"reference.jpg").write_bytes(self.ref);(self.output/"portrait.png").write_bytes(self.candidate)
        self.req={"sourceCommit":COMMIT,"characterPack":"p","characterId":"hero","referencePath":"apps/core/image/character/hero.jpg",
                  "referenceBlobSha":git_blob(self.ref),"referenceSha256":digest(self.ref),"candidateSha256":digest(self.candidate),
                  "profileId":ALPHA,"referenceLocalFile":"reference.jpg","candidateLocalFile":"portrait.png",
                  "referenceAuthorizationId":"ref-test","outputAuthorizationId":"out-test","noSkin":True,"syntheticFixture":True}
        self.index={"schema":"opensha-noname-portrait-metadata/1","sourceCommit":COMMIT,"rows":[
            {"sourceCommit":COMMIT,"characterPack":"p","characterId":"hero","displayName":"同名","candidatePath":self.req["referencePath"],
             "assetBlobSha":self.req["referenceBlobSha"],"state":"static-reference-path","pathPresent":True,"noSkin":True},
            {"sourceCommit":COMMIT,"characterPack":"p","characterId":"re_hero","displayName":"同名","candidatePath":"apps/core/image/character/re_hero.jpg",
             "assetBlobSha":"b"*40,"state":"static-reference-path","pathPresent":True,"noSkin":True},
            {"sourceCommit":COMMIT,"characterPack":"p","characterId":"missing","candidatePath":None,
             "assetBlobSha":None,"state":"missing-base-image","pathPresent":False,"noSkin":True}
        ]}
    def tearDown(self):
        self.temp.cleanup()
    def grants(self,req):
        return ([{**req,"rootId":"source","purpose":"local-reference-review","userAttested":True,"localReviewAllowed":True}],
                [{**req,"rootId":"output","purpose":"local-output-review","userAttested":True,"localReviewAllowed":True}])
    def run_gate(self,req=None,grants=None,reader=None):
        req=req or self.req;g1,g2=grants if grants is not None else self.grants(req)
        kwargs={"reader":reader} if reader else {}
        return validate_portrait(self.index,req,self.source,self.output,"source","output",g1,g2,**kwargs)
    def out(self,bytes,**extra):
        (self.output/"portrait.png").write_bytes(bytes)
        return {**self.req,"candidateSha256":digest(bytes),**extra}
    def test_metadata_identity_and_both_rights_before_io(self):
        def forbidden(*args):
            raise AssertionError("must reject before any local file reads")
        r=self.run_gate(grants=([],[]),reader=forbidden)
        self.assertEqual(r["status"],"local-reference-or-output-authorization-missing")
        g1,g2=self.grants(self.req)
        self.assertEqual(self.run_gate(grants=(g1,[]),reader=forbidden)["status"],"local-reference-or-output-authorization-missing")
        wrong={**self.req,"characterId":"re_hero"}
        self.assertEqual(self.run_gate(wrong,reader=forbidden)["status"],"reference-upstream-mismatch")
        self.assertEqual(self.run_gate({**self.req,"characterId":"missing"},reader=forbidden)["status"],"reference-missing-base-image")
        self.assertEqual(self.run_gate({**self.req,"noSkin":False},reader=forbidden)["status"],"portrait-profile-or-skin-rejected")
    def test_real_synthetic_source_byte_hash_geometry_and_cover(self):
        r=self.run_gate()
        self.assertEqual(r["status"],"geometry-pass-visual-pending")
        self.assertEqual(r["referenceDimensions"],[800,1200]);self.assertEqual(r["candidateDimensions"],[1024,1536])
        self.assertEqual(r["slot"],[112,160])
        self.assertEqual(r["visualFidelity"],"pending-independent-review")
        self.assertFalse(r["formalAcceptance"]);self.assertFalse(r["outputDistributionAuthorized"]);self.assertTrue(r["syntheticFixture"])
        self.assertIn("background",r["requiredVisualChecks"]);self.assertIn("pose",r["requiredVisualChecks"]);self.assertIn("subjectIdentity",r["requiredVisualChecks"])
        self.assertNotIn(str(self.root),str(r));self.assertNotIn("portrait.png",str(r))
        crop=cover_crop((1024,1536),(112,160));self.assertGreater(crop[1],0);self.assertLess(crop[3],1536)
        print({"geometryAccepted":r["geometryAccepted"],"sourceDimensions":r["referenceDimensions"],"candidateDimensions":r["candidateDimensions"],"coverVisibleRectangle":r["coverVisibleRectangle"],"alphaMargins":r["alphaMargins"],"visualFidelity":r["visualFidelity"],"formalAcceptance":r["formalAcceptance"],"syntheticFixture":r["syntheticFixture"]})
    def test_reference_sha_and_git_blob_and_local_paths(self):
        self.assertEqual(self.run_gate({**self.req,"referenceLocalFile":"../reference.jpg"})["status"],"reference-invalid-local-name")
        self.assertEqual(self.run_gate({**self.req,"candidateLocalFile":"missing.png"})["status"],"candidate-local-file-missing")
        (self.output/"alias.png").symlink_to(self.output/"portrait.png")
        self.assertEqual(self.run_gate({**self.req,"candidateLocalFile":"alias.png"})["status"],"candidate-local-link-rejected")
        self.assertEqual(self.run_gate({**self.req,"candidateSha256":"0"*64})["status"],"candidate-sha256-mismatch")
        self.assertEqual(self.run_gate({**self.req,"referenceSha256":"0"*64})["status"],"reference-sha256-mismatch")
        replacement=picture("RGB",(800,1200),(20,20,400,500),fmt="JPEG")
        (self.source/"replacement.jpg").write_bytes(replacement)
        self.assertEqual(self.run_gate({**self.req,"referenceLocalFile":"replacement.jpg","referenceSha256":digest(replacement)})["status"],"reference-upstream-blob-mismatch")
    def test_alpha_dimension_empty_opaque_margin(self):
        for b,status in [(picture(size=(512,768),box=(64,64,450,700)),"candidate-dimension-mismatch"),
                         (picture(mode="RGB"),"candidate-alpha-required"),
                         (picture(empty=True),"empty-or-small-alpha-subject"),
                         (picture(opaque=True),"opaque-alpha-profile"),
                         (picture(box=(0,20,950,1500)),"alpha-margin-insufficient")]:
            self.assertEqual(self.run_gate(self.out(b))["status"],status)
    def test_full_card_crop_annotation_not_visual_pass(self):
        b=picture(mode="RGB",opaque=True)
        r=self.run_gate(self.out(b,profileId=FULL,protectedBounds=[60,100,964,1436]))
        self.assertEqual(r["status"],"geometry-pass-visual-pending");self.assertFalse(r["formalAcceptance"])
        self.assertEqual(r["boundsSource"],"user-provided-protected-bounds")
        self.assertEqual(self.run_gate(self.out(b,profileId=FULL,protectedBounds=[60,0,964,1536]))["status"],"target-cover-crops-protected-bounds")
        self.assertEqual(self.run_gate(self.out(b,profileId=FULL))["status"],"protected-composition-bounds-required")

if __name__=="__main__":
    unittest.main()
