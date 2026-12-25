// Reconcile the visible timeline after a suspended tab or network outage.
// Keep the reader's position and the composer intact while data is refreshed.
(() => {
  const $id = id => document.getElementById(id);
  let hiddenAt = document.hidden ? Date.now() : 0;
  let timer = 0, running = false, queued = false, retries = 0;
  window.bgTimelineResumePending = false;
  const disconnectedScopes = new Set();
  window.bgTimelineConnectionStatus = (scope, status) => {
    if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) disconnectedScopes.add(scope);
    if (status === 'SUBSCRIBED' && disconnectedScopes.delete(scope)) schedule();
  };
  const visible = node => !!node?.getClientRects().length && !node.closest('.hidden');
  const stampSort = (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) ||
    String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
  function viewportAnchor(root, community) {
    const selector = community ? '[data-community-message]' : '.bubble[data-id]';
    const bounds = root.getBoundingClientRect(), ids = [];
    let anchor = null;
    for (const node of root.querySelectorAll(selector)) {
      const rect = node.getBoundingClientRect();
      if (rect.bottom <= bounds.top + 1) continue;
      if (rect.top >= bounds.bottom) break;
      const id = community ? node.dataset.communityMessage : node.dataset.id;
      if (!id) continue;
      ids.push(String(id));
      if (!anchor) anchor = { id: String(id), offset: rect.top - bounds.top };
    }
    return { anchor, ids, top: root.scrollTop };
  }
  function restoreAnchor(root, community, saved) {
    const selector = community ? '[data-community-message="' : '.bubble[data-id="';
    const node = saved.anchor && root.querySelector(selector + CSS.escape(saved.anchor.id) + '"]');
    if (node) root.scrollTop += node.getBoundingClientRect().top - root.getBoundingClientRect().top - saved.anchor.offset;
    else root.scrollTop = saved.top;
  }
  const positionUpdates = new WeakMap();
  function updateAtPosition(root, community, saved, update) {
    const previous = positionUpdates.get(root);
    const state = { original: previous?.original ?? root.style.overflowAnchor };
    positionUpdates.set(root, state);
    root.style.overflowAnchor = 'none';
    update();
    restoreAnchor(root, community, saved);
    const top = root.scrollTop;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (positionUpdates.get(root) !== state) return;
      if (root.isConnected && Math.abs(root.scrollTop - top) < 2) restoreAnchor(root, community, saved);
      root.style.overflowAnchor = state.original;
      positionUpdates.delete(root);
    }));
  }
  function context() {
    const communityRoot = $id('communityTimeline');
    if (activeCommunity?.id && visible(communityRoot)) return {
      community: true, id: String(activeCommunity.id), root: communityRoot, seq: communityOpenSeq
    };
    const directRoot = $id('messages');
    if (current?.id && $('layout').classList.contains('inchat') && visible(directRoot)) return {
      community: false, id: String(current.id), root: directRoot, seq: directMessageLoadSeq
    };
    return null;
  }
  function sameContext(ctx) {
    const now = context();
    return !!now && now.id === ctx.id && now.community === ctx.community && now.root === ctx.root && now.seq === ctx.seq;
  }
  async function reconnectVisibleChannels() {
    const disconnected = subscription => !!subscription &&
      (['closed', 'errored', 'leaving'].includes(subscription.state) || sb.realtime?.isConnected?.() === false);
    const direct = channel, directId = current?.id;
    if (directId && disconnected(direct)) {
      disconnectedScopes.add('chat:' + directId); channel = null;
      try { await sb.removeChannel(direct); } catch (_) {}
      if (String(current?.id) === String(directId) && !channel) subscribeChat(directId);
    }
    const community = communityPresenceChannel, communityId = activeCommunity?.id;
    if (communityId && disconnected(community)) {
      disconnectedScopes.add('community:' + communityId); communityPresenceChannel = null; communityPresenceId = null;
      try { await sb.removeChannel(community); } catch (_) {}
      if (String(activeCommunity?.id) === String(communityId) && !communityPresenceChannel)
        connectCommunityPresence(communityId, activeCommunity, communityMembers);
    }
    const list = conversationListChannel, owner = String(user?.id || '');
    if (owner && disconnected(list)) {
      conversationListChannel = null; conversationListOwnerId = '';
      try { await sb.removeChannel(list); } catch (_) {}
      if (String(user?.id || '') === owner && !conversationListChannel) subscribeConversationList();
    }
  }
  async function syncVisibleTimeline() {
    const ctx = context(), owner = String(user?.id || '');
    if (!ctx || !owner) return false;
    const { community, id, root } = ctx, rows = community ? communityPosts : messages;
    const saved = viewportAnchor(root, community), visibleIds = new Set(saved.ids);
    const confirmed = rows.filter(m => !m.pending && !m.failed && !m.pinnedContext);
    const check = confirmed.filter((m, i) => i >= confirmed.length - 250 || visibleIds.has(String(m.id)));
    const originals = new Map(check.map(m => [String(m.id), JSON.stringify(m)]));
    const edge = confirmed.at(-1), limit = community ? 250 : 50;
    const field = community ? 'community_id' : 'conversation_id';
    const query = () => sb.from('messages').select('*').eq(field, id);
    const page = edge
      ? query().or('created_at.gt.' + edge.created_at + ',and(created_at.eq.' + edge.created_at + ',id.gt.' + edge.id + ')')
          .order('created_at', { ascending: true }).order('id', { ascending: true }).limit(limit)
      : query().order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit);
    const chunks = [];
    for (let i = 0; i < check.length; i += 100) chunks.push(check.slice(i, i + 100).map(m => m.id));
    const results = await Promise.all([page, ...chunks.map(ids => query().in('id', ids))]);
    const failure = results.find(result => result.error);
    if (failure) throw failure.error;
    if (!sameContext(ctx) || String(user?.id || '') !== owner) return false;
    const added = edge ? (results[0].data || []) : (results[0].data || []).slice().reverse();
    const fresh = new Map(results.slice(1).flatMap(result => result.data || []).map(m => [String(m.id), m]));
    const incoming = [...fresh.values()].filter(row => originals.get(String(row.id)) !== JSON.stringify(row)).concat(added);
    try { await refreshSignedMediaUrls(incoming); } catch (error) { console.warn('Timeline media refresh failed:', error?.message || error); }
    if (!sameContext(ctx) || String(user?.id || '') !== owner) return false;
    const currentRows = community ? communityPosts : messages;
    let changed = false;
    const merged = [];
    for (const row of currentRows) {
      const key = String(row.id), original = originals.get(key);
      // Keep local edits, pending sends and realtime updates made during the request.
      if (!original || JSON.stringify(row) !== original || row.pending || row.failed || row.pinnedContext) { merged.push(row); continue; }
      const next = fresh.get(key);
      if (!next) { changed = true; continue; }
      if (JSON.stringify(row) !== JSON.stringify(next)) { merged.push(next); changed = true; }
      else merged.push(row);
    }
    const known = new Set(merged.map(m => String(m.id)));
    for (const row of added) {
      if (known.has(String(row.id))) continue;
      const pending = merged.findIndex(m => m.pending && String(m.sender) === String(row.sender) && m.body === row.body && m.kind === row.kind);
      if (pending >= 0) merged.splice(pending, 1);
      merged.push(row); known.add(String(row.id)); changed = true;
    }
    const position = viewportAnchor(root, community);
    const update = () => {
      if (community) {
        if (!edge) communityHasOlder = added.length === limit;
        communityHasNewer = !!edge && added.length === limit;
        if (changed) { communityPosts = merged.sort(stampSort); redrawCommunityTimeline(); bindCustomMediaPlayers(root); }
      } else {
        if (!edge) hasMoreMessages = added.length === limit;
        hasNewerMessages = !!edge && added.length === limit;
        if (changed) { messages = merged.sort(stampSort); cacheDirectMessages(id, messages, !hasNewerMessages); renderMessages(); }
      }
    };
    if (changed) updateAtPosition(root, community, position, update); else update();
    return changed;
  }
  async function refreshPin(ctx) {
    const key = ctx.community ? 'community:' + ctx.id : ctx.id;
    if (!await loadPinnedMessage(key) || !sameContext(ctx)) return;
    const pin = settings.pinnedMessages?.[key];
    let rows = ctx.community ? communityPosts : messages, extra = null;
    if (pin && !rows.some(m => String(m.id) === String(pin))) {
      const { data, error } = await sb.from('messages').select('*').eq('id', pin)
        .eq(ctx.community ? 'community_id' : 'conversation_id', ctx.id).maybeSingle();
      if (error) throw error;
      if (data) { extra = { ...data, pinnedContext: true }; try { await refreshSignedMediaUrls([extra]); } catch (_) {} }
    }
    if (!sameContext(ctx)) return;
    rows = ctx.community ? communityPosts : messages;
    const kept = rows.filter(m => !m.pinnedContext || String(m.id) === String(pin));
    const add = extra && !kept.some(m => String(m.id) === String(extra.id));
    if (kept.length !== rows.length || add) {
      const saved = viewportAnchor(ctx.root, ctx.community);
      const updated = add ? [extra, ...kept] : kept;
      if (ctx.community) communityPosts = updated; else { messages = updated; cacheDirectMessages(ctx.id, messages, !hasNewerMessages); }
      updateAtPosition(ctx.root, ctx.community, saved, () => {
        if (ctx.community) { redrawCommunityTimeline(); bindCustomMediaPlayers(ctx.root); } else renderMessages();
      });
    }
    renderPinnedMessage(ctx.community ? 'communityPinned' : 'pinnedBar', key, ctx.community ? communityPosts : messages);
  }
  async function resume() {
    timer = 0;
    if (document.hidden || !user?.id || navigator.onLine === false) { if (!user?.id) window.bgTimelineResumePending = false; return; }
    if (running) { queued = true; return; }
    running = true;
    try {
      const tasks = [syncVisibleTimeline(), reconnectVisibleChannels(), loadConversations(), loadCommunities(true)];
      const ctx = context();
      if (ctx?.community) {
        tasks.push(refreshPin(ctx));
        tasks.push(Promise.resolve(sb.from('community_polls').select('*').eq('community_id', ctx.id)
          .order('created_at', { ascending: false })).then(async result => {
            if (result.error || !sameContext(ctx)) return;
            const polls = result.data || [];
            const previous = JSON.stringify([communityPolls, [...communityPollResultCache]]);
            communityPolls = polls;
            await loadCommunityPollResults(polls);
            if (previous !== JSON.stringify([communityPolls, [...communityPollResultCache]]) && sameContext(ctx)) {
              const saved = viewportAnchor(ctx.root, true);
              updateAtPosition(ctx.root, true, saved, () => { redrawCommunityTimeline(); bindCustomMediaPlayers(ctx.root); });
            }
          }));
      } else if (ctx) {
        tasks.push(refreshPin(ctx));
      }
      const timeline = tasks[0].then(() => {
        retries = 0; window.bgTimelineResumePending = false; document.dispatchEvent(new Event('bg-inbox-changed'));
      }, error => {
        if (retries < 3) { const delay = [2000, 5000, 15000][retries++]; clearTimeout(timer); timer = setTimeout(resume, delay); }
        throw error;
      });
      const results = await Promise.allSettled([timeline, ...tasks.slice(1)]);
      for (const result of results) if (result.status === 'rejected')
        console.warn('Background timeline refresh failed:', result.reason?.message || result.reason);
    } catch (error) { console.warn('Background refresh failed:', error?.message || error); }
    finally { running = false; if (queued) { queued = false; schedule(); } }
  }
  function schedule() { retries = 0; window.bgTimelineResumePending = true; clearTimeout(timer); timer = setTimeout(resume, 100); }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt) schedule();
    hiddenAt = 0;
  });
  window.addEventListener('offline', () => { window.bgTimelineResumePending = true; });
  window.addEventListener('online', schedule);
  window.addEventListener('pageshow', event => { if (event.persisted) schedule(); });
})();
