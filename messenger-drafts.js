// Drafts are kept separately for each signed-in account and conversation.
(() => {
  const memory = new Map();
  const key = (owner, scope) => 'bg-draft-v1:' + encodeURIComponent(owner) + ':' + encodeURIComponent(scope);
  function read(owner, scope) {
    if (!owner || !scope) return '';
    const id = key(owner, scope);
    if (memory.has(id)) return memory.get(id);
    try { return localStorage.getItem(id) || ''; } catch (_) { return ''; }
  }
  function write(owner, scope, value) {
    if (!owner || !scope) return;
    const id = key(owner, scope), text = String(value || '');
    memory.set(id, text);
    try { if (text) localStorage.setItem(id, text); else localStorage.removeItem(id); } catch (_) {}
  }
  function merge(owner, scope, value) {
    const previous = String(value || ''), current = read(owner, scope);
    if (!previous || current === previous || current.startsWith(previous + '\n')) return current;
    const combined = current ? previous + '\n' + current : previous;
    write(owner, scope, combined); return combined;
  }
  window.BobikDrafts = { read, write, merge };
  document.addEventListener('input', event => {
    const node = event.target;
    if (!user?.id) return;
    if (node.id === 'messageInput' && current?.id) write(user.id, 'chat:' + current.id, node.value);
    if (node.id === 'communityComposer' && activeCommunity?.id) write(user.id, 'community:' + activeCommunity.id, node.value);
  });
})();
