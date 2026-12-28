"""Local portrait geometry review only. No external image fetch or visual approval."""
import hashlib
import io
import math
import os
import re
import stat
from pathlib import Path
from PIL import Image

SHA1 = re.compile(r"^[0-9a-f]{40}$")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
TOKEN = re.compile(r"^[\w.:-]{1,160}$", re.UNICODE)
MAX_BYTES = 24 * 1024 * 1024
MAX_PIXELS = 4096 * 4096
PROFILES = {
    "opensha-studio-alpha-1024x1536-112x160": {"size": (1024, 1536), "slot": (112, 160), "alpha": True, "margin": .03},
    "opensha-full-card-1024x1536-112x160": {"size": (1024, 1536), "slot": (112, 160), "alpha": False, "margin": .03},
}
IDENTITY = ("sourceCommit", "characterPack", "characterId")
REFERENCE_FIELDS = (*IDENTITY, "referencePath", "referenceBlobSha", "referenceSha256", "referenceAuthorizationId")
OUTPUT_FIELDS = (*IDENTITY, "referencePath", "referenceBlobSha", "referenceSha256", "candidateSha256", "profileId", "outputAuthorizationId", "protectedBounds", "syntheticFixture")
VISUAL_REVIEW_FIELDS = ("subjectIdentity", "pose", "clothing", "props", "background", "styleConsistency", "composition", "anatomy", "visibleCrop")


def rejected(status):
    return {"status": status, "geometryAccepted": False, "visualFidelity": "unverified",
            "referenceDistributionAuthorized": False, "outputDistributionAuthorized": False, "formalAcceptance": False}


def same(a, b, keys):
    return isinstance(a, dict) and isinstance(b, dict) and all(a.get(k) == b.get(k) for k in keys)


def match(pattern, value):
    return isinstance(value, str) and pattern.fullmatch(value) is not None


