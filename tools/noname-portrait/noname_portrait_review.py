"""Offline private contact sheet. Only #179-authorized local bytes are embedded."""
# SPDX-License-Identifier: GPL-3.0-only
import argparse, base64, html, json, os, subprocess
from pathlib import Path
from noname_portrait_gate import validate_portrait, secure_read, digest, VISUAL_REVIEW_FIELDS

MAX_ROWS = 12
MAX_BATCH_BYTES = 12 * 1024 * 1024
HERE = Path(__file__).resolve().parent
IDENTITY = ("sourceCommit", "characterPack", "characterId")

def pinned(path, expected):
    raw = Path(path).read_bytes()
    if digest(raw) != expected:
        raise ValueError("Independent input digest mismatch")
    return json.loads(raw)

def receipt_digest(receipt):
    # The queue and review sheet use exactly #181's JSON canonicalization.
    js = "const fs=require('node:fs');const q=require(process.argv[1]);process.stdout.write(q.idOf(JSON.parse(fs.readFileSync(0,'utf8'))));"
    return subprocess.run(["node", "-e", js, str(HERE / "noname-portrait-queue.cjs")],
                          input=json.dumps(receipt, ensure_ascii=False), text=True, check=True,
                          capture_output=True, timeout=10).stdout

def find_task(queue, req):
    matches = [r for r in queue.get("rows", []) if r.get("taskKey") == req.get("taskKey")]
    if len(matches) != 1:
        raise ValueError("No unique queue task")
    r = matches[0]
    if (r.get("status") != "hold-visual-review" or r.get("nextStage") != "visual-review"
            or r.get("stageIndex") != 4 or [e.get("stage") for e in r.get("accepted", [])] !=
            ["reference-rights", "reference-hash", "artifact", "geometry"]
            or any(r.get(k) != req.get(k) for k in (*IDENTITY, "profileId", "referenceSha256", "candidateSha256"))
            or r.get("referencePath") != req.get("referencePath") or r.get("referenceBlobSha") != req.get("referenceBlobSha")
            or r.get("rightsGrant") != req.get("referenceAuthorizationId") or r.get("outputGrant") != req.get("outputAuthorizationId")
            or r.get("styleVersion") != req.get("styleVersion") or r.get("styleSpecSha256") != req.get("styleSpecSha256")
            or r.get("noSkin") is not True or req.get("syntheticFixture") is not False):
        raise ValueError("Queue stage/identity/style/rights mismatch")
    return r

def prepare(index, queue, batch, reader=secure_read, demo=False):
    if not isinstance(batch, dict) or batch.get("schema") != "opensha-portrait-local-review-batch/1":
        raise ValueError("Invalid batch")
    if not demo and (not isinstance(queue, dict) or queue.get("schema") != "opensha-portrait-queue/1"):
        raise ValueError("Missing trusted queue")
    reqs = batch.get("requests")
    if not isinstance(reqs, list) or not 1 <= len(reqs) <= MAX_ROWS:
        raise ValueError("Invalid batch size")
    keys = [r.get("taskKey") for r in reqs]
    if any(not isinstance(k, str) or not k for k in keys) or len(keys) != len(set(keys)):
        raise ValueError("Repeated/missing task")
    prepared, total = [], 0
    for req in reqs:
        # Before either local image is read, require coordinator-pinned identity and actual stage.
        t = find_task(queue, req) if not demo else None
        if demo and req.get("syntheticFixture") is not True:
            raise ValueError("Demo only permits internally constructed synthetic fixtures")
        captured = []
        def capture(root, local):
            result = reader(root, local)
            if result.get("status") == "read":
                captured.append(result["bytes"])
            return result
        g = validate_portrait(index, req, batch["referenceRoot"], batch["candidateRoot"],
                              batch["referenceRootId"], batch["candidateRootId"],
                              batch["referenceGrants"], batch["outputGrants"], reader=capture)
        if not g.get("geometryAccepted") or len(captured) != 2:
            raise ValueError("Geometry/reference/candidate verification failed: " + str(g.get("status")))
        gd = receipt_digest(g)
        if t is not None and gd != t.get("geometryReceiptSha256"):
            raise ValueError("Geometry receipt is not the independently retained queue evidence")
        total += sum(map(len, captured))
        if total > MAX_BATCH_BYTES:
            raise ValueError("Private batch byte limit exceeded")
        def data_uri(b, mime):
            return "data:image/" + mime + ";base64," + base64.b64encode(b).decode("ascii")
        evidence = {k:g[k] for k in (*IDENTITY, "referenceBlobSha", "referenceSha256", "candidateSha256", "profileId", "slot")}
        evidence.update(taskKey=req["taskKey"], styleVersion=req["styleVersion"],
                        styleSpecSha256=req["styleSpecSha256"], geometryReceiptSha256=gd,
                        canonicalId=t["canonicalId"] if t else "synthetic/" + req["characterId"])
        prepared.append({"evidence": evidence, "geometry": {k:g[k] for k in ("referenceDimensions","candidateDimensions","coverVisibleRectangle","protectedBounds","boundsSource")},
                         "reference": data_uri(captured[0], "jpeg" if req["referencePath"].lower().endswith(".jpg") else "png"),
                         "candidate": data_uri(captured[1], "png")})
    return {"schema":"opensha-portrait-offline-review/1","syntheticDemo":demo,"rows":prepared}

def render(data):
    encoded = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    template = (HERE / "noname-portrait-review-template.html").read_text(encoding="utf-8")
    if template.count("__REVIEW_DATA__") != 1:
        raise ValueError("Invalid offline template")
    return template.replace("__REVIEW_DATA__", encoded)

def write_private(path, payload):
    # Exclusive new file, never overwrite and never publish. Remove partial output on failure.
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            f.write(payload)
    except BaseException:
        Path(path).unlink(missing_ok=True)
        raise

if __name__ == "__main__":
    p=argparse.ArgumentParser(description="Generate private offline visual review, no signed approval")
    for x in ("index","index-sha256","queue","queue-sha256","batch","batch-sha256","output"):
        p.add_argument("--"+x, required=True)
    a=p.parse_args()
    index=pinned(a.index,a.index_sha256)
    queue=pinned(a.queue,a.queue_sha256)
    batch=pinned(a.batch,a.batch_sha256)
    if queue.get("inputs",{}).get("indexSha256") != a.index_sha256:
        raise SystemExit("Queue/index digest mismatch")
    data=prepare(index,queue,batch)
    write_private(a.output,render(data))
    print(json.dumps({"rows":len(data["rows"]),"privateReviewOnly":True,"signedApprovals":0}))
