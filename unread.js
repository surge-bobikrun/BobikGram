// Unread counts use each member's read position, including community conversations.
(() => {
  const model = window.BobikMessengerModel;
  const down = document.createElement('button');
  down.id = 'bgDown'; down.type = 'button'; down.hidden = true;
  down.setAttribute('aria-label', 'К новым сообщениям');
  document.body.append(down);
  let counts = new Map(), channel = null, owner = '', timer = 0, generation = 0, countsReady = false, scheduledAt = 0;
  const seenEvents = new Set(), notifiedIds = new Set();
  let lastSignature = '', positioned = '', activeChat = '', seenAt = 0, scrollFrame = 0;
  const badge = (value, dog = false) => '<span class="bg-badge">' + (dog ? '🐶 ' : '') + (value > 99 ? '99+' : value) + '</span>';
  function paint() {
    document.querySelectorAll('#chatList [data-chat],#chatList [data-chat-community]').forEach(row => {
      const key = row.dataset.chat ? 'chat:' + row.dataset.chat : 'community:' + row.dataset.chatCommunity;
      const count = counts.get(key), html = count?.n ? (count.mentions ? badge(count.mentions, true) : '') + badge(count.n) : '';
      let box = row.querySelector('.bg-badges');
      if (!html) { box?.remove(); row.classList.remove('bg-has-badge'); return; }
      if (!box) { box = document.createElement('span'); box.className = 'bg-badges'; row.append(box); }
      if (box.dataset.value !== html) { box.dataset.value = html; box.innerHTML = html; }
      row.classList.add('bg-has-badge');
    });
  }
  function markers() {
    const direct = conversations.map(c => ({ id: String(c.id), at: c.last_read_at || c.created_at || '1970-01-01T00:00:00.000Z' }));
    const community = myCommunities.filter(c => c.myRole).map(c => ({ id: String(c.id), at: communityReadAt.get(String(c.id)) || c.created_at || '1970-01-01T00:00:00.000Z' }));
    return { direct, community };
  }
  async function fetchCounts(rows, field, prefix, result, request, me) {
    for (let start = 0; start < rows.length; start += 30) {
      const group = rows.slice(start, start + 30);
      const boundaries = new Map(group.map(row => [row.id, Date.parse(row.at) || 0]));
      const filter = group.map(row => 'and(' + field + '.eq.' + row.id + ',created_at.gt.' + new Date(Date.parse(row.at) || 0).toISOString() + ')').join(',');
      let cursor = null;
      do {
        let query = sb.from('messages').select(field + ',id,body,kind,created_at,sender')
          .or(filter).neq('sender', me).eq('deleted', false).order('id', { ascending: false }).limit(500);
        if (cursor !== null) query = query.lt('id', cursor);
        const { data, error } = await query;
        if (request !== generation || String(user?.id) !== me) return;
        if (error) throw error;
        const page = data || [];
        for (const message of page) {
          const id = String(message[field]);
          if (Date.parse(message.created_at) <= boundaries.get(id)) continue;
          const key = prefix + id, count = result.get(key) || { n: 0, mentions: 0 };
          count.n++;
          if (message.kind === 'text' && model.hasMention(message.body, profile?.username)) count.mentions++;
          result.set(key, count);
        }
        cursor = page.length === 500 ? page[page.length - 1].id : null;
      } while (cursor !== null && request === generation);
    }
  }
  async function refresh() {
    const me = String(user?.id || ''); if (!me) return;
    const request = ++generation, result = new Map(), { direct, community } = markers();
    try {
      await Promise.all([
        fetchCounts(direct, 'conversation_id', 'chat:', result, request, me),
        fetchCounts(community, 'community_id', 'community:', result, request, me)
      ]);
      if (request !== generation || String(user?.id) !== me) return;
      counts = result; countsReady = true; paint(); updateDown();
    } catch (error) { console.warn('Unread counts unavailable:', error?.message || error); }
  }
  function later(delay = 250) {
    const now = Date.now(); if (!scheduledAt) scheduledAt = now;
    clearTimeout(timer); timer = setTimeout(() => { scheduledAt = 0; void refresh(); }, Math.max(0, Math.min(delay, 5000 - (now - scheduledAt))));
  }
  function incomingCount(message) {
    if (!countsReady || !message || message.deleted || String(message.sender) === String(user?.id)) return;
    const id = String(message.id); if (seenEvents.has(id)) return;
    seenEvents.add(id); if (seenEvents.size > 1000) seenEvents.delete(seenEvents.values().next().value);
    const direct = message.conversation_id && conversations.find(c => String(c.id) === String(message.conversation_id));
    const community = message.community_id && myCommunities.find(c => c.myRole && String(c.id) === String(message.community_id));
    if (!direct && !community) return;
    const read = direct ? direct.last_read_at || direct.created_at : communityReadAt.get(String(community.id)) || community.created_at;
    if (Date.parse(message.created_at || '') <= (Date.parse(read || '') || 0)) return;
    const key = direct ? 'chat:' + direct.id : 'community:' + community.id, count = counts.get(key) || { n: 0, mentions: 0 };
    counts.set(key, { n: count.n + 1, mentions: count.mentions + Number(message.kind === 'text' && model.hasMention(message.body, profile?.username)) });
    paint(); scheduleDown();
  }
  function notify(payload) {
    const message = payload?.new;
    if (!message || message.deleted || String(message.sender) === String(user?.id) || message.kind !== 'text' || !model.hasMention(message.body, profile?.username)) return;
    const joined = message.conversation_id && conversations.some(c => String(c.id) === String(message.conversation_id)) || message.community_id && myCommunities.some(c => c.myRole && String(c.id) === String(message.community_id));
    const id = String(message.id || ''); if (!joined || !id || notifiedIds.has(id)) return;
    notifiedIds.add(id); if (notifiedIds.size > 1000) notifiedIds.delete(notifiedIds.values().next().value);
    if (document.visibilityState === 'visible') toast('Тебя упомянули в сообщении');
    else if (settings.mentionNotifications === 'on' && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('BobikGram', { body: 'Тебя упомянули в сообщении' }); } catch {}
    }
  }
  function sync() {
    const me = String(user?.id || '');
    if (me !== owner) {
      if (channel) void sb.removeChannel(channel);
      channel = null; owner = me; counts = new Map(); countsReady = false; seenEvents.clear(); notifiedIds.clear(); generation++; lastSignature = ''; positioned = '';
      if (me) channel = sb.channel('bg-inbox-activity-' + me)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, payload => {
          if (payload.eventType === 'INSERT') { notify(payload); incomingCount(payload.new); later(3000); }
          else later();
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'message_pins' }, () => {
          if (current?.id) void refreshDirectPinnedContext(current.id, directMessageLoadSeq, loadPinnedMessage(String(current.id))).then(renderMessages);
          if (activeCommunity?.id) {
            const key = 'community:' + activeCommunity.id;
            void refreshCommunityPinnedContext(activeCommunity.id,communityOpenSeq);
          }
        }).subscribe();
    }
    if (!me) { down.hidden = true; paint(); return; }
    const state = markers(), signature = JSON.stringify([state, profile?.username]);
    if (signature !== lastSignature) { lastSignature = signature; later(); }
    paint();
  }
  let communityPosition = '';
  function updateCommunityDown() {
    const box = $('communityTimeline'), rect = box?.getBoundingClientRect();
    if (!activeCommunity?.id || !rect?.width || !rect?.height || box.closest('.hidden') || fullPage) return false;
    const key = 'community:' + activeCommunity.id, read = Date.parse(communityReadAt.get(String(activeCommunity.id)) || '') || 0;
    const rows = communityPosts.filter(m => !m.pinnedContext);
    const incoming = rows.filter(m => String(m.sender) !== String(user?.id) && Date.parse(m.created_at || '') > read);
    if (communityPosition !== key) {
      communityPosition = key;
      const boundary = read && incoming[0] && box.querySelector('[data-community-message="' + CSS.escape(String(incoming[0].id)) + '"]');
      if (boundary) box.scrollTop += boundary.getBoundingClientRect().top - rect.top - 40;
      else box.scrollTop = box.scrollHeight;
    }
    const away = box.scrollHeight - box.scrollTop - box.clientHeight > 120;
    if (!away && !communityHasNewer) {
      down.hidden = true;
      if (!document.hidden && !window.bgTimelineResumePending && incoming.length) {
        markCommunityRead(activeCommunity.id, rows.at(-1));
        document.dispatchEvent(new Event('bg-inbox-changed'));
      }
      return true;
    }
    down.hidden = false; down.dataset.scope = 'community';
    const visible = [...box.querySelectorAll('[data-community-message]')].reverse().find(row => row.getBoundingClientRect().bottom <= rect.bottom + 1);
    const visibleTime = Date.parse(rows.find(m => String(m.id) === visible?.dataset.communityMessage)?.created_at || '') || read;
    const remaining = incoming.filter(m => Date.parse(m.created_at) > visibleTime);
    const n = communityHasNewer ? Math.max(remaining.length, counts.get(key)?.n || 0) : remaining.length;
    const mentions = remaining.filter(m => model.hasMention(m.body, profile?.username)).length;
    const html = '↓' + (mentions ? badge(mentions, true) : '') + (n ? badge(n) : '');
    if (down.dataset.value !== html) { down.dataset.value = html; down.innerHTML = html; }
    down.style.left = Math.max(rect.left + 8, rect.right - down.offsetWidth - 12) + 'px';
    down.style.top = Math.max(rect.top + 8, rect.bottom - 56) + 'px';
    return true;
  }
  function updateDown() {
    scrollFrame = 0;
    if (updateCommunityDown()) return;
    communityPosition = ''; down.dataset.scope = 'chat';
    const box = $('messages'), rect = box?.getBoundingClientRect();
    const visible = !!user?.id && !!current?.id && !!rect?.width && !!rect?.height && !box.closest('.hidden') && !fullPage;
    if (!visible) { down.hidden = true; positioned = ''; return; }
    if (activeChat !== String(current.id)) { activeChat = String(current.id); positioned = ''; seenAt = 0; }
    const key = String(current.id) + ':' + String(unreadBoundaryId || '');
    const boundary = unreadBoundaryId && box.querySelector('.bubble[data-id="' + CSS.escape(String(unreadBoundaryId)) + '"]');
    if (boundary && positioned !== key) {
      positioned = key;
      seenAt = 0;
      box.scrollTop += boundary.getBoundingClientRect().top - rect.top - 40;
      seenAt = Date.parse(messages.find(m => String(m.id) === String(unreadBoundaryId))?.created_at || '') - 1 || 0;
    }
    if (!document.hidden) {
      const visibleRows = [...box.querySelectorAll('.bubble[data-id]')];
      const lastVisible = visibleRows.reverse().find(row => row.getBoundingClientRect().bottom <= rect.bottom + 1);
      const visibleTime = Date.parse(messages.find(m => String(m.id) === lastVisible?.dataset.id)?.created_at || '') || 0;
      if (visibleTime > seenAt) seenAt = visibleTime;
    }
    const away = box.scrollHeight - box.scrollTop - box.clientHeight > 120;
    down.hidden = !away && !hasNewerMessages;
    if (!away && !hasNewerMessages) {
      seenAt = Date.parse(messages.filter(m => !m.pinnedContext).at(-1)?.created_at || '') || 0;
      if (unreadBoundaryId && positioned === key) unreadBoundaryId = null;
      const lastIncoming = messages.find(m => !m.pinnedContext && String(m.sender) !== String(user.id) && Date.parse(m.created_at || '') > (Date.parse(current.last_read_at || current.created_at || '') || 0));
      if (!document.hidden && !window.bgTimelineResumePending && lastIncoming) { markCurrentConversationRead(current.id); document.dispatchEvent(new Event('bg-inbox-changed')); }
      return;
    }
    const loadedUnread = messages.filter(m => !m.pinnedContext && String(m.sender) !== String(user.id) && Date.parse(m.created_at) > seenAt).length;
    const n = hasNewerMessages ? Math.max(loadedUnread, counts.get('chat:' + current.id)?.n || 0) : loadedUnread;
    const mentions = messages.filter(m => !m.pinnedContext && String(m.sender) !== String(user.id) && Date.parse(m.created_at) > seenAt && model.hasMention(m.body, profile?.username)).length;
    const html = '↓' + (mentions ? badge(mentions, true) : '') + (n ? badge(n) : '');
    if (down.dataset.value !== html) { down.dataset.value = html; down.innerHTML = html; }
    down.style.left = Math.max(rect.left + 8, rect.right - down.offsetWidth - 12) + 'px';
    down.style.top = Math.max(rect.top + 8, rect.bottom - 56) + 'px';
  }
  const scheduleDown = () => { if (!scrollFrame) scrollFrame = requestAnimationFrame(updateDown); };
  down.onclick = () => {
    if (down.dataset.scope === 'community') {
      if (communityHasNewer) { void loadCommunityPage('newer'); return; }
      const box = $('communityTimeline');
      box?.scrollTo({ top: box.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    if (hasNewerMessages) { void loadMessages({ latest: true }); return; }
    $('messages')?.scrollTo({ top: $('messages').scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  document.addEventListener('bg-community-timeline-ready', () => { communityPosition = ''; scheduleDown(); });
  document.addEventListener('bg-community-timeline-changed', scheduleDown);
  document.addEventListener('bg-inbox-changed', () => { sync(); scheduleDown(); });
  document.addEventListener('scroll', scheduleDown, { capture: true, passive: true });
  window.addEventListener('resize', scheduleDown, { passive: true });
  window.addEventListener('pageshow', () => { sync(); later(); scheduleDown(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); later(); scheduleDown(); } });
  new MutationObserver(() => { paint(); }).observe($('chatList'), { childList: true });
  new MutationObserver(scheduleDown).observe($('messages'), { childList: true });
  sync();
})();
