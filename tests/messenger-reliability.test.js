const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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
  assert.match(community, /if\(joined\)await loadPinnedMessage\(key\)/);
  assert.match(community, /if\(joined&&pinnedId&&!communityPosts\.some/);
  assert.match(community, /\.eq\('community_id',id\)\.maybeSingle\(\)/);
});

test('photo and video multi-select is capped at nine and sent as one album message', () => {
  assert.match(app, /if\(files\.length>9\)\{files=files\.slice\(0,9\)/);
  assert.match(app, /const album=\{__bobikAlbum:1,caption,items\}/);
  assert.match(app, /sendMessage\(body,'album'/);
  assert.match(app, /kind:'album'/);
  assert.match(app, /Альбом отправлен одним сообщением/);
});

test('reusing recent media uses a fresh caption instead of the source message body', () => {
  const chooser = app.slice(app.indexOf('function openMediaChooser('), app.indexOf('\nlet mediaPreviewUrls', app.indexOf('function openMediaChooser(')));
  assert.match(chooser, /recentMediaCaption/);
  assert.match(chooser, /sendMessage\(caption,chosen\[0\]\.kind/);
  assert.match(chooser, /__bobikAlbum:1,caption,items/);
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

test('shared contact opens the recipient and profile share opens a chat chooser', () => {
  assert.match(app, /async function openSharedContactMessage\(button,message\)/);
  assert.match(app, /await startChat\(peerId\)/);
  assert.match(app, /\$\('shareDirectContact'\)\.onclick=\(\)=>openForwardChooser/);
});

test('direct chats keep a per-account local index when membership rows are temporarily empty',()=>{assert.match(app,/function directChatIndexKey\(\)/);assert.match(app,/function persistDirectChatIndex\(\)/);assert.match(app,/if\(!ids\.length\)\{recordSupabaseInfo\('Восстановление личных чатов'/);assert.match(app,/conversations=mergeDirectChatRows\(readDirectChatIndex\(\),current\?\[current\]:\[\]\)/)});
test('media composer is a full-screen preview with back, more, arrows, thumbnails and voice action',()=>{for(const token of ['media-preview-screen','mediaPreviewPrev','mediaPreviewNext','mediaPreviewThumbs','mediaPreviewVoice'])assert.ok(app.includes(token));assert.match(styles,/body \.media-preview-dialog\{position:fixed!important;inset:0!important/)});
test('recent media are deduplicated by storage object and album items are included',()=>{assert.match(app,/message\.kind==='album'/);assert.match(app,/seenRecent\.has\(key\)/)});
test('album previews say photo for photo-only albums',()=>{assert.match(app,/function albumKindLabel\(message\)/);assert.match(app,/return !types\.length\|\|types\.every\(type=>type\.startsWith\('image\/'\)\)\?'Фото'/)});
test('selection mode locks the composer and date marker stays compact below the header',()=>{assert.match(app,/function updateSelectionComposerState\(\)/);assert.match(styles,/top:var\(--date-stick-top,8px\)!important/)});

test('loaded personal conversations are written to the per-account fallback index',()=>{
 assert.match(app,/function mergeDirectChatRows\(\.\.\.sources\)/);
 assert.match(app,/conversations=mergeDirectChatRows\(readDirectChatIndex\(\),current\?\[current\]:\[\],remoteConversations\)/);
 assert.match(app,/persistDirectChatIndex\(\);conversationLoadError=null;renderLists\(\)/);
});
test('intentional personal-chat removal clears the fallback index',()=>{
 assert.match(app,/function forgetDirectChat\(chatId\)/);
 assert.match(app,/forgetDirectChat\(chat\.id\)/);
});
test('legacy message pins migrate only when the referenced message still exists',()=>{
 const loader=app.slice(app.indexOf('async function loadPinnedMessage('),app.indexOf('async function setPinnedMessage(',app.indexOf('async function loadPinnedMessage(')));
 assert.match(loader,/legacyMessage\?\.id/);
 assert.match(loader,/\.upsert\(row,\{onConflict:field\}\)/);
});
test('joining from an open community refreshes membership before reopening it',()=>{
 assert.match(app,/await loadCommunities\(true\);activeCommunity=null;await openCommunity\(c\.id\)/);
});
test('date marker follows the measured header and pinned-banner offset',()=>{
 assert.match(app,/dateTop=pinVisible\?Math\.max\(headerBottom\+8,pinRect\.bottom-portRect\.top\+8\):headerBottom\+8/);
 assert.match(styles,/top:var\(--date-stick-top,8px\)!important/);
});
test('multi-select tray stays in layout and does not cover the composer',()=>{
 assert.match(styles,/position:relative!important;left:auto!important;right:auto!important;bottom:auto!important/);
});
