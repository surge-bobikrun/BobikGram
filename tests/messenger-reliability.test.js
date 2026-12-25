const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('joined groups and channels are reconstructed from server memberships after reload', () => {
  const loader = app.slice(app.indexOf('async function loadCommunities('), app.indexOf('\nfunction setCommunityFilter', app.indexOf('async function loadCommunities(')));
  assert.match(loader, /from\('community_members'\)\.select\(/);
  assert.match(loader, /\.eq\('user_id',ownerId\)\.eq\('banned',false\)/);
  assert.match(loader, /myCommunities=\[\.\.\.map\.values\(\)\]/);
  assert.match(loader, /await loadCommunityPreviews\(previewIds\)/);
  const list = app.slice(app.indexOf('function renderLists(){'), app.indexOf('\nlet previousChatListScroll', app.indexOf('function renderLists(){')));
  assert.match(list, /myCommunities\.filter\(c=>c\.myRole&&chatFilterAllows\('community',c\)\)/);
});

test('server pin state is authoritative and stale local pins are not recreated', () => {
  const loader = app.slice(app.indexOf('async function loadPinnedMessage('), app.indexOf('async function setPinnedMessage(', app.indexOf('async function loadPinnedMessage(')));
  assert.match(loader, /else delete pins\[rawKey\]/);
  assert.doesNotMatch(loader, /void setPinnedMessage\(/);
  const saver = app.slice(app.indexOf('async function setPinnedMessage('), app.indexOf('\nfunction renderDirectPoll', app.indexOf('async function setPinnedMessage(')));
  assert.match(saver, /\.upsert\(row,\{onConflict:field\}\)/);
  assert.match(saver, /if\(wanted===null\)[\s\S]*?\.delete\(\)/);
});

test('community pins are loaded from message_pins and old pinned messages are fetched', () => {
  const community = app.slice(app.indexOf('async function openCommunity(id)'), app.indexOf('\nfunction returnFromCommunity', app.indexOf('async function openCommunity(id)')));
  const loader = app.slice(app.indexOf('async function refreshCommunityPinnedContext('), app.indexOf('function showCommunityOpenError('));
  assert.match(community, /if\(joined\)void refreshCommunityPinnedContext\(id,request\)/);
  assert.match(loader, /await loadPinnedMessage\(key\)/);
  assert.match(loader, /!communityPosts\.some/);
  assert.match(loader, /\.eq\('community_id',id\)\.maybeSingle\(\)/);
});

test('photo and video multi-select is capped at nine and sent as one album message', () => {
  assert.match(app, /if\(files\.length>9\)\{files=files\.slice\(0,9\)/);
  assert.match(app, /const album=\{__bobikAlbum:1,caption,items,\.\.\.\(voice\?\{voice\}:\{\}\)\}/);
  assert.match(app, /sendMessage\(JSON\.stringify\(album\),'album'/);
  assert.match(app, /kind:'album'/);
  assert.match(app, /Альбом отправлен одним сообщением/);
  assert.match(app, /progress\.value=ready/);
});

test('recent media opens a fresh caption preview and reuses stored files', () => {
  const chooser = app.slice(app.indexOf('function openMediaChooser('), app.indexOf('\nlet mediaPreviewUrls', app.indexOf('function openMediaChooser(')));
  assert.match(chooser, /openMediaPreview\(\[\],context,null,items\)/);
  assert.match(chooser, /uniqueRecentMedia/);
  assert.match(app, /const caption=\$\('mediaCaption'\)\?\.value/);
  assert.match(app, /file\.existing&&!prepared\.has\(index\)/);
  assert.match(app, /cleanup:\(\)=>Promise\.resolve\(\)/);
  assert.doesNotMatch(chooser, /sendMessage\(chosen\[0\]\.body/);
});

test('long press selects messages in direct chats, groups, and channels', () => {
  const handlers = app.slice(app.indexOf('function installMessageLongPressHandlers()'), app.indexOf('\nfunction openMessageActionBubble', app.indexOf('function installMessageLongPressHandlers()')));
  assert.match(handlers, /\.bubble\[data-id\],\.community-message\[data-community-message\]/);
  assert.match(handlers, /selectMessageOnLongPress\(id,scope\)/);
  assert.match(app, /function renderCommunitySelectionUI\(\)/);
  assert.match(app, /handleMessageSelectionAction\(e,key,communityPosts\)/);
  assert.match(styles, /\.community-message\.is-selected/);
});

test('normal message tap opens its action menu and date separators stay at the top', () => {
  assert.match(app, /openMessageActionBubble\(m,art\)/);
  assert.match(app, /openCommunityMessageActions\(m,c,admin,id,messageNode\)/);
  assert.match(app, /messageDateLabel\(m\.created_at\)/);
  assert.match(styles, /body \.day\.glass-date\{position:sticky;top:/);
});

test('chat previews render semantic labels for contacts, polls, and attachments', () => {
  const preview = app.slice(app.indexOf('function messagePreviewMarkup('), app.indexOf('\n  $(\'chatList\')', app.indexOf('function messagePreviewMarkup(')));
  assert.ok(preview.includes("return '<b>'+esc(label)+'</b>'"));
  assert.match(app, /contact:'Контакт',album:'Фото'/);
  assert.match(app, /function albumKindLabel\(message\)/);
  assert.match(app, /poll:'Опрос'/);
});

test('shared contacts open a profile and sharing opens the chat chooser', () => {
  const start = app.indexOf('async function openSharedContactMessage(');
  const end = app.indexOf('function reactionToggleValue(', start);
  assert.ok(start >= 0 && end > start);
  assert.match(app.slice(start, end), /openPublicProfileCard\(peerId\)/);
  assert.match(app, /<button type="button" class="contact-share" data-open-contact=/);
  assert.match(app, /\$\('shareDirectContact'\)\.onclick=\(\)=>openForwardChooser/);
});

test('direct chats keep a per-account local index when membership rows are temporarily empty',()=>{assert.match(app,/function directChatIndexKey\(\)/);assert.match(app,/function persistDirectChatIndex\(\)/);assert.match(app,/if\(!ids\.length\)\{recordSupabaseInfo\('Восстановление личных чатов'/);assert.match(app,/conversations=mergeDirectChatRows\(readDirectChatIndex\(\),conversations,current\?\[current\]:\[\]\)/)});

test('failed send in a previous chat updates that chat cache without replacing current messages', () => {
  const start = app.indexOf('function cacheFailedDirectMessage(target,row)');
  const end = app.indexOf('function recordDirectMessageChange(', start);
  assert.ok(start >= 0 && end > start);
  const cache = new Map([['chat-a', [{ id: 'a-pending' }]]]);
  let lastFresh;
  const context = vm.createContext({
    current: { id: 'chat-b' }, messages: [{ id: 'b-message' }], messageCache: cache,
    cacheDirectMessages(key, rows, fresh) { cache.set(String(key), rows.slice()); lastFresh = fresh; }
  });
  vm.runInContext(app.slice(start, end) + '\nthis.cacheFailedDirectMessage=cacheFailedDirectMessage;', context);

  context.cacheFailedDirectMessage({ id: 'chat-a' }, { id: 'a-pending', failed: true });

  assert.deepEqual(Array.from(context.messages, row => row.id), ['b-message']);
  assert.deepEqual(Array.from(context.messageCache.get('chat-a'), row => row.id), ['a-pending']);
  assert.equal(context.messageCache.get('chat-a')[0].failed, true);
  assert.equal(context.messageCache.has('chat-b'), false);
  assert.equal(lastFresh, false);
});

test('fresh chat history renders without waiting for the pin lookup', async () => {
  const start = app.indexOf('async function loadMessages(');
  const end = app.indexOf('\nfunction markCurrentConversationRead', start);
  assert.ok(start >= 0 && end > start);
  let resolvePin;
  let rendered = 0;
  const rows = [{ id: 'm-1', sender: 'peer', created_at: '2026-12-24T10:00:00Z' }];
  const context = vm.createContext({
    current: { id: 'chat-a', last_read_at: null }, user: { id: 'me' }, directMessageLoadSeq: 0,
    messages: rows.slice(), messageCache: new Map([['chat-a', rows.slice()]]),
    messageCacheAt: new Map([['chat-a', Date.now()]]), conversations: [{ id: 'chat-a', last: null }],
    settings: {}, cacheDirectMessages() {},
    loadPinnedMessage: () => new Promise(resolve => { resolvePin = resolve; }),
    renderMessages() { rendered += 1; }, markCurrentConversationRead() {}
  });
  vm.runInContext(app.slice(start, end) + '\nthis.loadMessages=loadMessages;', context);

  await context.loadMessages();
  assert.equal(rendered, 1);
  assert.equal(typeof resolvePin, 'function');

  resolvePin(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(rendered, 2);
});

test('cold message history renders before a slow pin lookup completes', async () => {
  const start = app.indexOf('async function loadMessages(');
  const end = app.indexOf('\nfunction markCurrentConversationRead', start);
  assert.ok(start >= 0 && end > start);
  let resolvePin, resolveHistory;
  let historyStarted = false;
  let rendered = 0;
  const query = {
    select() { return query; }, eq() { return query; }, order() { return query; },
    limit() { historyStarted = true; return new Promise(resolve => { resolveHistory = resolve; }); }
  };
  const context = vm.createContext({
    current: { id: 'chat-a', last_read_at: null }, user: { id: 'me' }, directMessageLoadSeq: 0,
    messages: [], messageCache: new Map(), messageCacheAt: new Map(), conversations: [{ id: 'chat-a', last: null }],
    settings: {}, directMessageChanges: new Map(),
    loadPinnedMessage: () => new Promise(resolve => { resolvePin = resolve; }),
    sb: { from() { return query; } }, cacheDirectMessages() {}, renderMessages() { rendered += 1; },
    markCurrentConversationRead() {}, refreshSignedMediaUrls() { return Promise.resolve(); }
  });
  vm.runInContext(app.slice(start, end) + '\nthis.loadMessages=loadMessages;', context);

  const loading = context.loadMessages();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(historyStarted, true);
  assert.equal(rendered, 0);

  resolveHistory({ data: [{ id: 'm-1', sender: 'peer', created_at: '2026-12-24T10:00:00Z' }], error: null });
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(rendered >= 1);
  await loading;
  assert.equal(context.messages[0].id, 'm-1');
  resolvePin(true);
  await new Promise(resolve => setImmediate(resolve));
});

test('a delayed pinned message cannot enter a different chat', async () => {
  const start = app.indexOf('async function refreshDirectPinnedContext(');
  const end = app.indexOf('\nfunction markCurrentConversationRead', start);
  assert.ok(start >= 0 && end > start);
  let resolvePinned, rendered = 0;
  const query = { select() { return query; }, eq() { return query; }, maybeSingle() { return new Promise(resolve => { resolvePinned = resolve; }); } };
  const context = vm.createContext({
    current: { id: 'chat-a' }, directMessageLoadSeq: 1, messages: [{ id: 'a' }],
    settings: { pinnedMessages: { 'chat-a': 'old-pin' } }, sb: { from() { return query; } },
    cacheDirectMessages() {}, renderMessages() { rendered += 1; }
  });
  vm.runInContext(app.slice(start, end) + '\nthis.refreshDirectPinnedContext=refreshDirectPinnedContext;', context);
  const loading = context.refreshDirectPinnedContext('chat-a', 1, Promise.resolve(true));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(typeof resolvePinned, 'function');
  context.current = { id: 'chat-b' };
  context.directMessageLoadSeq = 2;
  context.messages = [{ id: 'b' }];
  resolvePinned({ data: { id: 'old-pin' }, error: null });
  await loading;
  assert.deepEqual(Array.from(context.messages, row => row.id), ['b']);
  assert.equal(rendered, 0);
});

test('retry clears only the matching failed text and preserves a newer draft', async () => {
  const start = app.indexOf('async function sendMessage(');
  const end = app.indexOf("\n$('sendBtn')", start);
  assert.ok(start >= 0 && end > start);

  async function retryWithDraft(draft, shouldFail = false) {
    const retryRow = { id: 'pending-1', conversation_id: 'chat-a', sender: 'me', body: 'failed body', kind: 'text', created_at: '2026-12-24T10:00:00Z', failed: true };
    const input = { value: draft };
    const messageCache = new Map();
    const context = vm.createContext({
      current: { id: 'chat-a' }, user: { id: 'me' }, messages: [retryRow], messageCache,
      BobikDrafts: { write() {}, merge() {} },
      directMessageChanges: new Map(), messageReplyTargets: new Map(), clearSentReply() {},
      $(id) { return id === 'messageInput' ? input : id === 'messages' ? { scrollTop: 0, scrollHeight: 0 } : null; },
      recordDirectMessageChange() {}, cacheFailedDirectMessage() {}, cacheDirectMessages() {}, renderMessages() {}, setConversationLast() {}, updateComposerControls() {},
      restoreMessageDraft(target, value) { if (!target.value) target.value = value; else if (target.value !== value && !target.value.startsWith(value + '\n')) target.value = value + '\n' + target.value; },
      sb: { from() { const query = { insert() { return query; }, select() { return query; }, single() { return Promise.resolve(shouldFail ? { data: null, error: new Error('offline') } : { data: { id: 55, conversation_id: 'chat-a', sender: 'me', body: 'failed body', kind: 'text', created_at: '2026-12-24T10:00:01Z' }, error: null }); } }; return query; } },
      friendlyUserError() { return 'send failed'; }, toast() {}
    });
    vm.runInContext(app.slice(start, end) + '\nthis.sendMessage=sendMessage;', context);
    const sent = await context.sendMessage('failed body', 'text', null, retryRow);
    return { sent, value: input.value };
  }

  assert.deepEqual(await retryWithDraft('failed body'), { sent: true, value: '' });
  assert.deepEqual(await retryWithDraft('new draft'), { sent: true, value: 'new draft' });
  assert.deepEqual(await retryWithDraft('failed body', true), { sent: false, value: 'failed body' });
});

test('older-page media completion cannot append messages into a newly opened chat', async () => {
  const start = app.indexOf('async function loadOlderMessages()');
  const end = app.indexOf('async function refreshSignedMediaUrls(', start);
  assert.ok(start >= 0 && end > start);
  let resolveMedia;
  let refreshStarted = false;
  let rendered = 0;
  const box = { scrollHeight: 120, scrollTop: 10 };
  const context = vm.createContext({
    current: { id: 'chat-a' }, messages: [{ id: 'a-latest', created_at: '2026-01-02T00:00:00Z' }],
    hasMoreMessages: true, loadingOlderMessages: false, directMessageLoadSeq: 5,
    $: id => id === 'messages' ? box : ({ remove() {} }),
    sb: { from() { const query = { select() { return query; }, eq() { return query; }, or() { return query; }, order() { return query; }, limit() { return Promise.resolve({ data: [{ id: 'a-older', created_at: '2026-01-01T00:00:00Z' }], error: null }); } }; return query; } },
    refreshSignedMediaUrls() { refreshStarted = true; return new Promise(resolve => { resolveMedia = resolve; }); },
    cacheDirectMessages() {}, renderMessages() { rendered += 1; }, toast() {}
  });
  vm.runInContext(app.slice(start, end) + '\nthis.loadOlderMessages=loadOlderMessages;', context);

  const loading = context.loadOlderMessages();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(refreshStarted, true);
  context.current = { id: 'chat-b' };
  context.messages = [{ id: 'b-message' }];
  context.directMessageLoadSeq += 1;
  resolveMedia();
  await loading;

  assert.deepEqual(Array.from(context.messages, row => row.id), ['b-message']);
  assert.equal(rendered, 0);
});

test('stale direct realtime errors are ignored after switching chats and useful details are retained', () => {
  const start = app.indexOf('function realtimeFailureDetails(status,error)');
  const end = app.indexOf('function subscribeChat(', start);
  assert.ok(start >= 0 && end > start);
  const currentChannel = { id: 'new-channel' };
  const infos = [];
  const toasts = [];
  const context = vm.createContext({
    current: { id: 'chat-b' }, channel: currentChannel,
    recordSupabaseInfo: (...args) => infos.push(args),
    console: { warn() {} }, toast: message => toasts.push(message)
  });
  vm.runInContext(app.slice(start, end) + '\nthis.handleDirectChatRealtimeStatus=handleDirectChatRealtimeStatus;', context);

  assert.equal(context.handleDirectChatRealtimeStatus('chat-a', 'CHANNEL_ERROR', { code: 'closed' }, { id: 'old-channel' }), false);
  assert.equal(infos.length, 0);
  assert.equal(toasts.length, 0);

  assert.equal(context.handleDirectChatRealtimeStatus('chat-b', 'CHANNEL_ERROR', { code: 'websocket_error', message: 'socket closed', cause: { message: 'network reset' } }, currentChannel), true);
  assert.equal(infos.length, 1);
  assert.match(infos[0][1], /status=CHANNEL_ERROR/);
  assert.match(infos[0][1], /code=websocket_error/);
  assert.match(infos[0][1], /cause=network reset/);
  assert.equal(toasts.length, 1);
  assert.match(app, /communityPresenceChannel!==subscription\|\|String\(activeCommunity\?\.id\)!==key/);
});

test('media composer is a full-screen preview with back, more, arrows, thumbnails and voice action',()=>{for(const token of ['media-preview-screen','mediaPreviewPrev','mediaPreviewNext','mediaPreviewThumbs','mediaPreviewVoice'])assert.ok(app.includes(token));assert.match(styles,/body \.media-preview-dialog\{position:fixed!important;inset:0!important/)});
test('recent media are deduplicated by storage object and album items are included',()=>{assert.match(app,/message\.kind==='album'/);assert.match(app,/uniqueRecentMedia\(recentSource/)});
test('album previews say photo for photo-only albums',()=>{assert.match(app,/function albumKindLabel\(message\)/);assert.match(app,/return !types\.length\|\|types\.every\(type=>type\.startsWith\('image\/'\)\)\?'Фото'/)});
test('selection mode locks the composer and date marker stays compact below the header',()=>{assert.match(app,/function updateSelectionComposerState\(\)/);assert.match(styles,/top:var\(--date-stick-top,8px\)!important/)});

test('loaded personal conversations are written to the per-account fallback index',()=>{
 assert.match(app,/function mergeDirectChatRows\(\.\.\.sources\)/);
 assert.match(app,/conversations=mergeDirectChatRows\(readDirectChatIndex\(\),conversations,current\?\[current\]:\[\],remoteConversations\)/);
 assert.match(app,/persistDirectChatIndex\(\);conversationLoadError=null;renderLists\(\)/);
});
test('intentional personal-chat removal clears the fallback index',()=>{
 assert.match(app,/function forgetDirectChat\(chatId\)/);
 assert.match(app,/forgetDirectChat\(chat\.id\)/);
});
test('an absent server pin clears stale local state without recreating it',()=>{
 const loader=app.slice(app.indexOf('async function loadPinnedMessage('),app.indexOf('async function setPinnedMessage(',app.indexOf('async function loadPinnedMessage(')));
 assert.match(loader,/else delete pins\[rawKey\]/);
 assert.doesNotMatch(loader,/\.upsert\(/);
});
test('joining from an open community refreshes membership before reopening it',()=>{
 assert.match(app,/await loadCommunities\(true\);activeCommunity=null;await openCommunity\(c\.id\)/);
});
test('date marker follows the measured header and pinned-banner offset',()=>{
 assert.match(app,/dateTop=Math\.max\(4,/);
 assert.match(app,/pinVisible\?Math\.max\(headerBottom,pinRect\.bottom-portRect\.top\)/);
 assert.match(styles,/top:var\(--date-stick-top,8px\)!important/);
});
test('multi-select tray stays in layout and does not cover the composer',()=>{
 assert.match(styles,/position:relative!important;left:auto!important;right:auto!important;bottom:auto!important/);
});

test('an empty membership response preserves already loaded chats even without a local index', async () => {
  const mergeStart = app.indexOf('function mergeDirectChatRows(');
  const mergeEnd = app.indexOf('\nfunction forgetDirectChat(', mergeStart);
  const loadStart = app.indexOf('async function loadConversations(');
  const loadEnd = app.indexOf('\nfunction isConversationUnread(', loadStart);
  const query = { select() { return query; }, eq() { return Promise.resolve({ data: [], error: null }); } };
  const context = vm.createContext({
    window: { __bgConversationLoadSeq: 0 }, user: { id: 'me' }, current: null,
    conversations: [{ id: 'chat-a', person: { name: 'Мария' } }],
    sb: { from() { return query; } }, readDirectChatIndex: () => [],
    recordSupabaseInfo() {}, persistDirectChatIndex() {}, renderLists() {}
  });
  vm.runInContext(app.slice(mergeStart, mergeEnd) + '\n' + app.slice(loadStart, loadEnd) + '\nthis.loadConversations=loadConversations;', context);
  await context.loadConversations();
  assert.equal(context.conversations[0].id, 'chat-a');
});
