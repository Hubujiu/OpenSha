# Actual native public skill route / ticket test and duplicate diagnostic fix

Base `a566da41e10ad60bc79214d95f7bac5d953d363f` (49 registered identity pilot versions, no claim media acceptance). Baseline reproduction `184f8ac5a5b7c43c3d560de280e3a8b4e30092ac` [CI 52182668534](https://github.com/Hubujiu/OpenSha/actions/runs/52182668534), Linux job 161363580775 success.

No recordings opened, fetched, generated, or distributed. All catalog entries are explicitly test-only URI and synthetic label, with a host that never decodes/plays files. Production approvedPilotVoices remains empty. True gameplay uses actual commands in the fixed pilot methods, not a constructed engine state, and programmatic binding is distinct from sound and subtitle appearance.

Actual independent cases:
- msgs-2828-classic/sk-2829/draw, revision 12, public event 24, actor 0, other viewer 1, one matching test-only host ticket. Prefix a8cf888457025cd8f060803119ee97f7c3eb5241c868bb0178ba146c3f2bf6c0; result e5af86221e283d9f66cc8090ff9bc4dda33854fa65003e887a6a33502eda7253.
- msgs-2828-classic/sk-2829/discard, revision 15, public event 28, actor 0, other viewer 1, one matching test-only host ticket. Prefix c1276403770841d27ed00c94900682af297530533719e107068f0080bc0e7da5; result 3fb4ace019e8455e9dc92bd683a7b3f1d6467b5fa4c724d5121da5277fc6ef70.
- msgs-2828-classic/sk-2829/damage, revision 19, public event 35, actor 0, other viewer 1, one matching test-only host ticket. Prefix fdf31e83ca01e537e59a654de6601a8717eddb8dec310a78f4f2e186fba45e62; result bf530028bfbe7a45d4b9e361ed8987446324053575106a5ca7b2c05507fe6958.
- msgs-4367-classic/sk-4369/both, revision 13, public event 25, actor 2, other viewer 0, one matching test-only host ticket. Prefix 8ab16dd0f1267b4bfb90a79aa5dd6ea213d61cc1b0844de71d11d18489fe14fe; result a7d2068b73a3c1b92de9803db13120227f2ce169480025884e1a4d5be52c8605.
- msgs-4367-classic/sk-4369/divisor, revision 61, public event 121, actor 2, other viewer 0, one matching test-only host ticket. Prefix 3f571665c53fad9f3aeada94585718e91f4bab3dbec7db972645c1b698af1095; result 35bd64ca6435e1ad4ac37f7f8ca3a4b68bb738748991aeee9b9d8527b9e2f3fa.
- msgs-4367-classic/sk-4368/base, revision 21, public event 37, actor 0, other viewer 1, one matching test-only host ticket. Prefix d0ef05af49c2475a94abedb8306f225740d9521659b89d87574b05db9c4c65fc; result 2867e3f1174b61434e24e5bee715c910b168cf4ad629d691391f71767604dcba.

Baseline: all 6 exact routes created one correctly bound ticket on the fake host and request/accepted/ended never reported audible start or subtitle. 4 real private/cancel paths, 12 illegal actions rejected, 6 actual restore exclusions, 18 wrong-address catalog cases rejected. Existing voice-life tests independently rerun.

Reproduced 6/6 diagnostic inconsistencies by sending one actual public skill event plus a second synthetic transport row with the same sequence and conflicting branch into pilotSpeech.observe: 2 diagnostic receipts but 1 queue ticket. This is not a duplicate emitted by the real engine, and not duplicate playback. The minimal candidate fix checks the live cursor per event and rejects non-safe sequence values, rather than using a batch filter evaluated once. Tests also inject non-safe sequence values and verify subsequent legitimate event remains eligible. No change to UI layout, media rights, event-engine semantics, or supported registry.

An actual playback receipt still requires a real host playing callback and separate approved matching recording/subtitle digest/permission verification. `available` indicates an address catalog match, not audio started, and bounded queues may intentionally suppress old/muted/full entries. Do not interpret these test tickets as production media.
