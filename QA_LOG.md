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
- **Status:** found → reproduced → fixed the assertion → checked; 35 targeted tests pass.

## Verification limits

- `node --check app.js` passed.
- `node --test tests/chat-opening.test.js tests/messenger-reliability.test.js tests/design-system.test.js tests/media-preparation.test.js` passed: 35/35.
- `git diff --check` passed.
- Browser check on the live GitHub Pages site: a personal chat opened and rendered history; a group/community screen opened and rendered its content. No message was sent from the signed-in account.
- The live page serves the `main` bundle (`app.js?v=20261225-members`), while this branch is `work/mobile-layout-group-1-screenshots`; the branch is not the live deployment.
- Supabase Logs query was denied by the connected tool (`You do not have permission to perform this action`). No database changes were made. Two-account send/delivery and phone-device checks remain unverified.

## BG-CHAT-018 — GitHub Actions found two stale source assertions

- **Where:** `tests/app-shell.test.js`, direct-chat cache assertion and app bundle cache-buster assertions.
- **Reproduction:** the first GitHub Actions run for commit `24cc6d1` reported 2 failures out of 86 tests; both assertions expected older source text.
- **Cause:** diagnostic logging had been added to the empty-membership path, and the app bundle version was intentionally bumped with the syntax fix.
- **Fix:** update the assertions to check the current source and new bundle version.
- **Severity:** Medium for CI quality; these failures did not indicate a runtime regression.
- **Status:** fixed → verified by GitHub Actions run #306 on commit `954b3dd`: 86/86 Node tests passed and the responsive browser audit passed 9/9 viewports. The full `app-shell` suite was not run locally in this pass.

## BG-CHAT-019 — A late Realtime error appeared over a different screen

- **Where:** `app.js`, direct and community Realtime status callbacks.
- **Reproduction:** open a personal chat, return to the list, then open a community while the old chat subscription reports an error.
- **Expected:** a status from a closed or no-longer-current channel does not affect the newly opened screen.
- **Actual:** the delayed direct-chat error toast could remain visible over the community screen.
- **Cause:** the callback checked only the Realtime status and did not verify that its channel was still active.
- **Severity:** Medium; it made a successfully opened screen look broken and could show misleading connection state.
- **Fix:** capture the channel instance and ignore status callbacks when the chat/community or channel has changed.
- **Status:** found → reproduced in the live UI → fixed → covered by a regression check.

## BG-CHAT-020 — Realtime errors hid the underlying cause

- **Where:** `app.js`, `subscribeChat` and `connectCommunityPresence`.
- **Reproduction:** the Realtime `subscribe()` callback reports `CHANNEL_ERROR` or `TIMED_OUT`.
- **Expected:** diagnostics retain the status and the error object details so the actual connection cause can be identified.
- **Actual:** the callback ignored Supabase's second `err` argument and showed only a generic toast.
- **Cause:** the subscription callback accepted only `status`.
- **Severity:** High for diagnosing failures; it blocked identifying whether the cause was network, service, or channel configuration.
- **Fix:** record the status, code, message, details, hint, reason, and cause in the debug panel/console, and use a toast that distinguishes loaded history from unavailable live updates.
- **Status:** found → reproduced → fixed → tested with a simulated channel error. The Supabase Logs connector did not grant access, so the underlying production Realtime cause is still unverified.

## BG-CHAT-021 — Retrying a failed message left its old text in the composer

- **Where:** `app.js`, `sendMessage` retry path and the message retry button handler.
- **Reproduction:** send a text message while offline, then press Retry after the network returns.
- **Expected:** a successful retry clears only the original failed text; a draft typed while the retry is pending remains intact.
- **Actual:** the failed text stayed in the composer after the retry succeeded, so the next Send could create a duplicate.
- **Cause:** retries reused the message bubble without clearing the matching composer text.
- **Severity:** High; a normal retry could result in the same message being sent twice.
- **Fix:** clear the composer only when it still matches the failed message; restore it if another retry fails and preserve any newer draft.
- **Status:** found → fixed → covered by regression checks for retry success, retry failure, and a newer draft.

## BG-CHAT-022 — Pin lookup delayed chat history and warm-cache rendering

- **Where:** `app.js`, `loadMessages`.
- **Reproduction:** open a chat with fresh cached messages or a cold history while the pin lookup is slow.
- **Expected:** a fresh cache renders immediately; cold history and pin lookup begin at the same time.
- **Actual:** `loadMessages` awaited the pin lookup before checking the cache or starting the history request.
- **Cause:** the independent `message_pins` request was serialized ahead of the primary message read.
- **Severity:** Medium; it added avoidable delay to opening chats.
- **Fix:** check/render the fresh cache without waiting, then refresh its pin state in the background; cold history and pin lookup now run concurrently.
- **Status:** found → fixed → covered by regression checks for the warm-cache and parallel cold-load paths. GitHub Actions run #310 caught one stale source assertion for the old sequential call; the assertion now checks the concurrent path. Run #311 passed all 92 Node checks and the responsive browser audit.

## BG-CHAT-023 — A slow pin lookup could hold the initial history screen

- **Where:** `app.js`, `loadMessages` and `refreshDirectPinnedContext`.
- **Reproduction:** resolve the history request while leaving the pin lookup pending.
- **Expected:** display history immediately and add the pinned context when available.
- **Actual:** the initial screen waited for both requests, and could remain loading indefinitely.
- **Cause:** the history and pin promises were awaited together before rendering.
- **Severity:** High for opening chats on a slow connection.
- **Fix:** render the history as soon as it arrives and refresh pinned context separately. Discard late pinned results after switching chats.
- **Status:** found → reproduced with a pending promise → fixed → covered by regression checks for slow pins and chat switching.
