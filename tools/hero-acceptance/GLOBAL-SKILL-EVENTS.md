# Whole-report public skill event uniqueness gate

Pinned #41 base `cf89f7466c3b8e28fa99640d2edabdfc5f427911`. Separate from rights-pre-read #133 and presentation-route #131.

Actual baseline `44023f6c6b6428a4e470305f7cea97b767652e6e` CI [52184499482](https://github.com/Hubujiu/OpenSha/actions/runs/52184499482) job 161369490402, 19/19 tests success. Two fictional complete structural receipts each individually pass in the existing unit gate, but both claim the same two exact public skill playback event IDs (identity and ranked). The report incorrectly counted two passes. This is a reproduced structural gate defect with no actual approval or playback claim: synthetic existing byte-fixture contents and trusted-map inputs exercise schema only, no real recordings read, no original media or approval registry changed.

Fix: after the individual gate has passed, check skill-playback event IDs across genuinely applicable modes among those independently qualified rows. For a cross-row collision, all conflicting passed rows become pending with a deterministic SHA-256 issue, not the original private event ID. Do not choose an arbitrary winner. Rows already pending, untrusted, or deferred never contaminate another row. Non-skill lifecycle events intentionally remain excluded: a single result/opening event can legitimately be routed to distinct viewers. Within a receipt, existing unique event IDs, all skills, exact receipts and rights remain enforced.

This adds a whole-report structural uniqueness check; it cannot prove a reviewer actually verified event identity or media provenance, and does not replace exact candidate/trace/actual physical playback and authorization review. No formal hero completion or audio claim.
