# Host-only WIP — not eligible for merge
Work on actual Game/Match decision flow. No generated or Lean roster change.
This branch-only candidate whitelists exactly one dedicated table ID, no
UI/default roster/rank exposure. Opening uses the first table prepare,
not the owner's own first turn, because the previous kernel only accepts
turn=1 immediately after final draft. A live runner attempts a legal replay
through the existing host checks and reports real results. Any existing
kernel rejection means unresolved; no checks are disabled. The independent
Hu Ban-specific state/witness in kernel/Lean is still absent, including
mandatory first-turn choice verification, pending guard and damage receipt.
Never merge or treat as a formal registry entry. No media.
