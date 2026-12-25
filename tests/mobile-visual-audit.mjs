import assert from 'node:assert/strict';
import { checkMessengerScenarios } from './messenger-browser-scenarios.mjs';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium } from 'playwright';

const baseUrl = 'http://127.0.0.1:4173';
const root = fileURLToPath(new URL('../', import.meta.url));
const files = new Map(['index.html','app.js','unread.js','select.js','extras.js','profile-save-guard.js','design-system.js','supabase-debug-start.js','styles.css','design-tokens.css','wallpaper-dogs.svg','messenger-ux.js','messenger-drafts.js','messenger-resume.js','messenger-model.js','messenger-ux.css'].map(name => [name, name.endsWith('.html') ? 'text/html' : name.endsWith('.css') ? 'text/css' : name.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript']));
const server = createServer(async (request, response) => {
  const name = new URL(request.url || '/', baseUrl).pathname.slice(1) || 'index.html';
  if (!files.has(name)) { response.writeHead(404).end(); return; }
  try { response.writeHead(200, { 'content-type': files.get(name) + '; charset=utf-8' }); response.end(await readFile(join(root, name))); }
  catch { response.end(); }
});
const failures = [];
const results = [];
const viewports = [
  { name: 'phone-320x720', width: 320, height: 720, mobile: true },
  { name: 'phone-360x800', width: 360, height: 800, mobile: true },
  { name: 'phone-390x844', width: 390, height: 844, mobile: true },
  { name: 'phone-430x932', width: 430, height: 932, mobile: true },
  { name: 'phone-landscape-844x390', width: 844, height: 390, mobile: true },
  { name: 'tablet-768x1024', width: 768, height: 1024, mobile: true },
  { name: 'tablet-wide-touch-1024x768', width: 1024, height: 768, mobile: true },
  { name: 'desktop-1024x768', width: 1024, height: 768, mobile: false },
  { name: 'desktop-1365x900', width: 1365, height: 900, mobile: false }
];

const chatRows = Array.from({ length: 18 }, (_, i) => `
  <div class="chatrow" role="button" tabindex="0">
    <div class="avatar">${['А','М','И','С','Д'][i % 5]}</div>
    <div class="chatmeta"><div class="chatline"><span class="chatname">${['Александр','Мария','Илья','София','Даниил'][i % 5]} ${i + 1}</span><span class="chat-time">12:4${i % 10}</span></div>
    <div class="preview">Последнее сообщение в переписке, пример текста</div></div>
  </div>`).join('');
const peopleRows = Array.from({ length: 12 }, (_, i) => `
  <button class="chatrow" type="button"><div class="avatar">${['Н','В','К','Е'][i % 4]}</div>
  <div class="chatmeta"><div class="chatname">Новый пользователь ${i + 1}</div><div class="preview">🐶 @user${i + 1}</div></div>
  </button>`).join('');

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try { const response = await fetch(baseUrl); if (response.ok) return; } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error('Local preview server did not start');
}

async function preparePage(page) {
  await page.route('https://cdn.jsdelivr.net/**', route => route.abort());
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.route('https://*.supabase.co/**', route => route.abort());
  await page.addInitScript(() => {
    window.__mockRealtimeChannels = [];
    window.supabase = {
      createClient: () => ({
        auth: {
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          getSession: async () => ({ data: { session: null }, error: null })
        },
        channel: name => {
          const handlers = [];
          const channel = {
            on: (event, filter, callback) => { if (event === 'postgres_changes') handlers.push(callback); return channel; },
            subscribe: callback => { channel.reportStatus = callback; callback?.('SUBSCRIBED'); return channel; },
            track: async () => {},
            presenceState: () => ({})
          };
          window.__mockRealtimeChannels.push({ name, handlers, channel });
          return channel;
        },
        removeChannel: async () => ({ status: 'ok' })
      })
    };
  });
  await page.goto(baseUrl + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(350);
  await page.evaluate(({ chatRows, peopleRows }) => {
    document.getElementById('auth')?.classList.add('hidden');
    document.getElementById('bootSplash')?.classList.add('hidden');
    const app = document.getElementById('app');
    app?.classList.remove('hidden', 'conversation-mode');
    document.getElementById('layout')?.classList.remove('hidden', 'inchat');
    document.getElementById('screen')?.classList.add('hidden');
    document.getElementById('chatList').innerHTML = chatRows;
    document.getElementById('suggestions').innerHTML = peopleRows;
    document.getElementById('peopleSection').classList.remove('hidden');
    document.getElementById('suggestions').classList.remove('hidden');
    document.getElementById('chatCount').textContent = '18';
  }, { chatRows, peopleRows });
}

async function checkViewport(browser, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    isMobile: viewport.mobile,
    hasTouch: viewport.mobile
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.setDefaultNavigationTimeout(10000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await preparePage(page);

  const chatMetrics = await page.evaluate(() => {
    const sidebar = document.querySelector('.sidebar');
    const people = document.getElementById('peopleSection');
    const nav = document.querySelector('.nav');
    const navRect = nav.getBoundingClientRect();
    const headerRect = document.getElementById('appTop').getBoundingClientRect();
    const sidebarRect = sidebar.getBoundingClientRect();
    return {
      viewportWidth: innerWidth,
      viewportHeight: innerHeight,
      documentWidth: document.documentElement.scrollWidth,
      sidebarClientHeight: sidebar.clientHeight,
      sidebarScrollHeight: sidebar.scrollHeight,
      peopleVisible: !!people && getComputedStyle(people).display !== 'none',
      navVisible: navRect.width > 0 && navRect.height > 0 && navRect.bottom <= innerHeight + 1,
      navPosition: getComputedStyle(nav).position,
      navFlexDirection: getComputedStyle(nav).flexDirection,
      navLeft: navRect.left,
      navRight: navRect.right,
      navTop: navRect.top,
      navBottom: navRect.bottom,
      headerLeft: headerRect.left,
      headerRight: headerRect.right,
      headerWidth: headerRect.width,
      sidebarLeft: sidebarRect.left,
      sidebarRight: sidebarRect.right,
      chatListScrollHeight: document.getElementById('chatList').scrollHeight,
      peopleTop: people.getBoundingClientRect().top
    };
  });
  assert.ok(chatMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on chats (${chatMetrics.documentWidth}px)`);
  assert.ok(chatMetrics.peopleVisible, `${viewport.name}: people section is hidden`);
  assert.ok(chatMetrics.navVisible, `${viewport.name}: bottom/side navigation is outside viewport`);
  assert.ok(chatMetrics.headerLeft <= 1 && chatMetrics.headerRight >= viewport.width - 1, `${viewport.name}: header is not edge-to-edge`);
  if (viewport.mobile) {
    assert.ok(chatMetrics.sidebarScrollHeight > chatMetrics.sidebarClientHeight, `${viewport.name}: sidebar is not the shared scroll container`);
    assert.equal(chatMetrics.navPosition, 'fixed', `${viewport.name}: mobile navigation is not fixed`);
    assert.equal(chatMetrics.navFlexDirection, 'row', `${viewport.name}: mobile navigation is not horizontal`);
    assert.ok(chatMetrics.navLeft >= -1 && chatMetrics.navRight <= viewport.width + 1, `${viewport.name}: mobile navigation exceeds viewport width`);
    assert.ok(chatMetrics.sidebarLeft <= 1 && chatMetrics.sidebarRight >= viewport.width - 1, `${viewport.name}: sidebar is not full-width`);
    await page.evaluate(() => { const el = document.querySelector('.sidebar'); el.scrollTop = el.scrollHeight; });
    const scrollTop = await page.locator('.sidebar').evaluate(el => el.scrollTop);
    assert.ok(scrollTop > 0, `${viewport.name}: sidebar cannot scroll`);
  } else {
    assert.equal(chatMetrics.navPosition, 'fixed', `${viewport.name}: desktop side navigation is not fixed`);
    assert.equal(chatMetrics.navFlexDirection, 'column', `${viewport.name}: desktop navigation must be a vertical side rail`);
    assert.ok(chatMetrics.navLeft >= 0 && chatMetrics.navRight < viewport.width * .15, `${viewport.name}: desktop side rail is not on the left edge`);
    assert.ok(Math.abs((chatMetrics.navTop + chatMetrics.navBottom) / 2 - viewport.height / 2) < 3, `${viewport.name}: desktop side rail is not vertically centered`);
    assert.ok(chatMetrics.sidebarLeft >= chatMetrics.navRight + 8, `${viewport.name}: chat content overlaps the desktop side rail`);
  }

  await page.evaluate(() => document.getElementById('searchOpenBtn').click());
  await page.waitForTimeout(80);
  const searchOpened = await page.evaluate(() => ({
    expanded: document.getElementById('searchOpenBtn').getAttribute('aria-expanded'),
    width: document.getElementById('topSearch').getBoundingClientRect().width
  }));
  assert.equal(searchOpened.expanded, 'true', `${viewport.name}: search button did not open search`);
  assert.ok(searchOpened.width > 40, `${viewport.name}: search field did not expand`);
  await page.evaluate(() => document.getElementById('topSearchClose').click());
  await page.waitForTimeout(80);
  const searchClosed = await page.locator('#searchOpenBtn').getAttribute('aria-expanded');
  assert.equal(searchClosed, 'false', `${viewport.name}: search button did not close search`);
  await page.evaluate(({ chatRows, peopleRows }) => {
    document.getElementById('chatList').innerHTML = chatRows;
    document.getElementById('suggestions').innerHTML = peopleRows;
    document.getElementById('peopleSection').classList.remove('hidden');
    document.getElementById('suggestions').classList.remove('hidden');
    document.getElementById('chatCount').textContent = '18';
  }, { chatRows, peopleRows });

  await page.evaluate(() => { document.querySelector('.sidebar').scrollTop = 0; });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `artifacts/${viewport.name}-chats-top.png`, fullPage: true });
  await page.evaluate(() => { const el = document.querySelector('.sidebar'); el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `artifacts/${viewport.name}-chats-bottom.png`, fullPage: true });



  if (viewport.mobile) {
    await page.evaluate(() => {
      const app = document.getElementById('app');
      const layout = document.getElementById('layout');
      app.classList.add('conversation-mode');
      layout.classList.add('inchat');
      document.getElementById('welcome').classList.add('hidden');
      document.getElementById('chatScreen').classList.remove('hidden');
      document.getElementById('messages').innerHTML = Array.from({ length: 36 }, (_, i) =>
        '<div class="bubble ' + (i % 3 === 0 ? 'mine' : '') + '"><span>Тестовое сообщение для проверки прокрутки и компоновки экрана чата ' + (i + 1) + '</span></div>'
      ).join('');
    });
    const conversationMetrics = await page.evaluate(() => {
      const chat = document.getElementById('chatScreen');
      const view = document.getElementById('main');
      const messages = document.getElementById('messages');
      const composer = document.querySelector('.composer');
      const nav = document.querySelector('.nav');
      return {
        documentWidth: document.documentElement.scrollWidth,
        chatWidth: chat.getBoundingClientRect().width,
        viewWidth: view.getBoundingClientRect().width,
        messagesClientHeight: messages.clientHeight,
        messagesScrollHeight: messages.scrollHeight,
        composerVisible: composer.getBoundingClientRect().height > 0,
        navOpacity: getComputedStyle(nav).opacity,
        navVisibility: getComputedStyle(nav).visibility
      };
    });
    assert.ok(conversationMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow in direct conversation`);
    assert.ok(conversationMetrics.chatWidth >= viewport.width - 1 && conversationMetrics.viewWidth >= viewport.width - 1, `${viewport.name}: direct conversation is not full-width`);
    assert.ok(conversationMetrics.messagesScrollHeight > conversationMetrics.messagesClientHeight, `${viewport.name}: messages area does not scroll`);
    assert.ok(conversationMetrics.composerVisible, `${viewport.name}: message composer is not visible`);
    assert.equal(conversationMetrics.navVisibility, 'hidden', `${viewport.name}: bottom navigation should hide inside a direct conversation`);
    await page.screenshot({ path: `artifacts/${viewport.name}-conversation.png`, fullPage: true });
    await page.evaluate(() => {
      document.getElementById('app').classList.remove('conversation-mode');
      document.getElementById('layout').classList.remove('inchat');
      document.getElementById('chatScreen').classList.add('hidden');
      document.getElementById('welcome').classList.remove('hidden');
    });
  }

  await page.evaluate(() => {
    profile = { name: 'Тестовый пользователь', username: 'audit_user', bio: 'Профиль для проверки адаптивной вёрстки', avatar_url: null, banner_url: null, bio_image_url: null, badge: '', featured_community_id: null };
    myCommunities = [];
    window.showTab('profile');
  });
  const profileMetrics = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    profileWidth: document.querySelector('.profile-page')?.getBoundingClientRect().width || 0,
    screenWidth: document.getElementById('screen').getBoundingClientRect().width,
    avatarFallback: !!document.querySelector('.profile-avatar-large .dog-face'),
    avatarImageCount: document.querySelectorAll('.profile-avatar-large img').length,
    emptyAvatarUrl: httpUrl(null)
  }));
  assert.ok(profileMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on profile`);
  assert.ok(profileMetrics.profileWidth > 0 && profileMetrics.profileWidth <= profileMetrics.screenWidth + 1, `${viewport.name}: profile content exceeds screen width`);
  assert.ok(profileMetrics.avatarFallback && profileMetrics.avatarImageCount === 0 && profileMetrics.emptyAvatarUrl === '', `${viewport.name}: empty profile avatar does not use the built-in fallback`);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `artifacts/${viewport.name}-profile.png`, fullPage: true });
  if (viewport.mobile) {
    await page.evaluate(() => {
      const screen = document.getElementById('screen');
      screen.scrollTop = screen.scrollHeight;
    });
    const profileBottomMetrics = await page.evaluate(() => {
      const screen = document.getElementById('screen');
      const section = document.querySelector('.owned-section');
      const nav = document.querySelector('.nav').getBoundingClientRect();
      const sectionRect = section.getBoundingClientRect();
      return {
        scrollTop: screen.scrollTop,
        maxScrollTop: screen.scrollHeight - screen.clientHeight,
        sectionBottom: sectionRect.bottom,
        navTop: nav.top
      };
    });
    assert.ok(profileBottomMetrics.scrollTop >= profileBottomMetrics.maxScrollTop - 1, `${viewport.name}: profile page cannot reach its bottom`);
    assert.ok(profileBottomMetrics.sectionBottom <= profileBottomMetrics.navTop + 1, `${viewport.name}: profile content is hidden behind bottom navigation`);
    await page.screenshot({ path: `artifacts/${viewport.name}-profile-bottom.png`, fullPage: true });
  }

  await page.evaluate(() => window.showTab('settings'));
  const settingsMetrics = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    screenWidth: document.getElementById('screen').getBoundingClientRect().width,
    settingsWidth: document.querySelector('.settings-page').getBoundingClientRect().width,
    categoryCount: document.querySelectorAll('.settings-category').length,
    avatarFallback: !!document.querySelector('.settings-user-avatar .dog-face'),
    navVisible: document.querySelector('.nav').getBoundingClientRect().bottom <= innerHeight + 1
  }));
  assert.ok(settingsMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on settings (${settingsMetrics.documentWidth}px)`);
  assert.ok(settingsMetrics.settingsWidth <= settingsMetrics.screenWidth + 1, `${viewport.name}: settings content exceeds screen width`);
  assert.equal(settingsMetrics.categoryCount, 5, `${viewport.name}: real settings categories did not render`);
  assert.ok(settingsMetrics.avatarFallback, `${viewport.name}: settings avatar fallback is missing`);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `artifacts/${viewport.name}-settings.png`, fullPage: true });

  await page.evaluate(() => window.showTab('communities'));
  await page.waitForSelector('.community-page .community-filter-row', { timeout: 5000 });
  const communityMetrics = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    communityWidth: document.querySelector('.community-page').getBoundingClientRect().width,
    screenWidth: document.getElementById('screen').getBoundingClientRect().width,
    hasSearch: !!document.querySelector('.community-search input'),
    filterCount: document.querySelectorAll('.community-filter-row [data-ct]').length,
    hasCreate: !!document.getElementById('createCommunity'),
    hasRealContent: !!document.getElementById('communityContent')
  }));
  assert.ok(communityMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on communities (${communityMetrics.documentWidth}px)`);
  assert.ok(communityMetrics.communityWidth > 0 && communityMetrics.communityWidth <= communityMetrics.screenWidth + 1, `${viewport.name}: community page exceeds screen width`);
  assert.ok(communityMetrics.hasSearch && communityMetrics.filterCount === 4 && communityMetrics.hasCreate && communityMetrics.hasRealContent, `${viewport.name}: real community screen did not render its controls`);
  await page.waitForTimeout(450);
  await page.screenshot({ path: `artifacts/${viewport.name}-communities.png`, fullPage: true });

  const messengerMetrics = await page.evaluate(async () => {
    const currentBefore = current;
    sb.from = table => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: '123e4567-e89b-42d3-a456-426614174000', name: 'Мария Петрова', username: 'maria_test', bio: 'Проверочное описание собеседника', avatar_url: null, badge: 'Проверенный профиль', channel: null, show_online: false, last_seen: null }, error: null }) }) }) });
    const id = '123e4567-e89b-42d3-a456-426614174000';
    current = { id: 'audit-direct-chat', person: {
      id, name: 'Мария Петрова', username: 'maria_test', bio: 'Проверочное описание собеседника',
      avatar_url: null, badge: 'Проверенный профиль', channel: null
    }};
    await openDirectProfile();
    const card = document.querySelector('.direct-info-card');
    const result = {
      atPrefixMatches: matchesPersonSearch({ name: 'Мария Петрова', username: 'maria_test' }, '@MARIA_TEST'),
      underscoreMatches: matchesPersonSearch({ name: 'Мария Петрова', username: 'maria_test' }, 'maria_test'),
      escapedHandle: escapeIlikePattern('maria_test%'),
      scalarRpcId: normalizeDirectConversationId(id),
      objectRpcId: normalizeDirectConversationId({ conversation_id: id }),
      nameVisible: !!card?.querySelector('.direct-info-hero h2')?.textContent.includes('Мария Петрова'),
      usernameVisible: !!card?.querySelector('.profile-username-card')?.textContent.includes('@maria_test'),
      bioVisible: !!card?.textContent.includes('Проверочное описание собеседника'),
      badgeVisible: !!card?.textContent.includes('Проверенный профиль')
    };
    current = currentBefore;
    return result;
  });
  assert.ok(messengerMetrics.atPrefixMatches, `${viewport.name}: username search with @ prefix failed`);
  assert.ok(messengerMetrics.underscoreMatches, `${viewport.name}: username search lost underscores`);
  assert.equal(messengerMetrics.escapedHandle, 'maria\\_test\\%');
  assert.equal(messengerMetrics.scalarRpcId, '123e4567-e89b-42d3-a456-426614174000');
  assert.equal(messengerMetrics.objectRpcId, '123e4567-e89b-42d3-a456-426614174000');
  assert.ok(messengerMetrics.nameVisible && messengerMetrics.usernameVisible && messengerMetrics.bioVisible && messengerMetrics.badgeVisible, `${viewport.name}: direct profile is missing counterpart identity fields`);

  const inboxRealtimeMetrics = await page.evaluate(() => {
    const previous = { user, current, conversations, activeTab };
    user = { id: 'audit-inbox-user' };
    current = null;
    activeTab = 'communities';
    const chat = { id: 'audit-conversation', person: { id: 'other', name: 'Мария', username: 'maria_test', avatar_url: null }, last: null };
    conversations = [chat];
    subscribeConversationList();
    const subscription = window.__mockRealtimeChannels.at(-1);
    const incoming = {
      id: 'audit-message', conversation_id: 'audit-conversation', sender: 'other',
      body: 'Входящее сообщение обновило список', kind: 'text', created_at: new Date().toISOString()
    };
    subscription?.handlers.at(-1)?.({ eventType: 'INSERT', new: incoming });
    const result = {
      subscribed: !!subscription?.name?.startsWith('direct-conversation-list-'),
      previewUpdated: chat.last?.body === incoming.body,
      timestampUpdated: chat.last_message_at === incoming.created_at
    };
    stopConversationListSubscription();
    user = previous.user;
    current = previous.current;
    conversations = previous.conversations;
    activeTab = previous.activeTab;
    return result;
  });
  assert.ok(inboxRealtimeMetrics.subscribed, `${viewport.name}: direct inbox did not subscribe to message changes`);
  assert.ok(inboxRealtimeMetrics.previewUpdated && inboxRealtimeMetrics.timestampUpdated, `${viewport.name}: incoming message did not update its chat-list preview`);

  if (['phone-390x844', 'desktop-1365x900'].includes(viewport.name)) await checkMessengerScenarios(page, viewport.mobile);
  assert.deepEqual(pageErrors, [], `${viewport.name}: uncaught browser errors: ${pageErrors.join('; ')}`);
  results.push({ viewport: viewport.name, chatMetrics, settingsMetrics, communityMetrics });
  await context.close();
}

try {
  await mkdir('artifacts', { recursive: true });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(4173, '127.0.0.1', resolve); });
  await waitForServer();
  const executablePath = process.env.BOBIKGRAM_CHROMIUM_PATH || (process.platform === 'win32' && [join(process.env['PROGRAMFILES(X86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'), join(process.env.PROGRAMFILES || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe')].find(existsSync));
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    for (const viewport of viewports.filter(v => !process.env.BOBIKGRAM_VIEWPORT || v.name.includes(process.env.BOBIKGRAM_VIEWPORT))) {
      console.log('Auditing ' + viewport.name);
      try { await checkViewport(browser, viewport); console.log('Passed ' + viewport.name); }
      catch (error) { failures.push({ viewport: viewport.name, error: error.message }); console.error('Failed ' + viewport.name + ': ' + error.stack); }
    }
  } finally {
    await Promise.all(browser.contexts().map(context => context.close().catch(() => {})));
    await browser.close();
  }
} finally {
  if (server.listening) await new Promise(resolve => server.close(resolve));
}

console.log(JSON.stringify({ passedViewports: results.length, failedViewports: failures.length, results, failures }, null, 2));
if (failures.length) process.exitCode = 1;
