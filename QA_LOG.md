# BobikGram QA log

Branch: `work/mobile-layout-group-1-screenshots`

## BG-CHAT-016 — The application script did not parse

- **Where:** `app.js`, top-level state declarations.
- **Reproduction:** run `node --check app.js` on the fetched branch HEAD.
- **Expected:** the browser can parse the app and install chat handlers.
- **Actual:** `SyntaxError: Identifier 'communityPreviewSeq' has already been declared`; the script stopped before any UI handler ran.
- **Cause:** community sequence counters were declared in the shared top-level state and declared again in the community state block. `communityPreviewSeq`, `communityOpenSeq`, `communityCommentsSeq`, and `communityListLoadSeq` were duplicated.
- **Severity:** High; all application behavior was blocked.
- **Status:** found → reproduced → fixed by keeping one declaration per counter → checked with `node --check app.js` and a new `vm.Script` regression test.

## BG-CHAT-017 — Direct chat reliability test expected an obsolete source shape

- **Where:** `tests/messenger-reliability.test.js`, local chat-index recovery assertion.
- **Reproduction:** run the messenger reliability tests after syncing the branch.
- **Expected:** the test checks the behavior while allowing diagnostic logging before it.
- **Actual:** one test failed because it expected the old `if (!ids.length)` body and did not account for the existing diagnostic call.
- **Cause:** stale source-text assertion, not a runtime failure.
- **Severity:** Low.
- **Status:** found → reproduced → fixed the assertion → checked; 31 targeted tests pass.

## Verification limits

- `node --check app.js` passed.
- `node --test tests/chat-opening.test.js tests/messenger-reliability.test.js tests/design-system.test.js tests/media-preparation.test.js` passed: 31/31.
- `git diff --check` passed.
- Live Supabase, two-account delivery, and mobile browser checks were not run in this pass. The production site has not been updated by these local edits.
