# Local comparison experiment for #97

The test-only model in `resources/js/games/mandarin/__tests__/captureLifecycle.test.ts`
uses synthetic bytes and fake tracks. Run it with

```sh
pnpm exec jest --runInBand --runTestsByPath resources/js/games/mandarin/__tests__/captureLifecycle.test.ts
```

The experiment separates two races. Cancelling a permission request cannot
guarantee the prompt disappears. Invalidate the attempt immediately so the
learner can continue without speaking. If permission arrives later, stop every
track from that request without disturbing a retry. Separately, a final sample
can arrive after cancellation. Only the matching capture may supply replay.
Discard stale samples even when another capture has already started.

The fake player stops synchronously before permission is requested. Both
reference and replay are blocked while waiting or capturing. Finishing releases
the tracks. Discard stops playback and clears the retained buffer. In a browser,
verify playback has actually stopped, handle asynchronous audio context and
recorder errors, and release on interruption, navigation and backgrounding.
Clearing a synthetic buffer proves nothing about browser or operating system copies.

## Before any live experiment

Keep the current microphone-free path. Wait for #58 and #103 to establish the
learning need. Review onboarding and settings promises before requesting any
permission. Keep capture optional, local and separate from progress, caches,
uploads, analytics and error reporting. Do not score speech.

Verify on iPhone Safari, the installed iPhone app and Android. Record platform,
version and observed behavior only. Check refusal, an unanswered prompt,
late grant after exit, interruption, retry, reference bleed, replay, track
shutdown and discard. Keep clips and account identifiers out of reports.
Pitch coaching requires separate independently rated evidence under #97 and #98.
