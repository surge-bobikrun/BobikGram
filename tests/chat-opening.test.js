const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = source.indexOf('async function openChat(c)');
const end = source.indexOf('let hasNewerMessages=', start);
const openChatSource = source.slice(start, end);

test('the full application script parses before interaction tests run', () => {
  assert.doesNotThrow(() => new vm.Script(source, { filename: 'app.js' }));
});

test('the app bundle URL changes when a runtime fix is made', () => {
  assert.match(html, /app\.js\?v=20261225-messenger-ux9/);
});

function setup(history) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      const classes = new Set(['hidden']);
      elements.set(id, { classList: {
        add: x => classes.add(x), remove: x => classes.delete(x),
        contains: x => classes.has(x)
      }, innerHTML: '', textContent: '' });
    }
    return elements.get(id);
  };
  const context = vm.createContext({
    $: element, user: { id: 'me' }, current: null, channel: null,
    BobikDrafts: { read: () => '', write() {} }, updateComposerControls() {},
    directMessageLoadSeq: 0, unreadBoundaryId: null, selectedMessageIds: new Set(), hasNewerMessages: false,
    messageCache: new Map(), messageCacheAt: new Map(), messages: [], hasMoreMessages: false,
    presenceBaseText: () => '', setAvatar() {}, renderMessages() {}, renderLists() {}, renderReplyComposer() {},
    loadMessages: history, subscribeChat() { throw new Error('live unavailable'); },
    console: { warn() {}, error() {} }
  });
  vm.runInContext(openChatSource, context);
  return { context, element };
}

test('history opens even when live updates cannot start', async () => {
  let loaded = false;
  const { context, element } = setup(async () => { loaded = true; });
  await context.openChat({ id: 'chat-1', person: { name: 'Friend' } });
  assert.equal(loaded, true);
  assert.equal(element('chatScreen').classList.contains('hidden'), false);
  assert.equal(context.current.id, 'chat-1');
});

test('a history failure leaves a retry control in the open chat', async () => {
  const { context, element } = setup(async () => { throw new Error('offline'); });
  await context.openChat({ id: 'chat-2' });
  assert.match(element('messages').innerHTML, /data-chat-retry/);
  assert.equal(element('chatScreen').classList.contains('hidden'), false);
});
