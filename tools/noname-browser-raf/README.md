# Real native browser RAF / Promise source oracle

Independent host contract, not game scheduler, source rule simulation, or complete App replay. Pinned original Noname 8bacf20aa4be118c50b573678a53b12bf7e34280, exact player.js and game/index.js blob bindings. No media fetched.

The source-only probe extracts and executes the full original game.$elementGoto method and its original animationResolver/startPosition/endPosition/invertingAnimations field in actual headless Chromium. Only the surrounding DOM nodes and documentZoom are synthetic. Actual browser layout, native requestAnimationFrame, Element.animate, native Animation finish/cancel events and Promise continuation are used. Animation creation, end and source Promise completion are observed; no promise resolution or rule event is injected. Actual early returns for no movement and explicit zero duration are tested. If the source schedules a frame but declines animation for unchanged geometry, the original pending Promise remains a HOLD, not synchronously resolved.

The player.js guard at line14774 is executed as an isolated exact condition (synthetic booleans/cards/nodes). The exact waitForAnimationFrame declaration at 14796–14808 is directly called for two real frames. The fixed source file contains that function name only in its declaration; the helper experiment therefore proves only the directly invoked function contract, not production reachability from $throw. A guard expression being true is not proof that this nested helper is used. The original $throw is not executed.

controlled-host-raf.mjs is a candidate for opt-in integration with the separate timer/tape adapter:

    installHostRaf({
      replaying, peek, mark, fail, active, fault, sourceFrames,
      captureContext, patch, nativeRequest, nativeCancel
    })

Capture records actual native RAF handles, source callsite/callback identity, actual callback timestamp and frame group. Replay requires a pending callback from an actual source request with the exact next tape token and logical handle. It registers a real native browser callback and refuses different actual callback order or frame grouping. The callback receives the recorded timestamp. Cancellation maps the logical handle to the actual native request; unknown handles and reused/duplicate fires fail. Source callback execution is neither in-stack pumped nor manufactured from tape. maybePump deliberately does nothing. No cross-realm/timeout+RAF ordering or all source scheduling equivalence is claimed. A full tape should separately bind its capture receipt/digest; a recorded timestamp is not an independently authenticated wall clock.

The DB timer currently rejects controlled RAF as unsupported. An integrating host must opt in rather than double-patch, and capture the original native request/cancel functions before timer wrappers. The helpers keep separate handle namespaces; unexplained ordering relative to timer/proposal events must fail or hold, not reorder actual source callbacks.

The browser fixture also schedules concurrent native callbacks and a nested callback, cancels one real handle and observes native Promise microtask ordering. Record/replay must match exact captured source observations. The independent negative controls mutate pending identities, frame grouping, timestamps and source callback metadata, or attempt unknown cancel/pending finish. These are bounded host/API evidence, not actual whole-game or Lean proof. No source game state or media is written.

Run with pinned Node24, playwright@1.51.1 and actual local Chromium:
    CHROME_PATH=/usr/bin/google-chrome node run.mjs /path/to/exact-code-only-source
