const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const helpers = source.slice(source.indexOf('async function compressPhotoForSending('), source.indexOf('function openMediaPreview('));

function loadHelpers(overrides = {}) {
  const context = vm.createContext({ File, ...overrides });
  vm.runInContext(helpers + '\nthis.compress = compressPhotoForSending; this.prepare = preparePhotoUpload;', context);
  return context;
}

test('small images and animated formats are passed through', async () => {
  const { compress } = loadHelpers();
  const small = new File(['image'], 'photo.jpg', { type: 'image/jpeg' });
  const gif = new File([new Uint8Array(1024 * 1024)], 'animation.gif', { type: 'image/gif' });
  assert.equal(await compress(small), small);
  assert.equal(await compress(gif), gif);
});

test('large photos are resized and use the smaller result', async () => {
  let closed = false;
  const canvas = {
    getContext: () => ({ drawImage() {} }),
    toBlob: callback => callback(new Blob(['compressed'], { type: 'image/jpeg' }))
  };
  const { compress } = loadHelpers({
    createImageBitmap: async () => ({ width: 4000, height: 2000, close() { closed = true; } }),
    document: { createElement: () => canvas }
  });
  const original = new File([new Uint8Array(2 * 1024 * 1024)], 'photo.jpg', { type: 'image/jpeg' });
  const result = await compress(original);
  assert.equal(canvas.width, 1920);
  assert.equal(canvas.height, 960);
  assert.ok(result.size < original.size);
  assert.equal(result.name, original.name);
  assert.equal(closed, true);
});

test('failed image decoding preserves the original file', async () => {
  const { compress } = loadHelpers({ createImageBitmap: async () => { throw new Error('decode'); } });
  const original = new File([new Uint8Array(1024 * 1024)], 'photo.jpg', { type: 'image/jpeg' });
  assert.equal(await compress(original), original);
});
