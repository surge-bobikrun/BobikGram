const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const tokens = fs.readFileSync(path.join(root, 'design-tokens.css'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const postViewsMigration = fs.readFileSync(path.join(root, 'database', 'community_post_views.sql'), 'utf8');
const commentFeaturesMigration = fs.readFileSync(path.join(root, 'database', 'community_comment_features.sql'), 'utf8');
const secureCommunityMetricsMigration = fs.readFileSync(path.join(root, 'database', 'secure_community_metrics.sql'), 'utf8');
const directChatSecurityMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221130000_restrict_direct_chat_creation.sql'), 'utf8');
const communityPermissionsMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221140000_fix_community_permissions.sql'), 'utf8');
const globalUsernameMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221150000_global_username_registry.sql'), 'utf8');
const tablePrivilegesMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221160000_revoke_unneeded_table_privileges.sql'), 'utf8');
const messageKindsMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261223102100_allow_direct_poll_and_contact_messages.sql'), 'utf8');
const sharedPinsMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261223103000_create_shared_message_pins.sql'), 'utf8');
const communityReadMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221170000_sync_community_read_state.sql'), 'utf8');
const communityReactionMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221180000_enforce_community_reaction_settings.sql'), 'utf8');
const userSettingsRealtimeMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261221190000_realtime_user_settings.sql'), 'utf8');
const communityPollRealtimeMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261223106000_realtime_community_poll_results.sql'), 'utf8');
const reactionRemovalMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261223105000_remove_community_reaction_restrictions.sql'), 'utf8');

const photoAlbumMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261223107000_add_photo_album_messages.sql'), 'utf8');
const albumCleanupFixMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261223108000_fix_album_media_cleanup_paths.sql'), 'utf8');

test('the application loads theme tokens before its main script', () => {
  const positions = [
    html.indexOf('./styles.css?v='),
    html.indexOf('./design-tokens.css?v='),
    html.indexOf('./design-system.js?v='),
    html.indexOf('./app.js?v=')
  ];
  assert.ok(positions.every(position => position >= 0), 'all application assets have cache-busting versions');
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('светлая тема включается до первой отрисовки из локального кэша', () => {
  const bootstrap = html.indexOf('bg-appearance-bootstrap-v1');
  assert.ok(bootstrap >= 0 && bootstrap < html.indexOf('styles.css'), 'bootstrap runs before styles can paint the page');
  assert.match(html, /document\.body\.classList\.toggle\('light',mode==='light'\)/);
  assert.match(html, /indexOf\(theme\)<0\)theme='classic'/);
  assert.match(app, /root\.style\.colorScheme=settings\.mode==='light'\?'light':'dark'/);
  assert.match(app, /setAttribute\('content',tokens\?\.bg\|\|'#263744'\)/);
});

test('после OAuth настройки применяются до показа приложения', () => {
  assert.match(html, /id="bootSplash" class="boot-splash hidden"/);
  const boot = app.slice(app.indexOf('async function bootProfile('), app.indexOf('\n}', app.indexOf('async function bootProfile(')));
  assert.ok(boot.indexOf('Promise.allSettled([loadProfile(),loadSettings()])') < boot.indexOf('showApp()'));
  assert.match(app, /function showBootSplash\(\)/);
  assert.match(tokens, /body \.boot-splash\{position:fixed;inset:0/);
});

test('градиент обоев применяется независимо от наличия эмодзи', () => {
  assert.match(app, /let gradient=design\?\.wallpaperGradient\(wallpaperId,mode\)/);
  assert.match(app, /element\.style\.setProperty\('--wallpaper-gradient',gradient\)/);
  assert.match(app, /gradient=design\.wallpaperGradient\(o\[0\],mode\)/);
  assert.match(tokens, /background-size:var\(--wallpaper-tile-size\) var\(--wallpaper-tile-size\),cover!important/);
  assert.match(app, /settings\.colorTheme==='midnight'\|\|!design\?\.COLOR_THEMES/);
});

test('светлая тема переопределяет цветовые токены основных экранов и оверлеев', () => {
  assert.match(tokens, /--bg:#FFFFFF;--surface:#F5F7FA;--surface-2:#EDF0F4/);
  assert.match(tokens, /html body\.light \.bubble:not\(\.mine\)/);
  assert.match(tokens, /html body\.light \.modal,html body\.light \.crop-overlay/);
  assert.match(tokens, /html body\.light \.settings-back/);
  assert.match(tokens, /html body\.light \.profile-username/);
});

test('theme styles override the legacy fixed light colors and keep wallpaper layers', () => {
  assert.ok(tokens.includes('html body[data-color-theme] #messages'));
  assert.ok(tokens.includes('html body[data-color-theme] .community-timeline'));
  assert.ok(tokens.includes('html body[data-color-theme] .sidebar'));
  assert.ok(tokens.includes('background-image:var(--wallpaper-image),var(--wallpaper-gradient)!important'));
  assert.ok(tokens.includes('-webkit-tap-highlight-color:transparent'));
  assert.ok(tokens.includes('--wallpaper-image'), 'appearance token registry feeds wallpaper layers');
  assert.ok(tokens.includes('html body .app:not(.conversation-mode)>.layout{position:absolute!important;inset:0!important'), 'mobile chat list extends behind the floating header');
  assert.doesNotMatch(tokens, /chat-create-link/, 'removed chat-create action has no leftover styles');
});

test('hidden chat list does not get rebuilt for every message event', () => {
  const listRenderer = app.slice(app.indexOf('function renderLists(){'), app.indexOf('\n}', app.indexOf('function renderLists(){')));
  assert.match(listRenderer, /classList\.contains\('conversation-mode'\)/);
  assert.match(app, /classList\.remove\('conversation-mode'\);renderLists\(\);applyWallpaperSettings\(\)/);
});

test('live updates preserve the reader position in direct chats and communities', () => {
  const renderer = app.slice(app.indexOf('function renderMessages(){'), app.indexOf('\n}', app.indexOf('function renderMessages(){')));
  assert.ok(renderer.indexOf('const wasNearBottom=') < renderer.indexOf('box.innerHTML='));
  assert.match(renderer, /if\(wasNearBottom\)box\.scrollTop=box\.scrollHeight/);
  const community = app.slice(app.indexOf('function upsertCommunityPost('), app.indexOf('\n}', app.indexOf('function upsertCommunityPost(')));
  assert.match(community, /if\(wasNearBottom&&isLatest&&!old\)timeline\.scrollTop=timeline\.scrollHeight/);
  assert.match(community, /timeline\.scrollTop\+=nextAnchor\.getBoundingClientRect\(\)\.top-anchorTop/);
  assert.equal(community.split('timeline.scrollTop=timeline.scrollHeight').length - 1, 1);
});

test('conversation dates follow the measured header and current pinned-message height', () => {
  assert.match(app, /function updateConversationGeometry\(\)/);
  assert.match(app, /ResizeObserver\(updateConversationGeometry\)/);
  assert.match(app, /setProperty\('--date-stick-top'/);
  assert.match(styles, /\.comments-page-list>\.day\.glass-date\{position:sticky!important;top:var\(--date-stick-top,8px\)!important/);
  assert.match(styles, /#chatScreen>\.pinned-message,body \.community-conversation>#communityPinned\{top:var\(--pinned-top/);
});

test('channel publication is reused in comments and its reactions remain shared', () => {
  const post = app.slice(app.indexOf('function communityPostHtml('), app.indexOf('\nfunction updateCommunityPostViewCount', app.indexOf('function communityPostHtml(')));
  const comments = app.slice(app.indexOf('async function openComments('), app.indexOf('\nasync function restoreCommunityEditPage', app.indexOf('async function openComments(')));
  assert.match(post, /data-post-react/);
  assert.match(post, /ids\.map\(String\)\.includes\(String\(user\.id\)\)/);
  assert.match(post, /c\.kind==='group'&&mine/);
  assert.match(comments, /communityPostHtml\(postData,community,\{showComments:false\}\)/);
  assert.match(comments, /saveReactionToggle\(target,postReact\.dataset\.emoji/);
  assert.match(comments, /messageDateLabel\(comment\.created_at\)/);
  assert.match(comments, /data-comment-menu/);
  assert.match(comments, /data-comment-react/);
  assert.match(comments, /data-comment-jump/);
  assert.match(comments, /activeCommentMediaSender=uploadCommentFile/);
  assert.match(comments, /const resizeCommentInput=\(\)=>/);
  assert.match(comments, /Math\.min\(input\.scrollHeight,120\)/);
  assert.match(commentFeaturesMigration, /community_comments_reply_scope_fk/i);
  assert.match(commentFeaturesMigration, /create policy community_comments_delete/i);
  assert.match(commentFeaturesMigration, /toggle_community_comment_reaction/i);
});

test('channel posts record unique views only after becoming visible', () => {
  assert.match(app, /new IntersectionObserver\(entries=>/);
  assert.match(app, /intersectionRatio>=\.5/);
  assert.match(app, /rpc\('record_community_post_view'/);
  assert.match(app, /rpc\('get_community_post_view_counts'/);
  assert.match(postViewsMigration, /primary key \(message_id, viewer_id\)/i);
  assert.match(postViewsMigration, /alter table private\.community_post_views enable row level security/i);
  assert.match(postViewsMigration, /cm\.user_id = v_viewer_id/i);
  assert.match(postViewsMigration, /revoke all on function public\.record_community_post_view/i);
});

test('community metric RPCs expose invoker wrappers and deny direct view table access', () => {
  assert.match(secureCommunityMetricsMigration, /create policy community_post_views_no_direct_access[\s\S]*?using \(false\) with check \(false\)/i);
  assert.match(secureCommunityMetricsMigration, /create or replace function public\.record_community_post_view[\s\S]*?security invoker/i);
  assert.match(secureCommunityMetricsMigration, /create or replace function public\.get_community_post_view_counts[\s\S]*?security invoker/i);
  assert.match(secureCommunityMetricsMigration, /create or replace function public\.toggle_community_comment_reaction[\s\S]*?security invoker/i);
  assert.match(secureCommunityMetricsMigration, /grant execute on function private\.toggle_community_comment_reaction\(bigint,text\) to authenticated/i);
  assert.match(secureCommunityMetricsMigration, /community_comments_reply_scope_idx/);
});

test('own profile shows a copyable username', () => {
  assert.ok(app.includes('class="profile-username profile-username-copy"'));
  assert.ok(app.includes("data-copy-username=\"'+esc('@'+profile.username)+'\""));
});
test('profile descriptions wrap, link safely, and username cards copy in old embedded browsers', () => {
  assert.match(app, /function descriptionMarkup\(/);
  assert.match(app, /target="_blank" rel="noopener noreferrer"/);
  assert.match(app, /function usernameCard\(/);
  assert.match(app, /document\.execCommand\('copy'\)/);
  assert.match(app, /data-copy-username/);
  assert.match(styles, /\.profile-description-text\{white-space:pre-wrap;overflow-wrap:anywhere/);
  assert.match(styles, /\.profile-username-card/);
});

test('the chat header shows the count without an unused create-chat action', () => {
  assert.match(html, /class="chat-section"><strong class="chat-section-title">Чаты<\/strong><span class="small muted" id="chatCount"><\/span><\/div>/);
  assert.doesNotMatch(html, /id="newChat"/);
  assert.doesNotMatch(app, /\$\('newChat'\)/);
  assert.doesNotMatch(tokens, /chat-create-link/);
});

test('chat list and people suggestions share one mobile scroll surface', () => {
  const start = app.indexOf('function renderLists(){');
  const end = app.indexOf('\nlet previousChatListScroll', start);
  const listRenderer = app.slice(start, end);
  assert.match(listRenderer, /showPeople=!searching/);
  assert.doesNotMatch(listRenderer, /showPeople=!searching&&/);
  const mobileRules = tokens.slice(tokens.lastIndexOf('/* Mobile refinements: chats and people share the sidebar scroll surface. */'));
  assert.match(mobileRules, /sidebar>#chatList,[\s\S]*sidebar>#suggestions/);
  assert.match(mobileRules, /max-height:none!important/);
  assert.match(mobileRules, /overflow:visible!important/);
  assert.match(mobileRules, /padding-bottom:10px!important/);
});

test('opening settings resets the reused screen scroll position to the top', () => {
  assert.ok(app.includes("function showTab(tab){activeTab=tab;$('screen').scrollTop=0;"));
});

test('settings and community pages use one intentional horizontal gutter on mobile', () => {
  assert.match(tokens, /#screen:has\(\.settings-page\)[\s\S]*?padding-left:0!important;[\s\S]*?padding-right:0!important/);
  assert.match(tokens, /#screen:has\(>\.community-page\)/);
  assert.match(styles, /body #screen \.settings-page\{padding:16px 16px 24px\}/);
  assert.match(styles, /body #screen:not\(\.community-screen\)>\.community-page/);
});

test('responsive mode is CSS-only and limited to wide pointer desktops', () => {
  assert.match(styles, /@media \(min-width: 1024px\) and \(hover: hover\) and \(pointer: fine\)/);
  assert.match(styles, /@media \(max-width: 1023px\), \(hover: none\), \(pointer: coarse\)/);
  assert.doesNotMatch(styles, /@media\s*\(min-width:\s*901px\)/);
  assert.doesNotMatch(app, /matchMedia\('\(hover:hover\) and \(min-width:901px\)'\)/);
});

test('shell scroll areas reserve measured header and navigation space', () => {
  assert.match(tokens, /--shell-header-height/);
  assert.match(tokens, /--shell-nav-clearance/);
  assert.match(tokens, /body #app:not\(\.conversation-mode\)>#screen/);
  assert.match(app, /new ResizeObserver\(updateShellGeometry\)/);
  assert.match(tokens, /#chatList\{flex:1 1 0;min-height:0;max-height:none!important\}/);
  assert.match(tokens, /body #settingsBody,body \.settings-categories\{display:grid;gap:var\(--item-gap\)/);
  assert.match(styles, /\.authwrap\{position:relative;box-sizing:border-box;height:100dvh;min-height:100dvh;overflow-x:hidden;overflow-y:auto/);
  assert.match(styles, /body \.app\{position:fixed;inset:0;width:100%;height:100dvh/);
});

test('profile and community forms are full-screen routes instead of modals', () => {
  assert.match(app, /function openProfileSetup\(options=\{\}\)\{\s*openFullPage\('profile-setup'/);
  assert.match(app, /async function editProfile\(options=\{\}\)\{[\s\S]*?openFullPage\('profile-editor'/);
  assert.match(app, /function createCommunityDialog\(options=\{\}\)\{\s*openFullPage\('community-create'/);
  assert.match(app, /function manageCommunityDialog\(c,members,options=\{\}\)\{[\s\S]*?openFullPage\('community-edit'/);
  assert.match(app, /if\(route==='community-edit'\)\{void restoreCommunityEditPage\(parent,restoreToken\);return\}/);
  assert.match(app, /function openFullPage\(route,title,html,options=\{\}\)/);
  assert.match(styles, /\.full-page-layer\{position:fixed;z-index:180;inset:0/);
  assert.match(styles, /\.full-page-content\{flex:1;min-height:0;overflow:auto/);
});

test('chat and community information back transitions use 250ms and respect reduced motion', () => {
  assert.ok(app.includes("duration:250,easing:'cubic-bezier(.2,.8,.25,1)'"));
  assert.ok(app.includes("duration:250,easing:'cubic-bezier(.22,.8,.24,1)'"));
  assert.ok(app.includes("matchMedia('(prefers-reduced-motion: reduce)').matches"));
  assert.ok(app.includes("page.animate([{transform:'translateX(0)',opacity:1},{transform:'translateX(24px)',opacity:0}]"));
});

test('full-page back transition is 250ms and respects reduced motion', () => {
  assert.ok(app.includes("matchMedia('(prefers-reduced-motion: reduce)').matches"));
  assert.ok(app.includes('setTimeout(remove,320)'));
  assert.ok(styles.includes('transition:transform .25s cubic-bezier(.22,.8,.24,1)'));
  assert.ok(styles.includes('transition:opacity .25s cubic-bezier(.2,.8,.2,1),transform .25s cubic-bezier(.2,.8,.2,1)'));
});

test('full-page routes survive reload and browser back while guarding unsaved forms', () => {
  assert.match(app, /url\.searchParams\.set\('bgPage',route\)/);
  assert.match(app, /window\.addEventListener\('popstate'/);
  assert.match(app, /window\.addEventListener\('beforeunload'/);
  assert.match(app, /if\(fullPage\.dirty&&!confirm\(/);
  assert.match(app, /restoreFullPageFromState\(history\.state\)/);
  assert.match(styles, /\.full-page-layer\.is-exiting\{transform:translate3d\(100%,0,0\)\}/);
  assert.match(styles, /@media\(prefers-reduced-motion:reduce\)[\s\S]*?\.full-page-layer/);
});

test('search uses one animated logo control and a single expandable search field', () => {
  assert.equal((html.match(/id="searchOpenBtn"/g) || []).length, 1);
  assert.match(html, /class="brand brand-search-toggle" id="searchOpenBtn"/);
  assert.doesNotMatch(html, /class="top-search-launch"/);
  assert.match(app, /aria-expanded',String\(!!open\)/);
  assert.match(styles, /\.app>\.top\.searching \.brand-search-toggle\{display:flex!important/);
  assert.match(styles, /\.app>\.top\.searching \.top-search\{flex:1 1 auto/);
});

test('people search is available from a dedicated magnifier in the top-right header', () => {
  assert.match(html, /id="peopleSearchOpen"/);
  assert.match(html, /aria-label="Найти людей"/);
  assert.doesNotMatch(html, /id="discoverPeople"/);
  assert.match(app, /\$\('peopleSearchOpen'\)\.onclick=\(\)=>showDiscover\(\)/);
});

test('shared SVG icons use one rounded stroke style and the pin has a recognizable shape', () => {
  assert.match(app, /function icon\(name,size=20\).*stroke-width="1\.85" stroke-linecap="round" stroke-linejoin="round"/);
  assert.match(app, /pin:'<path d="m16 3 5 5-4 1-3 3v5l-2 2-2-6-4-4 2-2h5l3-3Z"/);
  assert.match(styles, /body \.icon-svg\{fill:none;stroke:currentColor;stroke-width:1\.85;stroke-linecap:round;stroke-linejoin:round/);
});

test('desktop navigation remains a vertical side rail without covering the full-width header', () => {
  const marker = '/* Desktop correction: keep the navigation as a side rail, not a mobile bottom bar. */';
  const correction = styles.slice(styles.lastIndexOf(marker));
  assert.ok(correction.length > 0, 'desktop navigation correction is appended after mobile defaults');
  assert.match(correction, /@media \(min-width: 1024px\) and \(hover: hover\) and \(pointer: fine\)/);
  assert.match(correction, /flex-direction:\s*column\s*!important/);
  assert.match(correction, /left:\s*14px\s*!important/);
  assert.match(correction, /top:\s*50%\s*!important/);
  assert.match(correction, /margin-left:\s*90px\s*!important/);
  assert.match(correction, /width:\s*calc\(100% - 90px\)\s*!important/);
});

test('empty optional image URLs never resolve to the application root', () => {
  const start = app.indexOf('function httpUrl(value)');
  const end = app.indexOf('\n', start);
  const helper = app.slice(start, end < 0 ? start + 400 : end);
  assert.match(helper, /String\(value\?\?''\)\.trim\(\)/);
  assert.match(helper, /if\(!raw\)return ''/);
});

test('theme previews keep their mode and palette classes alongside live color tokens', () => {
  assert.match(app, /art='<span class="theme-art theme-'\+o\[0\]\+'" data-preview="true" style="'\+previewStyle/);
  assert.match(styles, /\.theme-art\.theme-violet/);
  assert.match(styles, /\.theme-art\.theme-mint/);
  assert.match(styles, /\.theme-art\.theme-ocean/);
  assert.match(styles, /\.theme-art\.theme-rose/);
  assert.match(styles, /\.theme-art\.theme-graphite/);
  assert.match(styles, /\.theme-dark\{/);
  assert.match(styles, /\.theme-light\{/);
});

test('person search accepts an optional @ prefix and preserves valid underscores', () => {
  assert.match(app, /function normalizePersonSearch\(raw\).*replace\(\/\^@\+\//);
  assert.match(app, /function matchesPersonSearch\(person,raw\)/);
  assert.match(app, /function escapeIlikePattern\(value\).*replace\(\/\[\\\\%_\]\//);
  assert.match(app, /\.ilike\('username',usernamePattern\)/);
  assert.match(app, /people\.filter\(p=>matchesPersonSearch\(p,q\)\)/);
  assert.doesNotMatch(app, /q\.replace\(\/\[%_,\(\)\]\/g/);
});

test('starting a direct chat fetches the full public profile and validates the RPC response', () => {
  const start = app.indexOf('async function startChat(id)');
  const end = app.indexOf('\nasync function openChat', start);
  const block = app.slice(start, end);
  assert.match(block, /await fetchPublicPerson\(targetId\)/);
  assert.ok(block.indexOf("rpc('start_direct_chat'") < block.indexOf('await fetchPublicPerson(targetId)'));
  assert.match(block, /Could not refresh direct chat profile/);
  assert.match(block, /normalizeDirectConversationId\(data\)/);
  assert.match(block, /await loadConversations\(\)/);
  assert.match(block, /await openChat\(chat\)/);
  assert.doesNotMatch(block, /name:'Чат'/);
  assert.match(app, /function normalizeDirectConversationId\(value\)/);
});

test('direct chat profile screen renders the counterpart identity fields from the loaded profile', () => {
  const start = app.indexOf('function openDirectProfile(){');
  const end = app.indexOf('\nfunction updateComposerControls', start);
  const block = app.slice(start, end);
  assert.match(block, /directProfileAvatarMarkup\(p\)/);
  assert.match(block, /esc\(name\)/);
  assert.match(block, /usernameCard\(p\.username\)/);
  assert.match(block, /descriptionMarkup\(p\.bio/);
  assert.match(block, /esc\(p\.badge\|\|''\)/);
});

test('sending a direct message rolls back failed optimistic inserts and updates the chat list on success', () => {
  const start = app.indexOf('async function sendMessage(body,kind=\'text\',file=null,retryRow=null)');
  const end = app.indexOf("\n$('sendBtn')", start);
  const block = app.slice(start, end);
  assert.match(block, /from\('messages'\)\.insert\(\{conversation_id:target\.id,sender:user\.id,body,kind/);
  assert.match(block, /\.select\('\*'\)\.single\(\)/);
  assert.match(block, /row\.failed=true/);
  assert.match(block, /row\.send_error=/);
  assert.match(block, /setConversationLast\(target\.id,data\)/);
  assert.match(app, /\.on\('postgres_changes',\{event:'\*',schema:'public',table:'messages',filter:'conversation_id=eq\.'/);
});

test('active or recently opened direct chats survive membership-list refreshes', () => {
  const start = app.indexOf('async function loadConversations(){');
  const end = app.indexOf('\nfunction isConversationUnread', start);
  const block = app.slice(start, end);
  assert.match(block, /if\(!ids\.length\)\{conversationLoadError=null;conversations=current\?\.id\?\[current\]:\[\]/);
  assert.match(block, /person:person\|\|previousById\.get\(key\)\?\.person/);
  assert.match(block, /if\(current\?\.id&&!conversations\.some\(row=>String\(row\.id\)===String\(current\.id\)\)\)conversations\.unshift\(current\)/);
  assert.match(app, /if\(!c&&String\(current\?\.id\)===key\)\{c=current;conversations\.unshift\(c\)\}/);
});

test('Realtime channels recover after network and background/foreground transitions', () => {
  assert.ok(app.includes('function scheduleRealtimeRecovery(reason='));
  assert.ok(app.includes('async function recoverRealtimeConnection(reason='));
  assert.ok(app.includes("await sb.realtime.setAuth(token)"));
  assert.ok(app.includes("window.addEventListener('online'"));
  assert.ok(app.includes("window.addEventListener('pageshow'"));
  assert.ok(app.includes("document.addEventListener('visibilitychange'"));
  assert.ok(app.includes('subscribeConversationList()'));
  assert.ok(app.includes('subscribeChat(chatId)'));
  assert.ok(app.includes('messageCacheAt.set(chatId,0)'));
});

test('direct chat list receives realtime messages even when that conversation is not open', () => {
  const start = app.indexOf('function subscribeConversationList(){');
  const end = app.indexOf('\nfunction subscribeChat', start);
  const block = app.slice(start, end);
  assert.match(block, /table:'messages'/);
  assert.match(block, /if\(String\(current\?\.id\)===key\)return/);
  assert.match(block, /setConversationLast\(key,payload\.new\)/);
  assert.match(block, /else void loadConversations\(\)/);
  assert.match(app, /subscribeConversationList\(\);startPresence\(\)/);
  assert.match(app, /stopConversationListSubscription\(\);stopPresence\(\)/);
});

test('counterpart profile lookup refreshes server data and only uses the People cache as fallback', () => {
  const start = app.indexOf('async function fetchPublicPerson(userId){');
  const end = app.indexOf('\nfunction renderLists', start);
  const block = app.slice(start, end);
  assert.match(block, /from\('public_profiles'\)\.select\('id,username,name,bio,avatar_url,badge,channel,show_online,last_seen'\)/);
  assert.match(block, /if\(error\)\{if\(cached\)return cached;throw error\}/);
  assert.match(block, /if\(!data\)\{if\(cached\)return cached;throw new Error/);
});

test('direct chat startup does not swallow a failed membership refresh state', () => {
  const start = app.indexOf('async function startChat(id)');
  const end = app.indexOf('\nasync function openChat', start);
  const block = app.slice(start, end);
  assert.match(block, /await loadConversations\(\)/);
  assert.doesNotMatch(block, /conversationLoadError=null/);
});

test('the local direct-message preview cache is declared before load and realtime handlers use it', () => {
  assert.match(app, /conversationLocalLast=new Map\(\)/);
  assert.match(app, /conversationLocalLast\.get\(key\)/);
  assert.match(app, /conversationLocalLast\.set\(key,/);
  assert.match(app, /conversationLocalLast\.clear\(\)/);
});

test('all People pickers use the same @username and underscore-aware matching', () => {
  assert.equal((app.match(/people\.filter\(p=>matchesPersonSearch\(p,q\)\)/g) || []).length, 3);
  assert.match(app, /Поиск по имени или @username/);
});


test('личный список чатов обновляется при появлении или выходе участника', () => {
  const listSubscription = app.slice(app.indexOf('function subscribeConversationList()'), app.indexOf('function subscribeChat('));
  assert.match(listSubscription, /table:'conversation_members',filter:'user_id=eq\.'\+ownerId/);
  assert.match(listSubscription, /void loadConversations\(\)/);
});

test('ошибки отправки личных сообщений остаются в истории с повторной отправкой', () => {
  const sender = app.slice(app.indexOf('async function sendMessage('), app.indexOf("$('sendBtn').onclick", app.indexOf('async function sendMessage(')));
  assert.match(sender, /row\.failed=true/);
  assert.match(sender, /row\.send_error=/);
  assert.match(app, /data-retry-message/);
  assert.match(sender, /retryRow/);
});

test('информация о собеседнике загружает свежий публичный профиль по ID', () => {
  const profile = app.slice(app.indexOf('async function openDirectProfile()'), app.indexOf('function updateComposerControls()', app.indexOf('async function openDirectProfile()')));
  assert.match(profile, /from\('public_profiles'\)/);
  assert.match(profile, /eq\('id',peerId\)\.maybeSingle\(\)/);
  assert.match(profile, /signProfileRows\(\[data\]\)/);
  assert.match(app.slice(app.indexOf('function directProfileAvatarMarkup('), app.indexOf('async function openDirectProfile(')), /direct-avatar-fallback/);
});

test('диагностика Supabase доступна через debug=1 и хранит максимум 20 ошибок', () => {
  assert.match(app, /new URLSearchParams\(location\.search\)\.get\('debug'\)==='1'/);
  assert.match(app, /supabaseDebugEntries\.length>20/);
  assert.match(app, /error\.code/);
  assert.match(app, /error\.details/);
  assert.match(app, /error\.hint/);
  assert.match(html, /app\.js\?v=20261222-chatfix1/);
});


test('панель отладки подключается после app.js отдельным скриптом', () => {
  assert.ok(html.indexOf('app.js?v=20261222-chatfix1') < html.indexOf('supabase-debug-start.js?v=20261221-stage1'));
  assert.match(html, /supabase-debug-start\.js\?v=20261221-stage1/);
});


test('обновление профиля требует подтверждённую строку из базы', () => {
  assert.match(html, /profile-save-guard\.js\?v=20261221-stage1/);
  assert.match(app, /from\('profiles'\)\.update\(patch\)\.eq\('id',user\.id\)/);
  assert.match(fs.readFileSync(path.join(root, 'profile-save-guard.js'), 'utf8'), /filtered\.select\('id'\)/);
  assert.match(fs.readFileSync(path.join(root, 'profile-save-guard.js'), 'utf8'), /BG_ZERO_ROWS/);
});


test('отметка прочтения личного чата выполняется защищённой RPC-функцией', () => {
  const start = app.indexOf('function markCurrentConversationRead(chatId)');
  const end = app.indexOf('\nasync function loadOlderMessages', start);
  const block = app.slice(start, end);
  assert.ok(block.includes("sb.rpc('mark_conversation_read',{p_conversation_id:chatId})"));
  assert.equal(block.includes("sb.from('messages').update"), false);
  assert.equal(block.includes("sb.from('conversation_members').update"), false);
  assert.ok(block.includes("recordSupabaseError('Отметить чат прочитанным'"));
});

test('клиент не создаёт участников и личные чаты прямыми INSERT', () => {
  assert.equal(app.includes("from('conversation_members').insert"), false);
  assert.equal(app.includes("from('conversation_members').upsert"), false);
  assert.equal(app.includes("from('conversations').insert"), false);
  assert.equal(app.includes("from('conversations').upsert"), false);
  assert.ok(app.includes("rpc('start_direct_chat',{p_other_user:targetId})"));
});


test('RLS закрывает прямое создание личных чатов, участников и сообществ', () => {
  const sql = directChatSecurityMigration.toLowerCase();
  assert.ok(sql.includes('drop policy if exists conversations_insert on public.conversations'));
  assert.ok(sql.includes('drop policy if exists members_insert on public.conversation_members'));
  assert.ok(sql.includes('drop policy if exists conversations_update on public.conversations'));
  assert.ok(sql.includes('drop policy if exists communities_create on public.communities'));
  assert.ok(app.includes("rpc('start_direct_chat'"));
  assert.ok(app.includes("rpc('create_community'"));
});


test('настройки уведомлений сообщества сохраняются через защищённую RPC', () => {
  assert.ok(app.includes("rpc('set_community_notification_mute',{p_community_id:c.id,p_muted_until:until})"));
  assert.equal(app.includes("from('community_members').update({muted_until:until})"), false);
  assert.ok(communityPermissionsMigration.includes('public.set_community_notification_mute'));
  assert.ok(communityPermissionsMigration.includes('GRANT EXECUTE ON FUNCTION public.set_community_notification_mute'));
});

test('автор и администратор могут закрыть опрос через проверенную RPC', () => {
  assert.ok(app.includes("rpc('close_community_poll',{p_poll:poll.id})"));
  assert.equal(app.includes("from('community_polls').update({closes_at:"), false);
  assert.ok(communityPermissionsMigration.includes('public.close_community_poll'));
  assert.ok(communityPermissionsMigration.includes('public.is_community_admin(v_community)'));
});

test('публичные каналы показывают комментарии, а автор комментария защищён от подмены', () => {
  assert.ok(communityPermissionsMigration.includes('community_comments_read'));
  assert.ok(communityPermissionsMigration.includes('c.is_public = true'));
  assert.ok(communityPermissionsMigration.includes('community_comments_protect_identity'));
  assert.ok(communityPermissionsMigration.includes('NEW.sender IS DISTINCT FROM OLD.sender'));
  assert.ok(communityPermissionsMigration.includes('file_url IS NOT NULL'));
});


test('юзернеймы людей и сообществ резервируются в одном регистронезависимом реестре', () => {
  assert.ok(globalUsernameMigration.includes('private.username_registry'));
  assert.ok(globalUsernameMigration.includes('username_registry_active_name_uq'));
  assert.ok(globalUsernameMigration.includes('CREATE TRIGGER profiles_sync_username_registry'));
  assert.ok(globalUsernameMigration.includes('CREATE TRIGGER communities_sync_username_registry'));
  assert.ok(globalUsernameMigration.includes('NEW.username := lower(btrim(NEW.username))'));
  assert.ok(globalUsernameMigration.includes("USING ERRCODE = '23505'"));
  assert.equal(/\\bDELETE\\s+FROM\\b/i.test(globalUsernameMigration), false);
});


test('клиентским ролям не выдаются TRUNCATE, TRIGGER и REFERENCES', () => {
  assert.ok(tablePrivilegesMigration.includes('REVOKE TRUNCATE, TRIGGER, REFERENCES'));
  assert.ok(tablePrivilegesMigration.includes('FROM anon, authenticated'));
  assert.ok(tablePrivilegesMigration.includes('ALTER DEFAULT PRIVILEGES FOR ROLE postgres'));
  assert.ok(tablePrivilegesMigration.includes('ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin'));
  assert.equal(/\\b(TRUNCATE|DELETE)\\s+(TABLE|FROM)\\b/i.test(tablePrivilegesMigration), false);
});

test('direct polls and shared contact cards use database-approved message kinds', () => {
  assert.match(messageKindsMigration, /'poll'::text/);
  assert.match(messageKindsMigration, /'contact'::text/);
  assert.match(messageKindsMigration, /ADD CONSTRAINT messages_kind_check/);
  assert.ok(app.includes("sendMessage(body,'contact')"));
  assert.ok(app.includes("sendMessage(JSON.stringify(poll),'poll')"));
});

test('shared pin network errors do not block opening a conversation', () => {
  const start = app.indexOf('async function loadSharedMessagePin(key){');
  const end = app.indexOf('\nfunction renderPinnedMessage', start);
  const helper = app.slice(start, end);
  assert.ok(helper.includes('try{'));
  assert.ok(helper.includes('catch(error)'));
  assert.ok(helper.includes('return sharedMessagePins.get(pinKey)||null'));
  assert.ok(app.includes("await loadSharedMessagePin(String(c.id));"));
  assert.ok(app.includes('return loadMessages();'));
});

test('pinned messages are shared through a participant-protected Supabase table and Realtime', () => {
  assert.ok(sharedPinsMigration.includes('CREATE TABLE IF NOT EXISTS public.message_pins'));
  assert.ok(sharedPinsMigration.includes('message_pins_select_members'));
  assert.ok(sharedPinsMigration.includes('message_pins_insert_members'));
  assert.ok(sharedPinsMigration.includes('ALTER PUBLICATION supabase_realtime ADD TABLE public.message_pins'));
  assert.ok(app.includes("from('message_pins')"));
  assert.ok(app.includes("table:'message_pins',filter:'conversation_id=eq.'+chatId"));
  assert.ok(app.includes("table:'message_pins',filter:'community_id=eq.'+key"));
  assert.ok(app.includes('sharedMessagePins.get(String(key))'));
});

test('reaction picker starts with five reactions and exposes an animated expand/collapse control', () => {
  assert.ok(app.includes('visibleReactions=expanded?allReactions:allReactions.slice(0,5)'));
  assert.ok(app.includes('data-pop-action="toggle-reactions"'));
  assert.ok(app.includes("openMessageActionBubble(m,value==='expand')"));
  assert.ok(app.includes("openCommunityMessageActions(m,c,admin,communityId,value==='expand')"));
  assert.ok(tokens.includes('reaction-expand') || styles.includes('reaction-expand'));
});

test('message text renders safe links and clickable usernames without trusting raw HTML', () => {
  assert.ok(app.includes('function messageTextMarkup(value){'));
  assert.ok(app.includes('httpUrl(clean)'));
  assert.ok(app.includes('target="_blank" rel="noopener noreferrer"'));
  assert.ok(app.includes('data-open-username='));
  assert.ok(app.includes('esc(source.slice(last,index))'));
});

test('info cards expand to long usernames and descriptions without fixed height clipping', () => {
  assert.match(styles, /community-details-card,body \.direct-info-card\{height:auto;min-height:0;max-height:none\}/);
  assert.match(styles, /community-profile-top,body \.community-profile-copy,body \.direct-info-hero\{height:auto/);
  assert.ok(app.includes("$('messageReplyBar')?.addEventListener('click'"));
  assert.ok(app.includes("if(String(directReplyTarget?.conversation_id||'')!==String(c.id))clearDirectReply()"));
});

test('contact cards navigate to a profile instead of silently opening a chat', () => {
  assert.ok(app.includes("await openPublicProfileCard(contact.dataset.openContact)"));
  assert.ok(app.includes("await openPublicProfileCard(contact.dataset.openContact);return"));
});

test('участники склоняются правильно для 1, 2, 5, 11, 21 и 24', () => {
  assert.ok(app.includes('function participantsLabel(value)'));
  assert.match(app, /last===1&&last2!==11\?'участник'/);
  assert.match(app, /last>=2&&last<=4/);
  assert.match(app, /last2<12\|\|last2>14/);
});

test('direct and community poll forms support separate add/remove option controls', () => {
  assert.ok(app.includes('function pollOptionEditorMarkup(values,maxLength,scope)'));
  assert.ok(app.includes('function bindPollOptionEditor(scope,maxLength)'));
  assert.ok(app.includes("bindPollOptionEditor('directPoll',80)"));
  assert.ok(app.includes("bindPollOptionEditor('communityPoll',120)"));
  assert.ok(app.includes('data-poll-option-remove'));
  assert.ok(app.includes('options=[...new Set((readOptions?.()||[])'));
});

test('direct and community poll votes ignore rapid duplicate taps while preserving vote toggles', () => {
  assert.ok(app.includes('pendingDirectPollVotes=new Set()'));
  assert.ok(app.includes('pendingCommunityPollVotes=new Set()'));
  assert.ok(app.includes('if(pendingDirectPollVotes.has(key))return'));
  assert.ok(app.includes('if(pendingCommunityPollVotes.has(voteKey))return'));
  assert.ok(app.includes('votes[voteKey]=votes[voteKey].some'));
  assert.ok(app.includes("data-vote"));
});

test('direct messages support single-message replies and copy selected messages', () => {
  assert.ok(app.includes('function setDirectReply(message)'));
  assert.ok(app.includes("reply_to:directReplyTarget?.id||null"));
  assert.ok(app.includes('reply_to:row.reply_to'));
  assert.ok(app.includes("data-jump-reply="));
  assert.ok(app.includes("action('reply','Ответить','chat')"));
  assert.ok(app.includes('data-selection-reply'));
  assert.ok(app.includes('data-selection-copy'));
  assert.ok(app.includes("selectedMessageIds.size===1&&selectedMessageIds.has(String(m.id))"));
});

test('community messages use the message surface for actions instead of adjacent three-dot buttons', () => {
  const start = app.indexOf('function communityPostHtml(m,c,options={})');
  const end = app.indexOf('function updateCommunityPostViewCount', start);
  const post = app.slice(start, end);
  assert.doesNotMatch(post, /community-post-more|data-community-post-menu/);
  assert.ok(app.includes("const article=e.target.closest('[data-community-message]')"));
  assert.ok(app.includes("timeline.oncontextmenu=e=>"));
  assert.ok(app.includes("if(e.target.closest('a,button,img,video,audio,[data-vote],[data-comments]')"));
});

test('message actions open from the bubble and support long-press selection and desktop context menus', () => {
  assert.doesNotMatch(app, /class="message-more-button"/);
  assert.ok(app.includes("function openMessageActionBubble(m,expanded=false){"));
  assert.ok(app.includes("anchor=document.querySelector('.bubble"));
  assert.ok(app.includes('messagePressTimer=setTimeout('));
  assert.ok(app.includes('toggleMessageSelection(messagePressOrigin.id)'));
  assert.ok(app.includes("addEventListener('contextmenu'"));
  assert.ok(app.includes('if(selectedMessageIds.size&&!e.target.closest'));
});


test('прочтение сообществ сохраняется на сервере и синхронизируется Realtime', () => {
  assert.ok(app.includes("rpc('mark_community_read',{p_community_id:id,p_last_read_at:last.created_at})"));
  assert.ok(app.includes("last_read_at').eq('user_id',ownerId)"));
  assert.ok(app.includes("table:'community_members',filter:'user_id=eq.'+ownerId"));
  assert.ok(communityReadMigration.includes('ADD COLUMN IF NOT EXISTS last_read_at'));
  assert.ok(communityReadMigration.includes('public.mark_community_read'));
  assert.ok(communityReadMigration.includes('ALTER PUBLICATION supabase_realtime ADD TABLE public.community_members'));
});


test('user-facing chat and community category filters are removed while search remains', () => {
  assert.doesNotMatch(html, /data-chat-filter|id="chatFilters"/);
  assert.doesNotMatch(app, /chatFilterAllows|chatListFilter|data-chat-filter/);
  assert.doesNotMatch(app, /data-ct|communityFilters|setCommunityFilter|community-filter-row/);
  assert.match(app, /function drawCommunityList\(\)/);
  assert.match(app, /communitySearch.*drawCommunityList\(\)/);
  assert.match(app, /function normalizePersonSearch\(raw\)/);
});

test('large JPEG uploads are resized/compressed before direct and community storage uploads', () => {
  assert.ok(app.includes('async function compressJpegForUpload(file)'));
  assert.ok(app.includes("createImageBitmap(file)"));
  assert.ok(app.includes("canvas.toBlob(resolve,'image/jpeg',.82)"));
  assert.ok(app.includes('file=await compressJpegForUpload(file)'));
  assert.ok(app.includes('const f=await compressJpegForUpload(original)'));
  assert.ok(app.includes("return file;"));
});

test('community polls and posts share one chronological timeline', () => {
  assert.ok(app.includes("const timelineItems=["));
  assert.ok(app.includes("...communityPosts.map(row=>({type:'message'"));
  assert.ok(app.includes("...communityPolls.map(row=>({type:'poll'"));
  assert.ok(app.includes(".sort((a,b)=>Date.parse(a.created_at||0)-Date.parse(b.created_at||0)"));
  assert.ok(app.includes("item.type==='poll'?communityPollHtml(item.row,pollResultById.get(item.id)||[]):communityPostHtml(item.row,c)"));
  assert.doesNotMatch(app, /pollHtml\+postsHtml/);
});

test('community polls render the creator name and avatar and keep their original poll wrapper when results refresh', () => {
  const start = app.indexOf('function communityPollHtml(p,results){');
  const end = app.indexOf('\nasync function refreshCommunityPoll', start);
  const block = app.slice(start, end);
  assert.ok(block.includes('authorProfile?.name||communityMemberName(p.created_by)'));
  assert.ok(block.includes('community-poll-author-avatar'));
  assert.ok(block.includes("mine?'mine':''"));
  assert.ok(block.includes('data-community-poll='));
  assert.ok(app.includes("host.outerHTML=communityPollHtml(p,data||[])"));
});

test('community poll results refresh through safe poll-row Realtime signals without exposing vote identities', () => {
  assert.ok(communityPollRealtimeMigration.includes('ADD COLUMN IF NOT EXISTS results_updated_at'));
  assert.ok(communityPollRealtimeMigration.includes('UPDATE public.community_polls'));
  assert.ok(communityPollRealtimeMigration.includes('ALTER PUBLICATION supabase_realtime ADD TABLE public.community_polls'));
  assert.doesNotMatch(communityPollRealtimeMigration, /ALTER PUBLICATION supabase_realtime ADD TABLE public\\.community_poll_votes/);
  assert.ok(app.includes("table:'community_polls',filter:'community_id=eq.'+key"));
  assert.ok(app.includes("if(pollId)void refreshCommunityPoll(pollId)"));
});

test('community reactions are unrestricted by community preferences but remain member-authenticated', () => {
  assert.ok(app.includes('function communityAllowedReactions(){return [...new Set([...QUICK_REACTIONS,\'😮\',...EXTRA_REACTIONS])]}'));
  assert.doesNotMatch(app, /data-community-reaction|commReactions|allowed_reactions/);
  assert.ok(app.includes("rpc('toggle_community_comment_reaction'"));
  assert.ok(app.includes('visibleReactions.map'));
  assert.ok(app.includes("community_members"));
});


test('reaction RPCs keep authentication and membership checks but ignore community reaction preferences', () => {
  assert.ok(reactionRemovalMigration.includes('private.is_google_oauth_session()'));
  assert.ok(reactionRemovalMigration.includes('public.is_community_member(v_message.community_id)'));
  assert.ok(reactionRemovalMigration.includes('Community membership required'));
  assert.doesNotMatch(reactionRemovalMigration, /reactions_enabled|allowed_reactions|DROP POLICY|DISABLE ROW LEVEL SECURITY/i);
  assert.doesNotMatch(app, /data-community-reaction|commReactions|allowed_reactions/);
});

test('настройки пользователя синхронизируются через Realtime на других устройствах', () => {
  assert.ok(app.includes("table:'user_settings',filter:'user_id=eq.'+ownerId"));
  assert.ok(app.includes('remoteAt<=localAppearanceTimestamp'));
  assert.ok(app.includes('settings={...settings,...row.preferences}'));
  assert.ok(userSettingsRealtimeMigration.includes('ALTER PUBLICATION supabase_realtime ADD TABLE public.user_settings'));
});


test('уведомления сообщества отделены от модераторского мута', () => {
  assert.ok(app.includes('notifications_muted_until'));
  assert.ok(app.includes("rpc('set_community_notification_mute'"));
  assert.ok(communityPermissionsMigration.includes('ADD COLUMN IF NOT EXISTS notifications_muted_until'));
  assert.ok(communityPermissionsMigration.includes('SET notifications_muted_until = p_muted_until'));
  assert.ok(app.includes('muted=!!m.muted_until'));
  assert.ok(communityPermissionsMigration.includes('DROP POLICY IF EXISTS community_comments_add'));
  assert.ok(communityPermissionsMigration.includes('DROP POLICY IF EXISTS community_polls_create'));
});


test('удаление чата, сообщества и комментария проверяет реально удалённую строку', () => {
  assert.ok(app.includes("delete().eq('conversation_id',chat.id).eq('user_id',user.id).select('conversation_id').maybeSingle()"));
  assert.ok(app.includes("delete().eq('id',c.id).select('id').maybeSingle()"));
  assert.ok(app.includes("delete().eq('community_id',c.id).eq('user_id',user.id).select('user_id').maybeSingle()"));
  assert.ok(app.includes("delete().eq('id',message.id).select('id').maybeSingle()"));
  assert.ok(app.includes("if(error||!deleted)"));
});


test('пересылка альбома копирует все фото и переписывает ссылки для получателя', () => {
  assert.ok(app.includes("const album=m?.kind==='album'?parseAlbumPayload(m):null"));
  assert.ok(app.includes("for(const item of sourceItems)"));
  assert.ok(app.includes("createSignedUrls(uploads.map(item=>item.path),604800)"));
  assert.ok(app.includes("body:copied?.body??m.body??''"));
  assert.ok(app.includes("cleanup:()=>sb.storage.from(bucket).remove(uploads.map(item=>item.path))"));
  assert.ok(photoAlbumMigration.includes("kind = ANY"));
  assert.ok(photoAlbumMigration.includes("OLD.kind = 'album'"));
  assert.ok(photoAlbumMigration.includes("jsonb_array_elements(v_album -> 'items')"));
  assert.ok(photoAlbumMigration.includes("v_path NOT LIKE v_prefix || '%'"));
  assert.ok(albumCleanupFixMigration.includes("IF position('..' in v_path) > 0 THEN"));
  assert.equal(albumCleanupFixMigration.includes("position('/' in substring"), false);
});
