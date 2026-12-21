import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseUrl = 'http://127.0.0.1:4173';
const server = spawn('python3', ['-m', 'http.server', '4173', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const failures = [];
const results = [];
const viewports = [
  { name: 'phone-360x800', width: 360, height: 800, mobile: true },
  { name: 'phone-390x844', width: 390, height: 844, mobile: true },
  { name: 'phone-430x932', width: 430, height: 932, mobile: true },
  { name: 'tablet-768x1024', width: 768, height: 1024, mobile: true },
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
    window.supabase = {
      createClient: () => ({
        auth: {
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          getSession: async () => ({ data: { session: null }, error: null })
        }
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
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await preparePage(page);

  const chatMetrics = await page.evaluate(() => {
    const sidebar = document.querySelector('.sidebar');
    const people = document.getElementById('peopleSection');
    const nav = document.querySelector('.nav');
    const rect = nav.getBoundingClientRect();
    return {
      viewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      sidebarClientHeight: sidebar.clientHeight,
      sidebarScrollHeight: sidebar.scrollHeight,
      peopleVisible: !!people && getComputedStyle(people).display !== 'none',
      navVisible: rect.width > 0 && rect.height > 0 && rect.bottom <= innerHeight + 1,
      navPosition: getComputedStyle(nav).position,
      chatListScrollHeight: document.getElementById('chatList').scrollHeight,
      peopleTop: people.getBoundingClientRect().top
    };
  });
  assert.ok(chatMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on chats (${chatMetrics.documentWidth}px)`);
  assert.ok(chatMetrics.peopleVisible, `${viewport.name}: people section is hidden`);
  assert.ok(chatMetrics.navVisible, `${viewport.name}: bottom/side navigation is outside viewport`);
  if (viewport.mobile) {
    assert.ok(chatMetrics.sidebarScrollHeight > chatMetrics.sidebarClientHeight, `${viewport.name}: sidebar is not the shared scroll container`);
    assert.equal(chatMetrics.navPosition, 'fixed', `${viewport.name}: mobile navigation is not fixed`);
    await page.evaluate(() => { const el = document.querySelector('.sidebar'); el.scrollTop = el.scrollHeight; });
    const scrollTop = await page.locator('.sidebar').evaluate(el => el.scrollTop);
    assert.ok(scrollTop > 0, `${viewport.name}: sidebar cannot scroll`);
  }
  await page.evaluate(() => { document.querySelector('.sidebar').scrollTop = 0; });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `artifacts/${viewport.name}-chats-top.png`, fullPage: true });
  await page.evaluate(() => { const el = document.querySelector('.sidebar'); el.scrollTop = el.scrollHeight; });
  await page.waitForTimeout(250);
  await page.screenshot({ path: `artifacts/${viewport.name}-chats-bottom.png`, fullPage: true });

  await page.evaluate(() => {
    document.getElementById('layout').classList.add('hidden');
    const screen = document.getElementById('screen');
    screen.classList.remove('hidden', 'community-screen');
    screen.innerHTML = `
      <section class="settings-page">
        <header class="settings-page-heading"><h2>Настройки</h2><p class="muted">Настрой BobikGram под себя</p></header>
        <div class="settings-categories">
          <section class="settings-category"><h3>Внешний вид</h3><div class="settings-choice-grid">
            <button class="settings-choice">Тёмная тема</button><button class="settings-choice">Светлая тема</button>
          </div></section>
          <section class="settings-group"><h3>Уведомления</h3>
            <div class="settings-row"><span class="settings-row-icon">🔔</span><span class="settings-row-copy">Звуки сообщений и уведомления</span><span class="settings-row-value">Включено</span></div>
            <div class="settings-row"><span class="settings-row-icon">👁</span><span class="settings-row-copy">Предпросмотр сообщений на экране</span><span class="settings-row-value">Включено</span></div>
          </section>
        </div>
      </section>`;
  });
  const settingsMetrics = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    screenWidth: document.getElementById('screen').getBoundingClientRect().width,
    settingsWidth: document.querySelector('.settings-page').getBoundingClientRect().width,
    choiceCount: document.querySelectorAll('.settings-choice').length,
    navVisible: document.querySelector('.nav').getBoundingClientRect().bottom <= innerHeight + 1
  }));
  assert.ok(settingsMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on settings (${settingsMetrics.documentWidth}px)`);
  assert.ok(settingsMetrics.settingsWidth <= settingsMetrics.screenWidth + 1, `${viewport.name}: settings content exceeds screen width`);
  assert.equal(settingsMetrics.choiceCount, 2);
  await page.evaluate(() => document.querySelector('.nav button[data-tab="settings"]')?.classList.add('active'));
  await page.waitForTimeout(550);
  await page.screenshot({ path: `artifacts/${viewport.name}-settings.png`, fullPage: true });

  await page.evaluate(() => {
    const screen = document.getElementById('screen');
    screen.classList.add('community-screen');
    screen.innerHTML = `
      <section class="community-page">
        <header class="page-heading"><h2>Сообщества</h2><p class="muted">Твои группы и каналы</p></header>
        <div class="community-list">
          <article class="card"><h3>Разработка и технологии</h3><p>Обсуждаем проекты и делимся идеями.</p></article>
          <article class="card"><h3>Игры и общение</h3><p>Новости, обсуждения и совместные игры.</p></article>
        </div>
      </section>`;
  });
  const communityMetrics = await page.evaluate(() => ({
    viewportWidth: innerWidth,
    documentWidth: document.documentElement.scrollWidth,
    communityWidth: document.querySelector('.community-page').getBoundingClientRect().width,
    screenWidth: document.getElementById('screen').getBoundingClientRect().width,
    navVisible: document.querySelector('.nav').getBoundingClientRect().bottom <= innerHeight + 1
  }));
  assert.ok(communityMetrics.documentWidth <= viewport.width + 1, `${viewport.name}: horizontal overflow on communities (${communityMetrics.documentWidth}px)`);
  assert.ok(communityMetrics.communityWidth <= communityMetrics.screenWidth + 1, `${viewport.name}: community page exceeds screen width`);
  await page.evaluate(() => {
    document.querySelectorAll('.nav button').forEach(button => button.classList.toggle('active', button.dataset.tab === 'communities'));
  });
  await page.waitForTimeout(550);
  await page.screenshot({ path: `artifacts/${viewport.name}-communities.png`, fullPage: true });

  assert.deepEqual(pageErrors, [], `${viewport.name}: uncaught browser errors: ${pageErrors.join('; ')}`);
  results.push({ viewport: viewport.name, chatMetrics, settingsMetrics, communityMetrics });
  await context.close();
}

try {
  await mkdir('artifacts', { recursive: true });
  await waitForServer();
  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewport of viewports) {
      try { await checkViewport(browser, viewport); }
      catch (error) { failures.push({ viewport: viewport.name, error: error.message }); }
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill('SIGTERM');
}

console.log(JSON.stringify({ passedViewports: results.length, failedViewports: failures.length, results, failures }, null, 2));
if (failures.length) process.exitCode = 1;
