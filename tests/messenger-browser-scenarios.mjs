import assert from 'node:assert/strict';

// Browser scenarios exercise the real UI with an isolated, in-memory server.
export async function checkMessengerScenarios(page, mobile) {
  await page.evaluate(() => {
    if (fullPage) finishFullPage();
    const now = Date.now(), stamp = n => new Date(now - n * 60000).toISOString();
    const rows = Array.from({ length: 14 }, (_, i) => ({
      id: String(i + 1), conversation_id: 'direct-a', sender: i % 2 ? 'me' : 'other',
      body: 'Сообщение ' + (i + 1), kind: 'text', created_at: stamp(14 - i), reactions: {}
    }));
    const groupRows = Array.from({ length: 8 }, (_, i) => ({
      id: 'g' + i, community_id: 'group-a', sender: i % 2 ? 'me' : 'other', body: 'Групповое сообщение ' + i,
      kind: 'text', author_mode: 'user', created_at: stamp(20 - i), reactions: {}
    }));
    const tables = {
      messages: [...rows, ...groupRows], message_pins: [], user_settings: [],
      public_profiles: [{ id: 'other', name: 'Мария', username: 'maria_test' }],
      communities: [{ id: 'group-a', title: 'Группа', kind: 'group', is_public: true }],
      community_polls: [{ id: 'poll-a', community_id: 'group-a', created_by: 'other', question: 'Куда пойдём?', created_at: stamp(14.5) }],
      community_members: [{ community_id: 'group-a', user_id: 'me', role: 'member', banned: false },
        { community_id: 'group-a', user_id: 'other', role: 'member', banned: false }]
    };
    window.__scenarioTables = tables;
    let nextMessageId = 100;
    sb.from = table => {
      let filters = [], order = [], max = Infinity, operation = 'select', payload;
      const q = {
        select() { return q; },
        eq(k, v) { filters.push(r => String(r[k]) === String(v)); return q; },
        ilike(k, v) { filters.push(r => String(r[k]).toLowerCase() === String(v).replaceAll('\\_', '_').toLowerCase()); return q; },
        neq(k, v) { filters.push(r => String(r[k]) !== String(v)); return q; },
        gt(k, v) { filters.push(r => r[k] > v); return q; },
        lt(k, v) { filters.push(r => r[k] < v); return q; },
        in(k, v) { filters.push(r => v.map(String).includes(String(r[k]))); return q; },
        or(filter) {
          if (filter.startsWith('created_at.gt.')) {
            const timestamp = filter.slice('created_at.gt.'.length).split(',')[0];
            const id = filter.match(/id\.gt\.([^)]+)/)?.[1];
            filters.push(r => Date.parse(r.created_at) > Date.parse(timestamp) ||
              Date.parse(r.created_at) === Date.parse(timestamp) && String(r.id).localeCompare(String(id), undefined, { numeric: true }) > 0);
          }
          return q;
        },
        order(k, opts) { order.push([k, opts?.ascending !== false]); return q; },
        limit(n) { max = n; return q; },
        insert(v) { operation = 'insert'; payload = v; return q; },
        upsert(v, opts) { operation = 'upsert'; payload = v; q.conflict = opts?.onConflict || (table === 'user_settings' ? 'user_id' : 'id'); return q; },
        delete() { operation = 'delete'; return q; },
        maybeSingle() { return Promise.resolve(run(true)); },
        single() { if (table === 'messages' && operation === 'insert' && window.__delayForward) return new Promise(resolve => { window.__releaseForward = () => { window.__delayForward = false; resolve(run(true)); }; }); return Promise.resolve(run(true)); },
        then(resolve, reject) { if (table === 'messages' && operation === 'select' && window.__delayHistory) return new Promise(done => { window.__releaseHistory = () => { window.__delayHistory = false; done(run(false)); }; }).then(resolve, reject); return Promise.resolve(run(false)).then(resolve, reject); }
      };
      function run(single) {
        const source = tables[table] ||= [];
        let selected = source.filter(r => filters.every(f => f(r)));
        if (operation === 'insert') {
          const row = { ...payload, id: String(nextMessageId++), created_at: new Date().toISOString(), reactions: {} };
          source.push(row); selected = [row];
        } else if (operation === 'upsert') {
          const key = q.conflict, index = source.findIndex(r => String(r[key]) === String(payload[key]));
          if (index < 0) source.push({ ...payload }); else source[index] = { ...source[index], ...payload };
          selected = [source[index < 0 ? source.length - 1 : index]];
        } else if (operation === 'delete') {
          for (const row of selected) source.splice(source.indexOf(row), 1);
        }
        if (order.length) selected.sort((a, b) => {
          for (const [k, ascending] of order) {
            const d = String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true });
            if (d) return ascending ? d : -d;
          }
          return 0;
        });
        selected = selected.slice(0, max);
        return { data: single ? selected[0] || null : selected, error: null };
      }
      return q;
    };
    let voted = false;
    const options = () => [{ poll_id: 'poll-a', option_id: 'opt-a', label: 'В парк', vote_count: Number(voted), voted_by_me: voted },
      { poll_id: 'poll-a', option_id: 'opt-b', label: 'Домой', vote_count: 0, voted_by_me: false }];
    sb.rpc = async (name) => {
      if (name === 'cast_community_vote') { voted = !voted; return { data: null, error: null }; }
      if (name === 'community_poll_results_batch' || name === 'community_poll_results') return { data: options(), error: null };
      return { data: null, error: null };
    };
    user = { id: 'me' }; profile = { id: 'me', name: 'Я', username: 'my_test' };
    settings = { pinnedChats: [], pinnedMessages: {}, mode: 'light', wallpaper: 'bobik' };
    conversations = [
      { id: 'direct-a', person: { id: 'other', name: 'Мария', username: 'maria_test' }, last: rows.at(-1), last_read_at: stamp(60) },
      { id: 'direct-b', person: { id: 'other-b', name: 'Алексей' }, last: { body: 'Старое', kind: 'text', created_at: stamp(90) } }
    ];
    myCommunities = [{ id: 'group-a', title: 'Группа', kind: 'group', myRole: 'member', created_at: stamp(120) },
      { id: 'channel-a', title: 'Канал', kind: 'channel', is_public: true }];
    communityLastMessages = new Map([['group-a', groupRows.at(-1)]]);
    communityReadOwnerId = 'me'; communityReadAt = new Map([['group-a', stamp(16)]]);
    current = null; activeCommunity = null; chatListFilter = 'all'; $('chatSearch').value = '';
    showTab('chats'); renderLists();
  });
  const list = page.locator('#chatList');
  assert.deepEqual(await list.locator('[data-chat],[data-chat-community]').evaluateAll(nodes => nodes.map(n => n.dataset.chat || n.dataset.chatCommunity)),
    ['direct-a', 'group-a', 'direct-b']);
  const hold = async locator => {
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox(); assert.ok(box);
    const x = box.x + Math.min(35, box.width / 2), y = box.y + box.height / 2;
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.waitForTimeout(560);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    } else {
      await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(560); await page.mouse.up();
    }
  };
  await hold(list.locator('[data-chat="direct-b"]'));
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="pin"]').click();
  await hold(list.locator('[data-chat-community="group-a"]'));
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="pin"]').click();
  assert.deepEqual(await page.evaluate(() => settings.pinnedChats), ['chat:direct-b', 'community:group-a']);
  await hold(list.locator('[data-chat="direct-b"]'));
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="order"]').click();
  await page.locator('.pin-order-row').first().locator('[data-move]').last().click();
  await page.locator('[data-pin-save]').click();
  await page.waitForFunction(() => window.__scenarioTables.user_settings[0]?.preferences?.pinnedChats?.[0] === 'community:group-a');
  assert.deepEqual(await page.evaluate(() => settings.pinnedChats), ['community:group-a', 'chat:direct-b']);
  await page.locator('.directory-arrow').last().click();
  assert.equal(await page.locator('#peopleSection strong').textContent(), 'Группы');
  assert.ok(await page.locator('.directory-list .chatrow').count());
  await page.locator('.directory-arrow').last().click();
  assert.equal(await page.locator('#peopleSection strong').textContent(), 'Каналы');
  await page.locator('.directory-arrow').first().click(); await page.locator('.directory-arrow').first().click();
  await list.locator('[data-chat="direct-a"]').click();
  try { await page.locator('.bubble[data-id="5"]').waitFor(); } catch (error) {
    console.error('Chat state', await page.evaluate(() => ({ current, messages: messages.map(m => m.id), html: $('messages').innerHTML.slice(0, 1200), toast: $('toast').textContent, app: $('app').className })));
    throw error;
  }
  // Simulate a suspended tab missing a message, an edit and a deletion.
  const simulateResume = async (scope) => {
    const root = scope === 'chat' ? '#messages' : '#communityTimeline';
    const input = scope === 'chat' ? '#messageInput' : '#communityComposer';
    await page.locator(input).fill('Черновик после сна');
    await page.evaluate(async root => {
      const box = document.querySelector(root); box.scrollTop = Math.max(0, box.scrollHeight - box.clientHeight - 180);
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    }, root);
    const before = await page.evaluate(({ scope, root }) => {
      window.__savedResumeLoaders = [loadConversations, loadCommunities];
      loadConversations = async () => true; loadCommunities = async () => true;
      const box = document.querySelector(root);
      const bounds = box.getBoundingClientRect(), selector = scope === 'chat' ? '.bubble[data-id]' : '[data-community-message]';
      const first = [...box.querySelectorAll(selector)].find(node => { const r = node.getBoundingClientRect(); return r.bottom > bounds.top + 1 && r.top < bounds.bottom; });
      const anchor = first ? { id: scope === 'chat' ? first.dataset.id : first.dataset.communityMessage, offset: first.getBoundingClientRect().top - bounds.top } : null;
      const table = window.__scenarioTables.messages, field = scope === 'chat' ? 'conversation_id' : 'community_id';
      const id = scope === 'chat' ? 'direct-a' : 'group-a';
      const edit = scope === 'chat' ? '2' : 'g5', del = scope === 'chat' ? '3' : 'g4', incoming = scope === 'chat' ? '9001' : '9002';
      const editIndex = table.findIndex(m => m.id === edit);
      table[editIndex] = { ...table[editIndex], body: 'Изменено пока вкладка спала' };
      const index = table.findIndex(m => m.id === del); table.splice(index, 1);
      table.push({ id: incoming, [field]: id, sender: 'other', body: 'Пришло во время сна', kind: 'text', created_at: new Date().toISOString(), reactions: {} });
      if (scope === 'chat') {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
      } else window.dispatchEvent(new Event('online'));
      return { edit, del, incoming, anchor };
    }, { scope, root });
    const row = id => scope === 'chat' ? page.locator('.bubble[data-id="' + id + '"]') : page.locator('[data-community-message="' + id + '"]');
    await row(before.incoming).waitFor({ state: 'attached' });
    await page.waitForFunction(() => !window.bgTimelineResumePending);
    assert.match(await row(before.edit).innerText(), /Изменено пока вкладка спала/);
    assert.equal(await row(before.del).count(), 0);
    assert.equal(await page.locator(input).inputValue(), 'Черновик после сна');
    if (before.anchor && before.anchor.id !== before.del && await row(before.anchor.id).count()) {
      const offset = await row(before.anchor.id).evaluate((node, root) => node.getBoundingClientRect().top - document.querySelector(root).getBoundingClientRect().top, root);
      assert.ok(Math.abs(offset - before.anchor.offset) < 4, 'resume should preserve the visible message position (' + before.anchor.offset + ' -> ' + offset + ')');
    }
    if (scope === 'community') {
      await page.evaluate(id => { const table = window.__scenarioTables.messages; table.splice(table.findIndex(m => m.id === id), 1); window.dispatchEvent(new Event('online')); }, before.incoming);
      await row(before.incoming).waitFor({ state: 'detached' });
      await page.waitForFunction(() => !window.bgTimelineResumePending);
    }
    await page.locator(input).fill('');
    await page.evaluate(() => { [loadConversations, loadCommunities] = window.__savedResumeLoaders; delete window.__savedResumeLoaders; });
  };
  await simulateResume('chat');
  await page.evaluate(() => {
    window.__savedResumeLoaders = [loadConversations, loadCommunities];
    loadConversations = async () => true; loadCommunities = async () => true;
    const entry = window.__mockRealtimeChannels.findLast(c => c.name === 'chat-direct-a');
    if (!entry?.channel.reportStatus) throw new Error('Chat subscription missing');
    entry.channel.reportStatus('CHANNEL_ERROR', new Error('Simulated interruption'));
    window.__scenarioTables.messages.push({ id: '9003', conversation_id: 'direct-a', sender: 'other', body: 'После переподключения', kind: 'text', created_at: new Date().toISOString(), reactions: {} });
    entry.channel.reportStatus('SUBSCRIBED');
  });
  await page.locator('.bubble[data-id="9003"]').waitFor();
  await page.waitForFunction(() => !window.bgTimelineResumePending);
  await page.evaluate(() => { [loadConversations, loadCommunities] = window.__savedResumeLoaders; delete window.__savedResumeLoaders; });
  await page.locator('#messageInput').fill('Черновик Марии');
  await page.evaluate(() => $('back').click());
  await list.locator('[data-chat="direct-b"]').click();
  await page.waitForFunction(() => current?.id === 'direct-b');
  assert.equal(await page.locator('#messageInput').inputValue(), '');
  await page.locator('#messageInput').fill('Черновик Алексея');
  await page.evaluate(() => $('back').click());
  await list.locator('[data-chat="direct-a"]').click();
  await page.waitForFunction(() => current?.id === 'direct-a');
  assert.equal(await page.locator('#messageInput').inputValue(), 'Черновик Марии');
  assert.equal(await page.evaluate(() => localStorage.getItem('bg-draft-v1:me:chat%3Adirect-b')), 'Черновик Алексея');
  await page.locator('#messageInput').fill('');
  await page.locator('.bubble[data-id="5"] .body').click();
  await page.locator('.glass-popover:not(.is-closing) .bg-more').click();
  assert.ok(await page.locator('.glass-popover:not(.is-closing) .popover-reactions [data-value]:visible').count() > 5);
  await page.locator('.glass-popover:not(.is-closing) .bg-more').click();
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="reply"]').click();
  await page.locator('#messageInput').fill('Ответ из браузера');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => window.__scenarioTables.messages.some(m => m.body === 'Ответ из браузера' && m.reply_to === '5'));
  await page.locator('#messageInput').fill('Привет @maria_test https://example.org/path, +79991234567 test@example.com');
  await page.locator('#sendBtn').click();
  const smart = page.locator('.bubble .body').filter({ hasText: 'Привет @maria_test' });
  await smart.locator('a[data-mention="maria_test"]').waitFor();
  assert.equal(await smart.locator('a[href="https://example.org/path"]').count(), 1);
  assert.equal(await smart.locator('a[href="tel:+79991234567"]').count(), 1);
  assert.equal(await smart.locator('a[href="mailto:test@example.com"]').count(), 1);
  await smart.locator('a[data-mention="maria_test"]').click();
  await page.locator('.full-page-layer:not(.is-exiting) .person-profile-banner').waitFor();
  await page.evaluate(() => history.back());
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });
  // Exercise the full media preview, retry and album flow through the real UI.
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 900; canvas.height = 600;
    const ctx = canvas.getContext('2d'), sky = ctx.createLinearGradient(0, 0, 0, 600);
    sky.addColorStop(0, '#82b7e5'); sky.addColorStop(1, '#f4dec4');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 900, 600);
    ctx.fillStyle = '#fff1c6'; ctx.beginPath(); ctx.arc(690, 150, 55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#759fa6'; ctx.beginPath(); ctx.moveTo(0, 400); ctx.lineTo(230, 160); ctx.lineTo(480, 400); ctx.lineTo(700, 230); ctx.lineTo(900, 400); ctx.lineTo(900, 600); ctx.lineTo(0, 600); ctx.fill();
    ctx.fillStyle = '#487b81'; ctx.beginPath(); ctx.moveTo(0, 470); ctx.quadraticCurveTo(280, 320, 520, 490); ctx.quadraticCurveTo(730, 370, 900, 450); ctx.lineTo(900, 600); ctx.lineTo(0, 600); ctx.fill();
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await page.route('**/storage/v1/object/sign/chat-media/**', route => route.fulfill({ contentType: 'image/png', body: png }));
  await page.evaluate(() => {
    window.__mediaUploads = { calls: {}, active: 0, maxActive: 0, removed: [] };
    sb.storage = { from: bucket => ({
      async upload(path) {
        const state = window.__mediaUploads, name = path.split('-').at(-1);
        state.calls[name] = (state.calls[name] || 0) + 1;
        state.active++; state.maxActive = Math.max(state.maxActive, state.active);
        await new Promise(resolve => setTimeout(resolve, 100)); state.active--;
        if (name === 'second.png' && state.calls[name] === 1) return { error: new Error('Тестовый сбой загрузки') };
        return { error: null };
      },
      async createSignedUrl(path) { return { data: { signedUrl: location.origin + '/storage/v1/object/sign/' + bucket + '/' + path }, error: null }; },
      async remove(paths) { window.__mediaUploads.removed.push(...paths); return { error: null }; }
    }) };
  });
  await page.locator('#fileInput').setInputFiles([
    { name: 'first.png', mimeType: 'image/png', buffer: png },
    { name: 'second.png', mimeType: 'image/png', buffer: png }
  ]);
  await page.locator('.media-preview-screen').waitFor();
  await page.screenshot({ path: 'artifacts/' + (mobile ? 'phone' : 'desktop') + '-media-preview.png' });
  assert.equal(await page.locator('#mediaPreviewCounter').textContent(), '1 / 2');
  await page.locator('#mediaPreviewNext').click();
  assert.equal(await page.locator('#mediaPreviewCounter').textContent(), '2 / 2');
  await page.locator('#mediaPreviewPrev').click();
  await page.locator('#mediaCaption').fill('Общая подпись альбома');
  await page.locator('#mediaPreviewSend').click();
  await page.locator('#mediaPreviewSend:not([disabled])').waitFor();
  assert.match(await page.locator('#mediaSendProgress').textContent(), /Повтори|повторить/i);
  assert.equal(await page.locator('#mediaQueueProgress').evaluate(p => p.value), 1);
  assert.equal(await page.evaluate(() => window.__scenarioTables.messages.filter(m => m.kind === 'album').length), 0);
  await page.locator('#mediaPreviewSend').click();
  await page.locator('.media-preview-screen').waitFor({ state: 'hidden' });
  const album = await page.evaluate(() => window.__scenarioTables.messages.find(m => m.kind === 'album'));
  assert.ok(album);
  assert.equal(JSON.parse(album.body).caption, 'Общая подпись альбома');
  assert.equal(JSON.parse(album.body).items.length, 2);
  const uploads = await page.evaluate(() => window.__mediaUploads);
  assert.deepEqual(uploads.calls, { 'first.png': 1, 'second.png': 2 });
  assert.ok(uploads.maxActive >= 2);
  await page.locator('.bubble .media-album-item').first().locator('[data-album-open]').click();
  await page.locator('.album-viewer').waitFor();
  await page.locator('[data-album-next]').click();
  assert.equal(await page.locator('[data-album-count]').textContent(), '2 / 2');
  await page.locator('[data-album-close]').click();
  await page.locator('.bubble .body').filter({ hasText: 'Общая подпись альбома' }).click();
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="pin"]').click();
  await page.locator('#pinnedBar:not(.hidden) img.pin-thumb').waitFor();
  assert.equal(await page.locator('#pinnedBar img.pin-thumb').getAttribute('src'), JSON.parse(album.body).items[0].url);
  // Recent media opens the same full-screen caption preview and reuses stored files.
  await page.evaluate(() => {
    const album = messages.find(m => m.kind === 'album');
    messages.push({ ...album, id: 'duplicate-album' });
    openMediaChooser('chat');
    messages = messages.filter(m => m.id !== 'duplicate-album');
  });
  assert.equal(await page.locator('[data-recent-media]').count(), 2);
  await page.locator('[data-recent-media]').nth(0).click();
  await page.locator('[data-recent-media]').nth(1).click();
  await page.locator('#recentMediaSend').click();
  await page.locator('.media-preview-screen').waitFor();
  await page.locator('#mediaCaption').fill('Повторная отправка без загрузки');
  await page.locator('#mediaPreviewSend').click();
  await page.locator('.media-preview-screen').waitFor({ state: 'hidden' });
  const recent = await page.evaluate(() => ({
    albums: window.__scenarioTables.messages.filter(m => m.kind === 'album').map(m => JSON.parse(m.body)),
    uploads: window.__mediaUploads
  }));
  assert.equal(recent.albums.length, 2);
  assert.equal(recent.albums[1].caption, 'Повторная отправка без загрузки');
  assert.deepEqual(recent.uploads.calls, { 'first.png': 1, 'second.png': 2 });
  assert.deepEqual(recent.uploads.removed, []);
  await page.locator('.bubble[data-id="4"] .body').click();
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="forward"]').click();
  await page.evaluate(() => { window.__delayForward = true; });
  await page.locator('[data-forward-target="chat:direct-b"]').click();
  await page.waitForFunction(() => conversations.find(c => c.id === 'direct-b')?.last?.pending === true);
  assert.equal(await page.evaluate(() => conversations.find(c => c.id === 'direct-b').last.body), 'Сообщение 4');
  assert.notEqual(await page.evaluate(() => readDirectChatIndex().find(c => c.id === 'direct-b')?.last?.pending), true);
  await page.evaluate(() => window.__releaseForward());
  await page.waitForFunction(() => conversations.find(c => c.id === 'direct-b')?.last?.pending !== true);
  assert.ok(await page.evaluate(() => window.__scenarioTables.messages.some(m => m.conversation_id === 'direct-b' && m.body === 'Сообщение 4')));
  await page.evaluate(() => { window.__delayHistory = true; window.__historyLoad = loadMessages({ latest: true }); });
  await page.waitForFunction(() => typeof window.__releaseHistory === 'function');
  await page.evaluate(async () => {
    recordDirectMessageChange({ id: 'other-chat-race', conversation_id: 'direct-b', sender: 'me', body: 'Чужой чат', kind: 'text', created_at: new Date().toISOString() });
    window.__releaseHistory(); await window.__historyLoad;
  });
  assert.equal(await page.locator('.bubble[data-id="other-chat-race"]').count(), 0);
  await hold(page.locator('.bubble[data-id="6"]'));

  await page.locator('.bubble[data-id="7"] .body').click();

  assert.ok(await page.locator('#messageInput').isDisabled());
  assert.equal(await page.locator('#messageSelectionBar [data-selection-reply]').count(), 0);
  assert.equal(await page.locator('#messageSelectionBar [data-selection-pin]').count(), 0);
  await page.locator('#messageSelectionBar [data-selection-clear]').click();
  await page.locator('.bubble[data-id="8"] .body').click();
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="pin"]').click();
  await page.locator('#pinnedBar:not(.hidden)').waitFor();
  assert.equal(await page.evaluate(() => window.__scenarioTables.message_pins[0]?.message_id), '8');
  await page.evaluate(() => createDirectPoll());
  await page.locator('.poll-options-editor .field').nth(0).fill('Да');
  await page.locator('.poll-options-editor .field').nth(1).fill('Нет');
  await page.locator('.poll-options-editor .btn').click();
  assert.equal(await page.locator('.poll-option-row').count(), 3);
  await page.locator('.poll-option-row').last().locator('button').click();
  await page.evaluate(() => closeModal());
  await page.waitForTimeout(260);
  await page.screenshot({ path: 'artifacts/' + (mobile ? 'phone' : 'desktop') + '-interactive-chat.png' });
  await page.locator('#chatInfo').click();
  await page.locator('.full-page-layer .direct-info-card').waitFor();
  assert.ok(await page.locator('.full-page-layer .person-profile-banner').count());
  await page.evaluate(() => history.back());
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });
  assert.ok(await page.locator('#chatScreen:not(.hidden)').count());
  await page.evaluate(() => $('back').click());
  await list.locator('[data-chat-community="group-a"]').click();
  await page.locator('[data-community-message="g5"]').waitFor();
  await simulateResume('community');
  await page.locator('#communityComposer').fill('Черновик группы');
  await page.evaluate(() => $('communityBack').click());
  await list.locator('[data-chat-community="group-a"]').click();
  await page.locator('#communityComposer').waitFor();
  assert.equal(await page.locator('#communityComposer').inputValue(), 'Черновик группы');
  await page.locator('#communityComposer').fill('');
  await page.locator('[data-community-poll="poll-a"] [data-vote="opt-a"]').click();
  await page.locator('[data-community-poll="poll-a"] [data-vote="opt-a"].voted').waitFor();
  await page.locator('[data-community-poll="poll-a"] [data-vote="opt-a"]').click();
  await page.waitForFunction(() => !document.querySelector('[data-community-poll="poll-a"] [data-vote="opt-a"].voted'));
  const order = await page.locator('#communityTimeline > [data-community-message],#communityTimeline > [data-community-poll]').evaluateAll(nodes => nodes.map(n => n.dataset.communityMessage || n.dataset.communityPoll));
  assert.ok(order.indexOf('g5') < order.indexOf('poll-a') && order.indexOf('poll-a') < order.indexOf('g6'));
  await page.locator('[data-community-message="g5"] .community-message-content').click();
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="pin"]').click();
  await page.locator('#communityPinned:not(.hidden)').waitFor();
  assert.equal(await page.evaluate(() => window.__scenarioTables.message_pins.find(p => p.community_id === 'group-a')?.message_id), 'g5');
  await hold(page.locator('[data-community-message="g6"]'));
  await page.locator('[data-community-message="g7"] .community-message-content').click();
  assert.equal(await page.locator('#communityMessageSelectionBar [data-selection-pin]').count(), 0);
  assert.ok(await page.locator('#communityComposer').isDisabled());
  await page.locator('#communityMessageSelectionBar [data-selection-clear]').click();
  await page.locator('#communityMain').click();
  await page.locator('.full-page-layer:not(.is-exiting) .person-profile-banner').waitFor();
  await page.locator('[data-profile-member="other"]').click();
  await page.locator('.full-page-layer:not(.is-exiting) [data-profile-message]').waitFor();
  await page.evaluate(() => history.back());
  await page.locator('.full-page-layer [data-profile-member="other"]').waitFor();
  await page.evaluate(() => history.back());
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });
  await page.evaluate(() => $('communityBack').click());
  await list.locator('[data-chat-community="group-a"]').click();
  await page.locator('#communityPinned:not(.hidden)').waitFor();
  await page.evaluate(() => $('communityBack').click());
  await page.locator('.nav [data-tab="settings"]').click();
  await page.locator('[data-settings-category="view"]').click();
  await page.locator('[data-settings-open="wallpaper"]').click();
  await page.locator('.wallpaper-art').first().waitFor();
  await page.evaluate(() => history.back());
  await page.locator('[data-settings-open="wallpaper"]').waitFor();
  await page.locator('[data-settings-back="home"]').click();
  await page.locator('[data-settings-category="chats"]').waitFor();
  await page.locator('[data-settings-category="chats"]').click();
  await page.locator('[data-settings-open="chatPreview"]').click();
  assert.equal(await page.locator('.settings-art-chat').count(), 2);
  await page.screenshot({ path: 'artifacts/' + (mobile ? 'phone' : 'desktop') + '-settings-preview.png' });
  await page.locator('[data-settings-choice="chatPreview"][data-choice-value="off"]').click();
  await page.waitForFunction(() => settings.chatPreview === 'off');
  await page.evaluate(() => history.back());
  await page.locator('[data-settings-open="chatPreview"]').waitFor();
  await page.locator('[data-settings-open="animations"]').click();
  assert.equal(await page.locator('.settings-art-motion').count(), 2);
  await page.locator('[data-settings-back="chats"]').click();
  await page.locator('[data-settings-open="animations"]').waitFor();

  const mentionEvents = await page.evaluate(() => {
    document.dispatchEvent(new Event('bg-inbox-changed'));
    const channel = window.__mockRealtimeChannels.find(c => c.name === 'bg-inbox-activity-me');
    if (!channel) throw new Error('Inbox subscription is missing');
    const send = row => channel.handlers[0]({ eventType: 'INSERT', new: row });
    const base = { sender: 'other', kind: 'text', body: '@my_test привет', created_at: new Date().toISOString() };
    $('toast').textContent = '';
    send({ ...base, id: 'unjoined-mention', community_id: 'unjoined' });
    const unjoined = $('toast').textContent;
    send({ ...base, id: 'joined-mention', community_id: 'group-a' });
    const joined = $('toast').textContent;
    $('toast').textContent = '';
    send({ ...base, id: 'joined-mention', community_id: 'group-a' });
    return { unjoined, joined, repeated: $('toast').textContent };
  });
  assert.deepEqual(mentionEvents, { unjoined: '', joined: 'Тебя упомянули в сообщении', repeated: '' });
  await page.locator('.nav [data-tab="profile"]').click();
  await page.locator('#editProfile').click();
  await page.locator('#eUsername').fill('maria_test');
  await page.locator('#eUsernameHint').filter({ hasText: 'Юзернейм уже занят' }).waitFor();
  await page.locator('#eUsername').fill('fresh_test');
  await page.locator('#eUsernameHint').filter({ hasText: 'Юзернейм свободен' }).waitFor();
  await page.locator('[data-editor-tab="media"]').click();
  await page.locator('#eAvatarPreview').waitFor();
  page.once('dialog', dialog => dialog.accept());
  await page.locator('.full-page-back').click();
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });
  await page.locator('.profile-page').waitFor();

  await page.locator('.nav [data-tab="chats"]').click();
  await list.locator('[data-chat="direct-a"]').click();
  await page.locator('#chatInfo').click();
  await page.locator('#shareDirectContact').click();
  await page.locator('[data-forward-target="chat:direct-b"]').click();
  await page.waitForFunction(() => window.__scenarioTables.messages.some(m => m.conversation_id === 'direct-b' && m.kind === 'contact'));
  await page.locator('.full-page-layer:not(.is-exiting) .full-page-back').click();
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });
  await page.evaluate(() => $('back').click());
  await list.locator('[data-chat="direct-b"]').click();
  try { await page.locator('[data-open-contact="other"]').click(); } catch (error) { console.error('Contact state', await page.evaluate(() => ({ current, messages: messages.map(m => ({id:m.id,kind:m.kind,body:m.body?.slice(0,80)})), table: window.__scenarioTables.messages.filter(m => m.conversation_id === 'direct-b').map(m => ({id:m.id,kind:m.kind,at:m.created_at})), html: $('messages').innerHTML.slice(0,700), pending: window.bgTimelineResumePending }))); throw error; }
  await page.locator('.full-page-layer [data-profile-message]').waitFor();
  assert.match(await page.locator('.full-page-layer:not(.is-exiting)').innerText(), /Мария/);
  await page.locator('.full-page-layer:not(.is-exiting) .full-page-back').click();
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });

}