def secure_read(root, relative):
    if (not isinstance(relative, str) or len(relative) > 512 or not relative
            or any(ord(c) < 32 for c in relative) or "\\" in relative
            or re.match(r"^[A-Za-z]+:", relative)
            or any(p in ("", ".", "..") for p in relative.split("/"))):
        return rejected("invalid-local-name")
    fd = None
    try:
        root = Path(root)
        first = root.lstat()
        if not stat.S_ISDIR(first.st_mode) or root.is_symlink():
            return rejected("invalid-local-root")
        canonical = root.resolve(strict=True)
        p = canonical
        parts = relative.split("/")
        for i, part in enumerate(parts):
            p = p / part
            s = p.lstat()
            if stat.S_ISLNK(s.st_mode):
                return rejected("local-link-rejected")
            if i < len(parts)-1 and not stat.S_ISDIR(s.st_mode):
                return rejected("invalid-local-name")
            if i == len(parts)-1 and not stat.S_ISREG(s.st_mode):
                return rejected("local-not-file")
        if not p.resolve(strict=True).is_relative_to(canonical):
            return rejected("outside-local-root")
        fd = os.open(p, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
        f = os.fstat(fd)
        if not stat.S_ISREG(f.st_mode) or not 0 < f.st_size <= MAX_BYTES:
            return rejected("local-size-limit")
        chunks = []
        remaining = f.st_size
        while remaining:
            part = os.read(fd, min(remaining, 1024 * 1024))
            if not part:
                return rejected("local-size-changed")
            chunks.append(part)
            remaining -= len(part)
        if os.read(fd, 1):
            return rejected("local-size-changed")
        return {"status": "read", "bytes": b"".join(chunks)}
    except FileNotFoundError:
        return rejected("local-file-missing")
    except (OSError, TypeError, ValueError):
        return rejected("local-read-rejected")
    finally:
        if fd is not None:
            os.close(fd)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def git_blob(data):
    return hashlib.sha1(f"blob {len(data)}\0".encode("ascii") + data).hexdigest()


def decode(data, format_expected):
    try:
        with Image.open(io.BytesIO(data)) as header:
            if header.format != format_expected or header.width <= 0 or header.height <= 0:
                return None
            if header.width > 4096 or header.height > 4096 or header.width * header.height > MAX_PIXELS:
                return None
            if getattr(header, "n_frames", 1) != 1:
                return None
            header.verify()
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            return img.copy()
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        return None


def cover_crop(size, slot):
    w, h = size
    scale = max(slot[0] / w, slot[1] / h)
    vw, vh = slot[0] / scale, slot[1] / scale
    return ((w - vw) / 2, (h - vh) / 2, (w + vw) / 2, (h + vh) / 2)


def valid_bounds(box, size):
    return isinstance(box, (list, tuple)) and len(box) == 4 and all(isinstance(v, int) and not isinstance(v, bool) for v in box) and 0 <= box[0] < box[2] <= size[0] and 0 <= box[1] < box[3] <= size[1]


def local_grant(grants, req, keys, root_id, purpose):
    return [g for g in grants if same(g, req, keys) and g.get("rootId") == root_id and
            g.get("purpose") == purpose and g.get("userAttested") is True and g.get("localReviewAllowed") is True]


def validate_portrait(index, request, reference_root, candidate_root, reference_root_id, candidate_root_id,
                      reference_grants, output_grants, reader=secure_read):
    if not isinstance(index, dict) or index.get("schema") != "opensha-noname-portrait-metadata/1" or not isinstance(request, dict):
        return rejected("invalid-index-request")
    if not match(SHA1, request.get("sourceCommit")) or request.get("sourceCommit") != index.get("sourceCommit") or not all(match(TOKEN, request.get(k)) for k in ("characterPack", "characterId")):
        return rejected("exact-id-mismatch")
    if not all(match(TOKEN, x) for x in (reference_root_id, candidate_root_id, request.get("referenceAuthorizationId"), request.get("outputAuthorizationId"))):
        return rejected("invalid-local-scope")
    profile = PROFILES.get(request.get("profileId"))
    if profile is None or request.get("noSkin") is not True:
        return rejected("portrait-profile-or-skin-rejected")
    rows = [r for r in index.get("rows", []) if same(r, request, IDENTITY)]
    if len(rows) != 1:
        return rejected("portrait-missing-or-ambiguous")
    row = rows[0]
    if row.get("state") != "static-reference-path" or row.get("pathPresent") is not True or row.get("noSkin") is not True:
        return rejected("reference-" + str(row.get("state", "unknown")))
    ref_path = row.get("candidatePath")
    if not isinstance(ref_path, str) or not re.fullmatch(r"apps/core/image/character/[^/\\]+\.(jpg|png)", ref_path, re.IGNORECASE):
        return rejected("non-base-image-rejected")
    if request.get("referencePath") != ref_path or request.get("referenceBlobSha") != row.get("assetBlobSha") or not match(SHA1, request.get("referenceBlobSha")):
        return rejected("reference-upstream-mismatch")
    if not match(SHA256, request.get("referenceSha256")) or not match(SHA256, request.get("candidateSha256")):
        return rejected("invalid-file-digest")
    if request.get("referenceAuthorizationId") == request.get("outputAuthorizationId"):
        return rejected("separate-reference-output-authorizations-required")
    if (not isinstance(reference_grants, list) or len(local_grant(reference_grants, request, REFERENCE_FIELDS, reference_root_id, "local-reference-review")) != 1 or
            not isinstance(output_grants, list) or len(local_grant(output_grants, request, OUTPUT_FIELDS, candidate_root_id, "local-output-review")) != 1):
        return rejected("local-reference-or-output-authorization-missing")
    # Both independent grants verified before any filesystem operation.
    ref = reader(reference_root, request.get("referenceLocalFile"))
    if ref.get("status") != "read":
        return rejected("reference-" + ref.get("status", "read-rejected"))
    rb = ref["bytes"]
    if digest(rb) != request["referenceSha256"]:
        return rejected("reference-sha256-mismatch")
    if git_blob(rb) != request["referenceBlobSha"]:
        return rejected("reference-upstream-blob-mismatch")
    ri = decode(rb, "JPEG" if ref_path.lower().endswith(".jpg") else "PNG")
    if ri is None:
        return rejected("reference-decode-failed")
    out = reader(candidate_root, request.get("candidateLocalFile"))
    if out.get("status") != "read":
        return rejected("candidate-" + out.get("status", "read-rejected"))
    cb = out["bytes"]
    if digest(cb) != request["candidateSha256"]:
        return rejected("candidate-sha256-mismatch")
    if request["referenceSha256"] == request["candidateSha256"]:
        return rejected("unchanged-reference-bytes")
    ci = decode(cb, "PNG")
    if ci is None:
        return rejected("candidate-decode-failed")
    if ci.size != profile["size"]:
        return rejected("candidate-dimension-mismatch")
    crop = cover_crop(ci.size, profile["slot"])
    if profile["alpha"]:
        if ci.mode != "RGBA":
            return rejected("candidate-alpha-required")
        mask = ci.getchannel("A").point(lambda v: 255 if v >= 128 else 0)
        box = mask.getbbox()
        count = mask.histogram()[255]
        if not box or count / (ci.width * ci.height) < .05:
            return rejected("empty-or-small-alpha-subject")
        if count == ci.width * ci.height:
            return rejected("opaque-alpha-profile")
        margins = (box[0] / ci.width, box[1] / ci.height, (ci.width - box[2]) / ci.width, (ci.height - box[3]) / ci.height)
        if any(m < profile["margin"] for m in margins):
            return rejected("alpha-margin-insufficient")
        bounds = box
        alpha_fraction = count / (ci.width * ci.height)
        bounds_source = "alpha-threshold-128"
    else:
        if ci.mode not in ("RGB", "RGBA") or ci.mode == "RGBA" and ci.getchannel("A").getextrema() != (255, 255):
            return rejected("full-card-must-be-opaque")
        bounds = request.get("protectedBounds")
        # Reviewer-supplied annotation, not inferred object identity.
        if not valid_bounds(bounds, ci.size):
            return rejected("protected-composition-bounds-required")
        margins = None
        alpha_fraction = None
        bounds_source = "user-provided-protected-bounds"
    if bounds[0] < crop[0] - 1e-6 or bounds[1] < crop[1] - 1e-6 or bounds[2] > crop[2] + 1e-6 or bounds[3] > crop[3] + 1e-6:
        return rejected("target-cover-crops-protected-bounds")
    return {"status": "geometry-pass-visual-pending", "geometryAccepted": True,
            **{k: request[k] for k in (*IDENTITY, "referencePath", "referenceBlobSha", "referenceSha256", "candidateSha256", "profileId")},
            "referenceDimensions": list(ri.size), "referenceRatio": ri.width / ri.height, "candidateDimensions": list(ci.size),
            "slot": list(profile["slot"]), "coverVisibleRectangle": list(crop), "protectedBounds": list(bounds), "boundsSource": bounds_source,
            "alphaForegroundFraction": alpha_fraction, "alphaMargins": list(margins) if margins else None,
            "localReferenceReviewAllowed": True, "localOutputReviewAllowed": True,
            "referenceAuthorizationId": request["referenceAuthorizationId"], "outputAuthorizationId": request["outputAuthorizationId"],
            "visualFidelity": "pending-independent-review", "requiredVisualChecks": list(VISUAL_REVIEW_FIELDS),
            "referenceDistributionAuthorized": False, "outputDistributionAuthorized": False, "formalAcceptance": False,
            "syntheticFixture": request.get("syntheticFixture") is True}


if __name__ == "__main__":
    import argparse, json, sys
    parser = argparse.ArgumentParser(description="Local geometry-only portrait review")
    for arg in ("index", "request", "reference-grants", "output-grants", "reference-root", "candidate-root", "reference-root-id", "candidate-root-id"):
        parser.add_argument("--" + arg, required=True)
    a = parser.parse_args()
    try:
        def load(name):
            return json.loads(Path(name).read_text(encoding="utf-8"))
        receipt = validate_portrait(load(a.index), load(a.request), a.reference_root, a.candidate_root,
                                    a.reference_root_id, a.candidate_root_id,
                                    load(a.reference_grants), load(a.output_grants))
    except (OSError, ValueError, TypeError, KeyError):
        receipt = rejected("invalid-local-portrait-configuration")
    print(json.dumps(receipt, ensure_ascii=False, sort_keys=True))
    sys.exit(0 if receipt["geometryAccepted"] else 1)
