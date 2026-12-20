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
    html.indexOf('styles.css?v=20261220-theme2'),
    html.indexOf('design-tokens.css?v=20261220-theme2'),
    html.indexOf('design-system.js?v=20261220-theme2'),
    html.indexOf('app.js?v=20261220-theme2')
  ];
  assert.ok(positions.every(position => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('светлая тема включается до первой отрисовки из локального кэша', () => {
  const bootstrap = html.indexOf('bg-appearance-bootstrap-v1');
  assert.ok(bootstrap >= 0 && bootstrap < html.indexOf('styles.css'), 'bootstrap runs before styles can paint the page');
  assert.match(html, /document\.body\.classList\.toggle\('light',mode==='light'\)/);
  assert.match(html, /indexOf\(theme\)<0\)theme='classic'/);
  assert.match(app, /root\.style\.colorScheme=settings\.mode==='light'\?'light':'dark'/);
  assert.match(app, /setAttribute\('content',tokens\?\.bg\|\|'#263744'\)/);
});

test('после OAuth настройки применяются до показа приложения', () => {
  assert.match(html, /id="bootSplash" class="boot-splash hidden"/);
  const boot = app.slice(app.indexOf('async function bootProfile('), app.indexOf('\n}', app.indexOf('async function bootProfile(')));
  assert.ok(boot.indexOf('Promise.allSettled([loadProfile(),loadSettings()])') < boot.indexOf('showApp()'));
  assert.match(app, /function showBootSplash\(\)/);
  assert.match(tokens, /body \.boot-splash\{position:fixed;inset:0/);
});

test('градиент обоев применяется независимо от наличия эмодзи', () => {
  assert.match(app, /let gradient=design\?\.wallpaperGradient\(wallpaperId,mode\)/);
  assert.match(app, /element\.style\.setProperty\('--wallpaper-gradient',gradient\)/);
  assert.match(app, /gradient=design\.wallpaperGradient\(o\[0\],mode\)/);
  assert.match(tokens, /background-size:var\(--wallpaper-tile-size\) var\(--wallpaper-tile-size\),cover!important/);
  assert.match(app, /settings\.colorTheme==='midnight'\|\|!design\?\.COLOR_THEMES/);
});

test('светлая тема переопределяет цветовые токены основных экранов и оверлеев', () => {
  assert.match(tokens, /--bg:#FFFFFF;--surface:#F5F7FA;--surface-2:#EDF0F4/);
  assert.match(tokens, /html body\.light \.bubble:not\(\.mine\)/);
  assert.match(tokens, /html body\.light \.modal,html body\.light \.crop-overlay/);
  assert.match(tokens, /html body\.light \.settings-back/);
  assert.match(tokens, /html body\.light \.profile-username/);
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
