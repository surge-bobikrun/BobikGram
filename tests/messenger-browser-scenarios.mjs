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
    sb.from = table => {
      let filters = [], order = [], max = Infinity, operation = 'select', payload;
      const q = {
        select() { return q; },
        eq(k, v) { filters.push(r => String(r[k]) === String(v)); return q; },
        neq(k, v) { filters.push(r => String(r[k]) !== String(v)); return q; },
        gt(k, v) { filters.push(r => r[k] > v); return q; },
        lt(k, v) { filters.push(r => r[k] < v); return q; },
        in(k, v) { filters.push(r => v.map(String).includes(String(r[k]))); return q; },
        or() { return q; },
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
          const row = { ...payload, id: String(100 + source.length), created_at: new Date().toISOString(), reactions: {} };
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
  await page.locator('.bubble[data-id="5"] .body').click();
  await page.locator('.glass-popover:not(.is-closing) .bg-more').click();
  assert.ok(await page.locator('.glass-popover:not(.is-closing) .popover-reactions [data-value]:visible').count() > 5);
  await page.locator('.glass-popover:not(.is-closing) .bg-more').click();
  await page.locator('.glass-popover:not(.is-closing) [data-pop-action="reply"]').click();
  await page.locator('#messageInput').fill('Ответ из браузера');
  await page.locator('#sendBtn').click();
  await page.waitForFunction(() => window.__scenarioTables.messages.some(m => m.body === 'Ответ из браузера' && m.reply_to === '5'));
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
  await page.locator('.full-page-layer [data-profile-message]').waitFor();
  await page.evaluate(() => history.back());
  await page.locator('.full-page-layer [data-profile-member="other"]').waitFor();
  await page.evaluate(() => history.back());
  await page.locator('.full-page-layer:not(.is-exiting)').waitFor({ state: 'detached' });
  await page.evaluate(() => $('communityBack').click());
  await list.locator('[data-chat-community="group-a"]').click();
  await page.locator('#communityPinned:not(.hidden)').waitFor();
}
