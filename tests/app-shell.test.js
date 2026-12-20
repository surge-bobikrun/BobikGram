const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tokens = fs.readFileSync(path.join(root, 'design-tokens.css'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('the application loads theme tokens before its main script', () => {
  const positions = [
    html.indexOf('styles.css?v=20261219-layout1'),
    html.indexOf('design-tokens.css?v=20261219-layout1'),
    html.indexOf('design-system.js?v=20261219-layout1'),
    html.indexOf('app.js?v=20261219-layout1')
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
  assert.ok(tokens.includes('body .chat-create-link{'));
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

test('new chat action stays in the chat header without a floating plus button', () => {
  assert.match(html, /class="chat-create-link" id="newChat"[^>]*aria-label="Новое сообщение"/);
  assert.doesNotMatch(html, /new-chat-fab/);
  assert.doesNotMatch(tokens, /new-chat-fab/);
  assert.match(app, /\$\('newChat'\)\.onclick=openNewChatPicker/);
});

test('responsive mode is CSS-only and limited to wide pointer desktops', () => {
  assert.match(styles, /@media \(min-width: 1024px\) and \(hover: hover\) and \(pointer: fine\)/);
  assert.match(styles, /@media \(max-width: 1023px\), \(hover: none\), \(pointer: coarse\)/);
  assert.doesNotMatch(styles, /@media\s*\(min-width:\s*901px\)/);
  assert.doesNotMatch(app, /matchMedia\('\(hover:hover\) and \(min-width:901px\)'\)/);
});

test('shell scroll areas reserve measured header and navigation space', () => {
  assert.match(tokens, /--shell-header-height/);
  assert.match(tokens, /--shell-nav-clearance/);
  assert.match(tokens, /body #app:not\(\.conversation-mode\)>#screen/);
  assert.match(app, /new ResizeObserver\(updateShellGeometry\)/);
  assert.match(tokens, /#chatList\{flex:1 1 0;min-height:0;max-height:none!important\}/);
  assert.match(tokens, /body #settingsBody,body \.settings-categories\{display:grid;gap:var\(--item-gap\)/);
  assert.match(styles, /\.authwrap\{position:relative;box-sizing:border-box;height:100dvh;min-height:100dvh;overflow-x:hidden;overflow-y:auto/);
  assert.match(styles, /body \.app\{position:fixed;inset:0;width:100%;height:100dvh/);
});
