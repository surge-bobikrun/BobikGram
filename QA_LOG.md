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


## Проверка main · 25 декабря 2026

Исходная ревизия main — `8d4726f`. Рабочая ветка — `work/main-messenger-ux-audit`. Текстовые файлы патчей не использовались. Проверки интерфейса выполнялись в Chromium с локальным сервером и изолированными ответами Supabase. Реальные аккаунты и пользовательские сообщения в тестах не использовались.

### BG-UX-001 — закреплённое сообщение появлялось с задержкой

- Место: `openChat`, `openCommunity`, `refreshCommunityPinnedContext`, `renderPinnedMessage`.
- Шаги: открыть чат или группу с закрепом, затем вернуться в список и открыть снова.
- Ожидалось: история открывается сразу, закреп появляется после получения данных и доступен после повторного открытия.
- Было: открытие группы ожидало закреп и профили, старый закреп мог попадать в историю как обычное сообщение.
- Причина: вторичные запросы входили в критический путь, исторический контекст смешивался с видимыми сообщениями.
- Важность: высокая.
- Статус: найден → воспроизведён в браузерном сценарии с имитацией сервера → исправлен → проверен в Chromium. Сохранение в живой базе двумя аккаунтами не проверено.

### BG-UX-002 — порядок чатов и личных закреплений

- Место: `renderLists`, `messenger-model.js`, `messenger-ux.js`, `saveSettings`.
- Шаги: закрепить личный чат и группу, изменить порядок долгим нажатием, повторно прочитать настройки.
- Ожидалось: закреплённые сверху в выбранном порядке, остальные по времени последнего сообщения.
- Было: личные и групповые чаты сортировались отдельными блоками.
- Причина: объединение происходило после раздельной сортировки без общего времени.
- Важность: высокая.
- Статус: найден → воспроизведён → исправлен → проверен модульными тестами и браузерным сценарием с сохранением в имитации сервера.

### BG-UX-003 — соседнее сообщение выделялось после удержания

- Место: `installMessageLongPressHandlers`, `select.js`.
- Шаги: удержать сообщение на сенсорном экране и отпустить, затем выбрать второе.
- Ожидалось: первое выделяется один раз, обычный следующий тап меняет выбор.
- Было: синтетический клик после перестройки списка мог попасть в соседнюю строку.
- Причина: клик после удержания не подавлялся при попадании в пустое место списка.
- Важность: высокая.
- Статус: найден → воспроизведён с Chromium touch → исправлен → перепроверен удержанием и выбором двух сообщений.

### BG-UX-004 — даты и баннер профиля

- Место: `messenger-ux.js`, `messenger-ux.css`, `openDirectProfile`, `openCommunityProfile`.
- Шаги: открыть чат с закрепом, прокрутить историю, открыть информацию о группе без изображения баннера.
- Ожидалось: одна дата под закрепом, баннер занимает ширину карточки, возврат восстанавливает предыдущую страницу.
- Было: дата могла появляться ниже ожидаемого, пустой баннер сжимался до нулевой ширины.
- Причина: конкурирующие разделители и отсутствие ширины у пустого элемента.
- Важность: средняя.
- Статус: найден → воспроизведён в Chromium → исправлен → перепроверен на телефоне и настольном размере.

### BG-UX-005 — опросы перемещались при открытии

- Место: `communityPageRows`, `communityPollHtml`, `voteCommunityPoll`.
- Шаги: открыть группу с опросом между сообщениями, проголосовать и отменить голос.
- Ожидалось: опрос остаётся на своём месте по времени создания.
- Было: отдельный блок опросов выводился перед историей.
- Причина: раздельный рендер сообщений и опросов.
- Важность: средняя.
- Статус: найден → исправлен → проверен и перепроверен в браузерном сценарии с имитацией RPC. Синхронизация между реальными устройствами не проверена.

### BG-UX-006 — долгие и повторяющиеся загрузки

- Место: `unread.js`, `openCommunity`, `loadCommunityPage`, `refreshCommunityPinnedContext`.
- Шаги: открыть сообщество при медленном ответе вспомогательных запросов, получить новое сообщение во время чтения истории.
- Ожидалось: история доступна без ожидания закрепа, позиция чтения сохраняется, новые сообщения доступны через стрелку.
- Было: открытие ждало вспомогательные запросы, входящее сообщение прокручивало историю вниз.
- Причина: синхронное ожидание и безусловная прокрутка.
- Важность: высокая.
- Статус: исправлен по коду → проверен частично в браузере. Проверка на реальной медленной сети и при сворачивании телефона остаётся открытой.

### Объём проверки

- Модульные проверки запускаются командой `pnpm test`.
- `pnpm test:mobile` запускает Chromium на размерах 320, 360, 390, 430, 844, 768, 1024 и 1365 пикселей. Размер 1024 проверяется в двух режимах.
- На 390 и 1365 дополнительно проверяются закрепление и порядок чатов, выбор и ответ, раскрытие реакций, создание вариантов опроса, голос и отмена, профиль и возврат по истории браузера. Ответы базы имитируются.
- В Supabase прочитаны сведения о таблицах, индексах закреплений и публикации Realtime. Данные пользователей и настройки доступа не изменялись. Запись в рабочую базу, доставка между двумя аккаунтами, Google OAuth, физический микрофон и реальные загрузки медиа не проверены.
- Дополнительные ограничения: сохранение голосовой подписи и серверная пересылка требуют проверки с настоящими файлами и аккаунтами. Удалённые медиа в недавних определяются по пути и сочетанию имени, размера и типа.

