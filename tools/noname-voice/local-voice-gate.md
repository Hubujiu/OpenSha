# Local skill/death voice admission and playback graph

Depends on #167 exact metadata-only interface. This is an **authorized local recording** gate, not an external fetcher or automatic licence grant. No actual local hero recordings or independent redistribution grant have been supplied to this task. Current tests generate deterministic, original, unpitched broadband noise in a temporary WAV; optional MP3 is encoded from the same new synthetic test signal. No music or third-party recordings. All tests preserve `formalAcceptance:false`. No media files in Git.

## Inputs and boundaries

An exact projected committed public event:
```
{matchId,sequence,sourceCommit,characterPack,characterId,kind:"skill"|"die",
 skillId:null|internalSkillId,branchId,committed:true,visibility:"public",
 cancelled:false,takeId?:string}
```
SourceCommit/package/internal ID must match #167 exact static route (including candidate upstream path and Git blob ID). Do not pass UI/private choice or stale/rolled back event. A separate manifest entry binds the exact event identity excluding match/seq (a recording can be reused on distinct future events):
```
{sourceCommit,characterPack,characterId,kind,skillId,branchId,takeId,
 candidatePath,assetBlobSha,recordingSha256,format:"wav"|"mp3",
 localFile,authorizationId,syntheticFixture?:boolean}
```
`localFile` is a relative path in an explicitly authorized local directory. A distinct trusted caller-provided grant record binds the same exact fields including content SHA256, format and take, plus `rootId,purpose:"local-skill-die-playback",userAttested:true,localPlayback:true`. The index, same manifest, root GPL and filename cannot independently confer permission. Grant and local root must be authenticated/provided by the caller; this gate only checks their exact structural binding. All receipts separately carry `redistributionAuthorized:false`; distribution requires a separate process. Never assume authorization to find/download assets elsewhere.

Admission rejects rights missing/ambiguous before filesystem operations, route unknown/hold/no-route/aliases wrong version, absolute/traversal/link path, missing/oversized/non-file, digest mismatch and wrong WAV/MP3 header before decoding. Bounded descriptor read, realpath containment and no symlinks in components; protects ordinary trusted local directory workflow, not an adversarial concurrent filesystem owner. No local path in results/diagnostics, no raw file in receipt, no background/other resource ingestion.

```js
const {createLocalVoiceAdmission,createLocalVoiceController}=require("./noname-local-voice-gate.cjs");
const a=createLocalVoiceAdmission({index, root, rootId, entries, grants, adapter});
const controller=createLocalVoiceController(a);
controller.reset(matchId, restoredThroughSequence);
const started=await controller.start(publicEvent);
if(started.status==="started"){ /* started.receipt is separate from completed utterance */
  const end=await started.ended; // completed or cancelled, exact graph status
}
controller.cancel(sequence);
```

A `createWebAudioAdapter(AudioContext)` implements real browser decode and graph observation. Start requires advancing audio graph time plus nonzero analyser data; end comes from source onended; cancellation stops source, and restore suppresses stale sequence. Clock/signal verification is an audio graph observation, **not physical output, listening/intelligibility, correct actor/line, rights, or honest behavior of an arbitrary caller-supplied mock**. Captured receipt has `graphStartObserved`, `actualPlayback` true only for trusted graph adapter with measured start, `syntheticFixture`, `physicalSpeakerVerified:false`, `formalAcceptance:false`; mocks cannot promote graph verification by simple status alone. A trusted integration must supply genuine projected events and actual adapter. Sparse tests use local synthetic signal only.

Signal quality checks decoded duration/sample-rate/channels/frame count, RMS/peak, clipped fraction. They detect invalid decoding, silent or near-silent signals, extreme duration and excessive clipping; **cannot** determine speech language/line, voice quality by listening, musical content or identity. No loading media is a substitute for a rights/semantic gate. Actual hero speech remains pending.

Local pre-CI test: four structural/mock Node tests passed. The first attempted local browser run was blocked before graph startup because /usr/bin/chromium launcher pointed at a missing executable. Hosted workflow explicitly requires a working Chrome/Chromium + ffmpeg, actual muted graph and synthetic WAV/MP3 checks; no actual graph pass claimed until that workflow succeeds. No standard gameplay proof requested.

### Actual negative finding

First hosted run [52207126019/job 161442113342](https://github.com/Hubujiu/OpenSha/actions/runs/52207126019/job/161442113342) failed despite 5 metadata +4 local structural tests green. Actual browser normal graph/stop/missing/silence assertions ran, but an alternating saturated source PCM decoded after WebAudio resampling and was incorrectly admitted. The fix inspects source PCM16 WAV clipping prior to decode, then independently checks decoded output. For other encodings (including MP3), the source PCM clipping fraction is null/unverified; decoded level/clip limits describe playback signal only, not original recording clipping. No actual speech claim. The formerly clipped fixture is now random saturated broadband sample noise, not periodic tone. Retest must genuinely pass; previous failure remains recorded.
