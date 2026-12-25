const test = require('node:test');
const assert = require('node:assert/strict');
const { orderChats, movePinned, hasMention, mediaType, uniqueFiles, uniqueRecentMedia } = require('../messenger-model.js');

test('all chat types share a timeline below the explicit pin order', () => {
  const rows = [
    { key: 'chat:a', at: '2026-12-01' }, { key: 'community:b', at: '2026-12-05' },
    { key: 'chat:c', at: '2026-12-03' }, { key: 'community:d', at: '2026-11-01' }
  ];
  assert.deepEqual(orderChats(rows, ['community:d', 'chat:a']).map(row => row.key),
    ['community:d', 'chat:a', 'community:b', 'chat:c']);
  assert.deepEqual(orderChats(rows).map(row => row.key), ['community:b', 'chat:c', 'chat:a', 'community:d']);
  assert.deepEqual(movePinned(['chat:a', 'community:b', 'chat:c'], 'chat:c', 0), ['chat:c', 'chat:a', 'community:b']);
  assert.deepEqual(movePinned(['chat:a'], 'missing', 0), ['chat:a']);
});

test('mentions match whole usernames and do not count email addresses', () => {
  assert.equal(hasMention('Привет, @bobik_1!', 'bobik_1'), true);
  assert.equal(hasMention('@bobik_123', 'bobik_1'), false);
  assert.equal(hasMention('mail@bobik_1', 'bobik_1'), false);
  assert.equal(hasMention('@BOBIK_1', 'bobik_1'), true);
});

test('mobile files with missing MIME types are classified and duplicate selections removed', () => {
  assert.equal(mediaType({ name: 'photo.JPG', type: '' }), 'image/jpeg');
  assert.equal(mediaType({ name: 'clip.mov', type: '' }), 'video/quicktime');
  const file = { name: 'photo.jpg', size: 20, lastModified: 123 };
  assert.equal(uniqueFiles([file, { ...file }, { ...file, lastModified: 124 }]).length, 2);
});

test('recent media collapse copied files while preserving different attachments', () => {
  const files = [
    { path: 'new/1', file_name: 'dog.jpg', file_size: 100, file_mime: 'image/jpeg' },
    { path: 'old/1', file_name: 'dog.jpg', file_size: 100, file_mime: 'image/jpeg' },
    { path: 'new/1', file_name: 'renamed.jpg', file_size: 100, file_mime: 'image/jpeg' },
    { path: 'old/2', file_name: 'dog.jpg', file_size: 200, file_mime: 'image/jpeg' }
  ];
  assert.deepEqual(uniqueRecentMedia(files, f => f.path).map(f => f.path), ['new/1', 'old/2']);
});
