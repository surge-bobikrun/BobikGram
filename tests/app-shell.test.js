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
    html.indexOf('styles.css?v=20261218-design2'),
    html.indexOf('design-tokens.css?v=20261218-design2'),
    html.indexOf('design-system.js?v=20261218-design2'),
    html.indexOf('app.js?v=20261218-design2')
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
});

test('hidden chat list does not get rebuilt for every message event', () => {
  const listRenderer = app.slice(app.indexOf('function renderLists(){'), app.indexOf('\n}', app.indexOf('function renderLists(){')));
  assert.match(listRenderer, /classList\.contains\('conversation-mode'\)/);
  assert.match(app, /classList\.remove\('conversation-mode'\);renderLists\(\);applyWallpaperSettings\(\)/);
});
