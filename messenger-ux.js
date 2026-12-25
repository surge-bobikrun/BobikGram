// Conversation interactions that are shared by personal chats and communities.
(() => {
  const model = window.BobikMessengerModel;
  const list = $('chatList');
  let pinRevision = 0, press = null, pressTimer = 0, suppressClickUntil = 0;
  const rowKey = row => row?.dataset.chat ? 'chat:' + row.dataset.chat : row?.dataset.chatCommunity ? 'community:' + row.dataset.chatCommunity : '';
  const rowName = key => {
    const [type, id] = key.split(':');
    return type === 'chat' ? conversations.find(c => String(c.id) === id)?.person?.name : myCommunities.find(c => String(c.id) === id)?.title;
  };
  async function savePins(next) {
    const previous = [...(settings.pinnedChats || [])], revision = ++pinRevision;
    settings.pinnedChats = [...new Set(next)];
    renderLists();
    if (await saveSettings()) return true;
    if (revision === pinRevision) { settings.pinnedChats = previous; renderLists(); }
    return false;
  }
  function reorderPins() {
    let keys = [...(settings.pinnedChats || [])];
    if (keys.length < 2) { toast('Закрепи ещё один чат, чтобы изменить порядок.'); return; }
    openModal('<div class="dialog-head"><h3>Порядок закреплённых</h3><button type="button" class="iconbtn" data-pin-cancel aria-label="Закрыть">' + icon('close') + '</button></div><p class="muted">Перетащи строки или используй стрелки.</p><div class="pin-order-list"></div><button type="button" class="btn primary" data-pin-save>Сохранить</button>');
    const host = $('modalContent'), rows = host.querySelector('.pin-order-list');
    const draw = () => {
      rows.innerHTML = keys.map((key, i) => '<div class="pin-order-row" data-key="' + esc(key) + '"><button type="button" class="pin-drag" aria-label="Перетащить">⠿</button><b>' + esc(rowName(key) || 'Чат') + '</b><button type="button" data-move="' + (i - 1) + '" aria-label="Выше" ' + (i === 0 ? 'disabled' : '') + '>↑</button><button type="button" data-move="' + (i + 1) + '" aria-label="Ниже" ' + (i === keys.length - 1 ? 'disabled' : '') + '>↓</button></div>').join('');
    };
    draw();
    host.querySelector('[data-pin-cancel]').onclick = closeModal;
    host.querySelector('[data-pin-save]').onclick = async () => { closeModal(); await savePins(keys); };
    rows.onclick = event => {
      const button = event.target.closest('[data-move]'), row = button?.closest('[data-key]');
      if (!row) return;
      keys = model.movePinned(keys, row.dataset.key, Number(button.dataset.move)); draw();
    };
    let dragging = null;
    rows.onpointerdown = event => {
      const handle = event.target.closest('.pin-drag');
      if (!handle) return;
      dragging = handle.closest('[data-key]').dataset.key;
      handle.setPointerCapture(event.pointerId); event.preventDefault();
      handle.onpointermove = move => {
        const target = document.elementFromPoint(move.clientX, move.clientY)?.closest('.pin-order-row');
        if (!target || !dragging) return;
        const to = keys.indexOf(target.dataset.key);
        if (to >= 0 && keys.indexOf(dragging) !== to) {
          keys = model.movePinned(keys, dragging, to);
          // Keep the captured handle attached while dragging.
          const source = handle.closest('.pin-order-row');
          if (to > [...rows.children].indexOf(source)) target.after(source); else target.before(source);
        }
      };
      handle.onpointerup = handle.onpointercancel = () => { dragging = null; handle.onpointermove = null; draw(); };
    };
  }
  function openPinMenu(row) {
    const key = rowKey(row); if (!key) return;
    const pinned = (settings.pinnedChats || []).includes(key);
    const action = (id, label, name) => '<button type="button" data-pop-action="' + id + '">' + icon(name) + ' ' + label + '</button>';
    openGlassPopover(row, action('pin', pinned ? 'Открепить чат' : 'Закрепить чат', pinned ? 'pinFilled' : 'pin') +
      (pinned && settings.pinnedChats.length > 1 ? action('order', 'Изменить порядок', 'text') : ''), async action => {
      if (action === 'order') { reorderPins(); return; }
      const keys = [...(settings.pinnedChats || [])];
      await savePins(keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key]);
    });
  }
  list.addEventListener('click', event => {
    if (Date.now() < suppressClickUntil) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const button = event.target.closest('[data-pin-chat]');
    if (!button) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const key = button.dataset.pinChat, keys = [...(settings.pinnedChats || [])];
    void savePins(keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key]);
  }, true);
  const stop = () => { clearTimeout(pressTimer); press = null; };
  list.addEventListener('pointerdown', event => {
    suppressClickUntil = 0; stop();
    const row = event.target.closest('[data-chat],[data-chat-community]');
    if (!row || event.button !== 0 || event.target.closest('button,a,input')) return;
    press = { x: event.clientX, y: event.clientY };
    pressTimer = setTimeout(() => {
      if (!press) return;
      suppressClickUntil = Date.now() + 800; openPinMenu(row); press = null;
    }, 480);
  });
  list.addEventListener('pointermove', event => { if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) stop(); });
  ['pointerup','pointercancel','scroll'].forEach(type => list.addEventListener(type, stop, { passive: true }));
  list.addEventListener('contextmenu', event => {
    const row = event.target.closest('[data-chat],[data-chat-community]');
    if (!row) return;
    event.preventDefault(); stop(); openPinMenu(row);
  });

  // One floating date per timeline. The date separators themselves scroll with their messages.
  const overlays = new Map();
  let dateFrame = 0;
  function updateDates() {
    dateFrame = 0;
    const ports = [...document.querySelectorAll('#messages,.community-timeline,.comments-page-list')];
    for (const [port, badge] of overlays) if (!port.isConnected) { badge.remove(); overlays.delete(port); }
    for (const port of ports) {
      const rect = port.getBoundingClientRect();
      let badge = overlays.get(port);
      if (!rect.width || !rect.height || !port.getClientRects().length) { if (badge) badge.hidden = true; continue; }
      const pin = port.parentElement?.querySelector(':scope > .pinned-message:not(.hidden)');
      const pinRect = pin?.getBoundingClientRect();
      const top = Math.max(rect.top, pinRect?.bottom || 0) + 6;
      const days = [...port.querySelectorAll(':scope > .day.glass-date')];
      let label = days[0]?.textContent || '';
      for (const day of days) {
        if (day.getBoundingClientRect().top <= top + 1) label = day.textContent;
        else break;
      }
      if (!badge) {
        badge = document.createElement('div'); badge.className = 'floating-chat-date'; badge.hidden = true;
        badge.setAttribute('aria-hidden', 'true'); document.body.append(badge); overlays.set(port, badge);
      }
      badge.hidden = !label;
      if (!label) continue;
      if (badge.textContent !== label) badge.textContent = label;
      badge.style.left = (rect.left + rect.width / 2) + 'px';
      badge.style.top = top + 'px';
    }
  }
  const scheduleDates = () => { if (!dateFrame) dateFrame = requestAnimationFrame(updateDates); };
  document.addEventListener('scroll', scheduleDates, { capture: true, passive: true });
  window.addEventListener('resize', scheduleDates, { passive: true });
  new MutationObserver(records => {
    if (records.some(record => record.target instanceof Element && record.target.closest('#messages,.community-timeline,.comments-page-list,#pinnedBar,#communityPinned,#screen,#chatScreen'))) scheduleDates();
  }).observe(document.body, { childList: true, subtree: true });
  scheduleDates();

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-album-open]');
    if (!button) return;
    const direct = button.closest('.bubble[data-id]'), community = button.closest('[data-community-message]');
    const message = direct ? messages.find(m => String(m.id) === direct.dataset.id) :
      community ? communityPosts.find(m => String(m.id) === community.dataset.communityMessage) : null;
    const album = parseAlbumPayload(message?.body);
    if (!album?.items?.length) return;
    event.preventDefault(); event.stopImmediatePropagation();
    let index = Number(button.dataset.albumOpen), startX = null;
    openModal('<div class="album-viewer"><header><button class="media-preview-round" type="button" data-album-close aria-label="Назад">' + icon('back') + '</button><b data-album-count></b><span></span></header><div class="album-stage"><button class="media-preview-arrow" type="button" data-album-prev aria-label="Предыдущее">' + icon('back') + '</button><div data-album-current></div><button class="media-preview-arrow" type="button" data-album-next aria-label="Следующее">' + icon('next') + '</button></div><footer data-album-caption></footer></div>');
    const host = $('modalContent'), stage = host.querySelector('.album-stage');
    const draw = () => {
      index = (index + album.items.length) % album.items.length;
      const item = album.items[index], url = httpUrl(item.url), current = host.querySelector('[data-album-current]');
      current.replaceChildren();
      if (url) {
        const media = document.createElement(String(item.type || '').startsWith('video/') ? 'video' : 'img');
        media.src = url;
        if (media.tagName === 'VIDEO') { media.controls = true; media.playsInline = true; }
        else media.alt = item.name || 'Фото';
        current.append(media);
      } else current.textContent = 'Медиа недоступно';
      host.querySelector('[data-album-count]').textContent = (index + 1) + ' / ' + album.items.length;
      host.querySelector('[data-album-caption]').textContent = album.caption || '';
      host.querySelector('[data-album-prev]').disabled = host.querySelector('[data-album-next]').disabled = album.items.length < 2;
    };
    host.querySelector('[data-album-close]').onclick = closeModal;
    host.querySelector('[data-album-prev]').onclick = () => { index--; draw(); };
    host.querySelector('[data-album-next]').onclick = () => { index++; draw(); };
    stage.ontouchstart = e => { startX = e.touches[0]?.clientX ?? null; };
    stage.ontouchend = e => { const dx = (e.changedTouches[0]?.clientX ?? startX) - startX; if (Math.abs(dx) > 45) { index += dx < 0 ? 1 : -1; draw(); } startX = null; };
    draw();
  }, true);

  let usernameTimer = 0, usernameRequest = 0;
  document.addEventListener('input', event => {
    const input = event.target;
    if (!['pUsername', 'eUsername'].includes(input.id)) return;
    const hint = $(input.id === 'pUsername' ? 'pUsernameHint' : 'eUsernameHint');
    if (!hint) return;
    const value = input.value.trim().toLowerCase(), request = ++usernameRequest;
    clearTimeout(usernameTimer);
    if (!/^[a-z0-9_]{5,32}$/.test(value)) return;
    if (value === String(profile?.username || '').toLowerCase()) { hint.textContent = 'Твой текущий юзернейм'; return; }
    hint.textContent = 'Проверяем занятость…';
    usernameTimer = setTimeout(async () => {
      try {
        const { data, error } = await sb.from('public_profiles').select('id').eq('username', value).maybeSingle();
        if (request !== usernameRequest || !hint.isConnected) return;
        hint.className = 'username-hint ' + (error ? 'warning' : data && String(data.id) !== String(user?.id) ? 'warning' : 'valid');
        hint.textContent = error ? 'Проверим при сохранении' : data && String(data.id) !== String(user?.id) ? 'Юзернейм уже занят' : 'Юзернейм свободен';
      } catch { if (request === usernameRequest && hint.isConnected) hint.textContent = 'Проверим при сохранении'; }
    }, 300);
  });

  // The discovery section shares one compact pager across people, groups and channels.
  const directoryHeading = $('peopleSection'), peopleList = $('suggestions');
  if (directoryHeading && peopleList) {
    const categories = ['Люди', 'Группы', 'Каналы'];
    const directory = document.createElement('div');
    directory.className = 'chatlist directory-list'; directory.hidden = true;
    peopleList.after(directory);
    const title = document.createElement('strong');
    const controls = document.createElement('span'); controls.className = 'directory-controls';
    const previous = document.createElement('button'), next = document.createElement('button');
    for (const [button, label, glyph] of [[previous, 'Предыдущий раздел', 'back'], [next, 'Следующий раздел', 'next']]) {
      button.type = 'button'; button.className = 'directory-arrow'; button.setAttribute('aria-label', label); button.innerHTML = icon(glyph, 17);
      controls.append(button);
    }
    directoryHeading.replaceChildren(title, controls); directoryHeading.classList.add('directory-heading');
    let index = 0, fingerprint = '', touchStart = null;
    const draw = () => {
      title.textContent = categories[index];
      const visible = !directoryHeading.classList.contains('hidden') && activeTab === 'chats';
      peopleList.classList.toggle('directory-hidden', index !== 0);
      directory.hidden = !visible || index === 0;
      if (!visible || index === 0) return;
      const rows = myCommunities.filter(c => c.kind === (index === 1 ? 'group' : 'channel')).slice(0, 8);
      const key = JSON.stringify([index, rows.map(c => [c.id, c.title, c.username, c.avatar_url, c.myRole])]);
      if (key === fingerprint) return;
      fingerprint = key; directory.replaceChildren();
      if (!rows.length) {
        const empty = document.createElement('p'); empty.className = 'small muted directory-empty';
        empty.textContent = index === 1 ? 'Пока нет доступных групп.' : 'Пока нет доступных каналов.';
        directory.append(empty); return;
      }
      for (const row of rows) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'chatrow';
        const picture = document.createElement('span'); picture.className = 'avatar'; picture.innerHTML = avatar(row.avatar_url, row.title);
        const meta = document.createElement('span'); meta.className = 'chatmeta';
        const name = document.createElement('span'); name.className = 'chatname'; name.textContent = row.title;
        const detail = document.createElement('span'); detail.className = 'preview'; detail.textContent = row.username ? '@' + row.username : (index === 1 ? 'Группа' : 'Канал');
        meta.append(name, detail); button.append(picture, meta);
        button.onclick = () => void openCommunity(row.id); directory.append(button);
      }
    };
    const change = delta => { index = (index + delta + categories.length) % categories.length; fingerprint = ''; draw(); };
    previous.onclick = () => change(-1); next.onclick = () => change(1);
    directoryHeading.addEventListener('touchstart', e => { touchStart = e.touches[0]?.clientX; }, { passive: true });
    directoryHeading.addEventListener('touchend', e => {
      const dx = (e.changedTouches[0]?.clientX ?? touchStart) - touchStart;
      if (Math.abs(dx) > 45) change(dx < 0 ? 1 : -1);
      touchStart = null;
    }, { passive: true });
    document.addEventListener('bg-inbox-changed', draw);
    new MutationObserver(draw).observe(directoryHeading, { attributes: true, attributeFilter: ['class'] });
    draw();
  }

  // Treat the empty space beside a community message as part of its row.
  let rowTimer = 0, rowStart = null, rowHeldUntil = 0;
  const communityRowAt = (timeline, y) => [...timeline.querySelectorAll('[data-community-message]')].find(row => {
    const rect = row.getBoundingClientRect(); return y >= rect.top && y <= rect.bottom;
  });
  const stopRowPress = () => { clearTimeout(rowTimer); rowStart = null; };
  document.addEventListener('pointerdown', e => {
    rowHeldUntil = 0; stopRowPress();
    const timeline = e.target.closest('.community-timeline');
    if (!timeline || e.target.closest('[data-community-message],button,a,input,textarea,video,audio') || e.button !== 0) return;
    const row = communityRowAt(timeline, e.clientY);
    if (!row || !activeCommunity) return;
    rowStart = { x: e.clientX, y: e.clientY };
    rowTimer = setTimeout(() => {
      if (!rowStart) return;
      rowHeldUntil = Date.now() + 850;
      selectMessageOnLongPress(row.dataset.communityMessage, 'community:' + activeCommunity.id);
    }, 480);
  }, true);
  document.addEventListener('pointermove', e => {
    if (rowStart && Math.hypot(e.clientX - rowStart.x, e.clientY - rowStart.y) > 12) stopRowPress();
  }, true);
  for (const type of ['pointerup', 'pointercancel', 'scroll']) document.addEventListener(type, stopRowPress, true);
  const openCommunityRow = (row, timeline) => {
    const message = communityPosts.find(m => String(m.id) === row.dataset.communityMessage);
    if (!message || !activeCommunity) return;
    const scope = 'community:' + activeCommunity.id;
    if (selectedMessageScope === scope && selectedMessageIds.size) toggleScopedMessageSelection(message.id, scope);
    else openCommunityMessageActions(message, activeCommunity, communityMembers.some(m => String(m.user_id) === String(user?.id) && ['owner','admin'].includes(m.role)), activeCommunity.id, row);
  };
  document.addEventListener('click', e => {
    const timeline = e.target.closest('.community-timeline');
    if (!timeline || e.target.closest('[data-community-message],button,a,input,textarea,video,audio')) return;
    if (Date.now() < rowHeldUntil) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const row = communityRowAt(timeline, e.clientY);
    if (row) { e.preventDefault(); e.stopImmediatePropagation(); openCommunityRow(row, timeline); }
  }, true);
  document.addEventListener('contextmenu', e => {
    const timeline = e.target.closest('.community-timeline');
    if (!timeline || e.target.closest('button,a,input,textarea,video,audio')) return;
    if (!matchMedia('(pointer:fine)').matches) { e.preventDefault(); return; }
    const row = e.target.closest('[data-community-message]') || communityRowAt(timeline, e.clientY);
    if (row) { e.preventDefault(); stopRowPress(); openCommunityRow(row, timeline); }
  }, true);

  // Refresh visible poll results after a reconnect or a missed broadcast.
  let pollRefreshBusy = false;
  async function refreshVisiblePolls() {
    if (document.hidden || pollRefreshBusy || !activeCommunity?.id) return;
    const root = $('communityTimeline');
    if (!root?.getClientRects().length) return;
    const bounds = root.getBoundingClientRect();
    const visible = [...root.querySelectorAll('[data-community-poll]')].filter(card => {
      const rect = card.getBoundingClientRect(); return rect.bottom > bounds.top && rect.top < bounds.bottom;
    });
    if (!visible.length) return;
    pollRefreshBusy = true;
    try { await Promise.all(visible.map(card => refreshCommunityPoll(card.dataset.communityPoll).catch(() => {}))); }
    finally { pollRefreshBusy = false; }
  }
  setInterval(refreshVisiblePolls, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshVisiblePolls(); });

  // Browser Back and the system back gesture return from a conversation to its list.
  let handlingConversationBack = false;
  const rememberConversation = (type, id) => {
    if (!id || fullPage) return;
    const state = history.state && typeof history.state === 'object' ? history.state : {};
    const route = { type, id: String(id), tab: activeTab };
    if (state.bgConversation?.type === type && state.bgConversation?.id === route.id) return;
    if (state.bgConversation) history.replaceState({ ...state, bgConversation: route }, '', location.href);
    else history.pushState({ ...state, bgConversation: route }, '', location.href);
  };
  const previousOpenChat = openChat, previousOpenCommunity = openCommunity;
  openChat = async function(chat) {
    rememberConversation('chat', chat?.id);
    return previousOpenChat.apply(this, arguments);
  };
  openCommunity = async function(id) {
    rememberConversation('community', id);
    return previousOpenCommunity.apply(this, arguments);
  };
  document.addEventListener('click', event => {
    const back = event.target.closest('#back,#communityBack');
    if (!back || handlingConversationBack || fullPage || !history.state?.bgConversation) return;
    event.preventDefault(); event.stopImmediatePropagation(); history.back();
  }, true);
  window.addEventListener('popstate', event => {
    if (fullPage) return;
    const route = event.state?.bgConversation;
    const direct = $('layout').classList.contains('inchat') && current?.id;
    const community = $('screen').classList.contains('community-screen') && activeCommunity?.id;
    if (route && ((route.type === 'chat' && String(direct) === route.id) ||
      (route.type === 'community' && String(community) === route.id))) return;
    if (!direct && !community) {
      if (route) {
        showTab(route.tab || 'chats');
        if (route.type === 'chat') {
          const chat = conversations.find(c => String(c.id) === route.id);
          if (chat) void openChat(chat);
        } else if (route.type === 'community') void openCommunity(route.id);
      }
      return;
    }
    handlingConversationBack = true;
    try {
      if (direct) $('back').click();
      else if (community) returnFromCommunity();
    } finally { handlingConversationBack = false; }
  });
})();
