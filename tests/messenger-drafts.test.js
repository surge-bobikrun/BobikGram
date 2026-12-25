const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'messenger-drafts.js'), 'utf8');

function createDraftContext(storage = new Map()) {
  let input;
  const context = vm.createContext({
    window: {}, user: { id: 'alice' }, current: { id: 'one' }, activeCommunity: { id: 'group' },
    document: { addEventListener(name, fn) { if (name === 'input') input = fn; } },
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    }
  });
  vm.runInContext(source, context);
  return { context, drafts: context.window.BobikDrafts, input, storage };
}

test('drafts survive reload and remain separate by account and conversation', () => {
  const first = createDraftContext();
  first.input({ target: { id: 'messageInput', value: 'Личный черновик' } });
  first.input({ target: { id: 'communityComposer', value: 'Черновик группы' } });
  const reload = createDraftContext(first.storage);
  assert.equal(reload.drafts.read('alice', 'chat:one'), 'Личный черновик');
  assert.equal(reload.drafts.read('alice', 'community:group'), 'Черновик группы');
  assert.equal(reload.drafts.read('alice', 'chat:two'), '');
  assert.equal(reload.drafts.read('bob', 'chat:one'), '');
  reload.drafts.write('alice', 'chat:one', '');
  assert.equal(createDraftContext(first.storage).drafts.read('alice', 'chat:one'), '');
});

test('a failed send restores its text without discarding a newer draft', () => {
  const { drafts } = createDraftContext();
  drafts.write('alice', 'chat:one', 'Новый текст');
  assert.equal(drafts.merge('alice', 'chat:one', 'Не отправлено'), 'Не отправлено\nНовый текст');
  assert.equal(drafts.merge('alice', 'chat:one', 'Не отправлено'), 'Не отправлено\nНовый текст');
});