### BG-UX-007 — задержка при пересылке

- Место: `openForwardChooser`, `stageForwardPreview`, `settleForwardPreview`.
- Шаги: выбрать сообщение, переслать в другой чат и задержать ответ сервера.
- Ожидалось: предпросмотр появляется сразу, после ответа заменяется сохранённым сообщением.
- Было: выбор адресата оставался открытым до завершения запроса.
- Причина: локальное обновление списка выполнялось только после записи.
- Важность: средняя.
- Статус: найден → исправлен → проверен в Chromium на мобильном и настольном экране с задержанным ответом имитации сервера. Реальная пересылка вложений требует проверки двумя аккаунтами.

### BG-UX-008 — сообщения разных чатов при одновременной загрузке

- Место: `loadMessages`, `recordDirectMessageChange`, `persistDirectChatIndex`.
- Шаги: задержать загрузку истории и одновременно изменить сообщение в другом чате; начать пересылку и перезагрузить страницу до ответа.
- Ожидалось: чужая история не смешивается с открытой, временное сообщение не остаётся в сохранённом индексе.
- Было: журнал изменений не учитывал чат, а временное сообщение могло попасть в локальный индекс.
- Причина: общий журнал объединялся без идентификатора чата, индекс сохранял незавершённый предпросмотр.
- Важность: высокая.
- Статус: найден при повторном чтении → исправлен → перепроверен браузерным сценарием с задержанным ответом на 390 и 1365 пикселях. Проверка на живом сервере остаётся открытой.

### BG-UX-009 — повторный экземпляр меню во время закрытия

- Место: `openGlassPopover`, `tests/messenger-browser-scenarios.mjs`.
- Шаги: быстро открыть следующее меню во время анимации закрытия предыдущего.
- Ожидалось: доступно только текущее меню.
- Было: закрывающееся меню кратко оставалось в дереве документа, браузерный тест находил две кнопки.
- Причина: анимация закрытия сохраняет элемент до её завершения.
- Важность: средняя.
- Статус: воспроизведён в GitHub Actions → исправлен через отключение закрывающегося меню для взаимодействия и уточнение браузерного сценария → перепроверка запущена.

### Дополнительная проверка медиа, настроек и профиля

- BG-UX-010. Параллельная подготовка альбома не обновляла индикатор. Теперь он показывает число готовых файлов и сохраняет успешные загрузки при повторе. Проверка Chromium имитирует сбой одного файла, повторяет только его и проверяет одно сообщение с общей подписью.
- BG-UX-011. Недавние медиа открывались в небольшом окне подписи. Теперь выбор ведёт на полноэкранный предпросмотр с общей подписью и голосовой кнопкой. Уже сохранённые файлы используются повторно. Проверка Chromium подтверждает удаление дублей из списка и отсутствие повторной загрузки.
- BG-UX-012. Системный возврат из раздела настроек мог покинуть приложение. Разделы и значения получают записи истории, кнопка назад восстанавливает предыдущий экран. В браузерном сценарии проверены оба способа возврата.
- BG-UX-013. В светлой теме плашка профиля в настройках оставалась тёмной. Цвета приведены к палитре темы. Варианты предпросмотра, плотности, анимаций и видимости получили небольшие иллюстрации.
- BG-UX-014. Повторные события упоминания могли показывать повторное уведомление, а сообщения вне списка разговоров могли вызвать уведомление. Добавлены проверка текущего списка и отсечение повторов. Проверено с имитацией событий.
- Проверки Chromium также охватывают ссылки, почту, телефон, переход по юзернейму, проверку занятости имени в редакторе и возврат из профиля с несохранёнными изменениями.

### Границы проверки

Все сценарии отправки, голосования, закреплений и загрузки в автоматических тестах используют изолированный имитатор Supabase. Реальная загрузка медиа, разрешение микрофона, вход Google и синхронизация между двумя авторизованными аккаунтами требуют живых тестовых сессий. Эти проверки остаются открытыми. Сведения о схеме Supabase ранее были прочитаны без изменения пользовательских данных.

- BG-UX-015. Карточка контакта открывала чат вместо профиля и требовала нажатия на маленькую кнопку. Теперь вся карточка открывает профиль. Браузерный сценарий отправляет контакт через меню профиля, открывает полученное сообщение и проверяет переход в профиль на телефоне и компьютере.

- BG-UX-016. У закреплённого альбома не было миниатюры, хотя у отдельных фото и видео она отображалась. Теперь берётся первое доступное медиа альбома. Браузерный сценарий закрепляет альбом и проверяет адрес миниатюры.

### Возврат из фона и черновики

- BG-UX-017. После сна вкладки история могла не получить пропущенные события. Добавлена сверка открытой переписки, изменений, удалений и закрепления при возврате и восстановлении сети. Позиция чтения и поле ввода сохраняются. Проверка выполняется в Chromium с имитацией пропущенных событий.
- BG-UX-018. Поле личного чата могло переносить текст в другую переписку. Черновики теперь разделены по аккаунту и переписке, сохраняются локально и восстанавливаются при возвращении. Браузерный сценарий проверяет переход между чатами и группой.

- BG-UX-019. Временно неполный ответ о членстве мог убрать уже отображавшиеся личные чаты. При обновлении сохраняются текущие записи, серверные данные обновляют их. Добавлен тест пустого ответа.
- BG-UX-020. После восстановления Realtime при доступной сети сообщения могли остаться пропущенными. После повторной подписки запускается сверка истории. Проверено с имитацией разрыва и сообщения во время него.
