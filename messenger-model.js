(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BobikMessengerModel = api;
})(typeof window === 'undefined' ? globalThis : window, function() {
  const timestamp = value => Number.isFinite(Date.parse(value || '')) ? Date.parse(value) : 0;
  function orderChats(entries, pinnedKeys = []) {
    const positions = new Map(pinnedKeys.map((key, index) => [String(key), index]));
    return entries.map((entry, index) => ({ ...entry, index })).sort((a, b) => {
      const ap = positions.get(String(a.key)), bp = positions.get(String(b.key));
      if (ap !== undefined || bp !== undefined) return (ap ?? Infinity) - (bp ?? Infinity);
      return timestamp(b.at) - timestamp(a.at) || a.index - b.index;
    });
  }
  function movePinned(keys, key, targetIndex) {
    const result = [...new Set(keys.map(String))], from = result.indexOf(String(key));
    if (from < 0) return result;
    result.splice(from, 1);
    result.splice(Math.max(0, Math.min(result.length, targetIndex)), 0, String(key));
    return result;
  }
  function hasMention(text, username) {
    const name = String(username || '').replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{5,32}$/.test(name)) return false;
    return (String(text || '').toLowerCase().match(/(?<![\w@])@[a-z0-9_]+/g) || []).includes('@' + name);
  }
  function mediaType(file) {
    if (file?.type) return String(file.type).toLowerCase();
    const extension = String(file?.name || '').split('.').at(-1).toLowerCase();
    return ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
      heic: 'image/heic', heif: 'image/heif', avif: 'image/avif', mp4: 'video/mp4', mov: 'video/quicktime',
      webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' })[extension] || 'application/octet-stream';
  }
  function uniqueFiles(files) {
    const seen = new Set();
    return files.filter(file => {
      const key = [file.name, file.size, file.lastModified].join('|');
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });
  }
  function uniqueRecentMedia(items, storageKey) {
    const paths = new Set(), descriptions = new Set();
    return items.filter(item => {
      const path = storageKey(item), size = Number(item.file_size);
      const name = String(item.file_name || '').trim().toLowerCase(), type = String(item.file_mime || '').toLowerCase();
      const description = name && size > 0 ? [name, size, type].join('|') : '';
      if ((path && paths.has(path)) || (description && descriptions.has(description))) return false;
      if (path) paths.add(path);
      if (description) descriptions.add(description);
      return true;
    });
  }
  return Object.freeze({ orderChats, movePinned, hasMention, mediaType, uniqueFiles, uniqueRecentMedia });
});
