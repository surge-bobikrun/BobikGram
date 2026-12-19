const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tokens = fs.readFileSync(path.join(root, 'design-tokens.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('the application loads theme tokens before its main script', () => {
  const positions = [
    html.indexOf('styles.css?v=20261218-design4'),
    html.indexOf('design-tokens.css?v=20261218-design4'),
    html.indexOf('design-system.js?v=20261218-design4'),
    html.indexOf('app.js?v=20261218-design4')
  ];
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('theme styles override the legacy fixed light colors and keep wallpaper layers', () => {
  assert.ok(tokens.includes('html body[data-color-theme] #messages'));
  assert.ok(tokens.includes('html body[data-color-theme] .community-timeline'));
  assert.ok(tokens.includes('html body[data-color-theme] .sidebar'));
  assert.ok(tokens.includes('background-image:var(--wallpaper-image),var(--wallpaper-gradient)!important'));
  assert.ok(tokens.includes('-webkit-tap-highlight-color:transparent'));
  assert.ok(tokens.includes('--wallpaper-image'), 'appearance token registry feeds wallpaper layers');
  assert.ok(tokens.includes('html body .app:not(.conversation-mode)>.layout{position:absolute!important;inset:0!important'), 'mobile chat list extends behind the floating header');
  assert.ok(tokens.includes('#app.tab-chats:not(.conversation-mode) .new-chat-fab{display:grid}'));
});

test('hidden chat list does not get rebuilt for every message event', () => {
  const listRenderer = app.slice(app.indexOf('function renderLists(){'), app.indexOf('\n}', app.indexOf('function renderLists(){')));
  assert.match(listRenderer, /classList\.contains\('conversation-mode'\)/);
  assert.match(app, /classList\.remove\('conversation-mode'\);renderLists\(\);applyWallpaperSettings\(\)/);
});

test('live updates preserve the reader position in direct chats and communities', () => {
  const renderer = app.slice(app.indexOf('function renderMessages(){'), app.indexOf('\n}', app.indexOf('function renderMessages(){')));
  assert.ok(renderer.indexOf('const wasNearBottom=') < renderer.indexOf('box.innerHTML='));
  assert.match(renderer, /if\(wasNearBottom\)box\.scrollTop=box\.scrollHeight/);
  const community = app.slice(app.indexOf('function upsertCommunityPost('), app.indexOf('\n}', app.indexOf('function upsertCommunityPost(')));
  assert.match(community, /if\(wasNearBottom&&isLatest&&!old\)timeline\.scrollTop=timeline\.scrollHeight/);
  assert.match(community, /timeline\.scrollTop\+=nextAnchor\.getBoundingClientRect\(\)\.top-anchorTop/);
  assert.equal(community.split('timeline.scrollTop=timeline.scrollHeight').length - 1, 1);
});

test('new chat entry point is visible only in chat-list mode and opens its picker', () => {
  assert.match(html, /id="newChat"[^>]*aria-label="Новое сообщение"/);
  assert.match(app, /\$\('newChat'\)\.onclick=openNewChatPicker/);
  assert.match(app, /classList\.toggle\('tab-chats',tab==='chats'\)/);
  assert.match(tokens, /#app\.tab-chats:not\(\.conversation-mode\) \.new-chat-fab\{display:grid\}/);
});
