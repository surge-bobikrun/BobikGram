
const SUPABASE_URL='https://kjcmgughjqpurumljpbu.supabase.co';
const SUPABASE_KEY='sb_publishable_mAg6up1SHNJuOE4T9m6N5w_OAKHVOf5';
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}});
window.__bgConversationLoadSeq=Number(window.__bgConversationLoadSeq)||0;
let user=null,profile=null,current=null,conversations=[],people=[],messages=[],messageCache=new Map(),messageCacheAt=new Map(),directMessageChanges=new Map(),conversationLocalLast=new Map(),channel=null,conversationListChannel=null,conversationListOwnerId='',activeTab='chats',presenceTimer=null,directTypingTimer=null,directTypingAt=0,hasMoreMessages=false,loadingOlderMessages=false,directMessageLoadSeq=0,communityPreviewSeq=0,communityListLoadSeq=0,communityOpenSeq=0,communityCommentsSeq=0,conversationLoadError=null,settings={theme:'dark',mode:'dark',colorTheme:'classic',font:'onest',messageSize:'normal',wallpaper:'bobik',wallpaperIntensity:.12,wallpaperPatternOff:false,wallpaperOverrides:{},customWallpaperData:'',sound:true,chatPreview:'on',compactChats:'on',animations:'on'};
let wallpaperEditScope='global',localAppearanceTimestamp=0;
const supabaseDebugEnabled=new URLSearchParams(location.search).get('debug')==='1';
let supabaseDebugEntries=[],directProfileLoadSeq=0;
function renderSupabaseDebugPanel(){if(!supabaseDebugEnabled)return;let panel=document.getElementById('supabaseDebugPanel');if(!panel){panel=document.createElement('section');panel.id='supabaseDebugPanel';panel.className='supabase-debug-panel';panel.innerHTML='<header><b>Диагностика Supabase</b><button type="button" data-debug-copy>Копировать</button><button type="button" data-debug-close aria-label="Скрыть">×</button></header><pre></pre>';document.body.appendChild(panel);panel.addEventListener('click',async event=>{if(event.target.closest('[data-debug-close]')){panel.classList.add('is-collapsed');return}if(event.target.closest('[data-debug-copy]')){const copied=await copyTextWithFallback(JSON.stringify(supabaseDebugEntries,null,2));toast(copied?'Ошибки скопированы':'Не удалось скопировать ошибки')}})}panel.querySelector('pre').textContent=supabaseDebugEntries.length?supabaseDebugEntries.map((item,index)=>`${index+1}. ${item.time} · ${item.operation}\nКод: ${item.code||'—'}\n${item.message}\nDetails: ${item.details||'—'}\nHint: ${item.hint||'—'}`).join('\n\n'):'Ошибок Supabase пока нет.';panel.classList.remove('is-collapsed')}
function recordSupabaseInfo(operation,message){if(!supabaseDebugEnabled)return;const entry={time:new Date().toLocaleString('ru-RU'),operation:String(operation||'Supabase'),code:'OK',message:String(message||''),details:'',hint:''};supabaseDebugEntries.push(entry);if(supabaseDebugEntries.length>20)supabaseDebugEntries=supabaseDebugEntries.slice(-20);renderSupabaseDebugPanel()}
function recordSupabaseError(operation,error){if(!error)return;const entry={time:new Date().toLocaleString('ru-RU'),operation:String(operation||'Supabase'),code:error.code||error.statusCode||'',message:String(error.message||error),details:error.details||'',hint:error.hint||''};supabaseDebugEntries.push(entry);if(supabaseDebugEntries.length>20)supabaseDebugEntries=supabaseDebugEntries.slice(-20);console.error('[BobikGram Supabase]',entry);renderSupabaseDebugPanel()}
let chatListFilter='all',unreadBoundaryId=null,selectedMessageIds=new Set(),selectedMessageScope='',globalSearchScope='all',globalSearchTimer=null,globalSearchSeq=0;
let shellGeometryObserver=null;
function updateShellGeometry(){
 const header=document.getElementById('appTop'),nav=document.querySelector('.nav'),root=document.documentElement;
 const headerHeight=header?.getBoundingClientRect().height||0,navHeight=nav?.getBoundingClientRect().height||0;
 if(headerHeight>0)root.style.setProperty('--shell-header-height',Math.ceil(headerHeight)+'px');
 if(navHeight>0)root.style.setProperty('--shell-nav-height',Math.ceil(navHeight)+'px');
}
function observeShellGeometry(){
 const header=document.getElementById('appTop'),nav=document.querySelector('.nav');
 if(typeof ResizeObserver==='function'&&header&&nav){shellGeometryObserver=new ResizeObserver(updateShellGeometry);shellGeometryObserver.observe(header);shellGeometryObserver.observe(nav)}
 window.addEventListener('resize',updateShellGeometry,{passive:true});updateShellGeometry();
}
observeShellGeometry();
// Из прилипших к верху дат показываем только последнюю, чтобы плашки не накладывались.
document.addEventListener('scroll',event=>{
 const port=event.target,days=port?.querySelectorAll?.(':scope > .day.glass-date');
 if(!days?.length)return;
 const style=getComputedStyle(port),edge=port.getBoundingClientRect().top+(parseFloat(style.paddingTop)||0);
 const stuck=[...days].filter(day=>day.getBoundingClientRect().top<=edge+(parseFloat(getComputedStyle(day).top)||0)+1);
 days.forEach(day=>{day.style.visibility=stuck.includes(day)&&day!==stuck.at(-1)?'hidden':''});
},{capture:true,passive:true});
let conversationGeometryObserver=null;
let communityPostViewObserver=null;
function updateConversationGeometry(){
 const measure=(port,header,pin,owner)=>{
  if(!port||!header||!owner||!header.getClientRects().length)return;
  const portRect=port.getBoundingClientRect(),ownerRect=owner.getBoundingClientRect(),headerRect=header.getBoundingClientRect();
  const headerBottom=Math.max(0,headerRect.bottom-portRect.top),pinVisible=!!pin&&!pin.classList.contains('hidden')&&pin.getClientRects().length>0,pinRect=pinVisible?pin.getBoundingClientRect():null,pinHeight=pinRect?.height||0;
  const pinTop=Math.max(0,headerRect.bottom-ownerRect.top)+8,dateTop=Math.max(4,(pinVisible?Math.max(headerBottom,pinRect.bottom-portRect.top):headerBottom)+6-(parseFloat(getComputedStyle(port).paddingTop)||0));
  owner.style.setProperty('--pinned-top',Math.ceil(pinTop)+'px');owner.style.setProperty('--pinned-h',Math.ceil(pinHeight)+'px');port.style.setProperty('--pinned-h',Math.ceil(pinHeight)+'px');port.style.setProperty('--date-stick-top',Math.ceil(dateTop)+'px');
 };
 measure(document.getElementById('messages'),document.querySelector('#chatScreen .chathead'),document.getElementById('pinnedBar'),document.getElementById('chatScreen'));
 const community=document.querySelector('.community-conversation');measure(community?.querySelector('.community-timeline'),community?.querySelector('.community-chat-header'),community?.querySelector('#communityPinned'),community);
 const comments=document.querySelector('.comments-page'),commentList=comments?.querySelector('.comments-page-list');measure(commentList,comments?.querySelector('.comments-page-head'),null,comments);
}
function observeConversationGeometry(){
 if(typeof ResizeObserver==='function'){
  conversationGeometryObserver||=new ResizeObserver(updateConversationGeometry);conversationGeometryObserver.disconnect();
  document.querySelectorAll('#chatScreen .chathead,#pinnedBar,#messages,.community-conversation,.community-chat-header,#communityPinned,.community-timeline,.comments-page,.comments-page-head,.comments-page-list').forEach(node=>conversationGeometryObserver.observe(node));
 }
 updateConversationGeometry();
}
window.addEventListener('resize',updateConversationGeometry,{passive:true});window.visualViewport?.addEventListener('resize',updateConversationGeometry,{passive:true});observeConversationGeometry();
function cacheDirectMessages(chatId,rows=messages,markFresh=String(current?.id)===String(chatId)){const key=String(chatId);messageCache.set(key,rows.slice());messageCacheAt.set(key,markFresh?Date.now():0)}
function cacheFailedDirectMessage(target,row){const key=String(target.id),active=String(current?.id)===key,rows=(active?messages:(messageCache.get(key)||[])).slice(),index=rows.findIndex(message=>String(message.id)===String(row.id));if(index>=0)rows[index]=row;else rows.push(row);cacheDirectMessages(key,rows,active)}
function recordDirectMessageChange(row,deleted=false){if(!row?.id)return;const key=String(row.id);directMessageChanges.delete(key);directMessageChanges.set(key,{at:Date.now(),deleted,conversationId:String(row.conversation_id||''),row:deleted?null:{...row}});if(directMessageChanges.size>500)directMessageChanges.delete(directMessageChanges.keys().next().value)}
const iconPaths={back:'<path d="m15 18-6-6 6-6"/><path d="M9 12h11"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',send:'<path d="m3 11 18-8-8 18-2.5-7.5L3 11Z"/><path d="m10.5 13.5 4-4"/>',pin:'<path d="m16 3 5 5-4 1-3 3v5l-2 2-2-6-4-4 2-2h5l3-3Z"/><path d="m2 22 7-7"/>',pinFilled:'<path d="m16 3 5 5-4 1-3 3v5l-2 2-2-6-4-4 2-2h5l3-3Z"/><path d="m2 22 7-7"/>',chat:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v9a2.5 2.5 0 0 1-2.5 2.5H9l-5 4V5.5Z"/><path d="M8 8h8M8 12h5"/>',group:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c.5-3.2 2.6-5 6-5s5.5 1.8 6 5M15 14c3.2-.3 5.2 1.4 6 4"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m19 13.5 1.2 1-.9 1.6-1.5-.4a7 7 0 0 1-1.4.8l-.3 1.5h-2l-.4-1.5a7 7 0 0 1-1.5-.8l-1.4.4-1-1.6 1.2-1a6 6 0 0 1 0-1.7l-1.2-1 .9-1.6 1.5.4a7 7 0 0 1 1.4-.8l.4-1.5h2l.3 1.5a7 7 0 0 1 1.5.8l1.4-.4 1 1.6-1.2 1a6 6 0 0 1 0 1.7Z"/>',profile:'<circle cx="12" cy="8" r="3.5"/><path d="M4.5 21c.6-4.1 3.1-6.2 7.5-6.2s6.9 2.1 7.5 6.2"/>',search:'<circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 4.2 4.2"/>',image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>',text:'<path d="M4 6h16M4 12h16M4 18h9"/>',privacy:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',motion:'<path d="M5 15a7 7 0 1 1 13 0"/><path d="m12 12 4-4M5 20h14"/>',volume:'<path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M17 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/>',bell:'<path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',edit:'<path d="m4 16-.8 4.8L8 20l11-11-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',file:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v6h5M9 14h7M9 17h7"/>'};
Object.assign(iconPaths,{next:'<path d="m9 18 6-6-6-6"/>',chevronDown:'<path d="m6 9 6 6 6-6"/>',plus:'<path d="M12 5v14M5 12h14"/>',play:'<path d="m8 5 11 7-11 7V5Z"/>',pause:'<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',check:'<path d="m5 12 4 4L19 6"/>',checkDouble:'<path d="m2.5 12 4 4L16.5 6M9 12l4 4L22 7"/>',camera:'<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',channel:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9h8M8 13h8M8 17h5"/>'});
Object.assign(iconPaths,{music:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',poll:'<path d="M5 20V9M12 20V4M19 20v-7"/><path d="M3 20h18"/>'});
Object.assign(iconPaths,{minus:'<path d="M5 12h14"/>'});
Object.assign(iconPaths,{stop:'<rect x="5" y="5" width="14" height="14" rx="3"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.4 2.4 0 1 1 4 1.8c-1 .8-1.7 1.2-1.7 2.7M12 17h.01"/>'});
iconPaths.reply='<path d="m9 8-5 5 5 5M4 13h9a6 6 0 0 1 6 6v1"/>';
iconPaths.trash='<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7M14 10v7"/>';
function icon(name,size=20){return '<svg class="icon-svg icon-'+esc(name)+'" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(iconPaths[name]||iconPaths.chat)+'</svg>'}
function httpUrl(value){const raw=String(value??'').trim();if(!raw)return '';try{const url=new URL(raw,location.origin);return url.protocol==='http:'||url.protocol==='https:'?url.href:''}catch(_){return ''}}
function dogFace(){return '<span class=dog-face aria-hidden=true>🐶</span>'}
document.querySelectorAll('.brand .dog,.auth-brandline .brand-dog').forEach(el=>el.innerHTML=dogFace());document.querySelectorAll('.empty .bigdog').forEach(el=>el.innerHTML=dogFace());
function openGlassPopover(anchor,html,onAction){
 const previous=document.querySelector('.glass-popover:not(.is-closing)');if(previous){const sameAnchor=previous._anchor===anchor;previous._cleanup?.();if(sameAnchor)return}
 const pop=document.createElement('div');pop.className='glass-popover';pop.innerHTML=html;document.body.append(pop);
 const r=anchor?.getBoundingClientRect?.()||{left:innerWidth/2,right:innerWidth/2,top:innerHeight/2,bottom:innerHeight/2},b=pop.getBoundingClientRect();let left=Math.max(10,Math.min(innerWidth-b.width-10,r.right-b.width)),top=r.bottom+8;if(top+b.height>innerHeight-10)top=Math.max(10,r.top-b.height-8);pop.style.left=left+'px';pop.style.top=top+'px';
 let closing=false;const close=()=>{if(closing)return;closing=true;document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);pop.classList.add('is-closing');pop.inert=true;pop.setAttribute('aria-hidden','true');pop.style.pointerEvents='none';const remove=()=>pop.remove();if(matchMedia('(prefers-reduced-motion: reduce)').matches)remove();else pop.addEventListener('animationend',remove,{once:true});setTimeout(remove,190)};
 const outside=e=>{if(!pop.contains(e.target)&&!anchor?.contains(e.target))close()};
 const escape=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}};pop._anchor=anchor;pop._cleanup=close;
 document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);
 pop.onclick=e=>{const button=e.target.closest('[data-pop-action]');if(!button)return;const key=button.dataset.popAction,value=button.dataset.value;close();onAction(key,value,e)};
}
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let toastTimer=0;
function toast(s){const host=$('toast');if(!host)return;host.textContent=String(s??'');host.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>{host.classList.add('hidden');toastTimer=0},2600)}
function avatar(url,name){const safe=httpUrl(url);if(safe&&url!=='builtin:dog')return `<img src="${esc(safe)}" alt="">`;return '<span class="dog-avatar">'+dogFace()+'</span>'}
function setAvatar(el,url,name){el.innerHTML=avatar(url,name)}
function descriptionMarkup(value,empty='Описание пока не добавлено'){
 const raw=String(value||'').trim();if(!raw)return esc(empty);
 const html=raw.split(/(https?:\/\/[^\s]+)/gi).map(part=>{
  if(!/^https?:\/\//i.test(part))return esc(part);
  const match=part.match(/^(.+?)([),.!?;:]*)$/),candidate=match?.[1]||part,punctuation=match?.[2]||'',url=httpUrl(candidate);
  return url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(candidate)+'</a>'+esc(punctuation):esc(part);
 }).join('');
 const long=raw.length>240;return '<div class="profile-description"><div class="profile-description-text'+(long?' is-clamped':'')+'" data-description-text>'+html+'</div>'+(long?'<button type="button" class="profile-description-toggle" data-description-toggle aria-expanded="false">Показать полностью</button>':'')+'</div>';
}
function usernameCard(value){const handle=String(value||'').trim().replace(/^@/,''),label=handle?'@'+handle:'Не задано';return '<div class="profile-username-card"><span><small>Имя пользователя</small><b>'+esc(label)+'</b></span><button type="button" class="iconbtn" data-copy-username="'+esc(handle?'@'+handle:'')+'" aria-label="Копировать имя пользователя" '+(handle?'':'disabled')+'>'+icon('text',17)+'</button></div>'}
async function copyTextWithFallback(value){
 const text=String(value||'');if(!text)return false;
 try{if(globalThis.navigator?.clipboard?.writeText){await navigator.clipboard.writeText(text);return true}}catch(_){}
 const field=document.createElement('textarea');field.value=text;field.setAttribute('readonly','');field.setAttribute('aria-hidden','true');field.style.cssText='position:fixed;inset:auto auto 0 -9999px;opacity:0;pointer-events:none';document.body.append(field);field.focus({preventScroll:true});field.select();field.setSelectionRange(0,field.value.length);
 let copied=false;try{copied=!!document.execCommand('copy')}catch(_){}finally{field.remove()}return copied;
}
document.addEventListener('click',async event=>{
 const toggle=event.target.closest('[data-description-toggle]');if(toggle){const copy=toggle.parentElement?.querySelector('[data-description-text]'),expanded=toggle.getAttribute('aria-expanded')==='true';copy?.classList.toggle('is-clamped',expanded);toggle.setAttribute('aria-expanded',String(!expanded));toggle.textContent=expanded?'Показать полностью':'Свернуть';return}
 const button=event.target.closest('[data-copy-username]');if(!button)return;const value=button.dataset.copyUsername;if(!value)return;button.disabled=true;const copied=await copyTextWithFallback(value);button.disabled=false;toast(copied?'Юзернейм скопирован':'Не удалось скопировать юзернейм');
});
document.addEventListener('error',event=>{const image=event.target;if(!image?.matches?.('.community-message-content img'))return;const placeholder=document.createElement('div');placeholder.className='community-media-placeholder';placeholder.setAttribute('role','img');placeholder.textContent='Не удалось загрузить медиа';image.replaceWith(placeholder)},true);

function openImagePreview(source,title='Просмотр изображения'){
 if(!source){toast('Изображение ещё не загружено');return}
 const isBlob=typeof Blob!=='undefined'&&source instanceof Blob;
 let src='';
 try{src=isBlob?URL.createObjectURL(source):String(source)}catch(_){toast('Не удалось открыть изображение');return}
 if(!src){toast('Изображение ещё не загружено');return}
 const overlay=document.createElement('div');overlay.className='image-lightbox';
 overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',title);
 const previousOverflow=document.body.style.overflow;
 let closed=false,scale=1;
  overlay.innerHTML='<div class="lightbox-top"><div class="lightbox-heading"><span class="lightbox-mark">BG</span><span><b class="lightbox-title"></b><small>Предпросмотр изображения</small></span></div><div class="lightbox-tools"><button type="button" class="lightbox-tool" data-zoom-out aria-label="Уменьшить">'+icon('minus',16)+'</button><button type="button" class="lightbox-tool" data-zoom-reset aria-label="Сбросить масштаб">100%</button><button type="button" class="lightbox-tool" data-zoom-in aria-label="Увеличить">'+icon('plus',16)+'</button><button type="button" class="lightbox-close" aria-label="Закрыть">'+icon('close')+'</button></div></div><div class="lightbox-stage"><img class="lightbox-image" alt=""><div class="lightbox-error hidden">Не удалось загрузить изображение. Возможно, ссылка устарела.</div></div><div class="lightbox-caption">Нажми вне изображения или Esc, чтобы закрыть</div>';
  overlay.querySelector('[data-zoom-out]').innerHTML=icon('minus',16);overlay.querySelector('[data-zoom-in]').innerHTML=icon('plus',16);
 const heading=overlay.querySelector('.lightbox-title'),img=overlay.querySelector('.lightbox-image'),stage=overlay.querySelector('.lightbox-stage');
 heading.textContent=title;img.alt=title;img.src=src;
 const zoom=()=>{img.style.transform='scale('+scale+')';overlay.querySelector('[data-zoom-reset]').textContent=Math.round(scale*100)+'%'};
 const close=()=>{
  if(closed)return;closed=true;overlay.remove();document.body.style.overflow=previousOverflow;document.removeEventListener('keydown',onKey);
  if(isBlob)URL.revokeObjectURL(src);
 };
 const onKey=e=>{if(e.key==='Escape')close();if(e.key==='+'||e.key==='='){scale=Math.min(3,scale+.2);zoom()}if(e.key==='-'){scale=Math.max(1,scale-.2);zoom()}};
 img.addEventListener('error',()=>{overlay.querySelector('.lightbox-error').classList.remove('hidden');img.classList.add('hidden')});
 overlay.querySelector('.lightbox-close').onclick=close;
 overlay.querySelector('[data-zoom-in]').onclick=()=>{scale=Math.min(3,scale+.2);zoom()};
 overlay.querySelector('[data-zoom-out]').onclick=()=>{scale=Math.max(1,scale-.2);zoom()};
 overlay.querySelector('[data-zoom-reset]').onclick=()=>{scale=1;zoom()};
 stage.addEventListener('click',e=>{if(e.target===stage)close()});
 overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
 document.body.appendChild(overlay);document.body.style.overflow='hidden';document.addEventListener('keydown',onKey);zoom();
}

function showAuth(){ $('bootSplash').classList.add('hidden');$('auth').classList.remove('hidden');$('app').classList.add('hidden') }
function showBootSplash(){ $('auth').classList.add('hidden');$('app').classList.add('hidden');$('bootSplash').classList.remove('hidden') }
function showApp(){ $('bootSplash').classList.add('hidden');$('auth').classList.add('hidden');$('app').classList.remove('hidden') }
let googleRedirectPending=false;
async function startGoogleSignIn(){
 const b=$('googleSignIn');if(googleRedirectPending)return;
 googleRedirectPending=true;
 if(b){b.disabled=true;b.setAttribute('aria-busy','true')}
 const status=$('authStatus');
 if(status)status.textContent='Открываем выбор Google-аккаунта…';
 try{
  const {error}=await sb.auth.signInWithOAuth({
   provider:'google',
   options:{
    redirectTo:location.origin+location.pathname,
    queryParams:{prompt:'select_account'}
   }
  });
  if(error)throw error;
 }catch(e){
  googleRedirectPending=false;
  if(b){b.disabled=false;b.removeAttribute('aria-busy')}
  if(status)status.textContent=e?.message||'Не удалось открыть Google. Попробуй ещё раз.';
  console.error('[BobikGram Google OAuth]',e);
 }
}
function renderAuthForm(){
 $('authTitle').textContent='Войди в BobikGram';
 $('authForm').innerHTML=`<button id="googleSignIn" class="btn primary auth-submit google-auth" type="button"><span class="google-g">G</span> Продолжить с Google</button>`;
 $('authSwitch').classList.remove('hidden');
 $('authSwitch').textContent='После входа останется придумать имя и юзернейм.';
 const b=$('googleSignIn');
 b.disabled=false;
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();startGoogleSignIn()});
}
renderAuthForm();
function clearSignedInState(){
 if(fullPage){fullPage.dirty=false;fullPage.onClose?.();fullPage.element.remove();fullPage=null}$('app')?.classList.remove('has-full-page');const pageUrl=new URL(location.href);pageUrl.searchParams.delete('bgPage');pageUrl.searchParams.delete('bgReturnTab');pageUrl.searchParams.delete('bgReturnCommunity');history.replaceState({},'',pageUrl);
 directMessageLoadSeq++;window.__bgConversationLoadSeq++;communityPreviewSeq++;communityListLoadSeq++;communityOpenSeq++;communityCommentsSeq++;
 clearTimeout(globalSearchTimer);chatListFilter='all';globalSearchScope='all';selectedMessageIds.clear();unreadBoundaryId=null;
 if(channel){void sb.removeChannel(channel);channel=null}stopConversationListSubscription();stopPresence();stopCommunityPresence();
 if(directTypingTimer){clearTimeout(directTypingTimer);directTypingTimer=null}directTypingAt=0;
 if(recorderInstance){recorderInstance.ondataavailable=null;recorderInstance.onstop=null;try{if(recorderInstance.state!=='inactive')recorderInstance.stop()}catch(_){}recorderInstance=null}recorderTarget=null;recorderChunks=[];recorderStream?.getTracks().forEach(track=>track.stop());recorderStream=null;stopCameraStream();
 user=null;profile=null;current=null;activeCommunity=null;activeTab='chats';conversationLoadError=null;conversations=[];people=[];messages=[];myCommunities=[];communityPosts=[];communityMembers=[];communityPolls=[];
 messageReplyTargets.clear();
 messageCache.clear();messageCacheAt.clear();directMessageChanges.clear();conversationLocalLast.clear();communityLastMessages.clear();communityPollResultCache.clear();communityCommentCache.clear();communityListLoadedAt=0;
 communityComposerDraft='';communityDraftCommunityId=null;hasMoreMessages=false;loadingOlderMessages=false;
  settings={theme:'dark',mode:'dark',colorTheme:'classic',font:'onest',messageSize:'normal',wallpaper:'bobik',wallpaperIntensity:.12,wallpaperPatternOff:false,wallpaperOverrides:{},customWallpaperData:'',sound:true,chatPreview:'on',compactChats:'on',animations:'on'};applySettings();clearTimeout(toastTimer);toastTimer=0;$('toast').classList.add('hidden');
 $('messages').innerHTML='';$('chatList').innerHTML='';$('suggestions').innerHTML='';$('messageInput').value='';$('topAvatar').innerHTML=avatar('builtin:dog','');$('screen').innerHTML='';$('screen').classList.add('hidden');$('screen').classList.remove('community-screen','direct-info-screen');$('layout').classList.remove('hidden','inchat');$('chatScreen').classList.add('hidden');$('welcome').classList.remove('hidden');$('app').classList.remove('conversation-mode');$('globalSearchResults').innerHTML='';$('globalSearchResults').classList.remove('open');$('modal').classList.add('hidden');
 document.dispatchEvent(new Event('bg-inbox-changed'));
}
$('logout').onclick=async()=>{const {error}=await sb.auth.signOut();if(error)toast(friendlyUserError(error,'выйти из аккаунта'))};
$('openMyProfile').onclick=()=>showTab('profile');
async function boot(u){user=u;showBootSplash();await bootProfile(u)}
let bootingUserId=null,bootingPromise=null,bootedUserId=null;
function bootOnce(u){
 if(!u?.id)return Promise.resolve();
 if(bootingUserId===u.id)return bootingPromise;
 if(bootedUserId===u.id)return Promise.resolve();
 bootingUserId=u.id;
 bootingPromise=Promise.resolve().then(()=>boot(u)).then(()=>{bootedUserId=u.id}).finally(()=>{if(bootingUserId===u.id){bootingUserId=null;bootingPromise=null}});
 return bootingPromise;
}
async function restoreSessionWithRetry(){
 let lastError=null;
 for(let attempt=0;attempt<3;attempt++){
  try{const {data,error}=await sb.auth.getSession();if(!error)return data?.session||null;lastError=error}
  catch(error){lastError=error}
  const transient=/failed to fetch|network|timeout|temporar|load failed/i.test(String(lastError?.message||lastError||''));
  if(!transient||attempt===2)throw lastError;
  await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
 }
 throw lastError||new Error('Session restore failed');
}
async function bootProfile(u){
 if(user?.id&&String(user.id)!==String(u?.id))clearSignedInState();user=u;showBootSplash();$('userTag').textContent='Мой профиль';$('chatList').innerHTML='<div class="loading-row"><i></i><span>Загружаем чаты</span></div>';
 await Promise.allSettled([loadProfile(),loadSettings()]);if(String(user?.id)!==String(u?.id))return;showApp();
 if(!profile){$('chatList').innerHTML='<div class="card stack"><b>Не удалось загрузить профиль</b><p class="muted">Чаты пока недоступны. Проверь соединение и повтори загрузку.</p><button type="button" class="btn primary" id="profileLoadRetry">Повторить</button></div>';$('profileLoadRetry').onclick=()=>void bootProfile(u);return}
 const initialRoute=new URLSearchParams(location.search).get('bgPage');
 if(!profile.profile_complete){if(initialRoute==='profile-setup')restoreFullPageFromState(history.state);else openProfileSetup();return}
 const initialParentTab=new URLSearchParams(location.search).get('bgReturnTab');showTab(['chats','profile','settings','communities'].includes(initialParentTab)?initialParentTab:'chats');subscribeConversationList();startPresence();void Promise.all([refreshAll(),loadCommunities()]).then(()=>renderLists()).catch(error=>{console.error('Initial data load failed:',error);toast(friendlyUserError(error,'загрузить данные'))});
 if(initialRoute)restoreFullPageFromState(history.state);
 const inv=new URLSearchParams(location.search).get('invite');if(inv){const url=new URL(location.href);url.searchParams.delete('invite');history.replaceState(history.state,'',url);void joinInvite(inv)}
}
async function signProfileRows(rows){
 const result=(rows||[]).map(row=>row?{...row}:row),groups=new Map();
 for(const row of result){if(!row)continue;for(const key of ['avatar_url','banner_url','bio_image_url']){const value=row[key];if(!value)continue;try{const u=new URL(value,location.origin),m=u.pathname.match(/\/storage\/v1\/object\/(?:public|sign)\/avatars\/(.+)$/);if(!m)continue;const token=u.searchParams.get('token');if(token){try{const data=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(Number(data.exp)>Date.now()/1000+3600)continue}catch(_){}}const path=decodeURIComponent(m[1]);if(!groups.has(path))groups.set(path,[]);groups.get(path).push({row,key})}catch(_){}}}
 if(groups.size){const paths=[...groups.keys()],{data,error}=await sb.storage.from('avatars').createSignedUrls(paths,604800);if(error)console.warn('Profile image signing failed:',error.message);else for(const signed of data||[]){if(!signed.signedUrl)continue;for(const target of groups.get(signed.path)||[])target.row[target.key]=signed.signedUrl}}
 return result;
}
async function signProfileMedia(row){return (await signProfileRows([row]))[0]}
async function loadProfile(){const ownerId=String(user?.id||'');if(!ownerId)return;let data,error;try{({data,error}=await sb.from('profiles').select('*').eq('id',ownerId).maybeSingle())}catch(caught){if(String(user?.id)===ownerId)toast(friendlyUserError(caught,'загрузить профиль'));return}if(String(user?.id)!==ownerId)return;if(error){toast(friendlyUserError(error,'загрузить профиль'));return}profile=data?{...data}:null;if(!profile){toast('Профиль ещё создаётся. Обнови страницу через секунду.');return}const a=$('topAvatar');if(a)a.innerHTML=avatar(profile.avatar_url,profile.name);const id=profile.id,original={avatar_url:data.avatar_url,banner_url:data.banner_url,bio_image_url:data.bio_image_url};void signProfileMedia(data).then(signed=>{if(!signed||String(profile?.id)!==String(id))return;let changed=false;for(const key of Object.keys(original))if(profile[key]===original[key]){changed=changed||profile[key]!==signed[key];profile[key]=signed[key]}if(changed){const top=$('topAvatar');if(top)top.innerHTML=avatar(profile.avatar_url,profile.name);if(activeTab==='profile'&&!$('screen').classList.contains('direct-info-screen'))renderProfile()}}).catch(e=>console.warn('Profile image signing failed:',e.message))}
function normalizeSettings(){
 const design=window.BobikDesign,mode=settings.mode||settings.theme||'dark';settings.mode=['dark','light'].includes(mode)?mode:'dark';settings.theme=settings.mode;settings.font='onest';
 if(settings.colorTheme==='midnight'||!design?.COLOR_THEMES?.[settings.colorTheme])settings.colorTheme='classic';if(!design?.WALLPAPERS?.[settings.wallpaper])settings.wallpaper='bobik';
 const intensity=Number(settings.wallpaperIntensity??design?.WALLPAPERS?.[settings.wallpaper]?.intensity??.12);settings.wallpaperIntensity=Number.isFinite(intensity)?Math.max(0,Math.min(.22,intensity)):(design?.WALLPAPERS?.[settings.wallpaper]?.intensity??.12);
 settings.wallpaperPatternOff=settings.wallpaperPatternOff===true;settings.wallpaperOverrides=settings.wallpaperOverrides&&typeof settings.wallpaperOverrides==='object'?settings.wallpaperOverrides:{};
 settings.compactChats=settings.compactChats==='off'?'off':'on';settings.chatPreview=settings.chatPreview==='off'?'off':'on';settings.animations=settings.animations==='off'?'off':'on';
 settings.pinnedChats=Array.isArray(settings.pinnedChats)?[...new Set(settings.pinnedChats.map(String).filter(Boolean))]:[];
 settings.pinnedMessages=settings.pinnedMessages&&typeof settings.pinnedMessages==='object'&&!Array.isArray(settings.pinnedMessages)?settings.pinnedMessages:{};
 return settings;
}
function appearanceSettingsSnapshot(){return {mode:settings.mode||settings.theme||'dark',theme:settings.mode||settings.theme||'dark',colorTheme:settings.colorTheme||'classic',wallpaper:settings.wallpaper||'bobik',wallpaperIntensity:settings.wallpaperIntensity??.12,wallpaperPatternOff:!!settings.wallpaperPatternOff,wallpaperOverrides:settings.wallpaperOverrides||{},customWallpaperData:settings.customWallpaperData||''}}
function persistAppearanceSettings(savedAt=Date.now()){if(!user?.id)return;localAppearanceTimestamp=savedAt;try{const appearance=appearanceSettingsSnapshot();localStorage.setItem('bg-appearance-v2:'+String(user.id),JSON.stringify({appearance,savedAt}));localStorage.setItem('bg-appearance-bootstrap-v1',JSON.stringify({mode:appearance.mode,colorTheme:appearance.colorTheme,wallpaper:appearance.wallpaper}))}catch(error){console.warn('Local appearance cache unavailable:',error?.message||error)}}
function loadAppearanceCache(ownerId){localAppearanceTimestamp=0;try{const cached=localStorage.getItem('bg-appearance-v2:'+ownerId);if(cached){const parsed=JSON.parse(cached),appearance=parsed?.appearance&&typeof parsed.appearance==='object'?parsed.appearance:parsed;settings={...settings,...appearance};localAppearanceTimestamp=Number(parsed?.savedAt)||0}}catch(error){console.warn('Local appearance cache invalid:',error?.message||error)}normalizeSettings();applySettings();return localAppearanceTimestamp}
async function loadSettings(){
 const ownerId=String(user?.id||'');if(!ownerId)return;
 const cachedAt=loadAppearanceCache(ownerId),cachedAppearance=appearanceSettingsSnapshot();
 try{
  const {data,error}=await sb.from('user_settings').select('preferences,updated_at').eq('user_id',ownerId).maybeSingle();
  if(error)throw error;if(String(user?.id)!==ownerId)return;
  const remoteAt=Date.parse(data?.updated_at||'')||0;
  if(data?.preferences&&typeof data.preferences==='object'){
   settings={...data.preferences,...(cachedAt>remoteAt?cachedAppearance:{})};
   if(!Object.prototype.hasOwnProperty.call(data.preferences,'mode')&&['light','dark'].includes(data.preferences.theme))settings.mode=data.preferences.theme;
   localAppearanceTimestamp=Math.max(remoteAt,cachedAt);
  }
 }catch(error){if(String(user?.id)===ownerId)console.warn('Settings load failed:',error?.message||error)}
 if(String(user?.id)===ownerId){normalizeSettings();persistAppearanceSettings(Math.max(localAppearanceTimestamp,Date.now()));applySettings()}
}
function applyWallpaperLayer(element,wallpaperId,mode,intensity,patternOff,customPhoto=''){
 if(!element)return;const design=window.BobikDesign,dpr=Math.min(2,window.devicePixelRatio||1),wallpaper=design?.WALLPAPERS?.[wallpaperId]||design?.WALLPAPERS?.bobik;
 let gradient=design?.wallpaperGradient(wallpaperId,mode)||'linear-gradient(145deg,#101a2b,#182847)',tile='none';
 if(wallpaperId==='custom'&&/^data:image\/(?:jpeg|webp|png);base64,/i.test(customPhoto)){gradient='linear-gradient(rgba(8,13,22,.28),rgba(8,13,22,.28)),url("'+customPhoto+'")';if(mode==='light')gradient='linear-gradient(rgba(241,245,249,.18),rgba(241,245,249,.18)),url("'+customPhoto+'")'}
 else if(!patternOff&&wallpaper?.emoji?.length){tile=design.wallpaperTile(wallpaperId,mode,dpr,intensity)||'none'}
 element.dataset.wallpaper=wallpaperId;element.style.setProperty('--wallpaper-gradient',gradient);element.style.setProperty('--wallpaper-image',tile);element.style.setProperty('--wallpaper-image-list',tile==='none'?'none':design.wallpaperTile(wallpaperId,mode,dpr,intensity*.6)||'none');element.style.setProperty('--wallpaper-tile-size','320px');
}
function applyWallpaperSettings(){
 const mode=settings.mode||settings.theme||'dark',globalId=settings.wallpaper||'bobik',intensity=Number(settings.wallpaperIntensity??.12),off=!!settings.wallpaperPatternOff,body=document.body;
  body.dataset.wallpaper=globalId;document.documentElement.dataset.wallpaper=globalId;applyWallpaperLayer(body,globalId,mode,intensity,off,settings.customWallpaperData);applyWallpaperLayer(document.querySelector('.sidebar'),globalId,mode,intensity*.6,off,settings.customWallpaperData);
 const scope=current?'direct:'+String(current.id):activeCommunity?'community:'+String(activeCommunity.id):'',override=scope?settings.wallpaperOverrides?.[scope]:null,chatId=typeof override==='string'?override:override?.wallpaper||globalId;
 applyWallpaperLayer($('messages'),chatId,mode,intensity,off,settings.customWallpaperData);applyWallpaperLayer(document.querySelector('.community-timeline'),chatId,mode,intensity,off,settings.customWallpaperData);
}
function applySettings(){
 normalizeSettings();const body=document.body,root=document.documentElement,design=window.BobikDesign,tokens=design?.resolveTheme(settings.mode,settings.colorTheme);
 body.classList.toggle('light',settings.mode==='light');body.dataset.mode=settings.mode;body.dataset.colorTheme=settings.colorTheme;root.dataset.mode=settings.mode;root.dataset.colorTheme=settings.colorTheme;
 if(tokens){for(const [name,value] of Object.entries({'--bg':tokens.bg,'--surface':tokens.surface,'--surface-2':tokens.elevated,'--surface-3':settings.mode==='light'?'#F1F4F8':tokens.elevated,'--text':tokens.text,'--text-2':tokens.text2,'--text-3':tokens.text3,'--muted':tokens.text2,'--subtle':tokens.text3,'--accent':tokens.accentText,'--accent-brand':tokens.accent,'--accent-lift':tokens.accentLift,'--accent-button-text':tokens.accentButtonText,'--accent-strong':tokens.accentText,'--active-fill':'color-mix(in srgb,'+tokens.accent+' 16%,transparent)','--incoming-text':tokens.incomingText,'--bubble-outgoing-start':tokens.outgoingStart,'--bubble-outgoing-end':tokens.outgoingEnd,'--bubble-outgoing-text':tokens.outgoingText,'--success':tokens.status.success,'--warning':tokens.status.warning,'--danger':tokens.status.danger,'--glass-fill':tokens.glass,'--theme-tint':tokens.accent,'--overlay':'rgba(15,23,42,.35)'}))body.style.setProperty(name,value)}
 root.style.colorScheme=settings.mode==='light'?'light':'dark';root.style.backgroundColor=tokens?.bg||'#263744';document.querySelector('meta[name="theme-color"]')?.setAttribute('content',tokens?.bg||'#263744');
 settings.compactChats=settings.compactChats==='off'?'off':'on';body.dataset.messageSize=settings.messageSize||'normal';body.dataset.chatPreview=settings.chatPreview||'on';body.dataset.compactChats=settings.compactChats;body.classList.toggle('reduce-motion',settings.animations==='off');root.style.setProperty('--radius',settings.messageSize==='compact'?'12px':settings.messageSize==='large'?'22px':'18px');body.style.fontFamily='var(--font-family)';
 applyWallpaperSettings();
}
let settingsWriteQueue=Promise.resolve();
async function saveSettings(){
 if(!user?.id)return false;
 normalizeSettings();applySettings();
 const ownerId=user.id,updatedAt=new Date().toISOString(),snapshot=JSON.parse(JSON.stringify(settings));
 persistAppearanceSettings(Date.parse(updatedAt));
 const write=async()=>{
  try{
   const {error}=await sb.from('user_settings').upsert({user_id:ownerId,preferences:snapshot,updated_at:updatedAt});
   if(error)throw error;
   return true;
  }catch(error){if(String(user?.id)===String(ownerId))toast(friendlyUserError(error,'сохранить настройки'));return false}
 };
 const result=settingsWriteQueue.then(write,write);
 settingsWriteQueue=result.then(()=>undefined,()=>undefined);
 return result;
}
function openProfileSetup(options={}){
 openFullPage('profile-setup','Создать профиль','<div class="setup-head"><span class="eyebrow">ПОСЛЕДНИЙ ШАГ</span><h2>Твой профиль BobikGram</h2><p>Добавь фото и баннер, придумай имя и юзернейм. Значок можно выбрать прямо сейчас.</p></div>'+
  '<div class="setup-avatar-line"><div class="setup-avatar-preview" id="pAvatarPreview">🐶</div><div><b>Аватар</b><div class="small muted">Квадратное фото, которое видно в чатах.</div><label class="file-pick">'+icon('plus',15)+' Загрузить и обрезать<input id="pAvatar" type="file" accept="image/*"></label></div></div>'+
 '<section class="edit-section" style="margin-bottom:14px"><div class="edit-section-title">Баннер профиля · необязательно</div><div class="edit-banner-preview" id="pBannerPreview" role="button" tabindex="0" aria-label="Предпросмотр баннера">Баннер пока не установлен</div><label class="file-pick">＋ Добавить и обрезать баннер<input id="pBanner" type="file" accept="image/*"></label></section>'+
  '<div class="setup-form"><label class="field-label" for="pName">Имя</label><input class="field" id="pName" maxlength="64" placeholder="Как тебя называть?"><label class="field-label" for="pUsername">Юзернейм</label><div class="username-entry"><span class="username-dog">🐶</span><span class="username-at">@</span><input id="pUsername" maxlength="32" autocomplete="username" placeholder="username"></div><div class="username-hint" id="pUsernameHint">Минимум 5 символов · латиница, цифры и _</div><label class="field-label">Значок возле имени</label>'+badgePicker('','setupBadgePicker')+'<label class="field-label" for="pBio">О себе</label><textarea class="field" id="pBio" maxlength="300" placeholder="Пара слов о себе…"></textarea><div class="setup-error" id="setupError"></div><button class="btn primary setup-submit" id="saveFirst">Создать профиль</button></div>',{...options,mandatory:true,onClose:releaseDialogPreviewUrls,onBack:()=>{if(confirm('Выйти из создания профиля?'))void sb.auth.signOut()}});
 const files={avatar:null,banner:null};
 $('pBannerPreview').onclick=()=>openImagePreview(files.banner,'Предпросмотр баннера');
 $('pBannerPreview').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openImagePreview(files.banner,'Предпросмотр баннера')}};
 $('pAvatar').onchange=async()=>{const f=$('pAvatar').files[0];if(!f)return;try{const cropped=await cropImageFile(f,1,'Обрезка аватара');if(cropped){files.avatar=cropped;$('pAvatarPreview').innerHTML='<img src="'+createDialogPreviewUrl(cropped)+'" alt="Аватар">'}else $('pAvatar').value=''}catch(e){$('setupError').textContent=e.message;$('pAvatar').value=''}};
 $('pBanner').onchange=async()=>{const f=$('pBanner').files[0];if(!f)return;try{const cropped=await cropImageFile(f,3.25,'Обрезка баннера');if(cropped){files.banner=cropped;$('pBannerPreview').innerHTML='<img src="'+createDialogPreviewUrl(cropped)+'" alt="Баннер">'}else $('pBanner').value=''}catch(e){$('setupError').textContent=e.message;$('pBanner').value=''}};
 $('setupBadgePicker').onclick=e=>{const b=e.target.closest('[data-badge-value]');if(!b)return;document.querySelectorAll('#setupBadgePicker [data-badge-value]').forEach(x=>x.classList.toggle('selected',x===b));};
 $('pUsername').oninput=()=>{const v=$('pUsername').value.trim().toLowerCase(),h=$('pUsernameHint');h.className='username-hint'+(v.length<5||!/^[a-z0-9_]{5,32}$/.test(v)?' warning':' valid');h.textContent=v.length<5?'Минимум 5 символов: осталось '+(5-v.length):(!/^[a-z0-9_]{5,32}$/.test(v)?'Только латиница, цифры и _':'Формат подходит; проверим уникальность при сохранении.')};
 $('saveFirst').onclick=async()=>{
  const name=$('pName').value.trim(),username=$('pUsername').value.trim().toLowerCase(),bio=$('pBio').value.trim(),badge=document.querySelector('#setupBadgePicker .selected')?.dataset.badgeValue||'';
  const err=$('setupError');err.textContent='';
  if(!name||!bio||!files.avatar){err.textContent='Добавь аватар, имя и описание.';return}
  if(username.length<5||!/^[a-z0-9_]{5,32}$/.test(username)){err.textContent='Юзернейм должен содержать 5–32 символа: латиницу, цифры или _.';return}
  const b=$('saveFirst');b.disabled=true;b.textContent='Создаём профиль…';if(fullPage)fullPage.submitting=true;
  try{
   const avatarUrl=await uploadFile(files.avatar,'avatars',user.id);if(!avatarUrl)throw new Error('Не удалось загрузить аватар.');
   const patch={name,username,bio,badge:badge||null,avatar_url:avatarUrl,profile_complete:true};
   if(files.banner){const bannerUrl=await uploadFile(files.banner,'avatars',user.id);if(!bannerUrl)throw new Error('Не удалось загрузить баннер.');patch.banner_url=bannerUrl}
   const {error}=await sb.from('profiles').update(patch).eq('id',user.id);
   if(error){if(error.code==='23505')throw new Error('Этот юзернейм уже занят. Выбери другой.');if(error.code==='23514')throw new Error('Юзернейм не подходит под правила.');throw error}
   finishFullPage();await loadProfile();await refreshAll();showTab('chats');
  }catch(e){err.textContent=e.message||'Не удалось сохранить профиль.'}
  finally{if(fullPage?.route==='profile-setup')fullPage.submitting=false;if($('saveFirst')){b.disabled=false;b.textContent='Создать профиль'}}
 };
}

async function uploadFile(file,bucket,folder=''){if(!file)return null;const ext=(file.name.split('.').pop()||'bin').toLowerCase(),path=`${folder?folder+'/':''}${crypto.randomUUID()}.${ext}`,storage=sb.storage.from(bucket);try{const {error}=await storage.upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});if(error)throw error;if(bucket==='chat-media')return await storage.createSignedUrl(path,3600).then(({data,error})=>{if(error||!data?.signedUrl)throw error||new Error('Не удалось создать ссылку на файл.');return {url:data.signedUrl,path}});if(bucket==='avatars'){const {data,error}=await storage.createSignedUrl(path,604800);if(error||!data?.signedUrl)throw error||new Error('Не удалось создать ссылку на изображение.');return data.signedUrl}return storage.getPublicUrl(path).data.publicUrl}catch(error){console.error('BobikGram storage upload failed:',{bucket,path,code:error.statusCode,message:error.message});void storage.remove([path]);toast(friendlyUserError(error,'загрузить файл'));return null}}

async function uploadCommunityImage(file,communityId){
 if(!file)return null;
 if(!communityId||!user?.id){toast('Сначала создай сообщество, затем добавь к нему фото.');return null}
 const ext=(file.name.split('.').pop()||'jpg').toLowerCase(),path=String(communityId)+'/'+user.id+'/'+crypto.randomUUID()+'.'+ext;
 let stored=false;
 try{
  const {error}=await sb.storage.from('community-media').upload(path,file,{upsert:false,contentType:file.type||'image/jpeg'});if(error)throw error;stored=true;
  const {data,error:signError}=await sb.storage.from('community-media').createSignedUrl(path,604800);if(signError||!data?.signedUrl)throw signError||new Error('Не удалось подготовить ссылку на фото.');
  return data.signedUrl;
 }catch(error){if(stored)void sb.storage.from('community-media').remove([path]);console.error('Community image upload failed:',error);toast(friendlyUserError(error,'загрузить фото сообщества'));return null}
}
async function signCommunityAssets(row){
  return (await signCommunityRows(row?[row]:[]))[0]||row;
}
async function signCommunityRows(rows){
 const result=(rows||[]).map(row=>row?{...row}:row),groups=new Map();
 for(const row of result){if(!row)continue;for(const key of ['avatar_url','banner_url']){const value=row[key];if(!value)continue;try{const u=new URL(value,location.origin),m=u.pathname.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/community-media\/(.+)$/);if(!m)continue;const token=u.searchParams.get('token');if(token){try{const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(Number(payload.exp)>Date.now()/1000+3600)continue}catch(_){}}const path=decodeURIComponent(m[1]);if(!groups.has(path))groups.set(path,[]);groups.get(path).push({row,key})}catch(e){console.warn('Community image URL parsing failed:',e.message)}}}
 if(groups.size){const {data,error}=await sb.storage.from('community-media').createSignedUrls([...groups.keys()],604800);if(error)console.warn('Community image signing failed:',error.message);else for(const item of data||[]){if(!item.signedUrl)continue;for(const target of groups.get(item.path)||[])target.row[target.key]=item.signedUrl}}
 return result;
}

async function refreshAll(){await Promise.all([loadPeople(),loadConversations()]);renderLists()}
async function loadPeople(){
 const ownerId=String(user?.id||'');if(!ownerId)return;
 let result;
 try{result=await sb.from('public_profiles').select('id,username,name,bio,avatar_url,badge,channel,show_online,last_seen,profile_complete').neq('id',ownerId).eq('profile_complete',true).order('name').limit(100)}
 catch(error){if(String(user?.id)===ownerId)toast(friendlyUserError(error,'загрузить список людей'));return}
 if(String(user?.id)!==ownerId)return;
 if(result.error){toast(friendlyUserError(result.error,'загрузить список людей'));return}
 let signed;
 try{signed=await signProfileRows(result.data||[])}catch(error){console.warn('People avatar signing failed:',error?.message||error);signed=result.data||[]}
 if(String(user?.id)!==ownerId)return;
 people=signed;
}

function setConversationLoadError(error){conversationLoadError=friendlyUserError(error,'загрузить чаты');toast(conversationLoadError);renderLists()}
function directChatIndexKey(){return user?.id?'bg-direct-chat-index:'+String(user.id):''} 
function readDirectChatIndex(){try{const key=directChatIndexKey(),value=key?JSON.parse(localStorage.getItem(key)||'[]'):[];return Array.isArray(value)?value.filter(row=>row&&row.id&&row.person).slice(0,100):[]}catch(_){return []}} 
function persistDirectChatIndex(){const key=directChatIndexKey();if(!key)return;try{const previous=new Map(readDirectChatIndex().map(row=>[String(row.id),row]));localStorage.setItem(key,JSON.stringify(conversations.filter(row=>row?.id&&row?.person).slice(0,100).map(row=>({id:String(row.id),person:{id:row.person.id||null,name:row.person.name||'Собеседник',username:row.person.username||'',avatar_url:row.person.avatar_url||'builtin:dog',bio:row.person.bio||'',badge:row.person.badge||''},last:row.last?.pending?(previous.get(String(row.id))?.last||null):(row.last||null),last_message_at:row.last?.pending?(previous.get(String(row.id))?.last_message_at||null):(row.last_message_at||null),last_read_at:row.last_read_at||null}))))}catch(error){console.warn('Direct chat local index could not be saved:',error?.message||error)}}
// Preserve chats fetched from Supabase for brief empty/partial membership responses.
// Explicit self-deletion uses forgetDirectChat() to prevent the cache restoring it.
function mergeDirectChatRows(...sources){
 const byId=new Map();
 for(const source of sources)for(const row of source||[]){
  if(!row?.id||!row?.person)continue;
  const id=String(row.id),previous=byId.get(id)||{};
  byId.set(id,{...previous,...row,id,person:{...(previous.person||{}),...(row.person||{})}});
 }
 return [...byId.values()].sort((a,b)=>Date.parse(b.last_message_at||b.last?.created_at||0)-Date.parse(a.last_message_at||a.last?.created_at||0)).slice(0,100);
}
function forgetDirectChat(chatId){
 const key=String(chatId);
 conversations=conversations.filter(row=>String(row.id)!==key);
 conversationLocalLast.delete(key);
 const stored=readDirectChatIndex().filter(row=>String(row.id)!==key),cacheKey=directChatIndexKey();
 try{if(cacheKey)localStorage.setItem(cacheKey,JSON.stringify(stored))}catch(error){console.warn('Direct chat index update failed:',error?.message||error)}
}
async function loadConversations(){
 const seq=++window.__bgConversationLoadSeq,requestStartedAt=Date.now();
 let memberships;
 try{memberships=await sb.from('conversation_members').select('conversation_id,last_read_at').eq('user_id',user.id)}
  catch(error){if(seq===window.__bgConversationLoadSeq)setConversationLoadError(error);return}
 if(seq!==window.__bgConversationLoadSeq)return;
  if(memberships.error){recordSupabaseError('Загрузить conversation_members',memberships.error);setConversationLoadError(memberships.error);return}
 recordSupabaseInfo('Загрузить conversation_members',`user=${String(user.id).slice(0,8)}…; rows=${memberships.data?.length||0}`);
 const ownMemberByConversation=new Map((memberships.data||[]).map(row=>[String(row.conversation_id),row]));
 const ids=[...new Set((memberships.data||[]).map(row=>row.conversation_id))];
  if(!ids.length){recordSupabaseInfo('Восстановление личных чатов',`server_ids=0; local_cache=${readDirectChatIndex().length}; current=${current?.id?'yes':'no'}`);conversations=mergeDirectChatRows(readDirectChatIndex(),conversations,current?[current]:[]);persistDirectChatIndex();conversationLoadError=null;renderLists();return}
 let results;
 try{
  results=await Promise.all([
   sb.from('conversations').select('*').in('id',ids).order('last_message_at',{ascending:false}),
   sb.from('conversation_members').select('conversation_id,user_id').in('conversation_id',ids),
   sb.rpc('get_latest_conversation_messages',{p_conversation_ids:ids})
  ]);
  }catch(error){if(seq===window.__bgConversationLoadSeq)setConversationLoadError(error);return}
 if(seq!==window.__bgConversationLoadSeq)return;
 const [{data:rows,error:conversationError},{data:members,error:memberError},{data:latest,error:latestError}]=results;
  if(conversationError||memberError){recordSupabaseError('Загрузить conversations/members',conversationError||memberError);setConversationLoadError(conversationError||memberError);return}
 recordSupabaseInfo('Загрузить conversations/members',`ids=${ids.length}; conversations=${rows?.length||0}; member_rows=${members?.length||0}; latest=${latest?.length||0}; latest_error=${latestError?.code||'none'}`);
 if(latestError)console.warn('Chat previews failed:',latestError.message);
 const others=(members||[]).filter(row=>String(row.user_id)!==String(user.id)),otherIds=[...new Set(others.map(row=>row.user_id))];
 let profiles=[],profileError=null;
 if(otherIds.length){
  try{const result=await sb.from('public_profiles').select('id,name,username,avatar_url,badge,show_online,last_seen,bio,channel').in('id',otherIds);profiles=result.data||[];profileError=result.error}
  catch(error){profileError=error}
 }
 if(seq!==window.__bgConversationLoadSeq)return;
 if(profileError)console.warn('Chat profile details unavailable:',profileError?.message||profileError);
 try{profiles=await signProfileRows(profiles)}catch(error){console.warn('Chat avatar signing failed:',error?.message||error)}
 if(seq!==window.__bgConversationLoadSeq)return;
 const latestById=new Map((latest||[]).map(row=>[String(row.conversation_id),row]));
 const memberByConversation=new Map(others.map(row=>[String(row.conversation_id),row]));
 const profileById=new Map((profiles||[]).map(row=>[String(row.id),row]));
 const previousById=new Map(conversations.map(row=>[String(row.id),row]));
 const remoteConversations=(rows||[]).map(conversation=>{
  const key=String(conversation.id),member=memberByConversation.get(key),person=profileById.get(String(member?.user_id)),local=conversationLocalLast.get(key);
  if(local&&local.at<requestStartedAt)conversationLocalLast.delete(key);
  const currentLocal=local&&local.at>=requestStartedAt;
  const hasServerPreview=latestById.has(key);
  const last=currentLocal?local.row:hasServerPreview?latestById.get(key):latestError?(previousById.get(key)?.last||null):null;
  return {...conversation,last_message_at:currentLocal?last?.created_at||null:conversation.last_message_at,last_read_at:ownMemberByConversation.get(key)?.last_read_at||null,person:person||previousById.get(key)?.person||{name:conversation.title||'Собеседник',username:'',avatar_url:'builtin:dog'},last};
 });
 conversations=mergeDirectChatRows(readDirectChatIndex(),conversations,current?[current]:[],remoteConversations);
 recordSupabaseInfo('Итог личных чатов',`remote=${remoteConversations.length}; cache=${readDirectChatIndex().length}; rendered_filter=${chatListFilter}; user=${String(user.id).slice(0,8)}…`);
 persistDirectChatIndex();conversationLoadError=null;renderLists();
}

function isConversationUnread(c){return !!(c?.last&&String(c.last.sender)!==String(user?.id)&&Date.parse(c.last.created_at||'')>Date.parse(c.last_read_at||0))}
function isCommunityUnread(c){ensureCommunityReadState();const last=communityLastMessages.get(String(c?.id)),readAt=communityReadAt.get(String(c?.id));return !!(last&&String(last.sender)!==String(user?.id)&&Date.parse(last.created_at||'')>Date.parse(readAt||0))}
function chatFilterAllows(type,row){if(chatListFilter==='all')return true;if(chatListFilter==='unread')return type==='personal'?isConversationUnread(row):type==='community'&&isCommunityUnread(row);if(chatListFilter==='personal')return type==='personal';if(chatListFilter==='groups')return type==='community'&&row.kind==='group';if(chatListFilter==='channels')return type==='community'&&row.kind==='channel';return true}
function normalizePersonSearch(raw){return String(raw??'').trim().replace(/^@+/,'').trim().toLowerCase()}
function escapeIlikePattern(value){return String(value??'').replace(/[\\%_]/g,'\\$&')}
function matchesPersonSearch(person,raw){const q=normalizePersonSearch(raw);if(!q)return true;const name=String(person?.name||'').toLowerCase(),username=String(person?.username||'').replace(/^@+/,'').toLowerCase();return name.includes(q)||username.includes(q)}
function normalizeDirectConversationId(value){const row=Array.isArray(value)?value[0]:value,candidate=row&&typeof row==='object'?(row.conversation_id??row.chat_id??row.start_direct_chat??row.id):row;if(typeof candidate!=='string'&&typeof candidate!=='number')return '';const id=String(candidate).trim();return id.length>0&&id.length<=128?id:''}
async function fetchPublicPerson(userId){
 const id=String(userId??'').trim();if(!id)throw new Error('Не удалось определить пользователя.');
 const cached=people.find(person=>String(person.id)===id);
 const {data,error}=await sb.from('public_profiles').select('id,username,name,bio,avatar_url,badge,channel,show_online,last_seen').eq('id',id).maybeSingle();
 if(error){if(cached)return cached;throw error}
 if(!data){if(cached)return cached;throw new Error('Публичный профиль собеседника не найден.')}
 const signed=await signProfileRows([data]);return signed[0]||cached||data;
}
function renderLists(){
 if(activeTab!=='chats'||$('app')?.classList.contains('conversation-mode')||$('layout')?.classList.contains('hidden'))return;
 const q=normalizePersonSearch($('chatSearch').value||'');
 const searching=$('appTop')?.classList.contains('searching'),showPeople=!searching;$('peopleSection').classList.toggle('hidden',!showPeople);$('suggestions').classList.toggle('hidden',!showPeople);
 document.querySelectorAll('[data-chat-filter]').forEach(button=>{const active=button.dataset.chatFilter===chatListFilter;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active))});
 const filtered=conversations.filter(c=>chatFilterAllows('personal',c)&&(matchesPersonSearch(c.person,q)||String(c.last?.body||'').toLowerCase().includes(q)));
 const pinnedOrder=settings.pinnedChats||[];filtered.sort((a,b)=>Number(pinnedOrder.includes('chat:'+b.id))-Number(pinnedOrder.includes('chat:'+a.id)));
 $('chatCount').textContent=(conversations.length+myCommunities.filter(c=>c.myRole).length)||'';
  const directRows=(conversationLoadError?'<div class="card stack"><b>Не удалось загрузить чаты</b><p class="muted">'+esc(conversationLoadError)+'</p><button type="button" class="btn" data-retry-conversations>Повторить</button></div>':'')+filtered.map(c=>{
  const last=c.last,preview=last?(last.deleted?'Сообщение удалено':(last.sender===user.id?'Вы: ':'')+messagePreviewMarkup(last)):'Начните общение';
     return '<div class="chatrow '+(current?.id===c.id?'active':'')+'" role="button" tabindex="0" data-chat="'+esc(c.id)+'"><div class="avatar">'+avatar(c.person.avatar_url,c.person.name)+'</div><div class="chatmeta"><div class="chatline"><span class="chatname">'+esc(c.person.name)+' '+esc(c.person.badge||'')+'</span><span class="chat-time">'+(last?chatListTime(last.created_at):'')+'</span></div><div class="preview">'+preview+'</div></div><button type="button" class="chat-row-pin '+(pinnedOrder.includes('chat:'+c.id)?'is-pinned':'')+'" data-pin-chat="chat:'+esc(c.id)+'" aria-label="'+(pinnedOrder.includes('chat:'+c.id)?'Открепить чат':'Закрепить чат')+'">'+icon(pinnedOrder.includes('chat:'+c.id)?'pinFilled':'pin')+'</button></div>';
 }).join('');
 const communityRows=myCommunities.filter(c=>c.myRole&&chatFilterAllows('community',c)).filter(c=>{const last=communityLastMessages.get(String(c.id));return (c.title+' '+(c.username||'')+' '+(c.description||'')+' '+(last?.body||'')).toLowerCase().includes(q)}).sort((a,b)=>Number(pinnedOrder.includes('community:'+b.id))-Number(pinnedOrder.includes('community:'+a.id))).map(c=>{const key='community:'+String(c.id),last=communityLastMessages.get(String(c.id)),kind=c.kind==='channel'?'Канал':'Группа',preview=last?(last.deleted?'Сообщение удалено':(String(last.sender)===String(user.id)?'Вы: ':'')+messagePreviewMarkup(last)):esc(kind+' · @'+(c.username||''));return '<div class="chatrow community-chatrow" role="button" tabindex="0" data-chat-community="'+esc(c.id)+'"><div class="avatar">'+avatar(c.avatar_url,c.title)+'</div><div class="chatmeta"><div class="chatline"><span class="chatname">'+esc(c.title)+'</span><span class="chat-time">'+(last?chatListTime(last.created_at):kind)+'</span></div><div class="preview">'+preview+'</div></div><button class="chat-row-pin '+(pinnedOrder.includes(key)?'is-pinned':'')+'" type="button" data-pin-chat="'+esc(key)+'" aria-label="'+(pinnedOrder.includes(key)?'Открепить сообщество':'Закрепить сообщество')+'">'+(pinnedOrder.includes(key)?icon('pinFilled'):icon('pin'))+'</button></div>'}).join('');
 const emptyChats=q?'По запросу ничего не найдено.':chatListFilter==='unread'?'Непрочитанных чатов нет.':chatListFilter==='personal'?'Личных чатов пока нет.':chatListFilter==='groups'?'Групп пока нет.':chatListFilter==='channels'?'Каналов пока нет.':'Здесь пока пусто. Найди человека ниже, чтобы начать общение.';$('chatList').innerHTML=directRows+communityRows||'<p class="small muted" style="padding:12px">'+esc(emptyChats)+'</p>';
 // Personal chats and communities share one timeline, including the user's pin order.
 const list=$('chatList'),nodes=[...list.querySelectorAll('[data-chat],[data-chat-community]')];
 const directById=new Map(conversations.map(c=>[String(c.id),c])),communityById=new Map(myCommunities.map(c=>[String(c.id),c]));
 const entries=nodes.map(node=>{
  const direct=!!node.dataset.chat,id=String(direct?node.dataset.chat:node.dataset.chatCommunity);
  const row=direct?directById.get(id):communityById.get(id);
  const last=direct?row?.last:communityLastMessages.get(id);
  return {key:(direct?'chat:':'community:')+id,at:last?.created_at||row?.last_message_at||row?.created_at,node};
 });
 for(const entry of window.BobikMessengerModel.orderChats(entries,pinnedOrder))list.append(entry.node);
 const peopleFiltered=people.filter(p=>matchesPersonSearch(p,q)).filter(p=>q||!window.bgHidden?.has(String(p.id))).slice(0,q?30:8);
  $('suggestions').innerHTML=peopleFiltered.map(p=>'<button class="chatrow" data-person="'+esc(p.id)+'"><div class="avatar">'+avatar(p.avatar_url,p.name)+'</div><div class="chatmeta"><div class="chatname">'+esc(p.name)+' '+esc(p.badge||'')+'</div><div class="preview">🐶 @'+esc(p.username)+'</div></div><span class="iconbtn" style="width:30px;height:30px">'+icon('plus',17)+'</span></button>').join('')||(q?'<p class="small muted" style="padding:10px">Люди не найдены.</p>':'<p class="small muted" style="padding:10px">Пока нет предложений.</p>');
 document.dispatchEvent(new Event('bg-inbox-changed'));
}
let previousChatListScroll=0;
$('layout').querySelector('.sidebar').addEventListener('scroll',()=>{const app=$('app'),sidebar=$('layout').querySelector('.sidebar'),top=sidebar.scrollTop;if(activeTab!=='chats'||app.classList.contains('conversation-mode')||document.activeElement===$('chatSearch')){app.classList.remove('list-header-hidden');previousChatListScroll=top;return}if(top<=4||top<previousChatListScroll-8)app.classList.remove('list-header-hidden');else if(top>previousChatListScroll+8&&top>28)app.classList.add('list-header-hidden');previousChatListScroll=top},{passive:true});
function setConversationLast(chatId,row){const key=String(chatId);let c=conversations.find(x=>String(x.id)===key);conversationLocalLast.set(key,{at:Date.now(),row:row||null});if(!c&&String(current?.id)===key){c=current;conversations.unshift(c)}if(!c)return;c.last=row||null;c.last_message_at=row?.created_at||null;conversations.sort((a,b)=>Date.parse(b.last_message_at||b.last?.created_at||0)-Date.parse(a.last_message_at||a.last?.created_at||0));persistDirectChatIndex();renderLists()}
function time(d){return new Date(d).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}function messageDateLabel(d){const x=new Date(d),now=new Date();if(x.toDateString()===now.toDateString())return 'Сегодня, '+x.toLocaleDateString('ru-RU',{day:'numeric',month:'long'});const y=new Date(now);y.setDate(y.getDate()-1);if(x.toDateString()===y.toDateString())return 'Вчера';return x.toLocaleDateString('ru-RU',{day:'numeric',month:'long',...(x.getFullYear()!==now.getFullYear()?{year:'numeric'}:{})})}function chatListTime(d){const x=new Date(d),n=new Date(),same=x.toDateString()===n.toDateString();if(same)return time(d);const y=new Date(n);y.setDate(y.getDate()-1);if(x.toDateString()===y.toDateString())return 'вчера';if((n-x)<6*86400000)return x.toLocaleDateString('ru-RU',{weekday:'short'});return x.toLocaleDateString('ru-RU',{day:'2-digit',month:'2-digit'})}function kindLabel(k){return ({image:'Фото',video:'Видео',audio:'Аудио',music:'Музыка',voice:'Голосовое сообщение',document:'Документ',sticker:'Стикер',gif:'GIF',circle:'Видеокружок',poll:'Опрос',contact:'Контакт',album:'Фото'})[k]||'Вложение'}
function albumKindLabel(message){const items=parseAlbumPayload(message?.body)?.items||[],types=items.map(item=>String(item.type||'').toLowerCase());return !types.length||types.every(type=>type.startsWith('image/'))?'Фото':types.every(type=>type.startsWith('video/'))?'Видео':'Фото и видео'}
function parseAlbumPayload(body){try{const value=JSON.parse(body||'{}');return value&&value.__bobikAlbum===1&&Array.isArray(value.items)?value:null}catch(_){return null}}
function messagePreviewText(m){
 if(!m)return '';
 if(m.kind==='text')return String(m.body||'').trim();
 if(m.kind==='contact'){let p={};try{p=JSON.parse(m.body||'{}')}catch(_){}return 'Контакт'+(p.name?' · '+p.name:'')}
 if(m.kind==='poll'){let p={};try{p=JSON.parse(m.body||'{}')}catch(_){}return 'Опрос'+(p.question?' · '+p.question:'')}
 if(m.kind==='album'){const p=parseAlbumPayload(m.body);return albumKindLabel(m)+(p?.caption?' · '+p.caption:'')}
 const label=kindLabel(m.kind);return label+(m.file_name?' · '+m.file_name:'');
}
function messagePreviewMarkup(m){
 if(!m)return '';
 if(m.kind==='text')return esc(String(m.body||''));
 const label=m.kind==='album'?albumKindLabel(m):kindLabel(m.kind);let detail='';
 if(m.kind==='contact'){let p={};try{p=JSON.parse(m.body||'{}')}catch(_){}detail=p.name?' · '+esc(p.name):''}
 else if(m.kind==='poll'){let p={};try{p=JSON.parse(m.body||'{}')}catch(_){}detail=p.question?' · '+esc(p.question):''}
 else if(m.kind==='album'){const p=parseAlbumPayload(m.body);detail=p?.caption?' · '+esc(p.caption):''}
 else if(m.file_name)detail=' · '+esc(m.file_name);
 return '<b>'+esc(label)+'</b>'+detail;
}
  $('chatList').addEventListener('click',e=>{if(e.target.closest('[data-retry-conversations]')){e.stopPropagation();void loadConversations()}},true);$('chatList').addEventListener('keydown',e=>{if(e.target.closest('[data-pin-chat]'))e.stopPropagation()},true);$('chatList').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-chat-community]')){e.preventDefault();openCommunity(e.target.closest('[data-chat-community]').dataset.chatCommunity)}};$('chatList').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('[data-chat]')){e.preventDefault();const c=conversations.find(x=>String(x.id)===String(e.target.closest('[data-chat]').dataset.chat));if(c)openChat(c)}});$('chatList').onclick=async e=>{const pin=e.target.closest('[data-pin-chat]');if(pin){e.stopPropagation();const previous=[...(settings.pinnedChats||[])],key=pin.dataset.pinChat,list=new Set(previous);if(list.has(key))list.delete(key);else list.add(key);settings.pinnedChats=[...list];renderLists();if(!await saveSettings()){settings.pinnedChats=previous;renderLists()}return}let community=e.target.closest('[data-chat-community]');if(community){await openCommunity(community.dataset.chatCommunity);return}let b=e.target.closest('[data-chat]');if(b){let c=conversations.find(x=>String(x.id)===String(b.dataset.chat));if(c)openChat(c)}};$('suggestions').onclick=async e=>{let b=e.target.closest('[data-person]');if(b)await startChat(b.dataset.person)};if($('discover'))$('discover').onclick=()=>showDiscover();$('peopleSearchOpen').onclick=()=>showDiscover();
$('chatFilters').onclick=e=>{const button=e.target.closest('[data-chat-filter]');if(!button)return;chatListFilter=button.dataset.chatFilter;renderLists()};
async function startChat(id){
 stopCommunityPresence();showTab('chats');let stage='подготовка';
 try{
  const targetId=String(id??'').trim();if(!targetId)throw new Error('Не удалось определить пользователя.');
  // Сервер сам проверяет доступность профиля и блокировки. Не блокируем открытие
  // из-за отдельного запроса карточки профиля/подписанной ссылки на аватар.
  stage='создание личного чата';
  const {data,error}=await sb.rpc('start_direct_chat',{p_other_user:targetId});if(error)throw error;
  const conversationId=normalizeDirectConversationId(data);if(!conversationId)throw new Error('Сервер не вернул идентификатор личного чата. Чат не был открыт.');
  let person=people.find(row=>String(row.id)===targetId)||null;
  let chat=conversations.find(row=>String(row.id)===conversationId);
  if(chat)chat.person={...(chat.person||{}),...(person||{}),id:targetId};
  else{chat={id:conversationId,person:{id:targetId,name:person?.name||'Собеседник',username:person?.username||'',avatar_url:person?.avatar_url||'builtin:dog',bio:person?.bio||'',badge:person?.badge||'',show_online:person?.show_online,last_seen:person?.last_seen},last:null,last_message_at:null,last_read_at:null};conversations=[chat,...conversations.filter(row=>String(row.id)!==conversationId)];}
  renderLists();persistDirectChatIndex();stage='открытие чата';const opening=openChat(chat);
  void fetchPublicPerson(targetId).then(fetched=>{
   if(!fetched)return;
   chat.person={...(chat.person||{}),...fetched,id:targetId};
   if(String(current?.id)===conversationId){
    $('chatTitle').textContent=chat.person.name||'Собеседник';
    setAvatar($('chatAvatar'),chat.person.avatar_url,chat.person.name);
   }
   renderLists();
  }).catch(error=>console.warn('Chat profile refresh:',error?.message||error));
  void loadConversations().catch(error=>console.warn('Chat list refresh:',error?.message||error));
  await opening;
 }catch(error){console.error('Could not start direct chat at '+stage+':',error);toast(friendlyUserError(error,'открыть чат'))}
}
async function openChat(c){
 if(!c?.id||!user?.id)return;
 hasNewerMessages=false;
 directMessageLoadSeq++;unreadBoundaryId=null;selectedMessageIds.clear();selectedMessageScope='';
 if(current&&String(current.id)!==String(c.id))messageCacheAt.set(String(current.id),0);
 if(channel){const previous=channel;channel=null;void Promise.resolve(sb.removeChannel(previous)).catch(()=>{})}
 if(String(current?.id||'')!==String(c.id)){
  if(current?.id)BobikDrafts.write(user.id,'chat:'+current.id,$('messageInput').value);
  $('messageInput').value=BobikDrafts.read(user.id,'chat:'+c.id);
 }
 current=c;updateComposerControls();const person=c.person||{name:'Собеседник',avatar_url:'builtin:dog'};
 const cached=messageCache.get(String(c.id));messages=cached?cached.slice():[];hasMoreMessages=messages.length>=50;
 unreadBoundaryId=messages.find(m=>!m.pinnedContext&&String(m.sender)!==String(user.id)&&Date.parse(m.created_at||'')>Date.parse(c.last_read_at||0))?.id||null;
 $('welcome').classList.add('hidden');$('chatScreen').classList.remove('hidden');$('layout').classList.add('inchat');
 $('chatTitle').textContent=person.name||'Собеседник';$('chatStatus').textContent=presenceBaseText(person);setAvatar($('chatAvatar'),person.avatar_url,person.name);
 if(!c.person)c.person=person;
 renderReplyComposer('chat:'+String(c.id));
 renderMessages();if(!cached?.length)$('messages').innerHTML='<div class="chat-loading"><span></span><b>Загружаем сообщения…</b></div>';
 // Loading history must work even if the live connection cannot start.
 const history=loadMessages();
 try{subscribeChat(c.id)}catch(error){console.warn('Chat live connection unavailable:',error?.message||error)}
 renderLists();
 try{await history}catch(error){
  if(String(current?.id)!==String(c.id))return;
  console.error('Chat history failed:',error?.message||error);
  $('messages').innerHTML='<div class="chat-loading chat-loading-error"><b>Не удалось загрузить сообщения</b><button type="button" class="btn" data-chat-retry>Повторить</button></div>';
 }
}
let hasNewerMessages=false,loadingNewerMessages=false;
async function loadMessages({latest=false}={}){
 const chatId=current?.id;if(!chatId)return;
 const key=String(chatId),requestSeq=++directMessageLoadSeq,requestStartedAt=Date.now(),pinLoad=loadPinnedMessage(key);
 if(String(current?.id)!==String(chatId))return;
 const lastReadAt=current.last_read_at||current.created_at||null;
 const cacheTime=messageCacheAt.get(key)||0,preview=conversations.find(c=>String(c.id)===key)?.last,cachedRows=messages.filter(m=>!m.pinnedContext),cachedLast=cachedRows.at(-1),previewTime=Date.parse(preview?.created_at||0),cachedTime=Date.parse(cachedLast?.created_at||0),cacheCoversPreview=!preview||!!cachedLast&&(cachedTime>previewTime||cachedTime===previewTime&&String(cachedLast.id)>=String(preview.id));
 let startAtReadPosition=!latest&&!!lastReadAt&&!!preview&&Date.parse(preview.created_at)>Date.parse(lastReadAt);
 hasNewerMessages=false;
 if(!latest&&!startAtReadPosition&&messageCache.has(key)&&Date.now()-cacheTime<30000&&cacheCoversPreview){unreadBoundaryId=messages.find(m=>!m.pinnedContext&&String(m.sender)!==String(user.id)&&Date.parse(m.created_at||'')>Date.parse(lastReadAt||0))?.id||null;renderMessages();void refreshDirectPinnedContext(chatId,requestSeq,pinLoad);return}
 const historyLoad=(async()=>{try{
  let query=sb.from('messages').select('*').eq('conversation_id',chatId);
  if(startAtReadPosition)query=query.gt('created_at',lastReadAt);
  const result=await query.order('created_at',{ascending:startAtReadPosition}).order('id',{ascending:startAtReadPosition}).limit(50);
  if(startAtReadPosition&&!result.error&&!result.data?.length){
   startAtReadPosition=false;
   return await sb.from('messages').select('*').eq('conversation_id',chatId).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);
  }
  return result;
 }catch(error){return {data:null,error}}})();
 const result=await historyLoad;if(String(current?.id)!==String(chatId)||requestSeq!==directMessageLoadSeq)return;
 const {data,error}=result||{};
   if(error){if(current?.id!==chatId||requestSeq!==directMessageLoadSeq)return;console.error('Message load failed:',error);toast(friendlyUserError(error,'загрузить сообщения'));$('messages').innerHTML='<div class="chat-loading chat-loading-error"><b>Не удалось загрузить сообщения</b><button type="button" class="btn" data-chat-retry>Повторить</button></div>';return}if(current?.id!==chatId||requestSeq!==directMessageLoadSeq)return;
 const merged=new Map((data||[]).map(row=>[String(row.id),row]));for(const [id,change] of directMessageChanges){if(change.at<requestStartedAt||change.conversationId!==key)continue;if(change.deleted)merged.delete(id);else merged.set(id,change.row)}for(const m of messages)if(m.pending||Date.parse(m.created_at||'')>=requestStartedAt)merged.set(String(m.id),m);for(const [id,change] of directMessageChanges)if(change.at<requestStartedAt)directMessageChanges.delete(id);messages=[...merged.values()].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||Number(a.id)-Number(b.id));if(messages.length>50)messages=startAtReadPosition?messages.slice(0,50):messages.slice(-50);
 const pageLast=messages.at(-1),pageTime=Date.parse(pageLast?.created_at||0);
 hasNewerMessages=startAtReadPosition&&(data||[]).length===50&&(pageTime<previewTime||pageTime===previewTime&&Number(pageLast?.id)<Number(preview?.id));
 hasMoreMessages=startAtReadPosition?true:(data||[]).length===50;
 unreadBoundaryId=latest?null:messages.find(m=>!m.pinnedContext&&String(m.sender)!==String(user.id)&&Date.parse(m.created_at||'')>Date.parse(lastReadAt||0))?.id||null;
   cacheDirectMessages(chatId,messages);renderMessages();
 if(latest){const box=$('messages');box.scrollTop=box.scrollHeight}
  void refreshSignedMediaUrls(messages).then(()=>{if(current?.id===chatId)renderMessages()}).catch(error=>console.warn('Message media refresh failed:',error?.message||error));

 void refreshDirectPinnedContext(chatId,requestSeq,pinLoad);
}
async function refreshDirectPinnedContext(chatId,requestSeq,pinLoad){
 try{
  await pinLoad;
  if(String(current?.id)!==String(chatId)||requestSeq!==directMessageLoadSeq)return;
  const pinnedId=settings.pinnedMessages?.[String(chatId)];
  messages=messages.filter(m=>!m.pinnedContext||String(m.id)===String(pinnedId));
  if(pinnedId&&!messages.some(m=>String(m.id)===String(pinnedId))){
   const {data,error}=await sb.from('messages').select('*').eq('id',pinnedId).eq('conversation_id',chatId).maybeSingle();
   if(error)throw error;
   if(String(current?.id)!==String(chatId)||requestSeq!==directMessageLoadSeq||String(settings.pinnedMessages?.[String(chatId)])!==String(pinnedId))return;
   if(data&&!messages.some(m=>String(m.id)===String(pinnedId)))messages.unshift({...data,pinnedContext:true});
  }
  cacheDirectMessages(chatId,messages);renderMessages();
 }catch(error){console.warn('Pinned message refresh failed:',error?.message||error)}
}
function markCurrentConversationRead(chatId){if(String(current?.id)!==String(chatId))return;const readNow=new Date().toISOString(),previous=current.last_read_at;current.last_read_at=readNow;const listRow=conversations.find(row=>String(row.id)===String(chatId)),previousListRead=listRow?.last_read_at;if(listRow)listRow.last_read_at=readNow;renderLists();void sb.rpc('mark_conversation_read',{p_conversation_id:chatId}).then(({error})=>{if(!error)return;if(current?.id===chatId&&current.last_read_at===readNow)current.last_read_at=previous;if(listRow&&listRow.last_read_at===readNow)listRow.last_read_at=previousListRead;renderLists();if(typeof recordSupabaseError==='function')recordSupabaseError('Отметить чат прочитанным',error);console.warn('Read receipt RPC failed:',error.message)}).catch(error=>{if(current?.id===chatId&&current.last_read_at===readNow)current.last_read_at=previous;if(listRow&&listRow.last_read_at===readNow)listRow.last_read_at=previousListRead;renderLists();if(typeof recordSupabaseError==='function')recordSupabaseError('Отметить чат прочитанным',error);console.warn('Read receipt RPC failed:',error?.message||error)})}
async function loadOlderMessages(){
 if(!current||!hasMoreMessages||loadingOlderMessages||!messages.length)return;
 loadingOlderMessages=true;const chatId=String(current.id),requestSeq=directMessageLoadSeq,first=messages.filter(m=>!m.pinnedContext)[0];
 if(!first){loadingOlderMessages=false;return}
 const box=$('messages'),oldHeight=box.scrollHeight,oldTop=box.scrollTop;
 try{
  const {data,error}=await sb.from('messages').select('*').eq('conversation_id',chatId).or(`created_at.lt.${first.created_at},and(created_at.eq.${first.created_at},id.lt.${first.id})`).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(50);
  if(error)throw error;
  if(String(current?.id)!==chatId||requestSeq!==directMessageLoadSeq)return;
  const older=(data||[]).reverse();
  if(older.length){await refreshSignedMediaUrls(older);if(String(current?.id)!==chatId||requestSeq!==directMessageLoadSeq)return;hasMoreMessages=older.length===50;messages=[...older,...messages];cacheDirectMessages(chatId,messages);renderMessages();box.scrollTop=box.scrollHeight-oldHeight+oldTop}
  else hasMoreMessages=false;
 }catch(e){if(String(current?.id)===chatId&&requestSeq===directMessageLoadSeq)toast('Не удалось загрузить старые сообщения: '+(e.message||e))}
 finally{loadingOlderMessages=false;if(String(current?.id)===chatId&&requestSeq===directMessageLoadSeq&&!hasMoreMessages)$('loadOlderMessages')?.remove()}
}
async function loadNewerMessages(){
 if(!current||!hasNewerMessages||loadingNewerMessages)return;
 const chatId=String(current.id),seq=directMessageLoadSeq,last=messages.filter(m=>!m.pinnedContext&&!m.pending&&!m.failed).at(-1);
 if(!last)return;
 loadingNewerMessages=true;
 const box=$('messages'),top=box.scrollTop;
 try{
  const {data,error}=await sb.from('messages').select('*').eq('conversation_id',chatId)
   .or('created_at.gt.'+last.created_at+',and(created_at.eq.'+last.created_at+',id.gt.'+last.id+')')
   .order('created_at',{ascending:true}).order('id',{ascending:true}).limit(50);
  if(error)throw error;
  if(String(current?.id)!==chatId||seq!==directMessageLoadSeq)return;
  const byId=new Map(messages.map(m=>[String(m.id),m]));
  for(const row of data||[])byId.set(String(row.id),row);
  messages=[...byId.values()].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||Number(a.id)-Number(b.id));
  hasNewerMessages=(data||[]).length===50;
  cacheDirectMessages(chatId,messages,!hasNewerMessages);renderMessages();box.scrollTop=top;
 }catch(error){toast(friendlyUserError(error,'загрузить сообщения'))}
 finally{loadingNewerMessages=false}
}
async function refreshSignedMediaUrls(rows){
 const groups=new Map(),albumUpdates=new Map(),now=Date.now()/1000;
 const add=(bucket,path,target)=>{if(!bucket||!path)return;const key=bucket+'|'+path;if(!groups.has(key))groups.set(key,{bucket,path,targets:[]});groups.get(key).targets.push(target)};
 for(const message of rows||[]){
  const album=parseAlbumPayload(message.body);
  if(album){const copy={...album,items:album.items.slice()};albumUpdates.set(message,copy);copy.items.forEach((item,index)=>{const ref=item.bucket&&item.path?{bucket:item.bucket,path:item.path}:parseStorageObjectRef(item.url);if(ref)add(ref.bucket,ref.path,{message,album:copy,index})});if(copy.voice){const ref=copy.voice.bucket&&copy.voice.path?copy.voice:parseStorageObjectRef(copy.voice.url);if(ref)add(ref.bucket,ref.path,{message,album:copy,index:'voice'})}continue}
  if(!message.file_url)continue;const ref=parseStorageObjectRef(message.file_url);if(!ref)continue;
  try{const token=new URL(message.file_url,location.origin).searchParams.get('token');if(token){const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(Number(payload.exp)>now+3600)continue}}catch(_){}
  add(ref.bucket,ref.path,{message,index:null});
 }
 const byBucket=new Map();for(const entry of groups.values()){if(!byBucket.has(entry.bucket))byBucket.set(entry.bucket,[]);byBucket.get(entry.bucket).push(entry)}
 await Promise.all([...byBucket].map(async([bucket,entries])=>{
  const {data,error}=await sb.storage.from(bucket).createSignedUrls(entries.map(entry=>entry.path),604800);if(error){console.warn('Media URL refresh failed:',error.message);return}
  const signed=new Map((data||[]).filter(item=>item.signedUrl).map(item=>[item.path,item.signedUrl]));
  for(const entry of entries){const url=signed.get(entry.path);if(!url)continue;for(const target of entry.targets){if(target.index==='voice')target.album.voice={...target.album.voice,url,bucket,path:entry.path};else if(target.index===null)target.message.file_url=url;else{target.album.items[target.index]={...target.album.items[target.index],url,bucket,path:entry.path};if(target.index===0)target.message.file_url=url}}}
 }));
 for(const [message,album] of albumUpdates)message.body=JSON.stringify(album);
}

function bgMembers(n){const a=n%10,b=n%100;return n+' участник'+(a===1&&b!==11?'':a>1&&a<5&&(b<12||b>14)?'а':'ов')}
const QUICK_REACTIONS=['❤️','👍','🔥','😂','😢','🤮','💩','😡'];
const EXTRA_REACTIONS=['🥰','😍','😘','👏','🎉','✨','💯','🤔','😎','🥳','😭','😱','🤬','👎','🙏','🐶','🐱','💀','🤡','🫡'];
function communityAllowedReactions(){return [...new Set([...QUICK_REACTIONS,'😮',...EXTRA_REACTIONS])]}
const messageReplyTargets=new Map();
function renderReplyComposer(scope){
 const composer=scope.startsWith('chat:')?$('messageInput')?.closest('.composer'):$('communityComposer')?.closest('.community-composer');
 if(!composer)return;
 composer.parentElement?.querySelector(':scope > .reply-compose-bar')?.remove();
 const target=messageReplyTargets.get(scope);if(!target)return;
 composer.insertAdjacentHTML('beforebegin','<div class="reply-compose-bar"><span><b>Ответ на сообщение</b><small>'+esc(messageCopyText(target).slice(0,100))+'</small></span><button type="button" class="iconbtn" aria-label="Отменить ответ">'+icon('close')+'</button></div>');
 composer.previousElementSibling.querySelector('button').onclick=()=>{messageReplyTargets.delete(scope);renderReplyComposer(scope)};
}
function beginMessageReply(message,scope){
 if(!message||!scope)return;
 messageReplyTargets.set(scope,message);selectedMessageIds.clear();selectedMessageScope='';
 updateSelectionView(scope);renderReplyComposer(scope);
 (scope.startsWith('chat:')?$('messageInput'):$('communityComposer'))?.focus({preventScroll:true});
}
function clearSentReply(scope,id){
 if(id&&String(messageReplyTargets.get(scope)?.id)===String(id)){messageReplyTargets.delete(scope);renderReplyComposer(scope)}
}
function messageReplyMarkup(message,rows){
 if(!message.reply_to)return '';
 const parent=(rows||[]).find(row=>String(row.id)===String(message.reply_to));
 return '<button type="button" class="message-reply-quote" data-reply-jump="'+esc(message.reply_to)+'"><b>Ответ</b><span>'+esc(parent?messageCopyText(parent).slice(0,100):'Исходное сообщение')+'</span></button>';
}
function renderMessageSelectionBar(bar,rows,scope){
 if(!bar)return;
 const selected=selectedMessageScope===scope?[...selectedMessageIds].map(id=>(rows||[]).find(item=>String(item.id)===id)).filter(Boolean):[];
 const isCommunity=scope.startsWith('community:'),member=communityMembers.find(row=>String(row.user_id)===String(user?.id));
 const canDelete=selected.length>0&&selected.every(item=>String(item.sender)===String(user.id));
 bar.classList.toggle('hidden',!selected.length);
 const single=selected.length===1?selected[0]:null;
 const pinKey=isCommunity?scope:scope.slice(5),isPinned=single&&String(settings.pinnedMessages?.[pinKey]||'')===String(single.id);
 const action=(key,label,glyph,disabled=false)=>'<button type="button" data-selection-'+key+' aria-label="'+label+'" title="'+label+'" '+(disabled?'disabled':'')+'>'+icon(glyph,19)+'<span>'+label+'</span></button>';
 bar.innerHTML=selected.length?'<span class="selection-count">'+selected.length+'</span>'+(single?action('reply','Ответить','reply')+action('pin',isPinned?'Открепить':'Закрепить','pin'):'')+action('copy','Копировать','text')+action('forward','Переслать','send')+action('delete','Удалить','trash',!canDelete)+action('clear','Отмена','close'):'';
}
function renderCommunitySelectionUI(){
 const scope='community:'+String(activeCommunity?.id||''),bar=$('communityMessageSelectionBar');
 document.querySelectorAll('[data-community-message]').forEach(node=>node.classList.toggle('is-selected',selectedMessageScope===scope&&selectedMessageIds.has(String(node.dataset.communityMessage))));
 renderMessageSelectionBar(bar,communityPosts,scope);updateSelectionComposerState();
}
function updateSelectionView(scope){if(scope.startsWith('community:'))renderCommunitySelectionUI();else renderMessages();updateSelectionComposerState()}
function updateSelectionComposerState(){const active=!!selectedMessageScope&&selectedMessageIds.size>0;['messageInput','sendBtn','attachBtn','voiceBtn','communityComposer','communitySend','communityAttach','communityVoiceBtn'].forEach(id=>{const node=$(id);if(node)node.disabled=active});document.querySelectorAll('.composer,.community-composer').forEach(node=>node.classList.toggle('selection-lock',active))}
function toggleScopedMessageSelection(id,scope){
 if(selectedMessageScope!==scope){selectedMessageIds.clear();selectedMessageScope=scope}
 const key=String(id);if(selectedMessageIds.has(key))selectedMessageIds.delete(key);else selectedMessageIds.add(key);
 if(!selectedMessageIds.size)selectedMessageScope='';updateSelectionView(scope);
}
function selectMessageOnLongPress(id,scope){
 if(selectedMessageScope!==scope){selectedMessageIds.clear();selectedMessageScope=scope}
 selectedMessageIds.add(String(id));updateSelectionView(scope);
}
function messageCopyText(message){
 if(!message)return '';
 if(message.kind==='contact'){let p={};try{p=JSON.parse(message.body||'{}')}catch(_){}return 'Контакт: '+(p.name||'')+(p.username?' (@'+p.username+')':'')}
 if(message.kind==='poll'){let p={};try{p=JSON.parse(message.body||'{}')}catch(_){}return 'Опрос: '+(p.question||'')}
 if(message.kind==='album'){const data=parseAlbumPayload(message.body);return data?.caption||albumKindLabel(message)}
 if(message.kind==='text')return String(message.body||'');
 return kindLabel(message.kind)+(message.file_name?': '+message.file_name:'')+(message.body?'\n'+message.body:'');
}
async function handleMessageSelectionAction(event,scope,rows){
 if(event.target.closest('[data-selection-clear]')){selectedMessageIds.clear();selectedMessageScope='';updateSelectionView(scope);return true}
 const selected=selectedMessageScope===scope?[...selectedMessageIds].map(id=>(rows||[]).find(item=>String(item.id)===id)).filter(Boolean):[];
 if(event.target.closest('[data-selection-reply]')){if(selected.length===1)beginMessageReply(selected[0],scope);return true}
 if(event.target.closest('[data-selection-pin]')){
  if(selected.length===1){const key=scope.startsWith('chat:')?scope.slice(5):scope;await setPinnedMessage(key,String(settings.pinnedMessages?.[key]||'')===String(selected[0].id)?null:selected[0].id);selectedMessageIds.clear();selectedMessageScope='';updateSelectionView(scope)}
  return true;
 }
 if(event.target.closest('[data-selection-copy]')){const copied=await copyTextWithFallback(selected.map(messageCopyText).filter(Boolean).join('\n\n'));toast(copied?'Сообщения скопированы':'Не удалось скопировать');return true}
 if(event.target.closest('[data-selection-forward]')){if(selected.length)openForwardChooser(selected);return true}
 if(event.target.closest('[data-selection-delete]')){
  if(!selected.length)return true;const isCommunity=scope.startsWith('community:'),member=communityMembers.find(row=>String(row.user_id)===String(user?.id));
  const permitted=selected.every(item=>String(item.sender)===String(user.id));
  if(!permitted){toast('Недостаточно прав для удаления выбранных сообщений.');return true}
  if(!await openCustomConfirm('Удалить выбранные сообщения?','Будут удалены '+selected.length+' сообщений.','Удалить'))return true;
  for(const item of selected)if(!await deleteMessagePermanently(item))break;
  selectedMessageIds.clear();selectedMessageScope='';updateSelectionView(scope);return true;
 }
 return false;
}
let messageLongPressTimer=null,messageLongPressStart=null,messageLongPressSuppressUntil=0;
function installMessageLongPressHandlers(){
 document.addEventListener('pointerdown',event=>{
  messageLongPressSuppressUntil=0; if(event.button!==undefined&&event.button!==0)return;
  const node=event.target.closest('.bubble[data-id],.community-message[data-community-message]');
  if(!node||event.target.closest('button,a,input,textarea,select,audio,[data-player-play],[data-player-seek]'))return;
  clearTimeout(messageLongPressTimer);
  const community=node.hasAttribute('data-community-message'),id=community?node.dataset.communityMessage:node.dataset.id;
  const scope=community?'community:'+String(activeCommunity?.id||''):'chat:'+String(current?.id||'');
  if(!id||scope.endsWith(':'))return;
  messageLongPressStart={x:event.clientX,y:event.clientY,id,scope};
  messageLongPressTimer=setTimeout(()=>{if(!messageLongPressStart)return;messageLongPressSuppressUntil=Date.now()+850;selectMessageOnLongPress(id,scope)},480);
 },true);
 document.addEventListener('pointermove',event=>{if(messageLongPressStart&&Math.hypot(event.clientX-messageLongPressStart.x,event.clientY-messageLongPressStart.y)>12){clearTimeout(messageLongPressTimer);messageLongPressStart=null}},true);
 const stop=()=>{clearTimeout(messageLongPressTimer);messageLongPressStart=null};
 document.addEventListener('pointerup',stop,true);document.addEventListener('pointercancel',stop,true);
 document.addEventListener('click',event=>{if(Date.now()<messageLongPressSuppressUntil&&event.target.closest('#messages,.community-timeline')){event.preventDefault();event.stopImmediatePropagation()}},true);
}
installMessageLongPressHandlers();
function openMessageActionBubble(m,anchorTarget=null){
 const mine=String(m.sender)===String(user.id),anchor=anchorTarget?.closest('.bubble')||document.querySelector('.bubble[data-id="'+CSS.escape(String(m.id))+'"]');if(!anchor)return;
 const reactions=communityAllowedReactions().map(emoji=>'<button type="button" data-pop-action="react" data-value="'+esc(emoji)+'">'+esc(emoji)+'</button>').join('');
 const action=(key,label,ic)=>'<button type="button" data-pop-action="'+key+'">'+icon(ic)+' '+label+'</button>';
 const isPinned=String(settings.pinnedMessages?.[String(current.id)]||'')===String(m.id);
 const html='<div class="popover-reactions">'+reactions+'</div>'+action('reply','Ответить','chat')+action('pin',isPinned?'Открепить':'Закрепить',isPinned?'pinFilled':'pin')+action('copy','Копировать','text')+action('forward','Переслать','send')+(mine?action('edit','Изменить','edit')+action('delete','Удалить','close'):'');
 openGlassPopover(anchor,html,async(key,value)=>{
  if(key==='react'){await toggleReaction(m,value);return}
  if(key==='reply'){beginMessageReply(m,'chat:'+String(current.id));return}
  if(key==='pin'){await setPinnedMessage(String(current.id),isPinned?null:m.id);renderMessages();return}
  if(key==='copy'){const copied=await copyTextWithFallback(messageCopyText(m));toast(copied?'Скопировано':'Не удалось скопировать');return}
  if(key==='edit'&&mine){const body=await openCustomText('Изменить сообщение','Изменения увидит собеседник.',m.body||'','Сообщение');if(body!==null){const {data,error}=await sb.from('messages').update({body}).eq('id',m.id).select('body,edited_at').single();if(error)toast(error.message);else{Object.assign(m,data);recordDirectMessageChange(m);cacheDirectMessages(current.id,messages);renderMessages()}}return}
  if(key==='delete'&&mine&&await openCustomConfirm('Удалить сообщение?','Сообщение и вложение будут удалены из истории.','Удалить'))await deleteMessagePermanently(m);
  if(key==='forward')openForwardChooser(m);
 });
}

async function copyForwardMedia(m,target){
 const album=parseAlbumPayload(m?.body),sourceItems=album?[...album.items,...(album.voice?[album.voice]:[])]:[{url:m?.file_url,name:m?.file_name,type:m?.file_mime,size:m?.file_size}];
 if(!sourceItems.length||!sourceItems[0]?.url)throw new Error('У вложения нет доступной ссылки.');
 const bucket=target.type==='chat'?'chat-media':'community-media',created=[];
 try{
  // Storage copies preserve the forwarded file independently of the original.
  const results=await Promise.allSettled(sourceItems.map(async item=>{
   const ref=item.bucket&&item.path?{bucket:item.bucket,path:item.path}:parseStorageObjectRef(item.url);
   if(!ref||!['chat-media','community-media'].includes(ref.bucket))throw new Error('Не удалось подготовить вложение к пересылке.');
   const name=String(item.name||m.file_name||'attachment').replace(/[\/\\]/g,'_').slice(0,120)||'attachment',path=target.id+'/'+user.id+'/'+crypto.randomUUID()+'-'+name,mime=item.type||m.file_mime||'application/octet-stream';
   const {error:copyError}=await sb.storage.from(ref.bucket).copy(ref.path,path,ref.bucket===bucket?undefined:{destinationBucket:bucket});
   if(copyError)throw copyError;
   created.push({bucket,path});
   const {data,error}=await sb.storage.from(bucket).createSignedUrl(path,604800);if(error||!data?.signedUrl)throw error||new Error('Не удалось подготовить ссылку на копию.');
   return {url:data.signedUrl,name,type:mime,size:Number(item.size)||0,bucket,path};
  }));
  const failed=results.find(result=>result.status==='rejected');if(failed)throw failed.reason;
  const allCopies=results.map(result=>result.value),copiedItems=album?allCopies.slice(0,album.items.length):allCopies,voice=album?.voice?allCopies.at(-1):null;
  const first=copiedItems[0],size=allCopies.reduce((sum,item)=>sum+(Number(item.size)||0),0);
  return {file_url:first.url,file_name:first.name,file_mime:album?'application/x-bobikgram-album':first.type,file_size:size,...(album?{body:JSON.stringify({...album,items:copiedItems,...(voice?{voice}:{})})}:{}),cleanup:()=>Promise.all(created.map(item=>sb.storage.from(item.bucket).remove([item.path])))};
 }catch(error){await Promise.all(created.map(item=>sb.storage.from(item.bucket).remove([item.path])));throw error}
}
function stageForwardPreview(message,target){
 const key=String(target.id),id='pending-forward-'+crypto.randomUUID(),previous=target.type==='chat'?conversations.find(c=>String(c.id)===key)?.last:communityLastMessages.get(key);
 const row={id,sender:user.id,body:message.body||'',kind:message.kind||'text',file_url:message.file_url,file_name:message.file_name,file_mime:message.file_mime,file_size:message.file_size,created_at:new Date().toISOString(),reactions:{},pending:true,forwarded_from:message.id};
 if(target.type==='chat'){
  row.conversation_id=target.id;const active=String(current?.id)===key,rows=(active?messages:(messageCache.get(key)||[])).slice();rows.push(row);
  if(active){messages=rows;renderMessages()}cacheDirectMessages(key,rows,active);setConversationLast(key,row);
 }else{
  row.community_id=target.id;row.author_mode=target.source.kind==='channel'?'community':'user';
  if(String(activeCommunity?.id)===key)upsertCommunityPost(row,target.source);
  else{communityLastMessages.set(key,row);if(activeTab==='chats')renderLists()}
 }
 return {key,id,row,previous,target};
}
function settleForwardPreview(stage,result){
 const {key,id,previous,target}=stage;
 if(target.type==='chat'){
  const active=String(current?.id)===key,rows=(active?messages:(messageCache.get(key)||[])).filter(m=>String(m.id)!==id&&(!result||String(m.id)!==String(result.id)));
  if(result)rows.push(result);rows.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
  if(active){messages=rows;renderMessages()}cacheDirectMessages(key,rows,active);
  const last=conversations.find(c=>String(c.id)===key)?.last;
  if(String(last?.id)===id)setConversationLast(key,result||previous||null);
  else if(result&&(!last||Date.parse(result.created_at)>=Date.parse(last.created_at)))setConversationLast(key,result);
 }else{
  const active=String(activeCommunity?.id)===key;
  if(active){communityPosts=communityPosts.filter(m=>String(m.id)!==String(result?.id));if(result)upsertCommunityPost(result,target.source,id);else removeCommunityPost(id)}
  const last=communityLastMessages.get(key);
  if(String(last?.id)===id||(!result&&active&&(!last||String(last.id)===id))){
   if(result||previous)communityLastMessages.set(key,result||previous);else communityLastMessages.delete(key);
  }else if(result&&(!last||Date.parse(result.created_at)>=Date.parse(last.created_at)))communityLastMessages.set(key,result);
  if(activeTab==='chats')renderLists();
 }
}
function offerForwardRetry(remaining,error){
 const host=$('toast');if(!host){toast('Не удалось переслать сообщение.');return}
 toast('Пересылка не завершена. ');
 const button=document.createElement('button');button.type='button';button.className='toast-retry';button.textContent='Повторить';button.onclick=()=>{host.classList.add('hidden');openForwardChooser(remaining)};host.append(button);
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>host.classList.add('hidden'),10000);
 console.warn('Forward failed:',error?.message||error);
}
function openForwardChooser(items){
 const batch=(Array.isArray(items)?items:[items]).filter(Boolean);if(!batch.length)return;
 const allowCurrentChat=batch.some(message=>message.kind==='contact');
 const targets=[...conversations.filter(c=>allowCurrentChat||String(c.id)!==String(current?.id)).map(c=>({type:'chat',id:c.id,name:c.person.name,avatar:c.person.avatar_url,detail:c.person.username?'@'+c.person.username:'Личный чат',source:c})),...myCommunities.filter(c=>String(c.id)!==String(activeCommunity?.id)&&(c.kind==='group'||['owner','admin'].includes(c.myRole))).map(c=>({type:'community',id:c.id,name:c.title,avatar:c.avatar_url,detail:c.kind==='channel'?'Канал':'Группа',source:c}))];if(!targets.length){toast('Нет доступных чатов для пересылки');return}
 const rows=targets.map(c=>'<button type="button" class="person forward-target" data-forward-target="'+esc(c.type+':'+c.id)+'"><span class="avatar">'+avatar(c.avatar,c.name)+'</span><span class="grow"><b>'+esc(c.name)+'</b><small class="muted">'+esc(c.detail)+'</small></span>'+icon('send',17)+'</button>').join('');
 openModal('<div class="dialog-head"><div><span class="eyebrow">ПЕРЕСЛАТЬ · '+batch.length+'</span><h3>Куда отправить?</h3></div><button type="button" class="iconbtn" id="forwardClose" aria-label="Закрыть">'+icon('close')+'</button></div><p class="small muted">Выбери чат или группу.</p><div class="forward-targets">'+rows+'</div>');$('forwardClose').onclick=closeModal;
 let started=false;
 $('modalContent').onclick=async e=>{
  const button=e.target.closest('[data-forward-target]');if(!button||started)return;
  const target=targets.find(c=>c.type+':'+c.id===button.dataset.forwardTarget);if(!target)return;
  started=true;closeModal();let sent=0;
  for(const m of batch){
   if(!user)return;
   const stage=stageForwardPreview(m,target);let copied=null;
   try{
    if(m.file_url)copied=await copyForwardMedia(m,target);
    const payload={sender:user.id,body:copied?.body??m.body??'',kind:m.kind||'text',reactions:{}};
    const sourceId=Number(m.id);if(Number.isSafeInteger(sourceId)&&sourceId>0)payload.forwarded_from=sourceId;
    if(target.type==='chat')payload.conversation_id=target.id;else{payload.community_id=target.id;payload.author_mode=target.source.kind==='channel'?'community':'user'}
    if(copied){for(const key of ['file_url','file_name','file_mime','file_size'])payload[key]=copied[key]}
    const {data,error}=await sb.from('messages').insert(payload).select('*').single();if(error||!data)throw error||new Error('Сервер не вернул сообщение.');
    copied=null;
    if(data.deleted){purgeRecentMessagesLocally();settleForwardPreview(stage,null);toast('Отправка временно ограничена.');return}
    settleForwardPreview(stage,data);sent++;
   }catch(error){
    if(copied)try{await copied.cleanup()}catch(cleanupError){console.warn('Forward cleanup failed:',cleanupError?.message||cleanupError)}settleForwardPreview(stage,null);offerForwardRetry(batch.slice(sent),error);return;
   }
  }
  selectedMessageIds.clear();renderMessages();renderLists();toast('Переслано '+sent+' сообщений в '+target.name);
 };
}

function presenceBaseText(person){const lastSeen=Date.parse(person?.last_seen||'');return person?.show_online&&Number.isFinite(lastSeen)&&Date.now()-lastSeen<120000?'В сети':'Был(а) недавно'}
function publishDirectTyping(){if(!channel||!current)return;const now=Date.now();if(now-directTypingAt>900){directTypingAt=now;void channel.track({user_id:user.id,name:profile?.name||'Участник',typing:true,at:now})}clearTimeout(directTypingTimer);directTypingTimer=setTimeout(()=>{if(channel)void channel.track({user_id:user.id,name:profile?.name||'Участник',typing:false,at:Date.now()})},1500)}
function stopConversationListSubscription(){
 if(conversationListChannel){void sb.removeChannel(conversationListChannel);conversationListChannel=null}
 conversationListOwnerId='';
}
function subscribeConversationList(){
 const ownerId=String(user?.id||'');if(!ownerId)return;
 if(conversationListChannel&&conversationListOwnerId===ownerId)return;
 stopConversationListSubscription();conversationListOwnerId=ownerId;
 conversationListChannel=sb.channel('direct-conversation-list-'+ownerId)
   .on('postgres_changes',{event:'*',schema:'public',table:'conversation_members',filter:'user_id=eq.'+ownerId},payload=>{const row=payload.eventType==='DELETE'?payload.old:payload.new;if(String(row?.user_id||'')===ownerId)void loadConversations()})
  .on('postgres_changes',{event:'*',schema:'public',table:'user_settings',filter:'user_id=eq.'+ownerId},payload=>{const row=payload.eventType==='DELETE'?payload.old:payload.new;if(!row||String(row.user_id)!==ownerId||!row.preferences)return;const remoteAt=Date.parse(row.updated_at||'')||0;if(remoteAt<=localAppearanceTimestamp)return;settings={...settings,...row.preferences};normalizeSettings();localAppearanceTimestamp=remoteAt;persistAppearanceSettings(remoteAt);applySettings();if(activeTab==='chats')renderLists()})
  .on('postgres_changes',{event:'*',schema:'public',table:'community_members',filter:'user_id=eq.'+ownerId},payload=>{const row=payload.eventType==='DELETE'?payload.old:payload.new;if(!row?.community_id)return;const key=String(row.community_id);if(payload.eventType==='DELETE'){communityReadAt.delete(key);void loadCommunities(true);return}if(payload.eventType==='INSERT'){void loadCommunities(true);return}if(row.last_read_at)communityReadAt.set(key,row.last_read_at);const community=myCommunities.find(item=>String(item.id)===key);if(!community){void loadCommunities(true);return}community.myRole=row.role||null;community.muted_until=row.muted_until;community.notifications_muted_until=row.notifications_muted_until;community.banned=row.banned;if(row.banned)void loadCommunities(true);persistCommunityReadState();if(activeTab==='chats')renderLists()})
  .on('postgres_changes',{event:'*',schema:'public',table:'messages'},payload=>{
   const row=payload.eventType==='DELETE'?payload.old:payload.new;
   const conversationId=row?.conversation_id;if(!conversationId)return;
   const key=String(conversationId);if(String(current?.id)===key)return;
   const existing=conversations.find(item=>String(item.id)===key);
   if(payload.eventType==='INSERT'&&payload.new){
    if(existing){
     const previousTime=Date.parse(existing.last?.created_at||0),nextTime=Date.parse(payload.new.created_at||0);
     if(!existing.last||nextTime>=previousTime)setConversationLast(key,payload.new);
    }else void loadConversations();
   }else if(payload.eventType==='UPDATE'&&payload.new){
    if(existing&&String(existing.last?.id)===String(payload.new.id))setConversationLast(key,payload.new);
   }else if(payload.eventType==='DELETE'&&payload.old){
    if(existing&&String(existing.last?.id)===String(payload.old.id))void loadConversations();
   }
  })
  .subscribe(status=>{
   if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')console.warn('Direct chat list realtime unavailable:',status);
  });
}
function realtimeFailureDetails(status,error){
 const fields=[`status=${status}`];
 for(const key of ['code','status','statusCode','message','details','hint','reason']){const value=error?.[key];if(value!==undefined&&value!==null&&String(value))fields.push(`${key}=${String(value).replace(/\s+/g,' ').slice(0,240)}`)}
 if(error?.cause){const cause=error.cause,reason=cause?.message||cause?.reason||cause;if(reason)fields.push(`cause=${String(reason).replace(/\s+/g,' ').slice(0,240)}`)}
 if(fields.length===1&&error)fields.push(`error=${String(error).replace(/\s+/g,' ').slice(0,240)}`);
 return fields.join('; ');
}
function handleDirectChatRealtimeStatus(chatId,status,error,subscription){
 if(status!=='CHANNEL_ERROR'&&status!=='TIMED_OUT')return false;
 if(String(current?.id)!==String(chatId)||channel!==subscription)return false;
 const details=realtimeFailureDetails(status,error);recordSupabaseInfo('Realtime личного чата',details);console.warn('Direct chat realtime unavailable:',details,error||null);
 toast('Нет мгновенных обновлений. Проверьте связь.');return true;
}
function subscribeChat(chatId){
 if(!chatId||String(current?.id)!==String(chatId))return;
 if(channel)void sb.removeChannel(channel);
 const base=presenceBaseText(current.person),subscription=sb.channel('chat-'+chatId,{config:{presence:{key:String(user.id)}}});channel=subscription;
 subscription
  .on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:'conversation_id=eq.'+chatId},payload=>{
   if(current?.id!==chatId)return;
   if(payload.eventType==='INSERT'&&payload.new){
    if(!messages.some(m=>String(m.id)===String(payload.new.id))){
     const pending=messages.findIndex(m=>m.pending&&String(m.sender)===String(payload.new.sender)&&m.body===payload.new.body&&m.kind===payload.new.kind);
     if(pending>=0)messages.splice(pending,1);
      messages.push({...payload.new,animateIn:true});messages.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)||String(a.id).localeCompare(String(b.id)));renderMessages();
    }
      recordDirectMessageChange(payload.new);cacheDirectMessages(chatId,messages);setConversationLast(chatId,payload.new);
   }else if(payload.eventType==='UPDATE'&&payload.new){
       const i=messages.findIndex(x=>String(x.id)===String(payload.new.id));if(i>=0){messages[i]=payload.new;renderMessages()}recordDirectMessageChange(payload.new);cacheDirectMessages(chatId,messages);
     const last=conversations.find(x=>String(x.id)===String(chatId))?.last;if(!last||String(last.id)===String(payload.new.id)||Date.parse(payload.new.created_at)>Date.parse(last.created_at||0))setConversationLast(chatId,payload.new);
   }else if(payload.eventType==='DELETE'){
       const deletedId=payload.old?.id;if(deletedId!==undefined){recordDirectMessageChange({...payload.old,conversation_id:chatId},true);messages=messages.filter(x=>String(x.id)!==String(deletedId));cacheDirectMessages(chatId,messages);const latest=messages.filter(x=>!x.pinnedContext).slice().reverse().find(x=>String(x.conversation_id)===String(chatId));if(String(conversations.find(x=>String(x.id)===String(chatId))?.last?.id)===String(deletedId))setConversationLast(chatId,latest);renderMessages()}
   }
  })
  .on('presence',{event:'sync'},()=>{
   if(current?.id!==chatId)return;
   if(channel!==subscription)return;
   const people=Object.values(subscription.presenceState()).flat().filter(p=>String(p.user_id)!==String(user.id)&&p.typing&&Date.now()-Number(p.at||0)<5000),status=$('chatStatus');
   if(status)status.textContent=people.length?people[0].name+' печатает…':base;
  })
  .subscribe((status,error)=>{if(channel===subscription)window.bgTimelineConnectionStatus?.('chat:'+chatId,status);handleDirectChatRealtimeStatus(chatId,status,error,subscription)});
}
$('messageInput').addEventListener('input',publishDirectTyping);
function restoreMessageDraft(input,draft){if(!input||!draft)return;if(!input.value)input.value=draft;else if(input.value!==draft&&!input.value.startsWith(draft+'\n'))input.value=draft+'\n'+input.value}
function friendlyUserError(error,action='выполнить действие'){
 if(error)recordSupabaseError(action,error);
 const message=String(error?.message||error||'').toLowerCase(),code=String(error?.code||'');
 if(/google sign-in required/.test(message))return 'Сессия Google устарела. Выйди из аккаунта и войди снова через Google.';
  if(/this direct chat is unavailable|one participant blocked|blocked the other/.test(message))return 'Нельзя открыть этот чат: один из участников заблокировал другого.';
  if(/user not found|public profile.*not found/.test(message))return 'Профиль собеседника не найден или ещё не заполнен.';
 if(/failed to fetch|networkerror|load failed|network request|timed? ?out|connection/.test(message))return action.includes('отправ')?'Не получилось отправить. Черновик сохранён — можно повторить.':'Не удалось '+action+'. Проверь интернет и попробуй ещё раз.';
  if(/antispam|anti.?spam|too many|rate.?limit|spam|временно ограничен|сообщений за короткое время/.test(message))return 'Слишком много сообщений за 10 секунд. Отправка приостановлена на 5 минут.';
  if(code==='42501'||/row-level security|permission denied|not authorized/.test(message))return 'Это действие сейчас недоступно для аккаунта.';
  if(action.includes('удалить')&&/no rows|already deleted|not found/.test(message))return 'Сообщение уже удалено или у аккаунта нет прав удалить его.';
 if(/jwt|refresh token|session expired/.test(message))return 'Сессия устарела. Войди в аккаунт снова.';
 return 'Не удалось '+action+'. Попробуй ещё раз.';
}
async function sendMessage(body,kind='text',file=null,retryRow=null){
 const target=current;if(!target||!user)return false;const senderId=String(user.id);
 const replyScope='chat:'+String(target.id),replyId=retryRow?(retryRow.reply_to||null):(messageReplyTargets.get(replyScope)?.id||null);
 const input=$('messageInput'),previous=input?.value||'',retryDraftMatches=!!retryRow&&kind==='text'&&input?.value.trim()===String(body||'').trim(),tempId=retryRow?String(retryRow.id):'pending-'+crypto.randomUUID();
 const row=retryRow||{conversation_id:target.id,sender:user.id,body,kind,created_at:new Date().toISOString(),reactions:{},animateIn:true};
 Object.assign(row,{conversation_id:target.id,sender:user.id,body,kind,reply_to:replyId,pending:true,failed:false,send_error:null});
 if(file){row.file_url=file.url;row.file_name=file.name;row.file_mime=file.type;row.file_size=file.size}
 if(!retryRow){row.id=tempId;messages.push(row)}
 messages.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));recordDirectMessageChange(row);cacheDirectMessages(target.id,messages);const messagesBox=$('messages');if(messagesBox)messagesBox.scrollTop=messagesBox.scrollHeight;renderMessages();setConversationLast(target.id,row);
 if(input&&kind==='text'&&(!retryRow||retryDraftMatches)){input.value='';BobikDrafts.write(senderId,replyScope,'')}updateComposerControls();
 let data,error;try{({data,error}=await sb.from('messages').insert({conversation_id:target.id,sender:user.id,body,kind,...(replyId?{reply_to:replyId}:{}),...(file?{file_url:file.url,file_name:file.name,file_mime:file.type,file_size:file.size}:{})}).select('*').single())}catch(e){error=e}
 if(String(user?.id)!==senderId)return false;
 if(error||!data){error=error||new Error('Сервер не вернул отправленное сообщение.');row.pending=false;row.failed=true;row.send_error=String(error.message||error);recordDirectMessageChange(row);cacheFailedDirectMessage(target,row);if(kind==='text'&&(!retryRow||retryDraftMatches)){if(String(current?.id)===String(target.id)){restoreMessageDraft(input,previous||body);BobikDrafts.write(senderId,replyScope,input.value)}else BobikDrafts.merge(senderId,replyScope,previous||body)}if(String(current?.id)===String(target.id)){renderMessages();updateComposerControls()}toast(friendlyUserError(error,'отправить сообщение'));return false}
 if(data.deleted){purgeRecentMessagesLocally();if(kind==='text'){if(String(current?.id)===String(target.id)){restoreMessageDraft(input,previous||body);BobikDrafts.write(senderId,replyScope,input.value);updateComposerControls()}else BobikDrafts.merge(senderId,replyScope,previous||body)}toast('Сообщения за последние 5 минут удалены. Отправка временно ограничена на 5 минут.');return false}
 directMessageChanges.delete(String(tempId));recordDirectMessageChange(data);{const cached=messageCache.get(String(target.id))||[];const i=cached.findIndex(m=>String(m.id)===String(tempId));if(i>=0)cached[i]=data;else if(!cached.some(m=>String(m.id)===String(data.id)))cached.push(data);cached.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));cacheDirectMessages(target.id,cached,String(current?.id)===String(target.id))}
 if(current?.id===target.id){const i=messages.findIndex(m=>String(m.id)===String(tempId));if(i>=0)messages[i]=data;else if(!messages.some(m=>String(m.id)===String(data.id)))messages.push(data);messages.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));cacheDirectMessages(target.id,messages);renderMessages()}
 clearSentReply(replyScope,replyId);setConversationLast(target.id,data);return true;
}
$('sendBtn').onclick=()=>{let v=$('messageInput').value.trim();if(v)sendMessage(v)};$('messageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('sendBtn').click()}});
$('attachBtn').onclick=()=>$('fileInput').click();$('fileInput').onchange=async()=>{const f=$('fileInput').files[0],target=current;if(!f||!target)return;try{const safeName=f.name.replace(/[\\/\\\\]/g,'_').slice(0,120),path=`${target.id}/${user.id}/${crypto.randomUUID()}-${safeName}`;const {error}=await sb.storage.from('chat-media').upload(path,f,{contentType:f.type||'application/octet-stream'});if(error)throw error;const {data,error:signedError}=await sb.storage.from('chat-media').createSignedUrl(path,604800);if(signedError||!data?.signedUrl)throw signedError||new Error('Не удалось получить ссылку на файл');const kind=f.type.startsWith('image/')?'image':f.type.startsWith('video/')?'video':f.type.startsWith('audio/')?'audio':'document';if(current?.id!==target.id){await sb.storage.from('chat-media').remove([path]);toast('Чат уже закрыт — файл не отправлен.');return}await sendMessage('',kind,{url:data.signedUrl,name:f.name,type:f.type,size:f.size})}catch(e){toast('Не удалось отправить файл: '+(e.message||e))}finally{$('fileInput').value=''}};
if($('emojiBtn'))$('emojiBtn').onclick=()=>openModal(`<h3>Эмодзи</h3><div class="emoji-grid">${'😀 😃 😄 😁 😆 😅 😂 🙂 🙃 😉 😊 😍 🥰 😎 🤔 🫡 😭 😡 🤨 🥹 ❤️ 💙 💜 🔥 ✨ 🐶 🐕 🐱 🍌 🚛'.split(' ').map(e=>`<button data-emoji="${e}">${e}</button>`).join('')}</div><p class="small muted">Нажми на эмодзи, чтобы отправить.</p>`);$('modalContent').onclick=e=>{let b=e.target.closest('[data-emoji]');if(b){sendMessage(b.dataset.emoji,'text');closeModal()}};
async function openSharedContactMessage(button,message){
 let payload={};try{payload=JSON.parse(message?.body||'{}')}catch(_){}
 const peerId=String(button?.dataset.openContact||payload.id||'').trim();
 if(!peerId){toast('В карточке контакта нет идентификатора пользователя.');return}
 openPublicProfileCard(peerId);
}
function reactionToggleValue(source,emoji,uid=user?.id){const r=JSON.parse(JSON.stringify(source||{})),arr=Array.isArray(r[emoji])?r[emoji]:[];r[emoji]=arr.some(x=>String(x)===String(uid))?arr.filter(x=>String(x)!==String(uid)):[...arr,uid];if(!r[emoji].length)delete r[emoji];return r}
async function saveReactionToggle(m,emoji,onChange){const before=JSON.parse(JSON.stringify(m.reactions||{}));m.reactions=reactionToggleValue(before,emoji);onChange?.();const {data,error}=await sb.rpc('toggle_message_reaction',{p_message_id:m.id,p_emoji:emoji});if(error){m.reactions=before;onChange?.();toast(error.message);return false}if(data&&typeof data==='object')m.reactions=data;onChange?.();return true}
async function toggleReaction(m,emoji){await saveReactionToggle(m,emoji,()=>{recordDirectMessageChange(m);if(current)cacheDirectMessages(current.id,messages);renderMessages()})}
$('back').onclick=async()=>{selectedMessageIds.clear();selectedMessageScope='';if(current){messageCacheAt.set(String(current.id),0);BobikDrafts.write(user?.id,'chat:'+current.id,$('messageInput').value)}$('messageInput').value='';directMessageLoadSeq++;if(channel){const oldChannel=channel;channel=null;void sb.removeChannel(oldChannel)}current=null;messages=[];hasMoreMessages=false;selectedMessageIds.clear();$('layout').classList.remove('inchat');$('chatScreen').classList.add('hidden');$('welcome').classList.remove('hidden');renderLists()};$('chatInfo').onclick=()=>{if(current)openDirectProfile()};

function closeGlobalSearchResults(){const el=$('globalSearchResults');if(el)el.classList.remove('open')}
async function runGlobalSearch(raw){
 const q=String(raw||'').trim(),host=$('globalSearchResults');if(!host)return;
 if(!$('appTop')?.classList.contains('searching')){closeGlobalSearchResults();return}
 const seq=++globalSearchSeq;
 const scopes=[['all','Везде'],['chats','Чаты'],['people','Люди'],['communities','Группы'],['messages','Сообщения']],scopeHtml='<div class="global-search-scopes">'+scopes.map(([key,label])=>'<button type="button" data-search-scope="'+key+'" class="'+(globalSearchScope===key?'active':'')+'">'+label+'</button>').join('')+'</div>',show=body=>{host.innerHTML=scopeHtml+body;host.classList.add('open')};
 if(q.length<2){show('<div class="global-search-loading">Введи хотя бы 2 символа для поиска.</div>');return}
 const personTerm=normalizePersonSearch(q),namePattern='%'+escapeIlikePattern(q)+'%',usernamePattern='%'+escapeIlikePattern(personTerm)+'%',messagePattern='%'+escapeIlikePattern(q)+'%';
 const localChats=conversations.filter(c=>matchesPersonSearch(c.person,q)||String(c.last?.body||'').toLowerCase().includes(q.toLowerCase())).slice(0,8),localCommunities=myCommunities.filter(c=>(c.title+' '+(c.username||'')+' '+(c.description||'')).toLowerCase().includes(q.toLowerCase())).slice(0,8);
 const needsPeople=['all','people'].includes(globalSearchScope),needsCommunities=['all','communities'].includes(globalSearchScope),needsMessages=globalSearchScope==='messages';
 let namePeople={data:[],error:null},usernamePeople={data:[],error:null},communityTitles={data:[],error:null},communityNames={data:[],error:null},mr={data:[],error:null};
 try{
  [namePeople,usernamePeople,communityTitles,communityNames,mr]=await Promise.all([
   needsPeople?sb.from('public_profiles').select('id,name,username,bio,avatar_url,badge,show_online').eq('profile_complete',true).ilike('name',namePattern).limit(12):Promise.resolve(namePeople),
   needsPeople&&personTerm?sb.from('public_profiles').select('id,name,username,bio,avatar_url,badge,show_online').eq('profile_complete',true).ilike('username',usernamePattern).limit(12):Promise.resolve(usernamePeople),
   needsCommunities?sb.from('communities').select('id,title,username,kind,avatar_url,description,is_public').eq('is_public',true).ilike('title',namePattern).limit(12):Promise.resolve(communityTitles),
   needsCommunities&&personTerm?sb.from('communities').select('id,title,username,kind,avatar_url,description,is_public').eq('is_public',true).ilike('username',usernamePattern).limit(12):Promise.resolve(communityNames),
   needsMessages?sb.from('messages').select('id,conversation_id,community_id,sender,body,kind,created_at').ilike('body',messagePattern).order('created_at',{ascending:false}).limit(12):Promise.resolve(mr)
  ]);
 }catch(error){if(seq===globalSearchSeq)show('<div class="global-search-loading">Не удалось выполнить поиск. Попробуй ещё раз.</div>');return}
 if(seq!==globalSearchSeq||$('chatSearch')?.value.trim()!==q)return;
 if([namePeople,usernamePeople,communityTitles,communityNames,mr].some(result=>result.error)){show('<div class="global-search-loading">Не удалось выполнить поиск. Попробуй ещё раз.</div>');return}
 const uniqueById=rows=>[...new Map((rows||[]).filter(row=>row&&row.id!==undefined).map(row=>[String(row.id),row])).values()];
 const [ps,cs]=await Promise.all([
  signProfileRows(uniqueById([...(namePeople.data||[]),...(usernamePeople.data||[])]).filter(p=>String(p.id)!==String(user.id))),
  signCommunityRows(uniqueById([...(communityTitles.data||[]),...(communityNames.data||[]),...localCommunities]))
 ]);
 if(seq!==globalSearchSeq||$('chatSearch')?.value.trim()!==q)return;
 const chatHtml=globalSearchScope==='all'||globalSearchScope==='chats'?localChats.map(c=>'<button type="button" class="global-search-result" data-search-chat="'+esc(c.id)+'"><span class="avatar">'+avatar(c.person.avatar_url,c.person.name)+'</span><span><b>'+esc(c.person.name)+'</b><small>'+esc((c.last?.body||'Личный чат').slice(0,64))+'</small></span><i>'+icon('next')+'</i></button>').join(''):'';
 const peopleHtml=ps.length?'<div class="global-search-section">ЛЮДИ</div>'+ps.map(p=>'<button type="button" class="global-search-result" data-search-person="'+esc(p.id)+'"><span class="avatar">'+avatar(p.avatar_url,p.name)+'</span><span><b>'+esc(p.name)+' '+esc(p.badge||'')+'</b><small>@'+esc(p.username)+'</small></span><i>'+icon('next')+'</i></button>').join(''):'';
 const communitiesHtml=cs.length?'<div class="global-search-section">ГРУППЫ И КАНАЛЫ</div>'+cs.map(c=>'<button type="button" class="global-search-result" data-search-community="'+esc(c.id)+'"><span class="avatar">'+avatar(c.avatar_url,c.title)+'</span><span><b>'+esc(c.title)+'</b><small>'+(c.kind==='channel'?'Канал':'Группа')+' · @'+esc(c.username||'')+'</small></span><i>'+icon('next')+'</i></button>').join(''):'';
 const messageHtml=(mr.data||[]).map(m=>'<button type="button" class="global-search-result" data-search-message="'+esc(m.id)+'" data-search-conversation="'+esc(m.conversation_id||'')+'" data-message-community="'+esc(m.community_id||'')+'"><span class="search-message-icon">'+icon(m.kind==='image'?'image':'chat',18)+'</span><span><b>'+esc((m.body||kindLabel(m.kind)).slice(0,72))+'</b><small>'+esc(m.community_id?myCommunities.find(c=>String(c.id)===String(m.community_id))?.title||'Сообщество':conversations.find(c=>String(c.id)===String(m.conversation_id))?.person?.name||'Чат')+' · '+chatListTime(m.created_at)+'</small></span><i>'+icon('next')+'</i></button>').join('');
 const body=globalSearchScope==='messages'?messageHtml:chatHtml+peopleHtml+communitiesHtml;
 show(body||'<div class="global-search-loading">Ничего не найдено. Проверь имя, юзернейм или выбери другую вкладку.</div>');
}
async function openSearchedMessage(messageId,conversationId,communityId){
 closeGlobalSearchResults();setHeaderSearch(false);
 try{
  if(conversationId){const chat=conversations.find(c=>String(c.id)===String(conversationId));if(!chat){toast('Этот чат больше не доступен.');return}showTab('chats');await openChat(chat);const {data,error}=await sb.from('messages').select('*').eq('id',messageId).maybeSingle();if(error||!data){toast(friendlyUserError(error,'открыть сообщение'));return}if(String(current?.id)!==String(conversationId))return;if(!messages.some(m=>String(m.id)===String(data.id))){messages.push(data);messages.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));await refreshSignedMediaUrls([data]);cacheDirectMessages(conversationId,messages);renderMessages()}requestAnimationFrame(()=>document.querySelector('.bubble[data-id="'+CSS.escape(String(messageId))+'"]')?.scrollIntoView({behavior:'smooth',block:'center'}));return}
  if(communityId){await openCommunity(communityId);if(String(activeCommunity?.id)!==String(communityId))return;const {data,error}=await sb.from('messages').select('*').eq('id',messageId).maybeSingle();if(error||!data){toast(friendlyUserError(error,'открыть публикацию'));return}await refreshSignedMediaUrls([data]);if(!communityPosts.some(m=>String(m.id)===String(data.id))){communityPosts.push(data);communityPosts.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));$('communityTimeline')?.insertAdjacentHTML('beforeend',communityPostHtml(data,activeCommunity))}requestAnimationFrame(()=>document.querySelector('[data-community-message="'+CSS.escape(String(messageId))+'"]')?.scrollIntoView({behavior:'smooth',block:'center'}));return}
  toast('Не удалось определить чат для сообщения.');
 }catch(error){toast(friendlyUserError(error,'открыть сообщение'))}
}


function openDirectChatMenu(){
 if(!current)return;const chat=current,muted=(settings.mutedChats||[]).includes(String(chat.id)),anchor=$('chatMore');
 const action=(key,label,ic,cls='')=>'<button class="'+cls+'" type="button" data-pop-action="'+key+'">'+icon(ic)+' '+label+'</button>';
 openGlassPopover(anchor,action('mute',muted?'Включить звук':'Отключить звук','volume')+action('search','Найти сообщение','search')+action('delete','Удалить чат','close','danger'),async(key)=>{
  if(key==='mute'){const list=new Set((settings.mutedChats||[]).map(String));if(list.has(String(chat.id)))list.delete(String(chat.id));else list.add(String(chat.id));settings.mutedChats=[...list];await saveSettings();toast(list.has(String(chat.id))?'Уведомления выключены':'Уведомления включены');return}
  if(key==='search'){const q=await openCustomText('Поиск сообщений','Поиск по загруженной истории этого чата.','','Слово или фраза');if(q){const found=messages.find(m=>(m.body||'').toLowerCase().includes(q.toLowerCase()));if(found)document.querySelector('.bubble[data-id="'+CSS.escape(String(found.id))+'"]')?.scrollIntoView({behavior:'smooth',block:'center'});else toast('В загруженной истории ничего не найдено')}return}
  if(key==='delete'&&await openCustomConfirm('Удалить чат?','Чат исчезнет из твоего списка.','Удалить')){const {data:removed,error}=await sb.from('conversation_members').delete().eq('conversation_id',chat.id).eq('user_id',user.id).select('conversation_id').maybeSingle();if(error||!removed)toast(friendlyUserError(error||new Error('Чат уже удалён из твоего списка.'),'удалить чат'));else{forgetDirectChat(chat.id);$('back').click();void refreshAll()}}
 });
}
$('chatMore').onclick=openDirectChatMenu;

function showTab(tab){if(tab!=='settings'&&!fullPage&&history.state?.bgSettings){history.replaceState({...history.state,bgSettings:null},'',location.href)}activeTab=tab;document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));if(tab==='chats'){$('layout').classList.remove('hidden');$('screen').classList.add('hidden');return}$('layout').classList.add('hidden');$('screen').classList.remove('hidden');if(tab==='profile'){renderProfile();if(Date.now()-communityListLoadedAt>=30000)void loadCommunities().then(()=>{if(activeTab==='profile')renderProfile()})}if(tab==='settings')renderSettings();if(tab==='communities')void renderCommunities()}
document.querySelector('.nav').onclick=e=>{let b=e.target.closest('[data-tab]');if(b)showTab(b.dataset.tab)};
function cropImageFile(file,aspect=1,title='Обрезать изображение'){
 return new Promise((resolve,reject)=>{
  if(!file||!file.type||!file.type.startsWith('image/')){resolve(null);return}
  const objectUrl=URL.createObjectURL(file),img=new Image();
  let finished=false,overlay=null,previousOverflow='';
  const finish=(result,error=null)=>{
   if(finished)return;finished=true;URL.revokeObjectURL(objectUrl);overlay?.remove();
   document.body.style.overflow=previousOverflow;window.removeEventListener('keydown',onKey);
   if(error)reject(error);else resolve(result);
  };
  const onKey=e=>{if(e.key==='Escape')finish(null)};
  img.onerror=()=>finish(null,new Error('Не удалось открыть изображение. Попробуй другое фото.'));
  img.onload=()=>{
   try{
    if(!img.naturalWidth||!img.naturalHeight)throw new Error('У изображения не удалось определить размер.');
    const W=1024,H=Math.max(1,Math.round(W/Math.max(.2,Math.min(5,aspect))));
    const output=document.createElement('canvas');output.width=W;output.height=H;
    const outputCtx=output.getContext('2d');if(!outputCtx)throw new Error('Браузер не смог создать область обрезки.');
    let view=null,viewCtx=null,preview=null,previewCtx=null,zoom=1,offsetX=0,offsetY=0,drag=null;
    const base=Math.max(W/img.naturalWidth,H/img.naturalHeight);
    const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
    const paint=(ctx,targetW,targetH)=>{
     const sx=targetW/W,sy=targetH/H,dw=img.naturalWidth*base*zoom,dh=img.naturalHeight*base*zoom;
     offsetX=clamp(offsetX,-Math.max(0,(dw-W)/2),Math.max(0,(dw-W)/2));
     offsetY=clamp(offsetY,-Math.max(0,(dh-H)/2),Math.max(0,(dh-H)/2));
     ctx.clearRect(0,0,targetW,targetH);ctx.fillStyle='#182633';ctx.fillRect(0,0,targetW,targetH);
     ctx.drawImage(img,((W-dw)/2+offsetX)*sx,((H-dh)/2+offsetY)*sy,dw*sx,dh*sy);
    };
    const draw=()=>{
     paint(outputCtx,W,H);
     if(view&&viewCtx)paint(viewCtx,view.width,view.height);
     if(preview&&previewCtx)paint(previewCtx,preview.width,preview.height);
     const label=overlay?.querySelector('[data-crop-zoom-value]');
     if(label)label.textContent=Math.round(zoom*100)+'%';
    };
    overlay=document.createElement('div');overlay.className='crop-overlay';
    overlay.innerHTML='<div class="crop-dialog" role="dialog" aria-modal="true" aria-label="'+esc(title)+'">'+
      '<div class="crop-head"><div><span class="eyebrow">РЕДАКТОР ФОТО</span><h3>'+esc(title)+'</h3><p class="small muted">Передвинь фото пальцем и настрой масштаб. Результат виден рядом.</p></div><button class="iconbtn" data-crop-close aria-label="Закрыть">'+icon('close')+'</button></div>'+
     '<div class="crop-layout"><div class="crop-stage-wrap"><div class="crop-stage '+(aspect>1.5?'wide':'square')+'"><canvas data-crop-canvas></canvas></div><div class="crop-stage-hint">Перетаскивай изображение внутри рамки</div></div>'+
     '<aside class="crop-preview-panel"><div class="crop-preview-title">Так будет выглядеть</div><div class="crop-preview-frame '+(aspect>1.5?'wide':'square')+'"><canvas data-crop-preview></canvas></div><span class="crop-preview-caption">'+(aspect>1.5?'Баннер профиля':'Аватар профиля')+'</span></aside></div>'+
     '<div class="crop-controls"><label for="cropZoom">Масштаб</label><input id="cropZoom" data-crop-zoom type="range" min="1" max="3.5" step="0.01" value="1" aria-label="Масштаб изображения"><output data-crop-zoom-value>100%</output><button class="btn" type="button" data-crop-reset>Сбросить</button></div>'+
     '<div class="crop-footer"><button class="btn" type="button" data-crop-cancel>Отмена</button><button class="btn primary" type="button" data-crop-apply>Готово</button></div></div>';
    document.body.appendChild(overlay);previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';
    const get=sel=>overlay.querySelector(sel);
    view=get('[data-crop-canvas]');view.width=W;view.height=H;viewCtx=view.getContext('2d');
    preview=get('[data-crop-preview]');preview.width=512;preview.height=Math.max(1,Math.round(512/aspect));previewCtx=preview.getContext('2d');
    if(!viewCtx||!previewCtx)throw new Error('Браузер не смог открыть предпросмотр изображения.');
    draw();
    view.addEventListener('pointerdown',e=>{e.preventDefault();drag={x:e.clientX,y:e.clientY};try{view.setPointerCapture(e.pointerId)}catch(_){ }});
    view.addEventListener('pointermove',e=>{
     if(!drag)return;e.preventDefault();const rect=view.getBoundingClientRect();if(!rect.width||!rect.height)return;
     offsetX+=(e.clientX-drag.x)*W/rect.width;offsetY+=(e.clientY-drag.y)*H/rect.height;drag={x:e.clientX,y:e.clientY};draw();
    });
    const stop=()=>{drag=null};view.addEventListener('pointerup',stop);view.addEventListener('pointercancel',stop);view.addEventListener('lostpointercapture',stop);
    get('[data-crop-zoom]').oninput=()=>{zoom=Number(get('[data-crop-zoom]').value)||1;draw()};
    get('[data-crop-reset]').onclick=()=>{zoom=1;offsetX=0;offsetY=0;get('[data-crop-zoom]').value='1';draw()};
    get('[data-crop-close]').onclick=get('[data-crop-cancel]').onclick=()=>finish(null);
    const makeFile=(blob,type)=>{const ext=type==='image/png'?'png':'jpg',name=(file.name.replace(/\.[^.]+$/,'')||'bobikgram-image')+'.'+ext;finish(new File([blob],name,{type,lastModified:Date.now()}))};
    const exportImage=type=>{
     if(typeof output.toBlob==='function'){
      output.toBlob(blob=>{if(blob){makeFile(blob,type);return}if(type==='image/jpeg'){exportImage('image/png');return}finish(null,new Error('Браузер не смог обработать фото. Попробуй изображение в JPG или PNG.'))},type,.92);return;
     }
     try{const dataUrl=output.toDataURL(type,.92),parts=dataUrl.split(','),binary=atob(parts[1]),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);makeFile(new Blob([bytes],{type}),type)}
     catch(error){finish(null,new Error('Не удалось сохранить обрезанное фото: '+(error.message||'ошибка canvas')))}
    };
    get('[data-crop-apply]').onclick=()=>{const apply=get('[data-crop-apply]');apply.disabled=true;apply.textContent='Обработка…';exportImage('image/jpeg')};
    overlay.addEventListener('click',e=>{if(e.target===overlay)finish(null)});window.addEventListener('keydown',onKey);
   }catch(error){finish(null,error instanceof Error?error:new Error('Не удалось открыть редактор фото.'))}
  };
  img.src=objectUrl;
 });
}
function badgePicker(selected='',prefix='badge'){
 const options=[['','Без значка'],['🚛','Цистерна'],['🐶','Бобик'],['🌀','Пропеллер'],['🦍','Горилла'],['🥯','Булочка'],['🍌','Банан']];
 return '<div class="badge-picker" id="'+prefix+'">'+options.map(([value,label])=>'<button type="button" class="badge-choice '+(!value?'none ':'')+(selected===value?'selected':'')+'" data-badge-value="'+esc(value)+'" title="'+label+'" aria-label="'+label+'">'+(value||'—')+'</button>').join('')+'</div>';
}
function renderProfile(){
 const banner=profile.banner_url?'<img src="'+esc(httpUrl(profile.banner_url))+'" alt="Баннер профиля">':'<div class="banner-placeholder"></div>';
 const bioImage=profile.bio_image_url?'<img class="profile-bio-image" id="profileBioImage" src="'+esc(profile.bio_image_url)+'" alt="Изображение в описании">':'';
 const owned=myCommunities.filter(c=>c.myRole==='owner');
 const featuredCommunity=owned.find(c=>String(c.id)===String(profile.featured_community_id));
  const featuredHtml=featuredCommunity?'<section class="profile-featured"><span class="eyebrow">ЗАКРЕПЛЕНО В ПРОФИЛЕ</span><button class="featured-community" type="button" data-featured-community="'+featuredCommunity.id+'"><span class="avatar">'+avatar(featuredCommunity.avatar_url,featuredCommunity.title)+'</span><span><b>'+esc(featuredCommunity.title)+'</b><small class="community-handle">@'+esc(featuredCommunity.username||'username не задан')+'</small></span><span class="owned-community-arrow">'+icon('next')+'</span></button></section>':'';
  const ownedHtml=owned.length?owned.map(c=>'<button class="owned-community" data-owned-community="'+c.id+'"><span class="owned-community-avatar">'+avatar(c.avatar_url,c.title)+'</span><span class="owned-community-main"><b>'+esc(c.title)+'</b><small>@'+esc(c.username||'username не задан')+'</small></span><span class="owned-community-type">'+(c.kind==='channel'?'Канал':'Группа')+'</span><span class="owned-community-arrow">'+icon('next')+'</span></button>').join(''):'<div class="owned-empty"><span>'+icon('group')+'</span><b>У тебя пока нет своих сообществ</b><small>Создай канал для публикаций или группу для общения.</small><button class="btn primary" id="profileCreateCommunity">'+icon('plus')+' Создать</button></div>';
  $('screen').innerHTML='<div class="profile-page"><div class="page-heading"><div><span class="eyebrow">ПРОФИЛЬ</span><h2>Мой профиль</h2><p>Твой профиль и созданные тобой сообщества.</p></div><button class="btn primary" id="editProfile">'+icon('edit')+' Изменить</button></div>'+
 '<section class="profile-card">'+
  '<div class="profile-banner" id="profileBanner" role="button" tabindex="0" aria-label="Открыть баннер профиля">'+banner+'<span class="banner-open-hint">Посмотреть баннер '+icon('next',14)+'</span></div>'+
 '<div class="profile-main"><div class="profile-identity"><button class="profile-avatar-large" id="profileAvatar" type="button" aria-label="Посмотреть аватар">'+avatar(profile.avatar_url,profile.name)+'</button><div class="profile-title"><h1>'+esc(profile.name)+' '+esc(profile.badge||'')+'</h1><button type="button" class="profile-username" data-copy-username="@'+esc(profile.username)+'" aria-label="Копировать юзернейм">🐶 @'+esc(profile.username)+'</button></div></div>'+
 '<p class="profile-bio">'+esc(profile.bio)+'</p>'+bioImage+featuredHtml+
 '<div class="profile-actions"><button class="btn" id="editProfileSecondary">Редактировать профиль</button></div></div></section>'+
  '<section class="owned-section"><div class="owned-heading"><div><span class="eyebrow">ТВОИ СООБЩЕСТВА</span><h3>Каналы и группы</h3><p>Только те сообщества, которые создал ты.</p></div><button class="btn primary" id="profileCreateCommunityTop">'+icon('plus')+' Создать</button></div><div class="owned-list">'+ownedHtml+'</div></section>'+
 '</div>';
 $('profileBanner').onclick=()=>openImagePreview(profile.banner_url,'Баннер профиля');$('profileBanner').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openImagePreview(profile.banner_url,'Баннер профиля')}};
 $('profileAvatar').onclick=()=>openImagePreview(profile.avatar_url,'Аватар профиля');
 if($('profileBioImage'))$('profileBioImage').onclick=()=>openImagePreview(profile.bio_image_url,'Изображение в описании');
 $('editProfile').onclick=$('editProfileSecondary').onclick=editProfile;
 const signOutButton=$('signOut2');if(signOutButton)signOutButton.onclick=$('logout').onclick;
 $('screen').querySelectorAll('[data-owned-community]').forEach(b=>b.onclick=()=>openCommunity(b.dataset.ownedCommunity));
 $('screen').querySelectorAll('[data-featured-community]').forEach(b=>b.onclick=()=>openCommunity(b.dataset.featuredCommunity));
 ['profileCreateCommunity','profileCreateCommunityTop'].forEach(id=>{if($(id))$(id).onclick=createCommunityDialog});
}
function renderSettings(){
 $('screen').innerHTML='<div class="settings-page"><div class="settings-page-heading"><div><span class="eyebrow">BOBIKGRAM</span><h2>Настройки</h2><p>Управляй профилем и оформлением приложения.</p></div><div class="settings-user-chip"><span class="settings-user-avatar">'+avatar(profile?.avatar_url,profile?.name)+'</span><span><b>'+esc(profile?.name||'Профиль')+'</b><small>@'+esc(profile?.username||'')+'</small></span></div></div><div id="settingsBody" class="settings-body"></div></div>';
 const body=$('settingsBody');
 body.onclick=async e=>{
  const mentionToggle=e.target.closest('[data-mention-notifications]');
  if(mentionToggle){
   const enable=settings.mentionNotifications!=='on';
   if(enable){
    if(!('Notification' in window)){toast('Этот браузер не поддерживает системные уведомления.');return}
    const permission=await Notification.requestPermission();
    if(permission!=='granted'){toast('Разреши уведомления в настройках браузера.');return}
   }
   settings.mentionNotifications=enable?'on':'off';
   const saving=saveSettings();showSetting('chats');if(await saving)toast('Настройка уведомлений сохранена');return;
  }
  const customWallpaper=e.target.closest('[data-wallpaper-custom]');if(customWallpaper){body.querySelector('[data-wallpaper-file]')?.click();return}
  const category=e.target.closest('[data-settings-category]');if(category){navigateSettingsRoute({tab:category.dataset.settingsCategory});return}
  const back=e.target.closest('[data-settings-back]');if(back){backSettingsRoute(back.dataset.settingsBack);return}
  const open=e.target.closest('[data-settings-open]');if(open){navigateSettingsRoute({tab:open.dataset.settingsParent,key:open.dataset.settingsOpen});return}
  const action=e.target.closest('[data-settings-action]');
  if(action){if(action.dataset.settingsAction==='edit-profile')editProfile();if(action.dataset.settingsAction==='open-profile')showTab('profile');if(action.dataset.settingsAction==='logout')$('logout').click();return}
  const choice=e.target.closest('[data-settings-choice]');
  if(choice){
   const key=choice.dataset.settingsChoice,value=choice.dataset.choiceValue,parent=choice.dataset.choiceParent;
   if(['avatar_vis','channel_vis','show_online'].includes(key)){
    const patch={[key]:key==='show_online'?value==='true':value};
    const {error}=await sb.from('profiles').update(patch).eq('id',user.id);
    if(error){toast(error.message);return}
    profile={...profile,...patch};showSettingDetail(parent,key);toast('Настройки сохранены');return;
   }
   if(key==='wallpaper'&&value==='custom'&&!settings.customWallpaperData){body.querySelector('[data-wallpaper-file]')?.click();return}
   if(key==='wallpaper'){const scope=currentWallpaperScopeKey();if(scope&&wallpaperEditScope==='chat')settings.wallpaperOverrides={...(settings.wallpaperOverrides||{}),[scope]:value};else settings.wallpaper=value}
   else if(key==='mode'){settings.mode=value;settings.theme=value}else settings[key]=value;
   const saving=saveSettings();showSettingDetail(parent,key);if(await saving)toast('Настройки сохранены');return;
  }
 };
 body.oninput=e=>{const slider=e.target.closest('[data-wallpaper-intensity]');if(!slider)return;settings.wallpaperIntensity=Number(slider.value)/100;const out=body.querySelector('[data-wallpaper-intensity-value]');if(out)out.value=slider.value+'%';applySettings()};
 body.onchange=async e=>{
  if(e.target.matches('[data-wallpaper-chat-scope]')){wallpaperEditScope=e.target.checked?'chat':'global';showSettingDetail('view','wallpaper');return}
  if(e.target.matches('[data-wallpaper-pattern-off]')){settings.wallpaperPatternOff=e.target.checked;applySettings();if(await saveSettings())toast('Обои обновлены');return}
  if(e.target.matches('[data-wallpaper-intensity]')){if(await saveSettings())toast('Интенсивность сохранена');return}
  const fileInput=e.target.closest('[data-wallpaper-file]');if(fileInput?.files?.[0]){try{settings.customWallpaperData=await compressWallpaperImage(fileInput.files[0]);const scope=currentWallpaperScopeKey();if(scope&&wallpaperEditScope==='chat')settings.wallpaperOverrides={...(settings.wallpaperOverrides||{}),[scope]:'custom'};else settings.wallpaper='custom';const saving=saveSettings();showSettingDetail('view','wallpaper');if(await saving)toast('Собственное фото применено')}catch(error){toast(error.message||'Не удалось установить фото')}finally{fileInput.value=''}}
 };
 showSetting('home');
}
 function settingsRow(title,description,key,parent,value){return '<button class="settings-row" type="button" data-settings-parent="'+parent+'" data-settings-open="'+key+'"><span class="settings-row-icon">'+icon(key==='wallpaper'?'image':key==='theme'?'settings':key==='avatar_vis'||key==='channel_vis'||key==='show_online'?'privacy':key==='animations'?'motion':key==='chatPreview'?'chat':key==='font'?'text':'settings')+'</span><span class="settings-row-copy"><b>'+title+'</b><small>'+description+'</small></span><span class="settings-row-value">'+value+'</span><span class="settings-row-arrow">'+icon('next')+'</span></button>'}
function currentWallpaperScopeKey(){return current?'direct:'+String(current.id):activeCommunity&&document.body.classList.contains('conversation-mode')?'community:'+String(activeCommunity.id):''}
async function compressWallpaperImage(file){
 if(!file?.type?.startsWith('image/'))throw new Error('Выбери изображение.');if(file.size>16*1024*1024)throw new Error('Файл слишком большой. Выбери изображение до 16 МБ.');
 let bitmap;if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);else bitmap=await new Promise((resolve,reject)=>{const image=new Image(),url=URL.createObjectURL(file);image.onload=()=>{URL.revokeObjectURL(url);resolve(image)};image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Не удалось открыть изображение.'))};image.src=url});
 const width=bitmap.width||bitmap.naturalWidth,height=bitmap.height||bitmap.naturalHeight,scale=Math.min(1,1024/Math.max(width,height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
 const context=canvas.getContext('2d',{alpha:false});if(!context){bitmap.close?.();throw new Error('Не удалось обработать это изображение.')}context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.7));if(!blob)throw new Error('Не удалось сжать изображение.');if(blob.size>450*1024)throw new Error('Фото после сжатия всё ещё слишком большое. Выбери другое изображение.');
 return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('Не удалось прочитать изображение.'));reader.readAsDataURL(blob)})
}
function renderSettingsRoute(route={tab:'home'},back=false){
 if(activeTab!=='settings')showTab('settings');
 if(route.key)showSettingDetail(route.tab,route.key);else showSetting(route.tab||'home');
 const body=$('settingsBody'),screen=$('screen');if(screen)screen.scrollTop=0;
 if(body&&settings.animations!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&body.animate){
  body.getAnimations().forEach(animation=>animation.cancel());
  body.animate([{opacity:.7,transform:'translateX('+(back?'-12px':'12px')+')'},{opacity:1,transform:'translateX(0)'}],{duration:240,easing:'cubic-bezier(.2,.7,.2,1)'});
 }
}
function navigateSettingsRoute(route){
 const currentRoute=history.state?.bgSettings;
 if(currentRoute?.tab===route.tab&&currentRoute?.key===route.key){renderSettingsRoute(route);return}
 const state=history.state&&typeof history.state==='object'?history.state:{};
 history.pushState({...state,bgSettings:route},'',location.href);renderSettingsRoute(route);
}
function backSettingsRoute(parent){
 if(history.state?.bgSettings){history.back();return}
 renderSettingsRoute({tab:parent||'home'},true);
}
window.addEventListener('popstate',event=>{
 if(fullPage||event.state?.bgPage)return;
 const route=event.state?.bgSettings;
 if(route){renderSettingsRoute(route,true);return}
 if(activeTab==='settings'&&$('settingsBody'))renderSettingsRoute({tab:'home'},true);
});
function showSetting(tab){
 const body=$('settingsBody');if(!body)return;
 if(tab==='home'){
  body.innerHTML='<div class="settings-categories">'+
    '<button class="settings-category" type="button" data-settings-category="profile"><span class="settings-category-icon">'+icon('profile')+'</span><span><b>Профиль</b><small>Имя, юзернейм, фотография и сообщества</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button>'+
    '<button class="settings-category" type="button" data-settings-category="view"><span class="settings-category-icon">'+icon('image')+'</span><span><b>Внешний вид</b><small>Темы, обои и размер текста</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button>'+
    '<button class="settings-category" type="button" data-settings-category="privacy"><span class="settings-category-icon">'+icon('privacy')+'</span><span><b>Конфиденциальность</b><small>Видимость профиля и статус в сети</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button>'+
    '<button class="settings-category" type="button" data-settings-category="chats"><span class="settings-category-icon">'+icon('chat')+'</span><span><b>Чаты</b><small>Предпросмотр и анимации</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button>'+
    '<button class="settings-category" type="button" data-settings-category="account"><span class="settings-category-icon">'+icon('privacy')+'</span><span><b>Аккаунт</b><small>Способ входа и выход из аккаунта</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button>'+
  '</div><p class="settings-footnote">Настройки сохраняются в аккаунте и применяются на других устройствах.</p>';return;
 }
 const titles={profile:'Профиль',view:'Внешний вид',privacy:'Конфиденциальность',chats:'Чаты',account:'Аккаунт'};let content='';
 if(tab==='profile'){
  content='<div class="settings-group"><div class="settings-group-title">Мои данные</div>'+
    '<button class="settings-row" type="button" data-settings-action="edit-profile"><span class="settings-row-icon">'+icon('edit')+'</span><span class="settings-row-copy"><b>Редактировать профиль</b><small>Аватар, баннер, имя, описание и юзернейм</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button>'+
    '<button class="settings-row" type="button" data-settings-action="open-profile"><span class="settings-row-icon">'+icon('group')+'</span><span class="settings-row-copy"><b>Мои каналы и группы</b><small>Юзернеймы и сообщества в профиле</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button></div>';
 }else if(tab==='view'){
  content='<div class="settings-group"><div class="settings-group-title">Оформление</div>'+
     settingsRow('Режим','Переключение светлой и тёмной палитры','mode','view',settings.mode==='light'?'Светлый':'Тёмный')+
     settingsRow('Цветовая тема','Акцент и цвет исходящих сообщений','colorTheme','view',window.BobikDesign.COLOR_THEMES[settings.colorTheme]?.name||'Классика')+
     settingsRow('Обои','Узор, градиент или собственное фото','wallpaper','view',window.BobikDesign.WALLPAPERS[settings.wallpaper]?.name||'Бобик')+
   settingsRow('Размер сообщений','Компактный, обычный или крупный','messageSize','view',({compact:'Компактный',normal:'Обычный',large:'Крупный'})[settings.messageSize]||'Обычный')+
   '</div>';
 }else if(tab==='privacy'){
  content='<div class="settings-group"><div class="settings-group-title">Кто может видеть</div>'+
   settingsRow('Фото профиля','Кому доступен твой аватар','avatar_vis','privacy',({all:'Все',contacts:'Собеседники',nobody:'Никто'})[profile.avatar_vis||'all'])+
   settingsRow('Ссылку на канал','Кому показывать внешнюю ссылку','channel_vis','privacy',({all:'Все',contacts:'Собеседники',nobody:'Никто'})[profile.channel_vis||'all'])+
   settingsRow('Статус «в сети»','Показывать время последней активности','show_online','privacy',profile.show_online===false?'Скрыт':'Виден')+'</div>';
  }else if(tab==='chats'){
   content='<div class="settings-group"><div class="settings-group-title">Список и поведение</div>'+
    settingsRow('Предпросмотр сообщений','Показывать последнюю фразу под именем','chatPreview','chats',settings.chatPreview==='off'?'Скрыт':'Показывается')+
    settingsRow('Плотность списка','Настроить высоту строк чатов','compactChats','chats',settings.compactChats==='off'?'Обычная':'Компактная')+
    settingsRow('Анимации','Плавные переходы между экранами','animations','chats',settings.animations==='off'?'Выключены':'Включены')+
    '<button class="settings-row" type="button" data-mention-notifications aria-pressed="'+String(settings.mentionNotifications==='on')+'"><span class="settings-row-icon">'+icon('chat')+'</span><span class="settings-row-copy"><b>Уведомления об упоминаниях</b><small>Системные уведомления, пока приложение открыто</small></span><span class="settings-row-value">'+(settings.mentionNotifications==='on'?'Включены':'Выключены')+'</span></button></div>';
  }else if(tab==='account'){
   content='<div class="settings-group"><div class="settings-group-title">Текущий аккаунт</div>'+
    '<div class="settings-account-info"><span class="settings-account-mark">G</span><span><b>Вход через Google</b><small>'+esc(user?.email||'Аккаунт Google')+'</small></span><span class="account-status">Подключён</span></div>'+
    '<button class="settings-row settings-logout-row" type="button" data-settings-action="logout"><span class="settings-row-icon">'+icon('back')+'</span><span class="settings-row-copy"><b>Выйти из аккаунта</b><small>Вернуться к экрану входа</small></span><span class="settings-row-arrow">'+icon('next')+'</span></button></div>';

 }
  body.innerHTML='<div class="settings-subheading"><button class="settings-back" type="button" data-settings-back="home" aria-label="Назад">'+icon('back')+'</button><div><h3>'+titles[tab]+'</h3><p>'+({'profile':'Управление личными данными и сообществами.','view':'Настрой приложение под себя.','privacy':'Выбери, какую информацию показывать.','chats':'Сделай список и переписки удобнее.','account':'Управление входом и безопасностью аккаунта.'})[tab]+'</p></div></div>'+content;
}
function settingsChoiceIllustration(key,value){
 const person='<i class="settings-art-person"></i>';
 if(key==='chatPreview'||key==='compactChats'){
  const preview=key!=='chatPreview'||value==='on',compact=key==='compactChats'&&value==='on';
  const row='<span class="settings-art-row">'+person+'<i class="settings-art-lines"><b></b>'+(preview?'<b></b>':'')+'</i></span>';
  return '<span aria-hidden="true" class="settings-art settings-art-chat '+(compact?'is-compact':'')+'">'+row+row+'</span>';
 }
 if(key==='animations')return '<span aria-hidden="true" class="settings-art settings-art-motion '+(value==='on'?'is-on':'is-off')+'"><i></i><i></i><b></b></span>';
 if(key==='show_online')return '<span aria-hidden="true" class="settings-art settings-art-online '+(value==='true'?'is-on':'is-off')+'">'+person+'<b></b></span>';
 if(key==='avatar_vis'||key==='channel_vis'){
  const count=value==='all'?3:value==='contacts'?2:0;
  return '<span aria-hidden="true" class="settings-art settings-art-people">'+[0,1,2].map(i=>'<span class="'+(i<count?'is-visible':'is-hidden')+'">'+(key==='channel_vis'?icon('channel',18):person)+'</span>').join('')+'</span>';
 }
 return '<span class="privacy-art" aria-hidden="true">'+icon('privacy')+'</span>';
}
function showSettingDetail(parent,key){
 const body=$('settingsBody');if(!body)return;
  const back='<div class="settings-subheading"><button class="settings-back" type="button" data-settings-back="'+parent+'" aria-label="Назад">'+icon('back')+'</button><div><h3>';
 let title='',description='',options=[];
 if(parent==='view'&&key==='mode'){
  title='Режим';description='Светлый и тёмный режим можно сочетать с любой цветовой темой.';
  options=[['dark','Тёмный','Тёмный фон с читаемыми поверхностями','mode-dark'],['light','Светлый','Светлая палитра с мягким голубым фоном','mode-light']];
 }else if(parent==='view'&&key==='colorTheme'){
  title='Цветовая тема';description='Выбери акцент и градиент своих сообщений.';
  options=Object.entries(window.BobikDesign.COLOR_THEMES).map(([id,theme])=>[id,theme.name,'Цвета применяются и к плавающим элементам.',id]);
 }else if(parent==='view'&&key==='wallpaper'){
  title='Обои';description='Повторяющийся узор рисуется одной лёгкой SVG-плиткой.';
  options=Object.entries(window.BobikDesign.WALLPAPERS).map(([id,wallpaper])=>[id,wallpaper.name,wallpaper.emoji.length?wallpaper.emoji.join(' ')+' · повторяющийся узор':'Мягкий градиент без рисунка']);
 }else if(parent==='view'&&key==='messageSize'){
  title='Размер сообщений';description='Проверь, как будут выглядеть сообщения.';
  options=[['compact','Компактный','Больше сообщений на экране'],['normal','Обычный','Сбалансированный размер'],['large','Крупный','Крупнее текст и отступы']];
 }else if(parent==='view'&&key==='font'){title='Шрифт';description='BobikGram использует один шрифт Onest во всём интерфейсе.';options=[['onest','Onest','Единый шрифт заголовков и текста']];
 }else if(parent==='privacy'&&key==='avatar_vis'){
  title='Фото профиля';description='Кому показывать фотографию профиля.';
  options=[['all','Все пользователи','Фото видно всем'],['contacts','Только собеседники','Фото видно людям, с которыми есть чат'],['nobody','Никто','Скрыть фото от остальных']];
 }else if(parent==='privacy'&&key==='channel_vis'){
  title='Ссылка на канал';description='Кому показывать внешнюю ссылку в профиле.';
  options=[['all','Все пользователи','Ссылка видна всем'],['contacts','Только собеседники','Ссылка видна собеседникам'],['nobody','Никто','Скрыть ссылку']];
 }else if(parent==='privacy'&&key==='show_online'){
  title='Статус «в сети»';description='Показывать другим пользователям, когда ты активен.';
  options=[['true','Показывать','Другие увидят статус активности'],['false','Скрыть','Статус активности не показывается']];
 }else if(parent==='chats'&&key==='chatPreview'){
  title='Предпросмотр сообщений';description='Реши, показывать ли последнюю фразу в списке диалогов.';
  options=[['on','Показывать','Под именем будет виден последний текст'],['off','Скрыть','Останутся только имя и время']];
 }else if(parent==='chats'&&key==='compactChats'){
  title='Плотность списка';description='Настрой высоту строк в списке диалогов.';
  options=[['off','Обычный','Больше воздуха и крупные аватары'],['on','Компактный','Больше чатов помещается на экране']];
 }else if(parent==='chats'&&key==='animations'){
  title='Анимации';description='Плавные переходы или более спокойный интерфейс.';
  options=[['on','Включены','Небольшие переходы между экранами'],['off','Выключены','Без лишних движений']];
 }
 if(key==='wallpaper')wallpaperEditScope=currentWallpaperScopeKey()&&settings.wallpaperOverrides?.[currentWallpaperScopeKey()]?'chat':'global';
 const activeScope=currentWallpaperScopeKey(),overrideWallpaper=activeScope?settings.wallpaperOverrides?.[activeScope]:null,currentWallpaper=typeof overrideWallpaper==='string'?overrideWallpaper:overrideWallpaper?.wallpaper||settings.wallpaper;
 const currentValue=parent==='privacy'?(key==='show_online'?String(profile.show_online!==false):(profile[key]||'all')):key==='mode'?settings.mode:key==='theme'?settings.theme:key==='wallpaper'&&wallpaperEditScope==='chat'?currentWallpaper:(settings[key]||'');
 const cards=options.map(o=>{
  const selected=currentValue===o[0];let art='';
  if(key==='mode'||key==='colorTheme'){const design=window.BobikDesign,previewMode=key==='mode'?o[0]:settings.mode,modeTokens=design.MODES[previewMode],palette=key==='colorTheme'?design.COLOR_THEMES[o[0]]:design.COLOR_THEMES[settings.colorTheme]||design.COLOR_THEMES.classic,previewStyle='--preview-bg:'+modeTokens.bg+';--preview-surface:'+modeTokens.surface+';--preview-accent:'+palette.accent+';--preview-lift:'+(palette.accentLift||palette.accent)+';--preview-out-start:'+palette.outgoing[0]+';--preview-out-end:'+palette.outgoing[1];art='<span class="theme-art theme-'+o[0]+'" data-preview="true" style="'+previewStyle+'"><i></i><i></i><i></i></span>'}
  else if(key==='wallpaper'){const design=window.BobikDesign,wallpaper=design.WALLPAPERS[o[0]],mode=settings.mode||'dark',gradient=design.wallpaperGradient(o[0],mode),tile=wallpaper.emoji.length&&!settings.wallpaperPatternOff?design.wallpaperTile(o[0],mode,Math.min(2,window.devicePixelRatio||1),settings.wallpaperIntensity??wallpaper.intensity):'none';let previewBackground=gradient;if(o[0]==='custom'&&/^data:image\/(?:jpeg|webp|png);base64,/i.test(settings.customWallpaperData||'')){const tint=mode==='light'?'rgba(241,245,249,.18)':'rgba(8,13,22,.28)';previewBackground='linear-gradient('+tint+','+tint+'),url(\''+settings.customWallpaperData+'\')'}art='<span class="wallpaper-art wallpaper-'+o[0]+'" style="--wallpaper-gradient:'+esc(previewBackground)+';--wallpaper-image:'+esc(tile)+';--wallpaper-tile-size:320px"><i>'+esc(wallpaper.emoji.slice(0,2).join(''))+'</i></span>'}
  else if(key==='messageSize')art='<span class="message-size-art size-'+o[0]+'"><i></i><i></i><i></i></span>';
  else if(key==='font')art='<span class="font-art font-'+o[0]+'">Aa Бб 123</span>';
  else art=settingsChoiceIllustration(key,o[0]);
  return '<button class="settings-choice '+(selected?'selected':'')+'" type="button" data-settings-choice="'+key+'" data-choice-parent="'+parent+'" data-choice-value="'+o[0]+'">'+art+'<b>'+o[1]+'</b><small>'+o[2]+'</small><span class="settings-choice-check">'+(selected?icon('check',16):'')+'</span></button>';
 }).join('');
 const wallpaperControls=key==='wallpaper'?'<section class="wallpaper-controls"><label class="wallpaper-intensity"><span><b>Яркость рисунка</b><small><output data-wallpaper-intensity-value>'+Math.round(settings.wallpaperIntensity*100)+'%</output></small></span><input type="range" min="0" max="22" step="1" value="'+Math.round(settings.wallpaperIntensity*100)+'" data-wallpaper-intensity></label><label class="wallpaper-toggle"><input type="checkbox" data-wallpaper-pattern-off '+(settings.wallpaperPatternOff?'checked':'')+'><span><b>Без рисунка</b><small>Оставить только градиент</small></span></label>'+(activeScope?'<label class="wallpaper-toggle"><input type="checkbox" data-wallpaper-chat-scope '+(wallpaperEditScope==='chat'?'checked':'')+'><span><b>Только для этого чата</b><small>Не менять общие обои</small></span></label>':'')+'<button type="button" class="btn wallpaper-photo-button" data-wallpaper-custom>Выбрать фото</button><input type="file" accept="image/*" class="hidden" data-wallpaper-file></section>':'';
 body.innerHTML=back+title+'</h3><p>'+description+'</p></div></div><div class="settings-choice-grid '+(key==='wallpaper'?'wallpaper-choice-grid':'')+'">'+cards+'</div>'+wallpaperControls;
}
let fullPage=null,fullPageReturn={tab:'chats',communityId:null},fullPageRouteRestoreSeq=0;
function fullPageContent(){return fullPage?.content||null}
function fullPageUrl(route,parent){const url=new URL(location.href);url.searchParams.set('bgPage',route);url.searchParams.set('bgReturnTab',parent?.tab||'chats');if(parent?.communityId)url.searchParams.set('bgReturnCommunity',String(parent.communityId));else url.searchParams.delete('bgReturnCommunity');return url}
function routeState(route,parent){return {...(history.state&&typeof history.state==='object'?history.state:{}),bgPage:route,bgReturnTab:parent?.tab||'chats',bgReturnCommunity:parent?.communityId||null}}
function openFullPage(route,title,html,options={}){
 const app=$('app');if(!app)return null;
 const parent=options.parent||fullPageReturn||{tab:activeTab,communityId:activeCommunity?.id||null};
 if(!options.restore){fullPageReturn={tab:activeTab,communityId:activeCommunity?.id||null};history.pushState(routeState(route,fullPageReturn),'',fullPageUrl(route,fullPageReturn))}
 else{fullPageReturn={tab:parent.tab||'chats',communityId:parent.communityId||null};history.replaceState(routeState(route,fullPageReturn),'',fullPageUrl(route,fullPageReturn))}
 if(fullPage?.element)fullPage.element.remove();
 const element=document.createElement('section');element.className='full-page-layer';element.dataset.fullPageRoute=route;element.setAttribute('aria-label',title);
 element.innerHTML='<header class="full-page-header"><button class="full-page-back iconbtn" type="button" aria-label="Назад">'+icon('back')+'</button><div class="full-page-title"><span class="eyebrow">BOBIKGRAM</span><h1>'+esc(title)+'</h1></div></header><main class="full-page-content" tabindex="-1">'+html+'</main>';
 const content=element.querySelector('.full-page-content');fullPage={route,title,element,content,dirty:false,submitting:false,parent:{...fullPageReturn},url:fullPageUrl(route,fullPageReturn).href,onBack:options.onBack||null,onClose:options.onClose||null,mandatory:!!options.mandatory};
 app.append(element);app.classList.add('has-full-page');
 element.querySelector('.full-page-back').onclick=()=>requestFullPageBack();
 content.addEventListener('input',event=>{if(fullPage?.element===element&&!event.target.closest('[data-page-nodirty]'))fullPage.dirty=true});content.addEventListener('change',event=>{if(fullPage?.element===element&&!event.target.closest('[data-page-nodirty]'))fullPage.dirty=true});
 content.addEventListener('focusin',event=>{const target=event.target;if(!target.matches('input,textarea,select,[contenteditable="true"]'))return;const reveal=()=>{if(fullPage?.element===element&&target.isConnected&&document.activeElement===target)target.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};setTimeout(reveal,180);setTimeout(reveal,420)});
 requestAnimationFrame(()=>element.classList.add('is-visible'));
 return content;
}
function animateFullPageClose(){const page=fullPage;if(!page)return;fullPage=null;page.onClose?.();$('app')?.classList.remove('has-full-page');const element=page.element;const remove=()=>element.remove();if(matchMedia('(prefers-reduced-motion: reduce)').matches){remove();return}element.classList.add('is-exiting');element.addEventListener('transitionend',event=>{if(event.target===element)remove()},{once:true});setTimeout(remove,360)}
function requestFullPageBack(){if(!fullPage)return;if(fullPage.submitting){toast('Сохраняем изменения. Подожди немного.');return}if(fullPage.onBack){fullPage.onBack();return}if(fullPage.mandatory&&!profile?.profile_complete){if(confirm('Выйти из создания профиля?'))void sb.auth.signOut();return}if(fullPage.dirty&&!confirm('Есть несохранённые изменения. Выйти без сохранения?'))return;fullPage.dirty=false;if(history.state?.bgPage===fullPage.route)history.back();else finishFullPage()}
function finishFullPage(){if(!fullPage)return;fullPage.dirty=false;const url=new URL(location.href);url.searchParams.delete('bgPage');url.searchParams.delete('bgReturnTab');url.searchParams.delete('bgReturnCommunity');history.replaceState({...((history.state&&typeof history.state==='object')?history.state:{}),bgPage:null,bgReturnTab:null,bgReturnCommunity:null},'',url);animateFullPageClose()}
function clearFullPageRoute(){const url=new URL(location.href);url.searchParams.delete('bgPage');url.searchParams.delete('bgReturnTab');url.searchParams.delete('bgReturnCommunity');history.replaceState({...((history.state&&typeof history.state==='object')?history.state:{}),bgPage:null,bgReturnTab:null,bgReturnCommunity:null},'',url)}
function restoreFullPageFromState(state=history.state){const route=state?.bgPage||new URLSearchParams(location.search).get('bgPage');if(!route)return;const restoreToken=++fullPageRouteRestoreSeq,parent={tab:state?.bgReturnTab||new URLSearchParams(location.search).get('bgReturnTab')||'chats',communityId:state?.bgReturnCommunity||new URLSearchParams(location.search).get('bgReturnCommunity')||null};fullPageReturn=parent;if(activeTab!==parent.tab)showTab(parent.tab);if(route.startsWith('community-profile-')){const id=route.slice('community-profile-'.length);void (async()=>{if(String(activeCommunity?.id)!==id)await openCommunity(id);if(String(activeCommunity?.id)===id)openCommunityProfile(activeCommunity,communityMembers,['owner','admin'].includes(communityMembers.find(m=>String(m.user_id)===String(user?.id))?.role),{restore:true,parent})})();return}if(route.startsWith('public-profile-')){void openPublicProfileCard(route.slice('public-profile-'.length),{restore:true,parent});return}if(route==='profile-setup'&&!profile?.profile_complete){openProfileSetup({restore:true,parent,mandatory:true});return}if(route==='profile-editor'){void editProfile({restore:true,parent,restoreToken});return}if(route==='community-create'){createCommunityDialog({restore:true,parent});return}if(route==='community-edit'){void restoreCommunityEditPage(parent,restoreToken);return}clearFullPageRoute()}
window.addEventListener('popstate',event=>{
 if(fullPage){
  if(event.state?.bgPage===fullPage.route)return;
  if(fullPage.submitting){history.pushState(routeState(fullPage.route,fullPage.parent),'',fullPage.url);return}
  if(fullPage.mandatory&&!profile?.profile_complete){history.pushState(routeState(fullPage.route,fullPage.parent),'',fullPage.url);return}
  if(fullPage.dirty&&!confirm('Есть несохранённые изменения. Выйти без сохранения?')){history.pushState(routeState(fullPage.route,fullPage.parent),'',fullPage.url);return}
  fullPage.dirty=false;animateFullPageClose();if(event.state?.bgPage)restoreFullPageFromState(event.state);return;
 }
 if(event.state?.bgPage)restoreFullPageFromState(event.state);else fullPageRouteRestoreSeq++;
});
window.addEventListener('beforeunload',event=>{if(fullPage?.dirty){event.preventDefault();event.returnValue=''}});
function openModal(html){$('modalContent').innerHTML=html;$('modalContent').querySelectorAll('button').forEach(b=>{if(b.textContent.trim()==='×')b.innerHTML=icon('close')});$('modalContent').querySelectorAll('.btn,.file-pick').forEach(el=>{const n=Array.from(el.childNodes).find(x=>x.nodeType===3&&x.textContent.trimStart().startsWith('＋'));if(n){n.textContent=n.textContent.replace('＋','');el.insertAdjacentHTML('afterbegin',icon('plus',16))}});$('modal').classList.remove('hidden')}function closeModal(){$('modal').classList.add('hidden');$('modal').classList.remove('profile-setup-modal','crop-modal')}$('modal').onclick=e=>{if(e.target===$('modal')&&!$('modal').classList.contains('profile-setup-modal')&&!$('modal').classList.contains('crop-modal'))closeModal()};
function stopPresence(){if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null}}
async function startPresence(){stopPresence();const update=async()=>{if(!user)return;const {error}=await sb.from('profiles').update({last_seen:new Date().toISOString()}).eq('id',user.id);if(error)console.warn('Presence update failed:',error.message)};await update();presenceTimer=setInterval(update,60000)}

// BobikGram Communities: groups, public/private channels, invites, polls and moderation.
let myCommunities=[],communityLastMessages=new Map(),communityReadAt=new Map(),communityReadOwnerId='', activeCommunity=null, communityPosts=[], communityMembers=[], communityPolls=[],communityPollResultCache=new Map(),communityPresenceChannel=null,communityPresenceId=null,communityTypingTimer=null,communityTypingAt=0,communityCommentCache=new Map(),communityCommentReturnState=null,communityReturnTab='communities',communityComposerDraft='',communityDraftCommunityId=null,activeCommentMediaSender=null;
function ensureCommunityReadState(){const owner=String(user?.id||'');if(!owner||owner===communityReadOwnerId)return;communityReadOwnerId=owner;try{communityReadAt=new Map(Object.entries(JSON.parse(localStorage.getItem('bg-community-read-v1:'+owner)||'{}')))}catch(_){communityReadAt=new Map()}}
function persistCommunityReadState(){try{localStorage.setItem('bg-community-read-v1:'+String(user?.id||''),JSON.stringify(Object.fromEntries(communityReadAt)))}catch(_){}}
function markCommunityRead(id,last=communityPosts.at(-1)){if(!id||!last?.created_at)return;ensureCommunityReadState();const key=String(id),membership=myCommunities.find(row=>String(row.id)===key);if(!membership?.myRole)return;const previous=communityReadAt.get(key);if(!previous||Date.parse(last.created_at)>Date.parse(previous))communityReadAt.set(key,last.created_at);persistCommunityReadState();renderLists();void sb.rpc('mark_community_read',{p_community_id:id,p_last_read_at:last.created_at}).then(({data,error})=>{if(error){recordSupabaseError('Отметить сообщество прочитанным',error);console.warn('Community read receipt failed:',error.message);return}if(data&&(!communityReadAt.get(key)||Date.parse(data)>Date.parse(communityReadAt.get(key)))){communityReadAt.set(key,data);persistCommunityReadState();renderLists()}}).catch(error=>{recordSupabaseError('Отметить сообщество прочитанным',error);console.warn('Community read receipt failed:',error?.message||error)})}
function stopCommunityPresence(){if(communityTypingTimer)clearTimeout(communityTypingTimer);communityTypingTimer=null;if(communityPresenceChannel)void sb.removeChannel(communityPresenceChannel);communityPresenceChannel=null;communityPresenceId=null}
function publishCommunityTyping(){if(!communityPresenceChannel)return;const now=Date.now();if(now-communityTypingAt>900){communityTypingAt=now;void communityPresenceChannel.track({user_id:user.id,name:profile?.name||'Участник',typing:true,at:now})}clearTimeout(communityTypingTimer);communityTypingTimer=setTimeout(()=>{if(communityPresenceChannel)void communityPresenceChannel.track({user_id:user.id,name:profile?.name||'Участник',typing:false,at:Date.now()})},1500)}
function connectCommunityPresence(id,c,members){
 const key=String(id);if(communityPresenceId===key&&communityPresenceChannel)return;stopCommunityPresence();communityPresenceId=key;
 const base=c.kind==='channel'?'Канал':bgMembers(members.length);
 const subscription=sb.channel('community-typing-'+key,{config:{presence:{key:String(user.id)}}});communityPresenceChannel=subscription;
 subscription
  .on('presence',{event:'sync'},()=>{
   if(communityPresenceChannel!==subscription||String(activeCommunity?.id)!==key)return;
   const people=Object.values(subscription.presenceState()).flat().filter(p=>String(p.user_id)!==String(user.id)&&p.typing&&Date.now()-Number(p.at||0)<5000),status=document.querySelector('.community-chat-title small');
   if(status)status.textContent=people.length?people[0].name+' печатает…':base;
  })
  .on('postgres_changes',{event:'*',schema:'public',table:'messages',filter:'community_id=eq.'+key},payload=>{
   if(String(activeCommunity?.id)!==key)return;
   if(payload.eventType==='INSERT'&&payload.new){
    if(!communityPosts.some(m=>String(m.id)===String(payload.new.id))){
     const pending=communityPosts.findIndex(m=>m.pending&&String(m.sender)===String(payload.new.sender)&&m.body===payload.new.body&&m.kind===payload.new.kind);
     if(pending>=0){document.querySelector('[data-community-message="'+CSS.escape(String(communityPosts[pending].id))+'"]')?.remove();communityPosts.splice(pending,1)}
     communityPosts.push(payload.new);communityPosts.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)||String(a.id).localeCompare(String(b.id)));const previousLast=communityLastMessages.get(key);if(!previousLast||Date.parse(payload.new.created_at||0)>=Date.parse(previousLast.created_at||0))communityLastMessages.set(key,payload.new);if(activeTab==='chats')renderLists();
     const timeline=$('communityTimeline');timeline?.querySelector('.community-empty-chat')?.remove();if(timeline){const near=timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<120;timeline.insertAdjacentHTML('beforeend',communityPostHtml(payload.new,c));if(near)timeline.scrollTop=timeline.scrollHeight;if(c.kind==='channel')observeCommunityPostViews(timeline,c,communityOpenSeq);document.dispatchEvent(new Event('bg-community-timeline-changed'))}
    }
    }else if(payload.eventType==='UPDATE'&&payload.new){const i=communityPosts.findIndex(m=>String(m.id)===String(payload.new.id));if(i>=0){communityPosts[i]=payload.new;if(String(communityLastMessages.get(key)?.id)===String(payload.new.id)){communityLastMessages.set(key,payload.new);if(activeTab==='chats')renderLists()}const old=document.querySelector('[data-community-message="'+CSS.escape(String(payload.new.id))+'"]');if(old)old.outerHTML=communityPostHtml(payload.new,c)}}
   else if(payload.eventType==='DELETE'&&payload.old?.id!==undefined)removeCommunityPost(payload.old.id);
  })
  .on('postgres_changes',{event:'*',schema:'public',table:'community_polls',filter:'community_id=eq.'+key},payload=>{
   if(communityPresenceChannel!==subscription||String(activeCommunity?.id)!==key)return;
   const poll=payload.new||payload.old;if(!poll?.id)return;
   const index=communityPolls.findIndex(p=>String(p.id)===String(poll.id));
   if(payload.eventType==='DELETE'){if(index>=0)communityPolls.splice(index,1)}
   else if(index>=0)communityPolls[index]=poll;else communityPolls.push(poll);
   redrawCommunityTimeline();if(payload.eventType!=='DELETE')void refreshCommunityPoll(poll.id,true);
  })
  .on('broadcast',{event:'poll-vote'},event=>{
   if(communityPresenceChannel===subscription&&event.payload?.poll_id)void refreshCommunityPoll(event.payload.poll_id);
  })
  .subscribe((status,error)=>{
   if(communityPresenceChannel!==subscription||String(activeCommunity?.id)!==key)return;
   window.bgTimelineConnectionStatus?.('community:'+key,status);
   if(status==='SUBSCRIBED')void subscription.track({user_id:user.id,name:profile?.name||'Участник',typing:false,at:Date.now()});
   if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'){const details=realtimeFailureDetails(status,error);recordSupabaseInfo('Realtime сообщества',details);console.warn('Community realtime unavailable:',details,error||null);toast('Сообщество открыто, но мгновенные обновления сейчас недоступны. Подробности — в диагностике.')}
  });
}
let communityListLoadedAt=0;
async function loadCommunityPreviews(ids){
 const seq=++communityPreviewSeq,unique=[...new Set((ids||[]).map(String))];
 if(!unique.length){communityLastMessages.clear();if(activeTab==='chats')renderLists();return}
 const {data,error}=await sb.rpc('get_latest_community_messages',{p_community_ids:unique});
 if(error){console.warn('Community previews failed:',error.message);return}
 if(seq!==communityPreviewSeq)return;
 const latestByCommunity=new Map();for(const message of data||[])if(!latestByCommunity.has(String(message.community_id)))latestByCommunity.set(String(message.community_id),message);
 for(const [key,local] of communityLastMessages){const remote=latestByCommunity.get(key);if(unique.includes(key)&&(!remote||Date.parse(local.created_at||0)>Date.parse(remote.created_at||0)))latestByCommunity.set(key,local)}
 communityLastMessages=latestByCommunity;
 if(activeTab==='chats')renderLists();
}
async function loadCommunityPollResults(polls){
 const list=polls||[],now=Date.now(),pending=list.filter(p=>{const cached=communityPollResultCache.get(String(p.id));return !cached||now-cached.at>=5000});
 if(pending.length){
  const {data,error}=await sb.rpc('community_poll_results_batch',{p_poll_ids:pending.map(p=>p.id)});
  if(error){console.warn('Community poll results failed:',error.message);toast(friendlyUserError(error,'загрузить результаты опроса'))}
  else{const byPoll=new Map();for(const row of data||[]){const key=String(row.poll_id);if(!byPoll.has(key))byPoll.set(key,[]);byPoll.get(key).push(row)}for(const p of pending)communityPollResultCache.set(String(p.id),{at:now,data:byPoll.get(String(p.id))||[]})}
 }
 return list.map(p=>({data:communityPollResultCache.get(String(p.id))?.data||[],error:null}));
}
async function loadCommunities(force=false){
 if(!force&&Date.now()-communityListLoadedAt<30000)return true;
 const seq=++communityListLoadSeq,ownerId=String(user?.id||'');
 if(!ownerId)return false;
 let membershipResult;
 try{membershipResult=await sb.from('community_members').select('community_id,role,muted_until,notifications_muted_until,banned,last_read_at').eq('user_id',ownerId).eq('banned',false)}
 catch(error){if(seq===communityListLoadSeq&&String(user?.id)===ownerId)toast(friendlyUserError(error,'загрузить сообщества'));return false}
 if(seq!==communityListLoadSeq||String(user?.id)!==ownerId)return false;
 const {data:members,error:memberError}=membershipResult;
 if(memberError){toast(friendlyUserError(memberError,'загрузить сообщества'));return false}
 ensureCommunityReadState();for(const member of members||[]){const key=String(member.community_id),local=communityReadAt.get(key),remote=member.last_read_at;if(remote&&(!local||Date.parse(remote)>=Date.parse(local)))communityReadAt.set(key,remote);else if(local&&(!remote||Date.parse(local)>Date.parse(remote)))void sb.rpc('mark_community_read',{p_community_id:member.community_id,p_last_read_at:local}).then(({data,error})=>{if(error)recordSupabaseError('Синхронизировать прочтение сообщества',error);else if(data&&Date.parse(data)>Date.parse(communityReadAt.get(key)||0)){communityReadAt.set(key,data);persistCommunityReadState()}}).catch(error=>recordSupabaseError('Синхронизировать прочтение сообщества',error))}persistCommunityReadState();const ids=(members||[]).map(row=>row.community_id);
 let results;
 try{
  results=await Promise.all([
   ids.length?sb.from('communities').select('*').in('id',ids):Promise.resolve({data:[],error:null}),
   sb.from('communities').select('*').eq('is_public',true).order('created_at',{ascending:false}).limit(60),
   sb.from('communities').select('*').eq('created_by',ownerId)
  ]);
 }catch(error){if(seq===communityListLoadSeq&&String(user?.id)===ownerId)toast(friendlyUserError(error,'загрузить сообщества'));return false}
 if(seq!==communityListLoadSeq||String(user?.id)!==ownerId)return false;
 const [own,pub,created]=results;
 if(own.error||pub.error||created.error){toast(friendlyUserError(own.error||pub.error||created.error,'загрузить сообщества'));return false}
 const byId=new Map();[...(own.data||[]),...(pub.data||[]),...(created.data||[])].forEach(community=>byId.set(String(community.id),community));
 let signed;
 try{signed=await signCommunityRows([...byId.values()])}
 catch(error){if(seq===communityListLoadSeq&&String(user?.id)===ownerId)toast(friendlyUserError(error,'загрузить сообщества'));return false}
 if(seq!==communityListLoadSeq||String(user?.id)!==ownerId)return false;
 const memberById=new Map((members||[]).map(row=>[String(row.community_id),row]));
 const map=new Map();signed.forEach(community=>{const member=memberById.get(String(community.id));map.set(community.id,{...community,myRole:member?.role||(String(community.created_by)===ownerId?'owner':null),muted_until:member?.muted_until||null,notifications_muted_until:member?.notifications_muted_until||null})});
 myCommunities=[...map.values()];communityListLoadedAt=Date.now();
 const previewIds=[...new Set([...ids,...signed.filter(community=>String(community.created_by)===ownerId).map(community=>community.id)])];
 await loadCommunityPreviews(previewIds);if(activeTab==='chats')renderLists();
 return true;
}

function setCommunityFilter(key){const row=$('communityFilters');if(!row)return;const b=row.querySelector('[data-ct="'+key+'"]');if(!b)return;row.querySelectorAll('[data-ct]').forEach(x=>{const active=x===b;x.classList.toggle('active',active);x.setAttribute('aria-selected',String(active))});const bubble=row.querySelector('.community-filter-bubble');if(bubble)bubble.style.transform='translateX('+b.offsetLeft+'px)';}
function createCommunityPoll(id){openModal(`<h3>Создать опрос</h3><div class="stack"><label class="label">Вопрос</label><input class="field" id="pollQuestion" maxlength="240" placeholder="Ваш вопрос"><label class="label">Варианты (каждый с новой строки, от 2 до 10)</label><textarea class="field" id="pollOptions" rows="4" placeholder="Первый вариант\nВторой вариант"></textarea><label><input type="checkbox" id="pollMulti"> Несколько ответов</label><label><input type="checkbox" id="pollAnon"> Анонимное голосование</label><label class="label">Закрыть через (часы, 0 — без ограничения)</label><input class="field" id="pollHours" type="number" min="0" max="8760" value="0"><button class="btn primary" id="pollCreate">Опубликовать опрос</button></div>`);installPollOptionsEditor($('pollOptions'));$('pollCreate').onclick=async()=>{const question=$('pollQuestion').value.trim(),opts=[...new Set($('pollOptions').value.split('\n').map(x=>x.trim()).filter(Boolean))],hours=Number($('pollHours').value)||0;if(question.length<2||opts.length<2||opts.length>10||opts.some(x=>x.length>120)||hours<0||hours>8760){toast('Проверь вопрос, 2–10 вариантов и срок закрытия (до 8760 часов).');return}const button=$('pollCreate');button.disabled=true;button.textContent='Публикуем…';const {data:idCreated,error}=await sb.rpc('create_community_poll',{p_community:id,p_question:question,p_options:opts,p_multiple:$('pollMulti').checked,p_anonymous:$('pollAnon').checked,p_closes_at:hours>0?new Date(Date.now()+hours*3600000).toISOString():null});if(error){toast(error.message);button.disabled=false;button.textContent='Опубликовать опрос';return}const {data:poll,error:readError}=await sb.from('community_polls').select('*').eq('id',idCreated).maybeSingle();if(readError||!poll){toast(readError?.message||'Опрос создан, но не удалось показать его.');closeModal();return}communityPolls.unshift(poll);const {data:results}=await sb.rpc('community_poll_results',{p_poll:poll.id});communityPollResultCache.set(String(poll.id),{at:Date.now(),data:results||[]});redrawCommunityTimeline();closeModal();toast('Опрос опубликован')}}
async function editProfile(options={}){
 await loadCommunities(true);
 if(options.restoreToken&&options.restoreToken!==fullPageRouteRestoreSeq)return;
 const ownedCommunities=myCommunities.filter(c=>c.myRole==='owner');
 const badges=badgePicker(profile.badge||'','editBadgePicker');
 const avatarPreview=profile.avatar_url?'<img src="'+esc(profile.avatar_url)+'" alt="Аватар">':'🐶';
 const bannerPreview=profile.banner_url?'<img src="'+esc(httpUrl(profile.banner_url))+'" alt="Баннер">':'<span>Баннер не установлен</span>';
 const communityOptions=ownedCommunities.map(c=>'<option value="'+c.id+'">'+(c.kind==='channel'?'Канал':'Группа')+' · '+esc(c.title)+' · @'+esc(c.username||'без юзернейма')+'</option>').join('');
 const communityHandlesHtml=ownedCommunities.length?ownedCommunities.map(c=>'<div class="community-handle-row"><span><b>'+esc(c.title)+'</b><small>@'+esc(c.username||'юзернейм не задан')+'</small></span><button type="button" class="btn ghost" data-copy-community-handle="'+esc(c.username||'')+'">Копировать</button></div>').join(''):'<div class="editor-empty">Здесь появятся каналы и группы, которые ты создашь.</div>';
 const selectedFiles={},previewObjectUrls=[];
 openFullPage('profile-editor','Редактировать профиль','<div class="profile-editor-shell">'+
  '<div class="profile-editor-head"><div><span class="eyebrow">ТВОЯ СТРАНИЦА</span><h3>Редактировать профиль</h3></div><button type="button" class="iconbtn" id="closeEditProfile" aria-label="Закрыть">×</button></div>'+
  '<div class="profile-editor-tabs" role="tablist"><button type="button" class="active" data-editor-tab="main">Основное</button><button type="button" data-editor-tab="communities">Сообщества</button><button type="button" data-editor-tab="media">Фотографии</button></div>'+
  '<div class="profile-editor-main">'+
   '<section class="profile-editor-panel active" data-editor-panel="main">'+
    '<div class="editor-field-grid"><label class="editor-field"><span>Имя</span><input class="field" id="eName" maxlength="64" value="'+esc(profile.name)+'" placeholder="Как тебя называть?"></label>'+
    '<label class="editor-field"><span>Юзернейм</span><div class="username-entry"><span class="username-at">@</span><input id="eUsername" maxlength="32" value="'+esc(profile.username)+'" autocomplete="username"></div><small class="username-hint" id="eUsernameHint">5–32 символа · латиница, цифры и _</small></label>'+
    '<label class="editor-field editor-field-wide"><span>О себе</span><textarea class="field editor-bio" id="eBio" maxlength="300" placeholder="Расскажи немного о себе">'+esc(profile.bio)+'</textarea></label>'+
    '<label class="editor-field editor-field-wide"><span>Ссылка</span><input class="field" id="eChannel" value="'+esc(profile.channel||'')+'" placeholder="https://…"></label></div>'+
    '<div class="badge-editor"><div><b>Значок возле имени</b><small>Он будет отображаться рядом с твоим именем в чатах.</small></div>'+badges+'</div>'+
   '</section>'+
   '<section class="profile-editor-panel" data-editor-panel="communities">'+
     '<div class="editor-community-heading"><div><b>Твои личные каналы и группы</b><small>Управляй своими сообществами и закрепляй одно в профиле.</small></div><button type="button" class="btn primary" id="eManageCommunities">'+icon('plus')+' Создать / открыть</button></div>'+
    '<div class="community-handle-list editor-community-list">'+communityHandlesHtml+'</div>'+
    '<label class="editor-field editor-featured"><span>Закрепить в профиле</span><select class="field" id="eFeatured"><option value="">Ничего не закреплять</option>'+communityOptions+'</select></label>'+
   '</section>'+
   '<section class="profile-editor-panel" data-editor-panel="media">'+
    '<div class="editor-media-grid">'+
     '<div class="editor-media-card"><div class="editor-media-heading"><div><b>Аватар</b><small>Квадратное фото · будет круглым в чатах</small></div></div><div class="edit-avatar-preview" id="eAvatarPreview">'+avatarPreview+'</div><label class="btn editor-upload">Выбрать фото<input id="eAvatar" type="file" accept="image/*"></label><button type="button" class="btn ghost" id="viewCurrentAvatar">Посмотреть текущее</button></div>'+
     '<div class="editor-media-card"><div class="editor-media-heading"><div><b>Баннер</b><small>Широкая обложка профиля</small></div></div><div class="edit-banner-preview" id="eBannerPreview">'+bannerPreview+'</div><label class="btn editor-upload">Выбрать баннер<input id="eBanner" type="file" accept="image/*"></label><button type="button" class="btn ghost" id="viewCurrentBanner">Посмотреть текущее</button></div>'+
    '</div>'+
    '<div class="editor-bio-image"><div><b>Изображение в описании</b><small>Дополнительная картинка под текстом «О себе».</small></div><label class="btn ghost editor-upload">Добавить изображение<input id="eBioImg" type="file" accept="image/*"></label></div>'+
   '</section>'+
  '</div>'+
  '<div class="profile-editor-footer"><div class="setup-error" id="editProfileError" aria-live="polite"></div><button type="button" class="btn" id="cancelEditProfile">Отмена</button><button type="button" class="btn primary" id="saveProfile">Сохранить</button></div>'+
 '</div>',{...options,onClose:()=>previewObjectUrls.forEach(URL.revokeObjectURL)});
 const setLocalPreview=(node,file,alt)=>{const url=URL.createObjectURL(file);previewObjectUrls.push(url);node.innerHTML='<img src="'+url+'" alt="'+esc(alt)+'">'};
 const cleanup=(commit=false)=>{if(commit)finishFullPage();else requestFullPageBack()};
 $('closeEditProfile').onclick=$('cancelEditProfile').onclick=()=>cleanup(false);
 if($('eFeatured'))$('eFeatured').value=profile.featured_community_id||'';
 fullPageContent().querySelectorAll('[data-editor-tab]').forEach(btn=>btn.onclick=()=>{
  const key=btn.dataset.editorTab;
  fullPageContent().querySelectorAll('[data-editor-tab]').forEach(x=>x.classList.toggle('active',x===btn));
  fullPageContent().querySelectorAll('[data-editor-panel]').forEach(x=>x.classList.toggle('active',x.dataset.editorPanel===key));
 });
 fullPageContent().querySelectorAll('[data-copy-community-handle]').forEach(btn=>btn.onclick=async()=>{
  const handle=btn.dataset.copyCommunityHandle;if(!handle){toast('У сообщества пока нет юзернейма');return}
  try{await navigator.clipboard.writeText('@'+handle);toast('Юзернейм скопирован')}catch(_){toast('Не удалось скопировать юзернейм')}
 });
 $('eManageCommunities').onclick=()=>{if(fullPage?.dirty&&!confirm('Есть несохранённые изменения. Перейти к сообществам без сохранения?'))return;cleanup(true);showTab('communities')};
 $('viewCurrentAvatar').onclick=()=>openImagePreview(profile.avatar_url,'Аватар профиля');
 $('viewCurrentBanner').onclick=()=>openImagePreview(selectedFiles.banner||profile.banner_url,'Баннер профиля');
 $('eUsername').oninput=()=>{
  const v=$('eUsername').value.trim().toLowerCase(),h=$('eUsernameHint');
  h.className='username-hint'+(v.length<5||!/^[a-z0-9_]{5,32}$/.test(v)?' warning':' valid');
  h.textContent=v.length<5?'Осталось символов до минимума: '+(5-v.length):(!/^[a-z0-9_]{5,32}$/.test(v)?'Только латиница, цифры и _':'Формат подходит. Уникальность проверится при сохранении.');
 };
 $('editBadgePicker').onclick=e=>{const b=e.target.closest('[data-badge-value]');if(!b)return;$('editBadgePicker').querySelectorAll('[data-badge-value]').forEach(x=>x.classList.toggle('selected',x===b))};
 $('eAvatar').onchange=async()=>{
  const file=$('eAvatar').files[0];if(!file)return;
  try{const cropped=await cropImageFile(file,1,'Обрезка аватара');if(cropped){selectedFiles.avatar=cropped;setLocalPreview($('eAvatarPreview'),cropped,'Новый аватар')}else $('eAvatar').value=''}
  catch(e){toast(e.message);$('eAvatar').value=''}
 };
 $('eBanner').onchange=async()=>{
  const file=$('eBanner').files[0];if(!file)return;
  try{const cropped=await cropImageFile(file,3.25,'Обрезка баннера');if(cropped){selectedFiles.banner=cropped;setLocalPreview($('eBannerPreview'),cropped,'Новый баннер')}else $('eBanner').value=''}
  catch(e){toast(e.message);$('eBanner').value=''}
 };
 $('saveProfile').onclick=async()=>{
  const name=$('eName').value.trim(),username=$('eUsername').value.trim().toLowerCase(),bio=$('eBio').value.trim(),badge=$('editBadgePicker').querySelector('.selected')?.dataset.badgeValue||'';
  const err=$('editProfileError');err.textContent='';
  if(!name||!bio){err.textContent='Заполни имя и описание.';fullPageContent().querySelector('[data-editor-tab="main"]').click();return}
  if(username.length<5||!/^[a-z0-9_]{5,32}$/.test(username)){err.textContent='Юзернейм: 5–32 символа, латиница, цифры или _.';fullPageContent().querySelector('[data-editor-tab="main"]').click();return}
  const button=$('saveProfile');button.disabled=true;button.textContent='Сохраняем…';if(fullPage)fullPage.submitting=true;
  try{
   const patch={name,username,bio,channel:$('eChannel').value.trim()||null,badge:badge||null,featured_community_id:$('eFeatured').value||null};
   for(const [key,col] of [['avatar','avatar_url'],['banner','banner_url']]){
    if(!selectedFiles[key])continue;
    const url=await uploadFile(selectedFiles[key],'avatars',user.id);
    if(!url)throw new Error('Не удалось загрузить '+(key==='avatar'?'аватар':'баннер')+'.');
    patch[col]=url;
   }
   const bioFile=$('eBioImg').files[0];
   if(bioFile){const url=await uploadFile(bioFile,'avatars',user.id);if(!url)throw new Error('Не удалось загрузить изображение в описание.');patch.bio_image_url=url}
   const {error}=await sb.from('profiles').update(patch).eq('id',user.id);
   if(error){if(error.code==='23505')throw new Error('Этот юзернейм уже занят.');throw error}
   cleanup(true);await loadProfile();await loadCommunities(true);renderProfile();toast('Профиль обновлён');
  }catch(e){err.textContent=e.message||'Не удалось сохранить профиль.'}
  finally{if(fullPage?.route==='profile-editor')fullPage.submitting=false;if($('saveProfile')){button.disabled=false;button.textContent='Сохранить'}}
 };
}

/* Conversation tools: calm composer, attachments, voice notes, pins, polls and contacts. */
let recorderInstance=null,recorderStream=null,recorderChunks=[],recorderTarget=null;
let cameraStream=null;
function stopCameraStream(){if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}}
const baseCloseModal=closeModal;
closeModal=function(){stopCameraStream();$('modalContent')?.classList.remove('profile-editor-dialog','attachment-dialog','camera-dialog');baseCloseModal()};

function directProfileAvatarMarkup(person){
 const url=httpUrl(person?.avatar_url);if(url)return '<img src="'+esc(url)+'" alt="">';
 const source=String(person?.name||'Собеседник').trim(),initials=(source.split(/\\s+/).slice(0,2).map(part=>Array.from(part)[0]||'').join('')||'Б').toUpperCase();
 let hash=0;for(const char of String(person?.id||source))hash=(hash*31+char.charCodeAt(0))|0;
 return '<span class="direct-avatar-fallback" style="--avatar-hue:'+((Math.abs(hash)%300)+25)+'">'+esc(initials)+'</span>';
}
function personProfileHero(person){
 const banner=httpUrl(person?.banner_url),name=person?.name||'Собеседник';
 return '<div class="direct-info-hero person-profile-hero"><div class="person-profile-banner">'+(banner?'<img src="'+esc(banner)+'" alt="Баннер профиля">':'')+'</div><div class="person-profile-identity"><div class="direct-info-avatar">'+directProfileAvatarMarkup(person)+'</div><h2>'+esc(name)+' '+esc(person?.badge||'')+'</h2>'+usernameCard(person?.username)+descriptionMarkup(person?.bio,'Описание пока не добавлено')+'</div></div>';
}
async function openDirectProfile(options={}){
 const chatId=String(current?.id||''),peerId=String(current?.person?.id||'');if(!chatId||!peerId)return;
 const request=++directProfileLoadSeq;
 const content=openFullPage('public-profile-'+peerId,'Информация о собеседнике','<div class="chat-loading"><span></span><b>Загружаем профиль…</b></div>',options);
 if(!content)return;
 const render=p=>{
  if(!content.isConnected||request!==directProfileLoadSeq)return;
  const channelUrl=httpUrl(p.channel);
  content.innerHTML='<section class="direct-info-card">'+personProfileHero(p)+'<div class="direct-info-actions"><button class="btn primary" id="shareDirectContact">'+icon('profile')+' Поделиться контактом</button></div>'+(channelUrl?'<a class="direct-info-link" href="'+esc(channelUrl)+'" target="_blank" rel="noopener noreferrer"><span>Открыть ссылку</span>'+icon('next')+'</a>':'')+'</section>';
  $('shareDirectContact').onclick=()=>openForwardChooser({id:null,body:JSON.stringify({id:p.id,name:p.name,username:p.username,avatar:p.avatar_url}),kind:'contact'});
 };
 render(current.person);
 try{
  const {data,error}=await sb.from('public_profiles').select('id,name,username,bio,avatar_url,banner_url,badge,channel,show_online,last_seen').eq('id',peerId).maybeSingle();
  if(error||!data)throw error||new Error('Профиль не найден');
  const person=(await signProfileRows([data]))[0]||data;
  if(request!==directProfileLoadSeq||String(current?.id)!==chatId||!content.isConnected)return;
  current.person={...current.person,...person};render(person);
 }catch(error){if(content.isConnected)toast(friendlyUserError(error,'загрузить профиль собеседника'))}
}
function updateComposerControls(){
 const hasText=!!$('messageInput')?.value.trim();
 const send=$('sendBtn'),voice=$('voiceBtn');
 const recording=recorderInstance?.state==='recording'&&recorderTarget?.type==='chat'&&String(recorderTarget.id)===String(current?.id);
 if(send){send.dataset.empty=hasText?'0':'1';send.classList.toggle('composer-action-active',hasText&&!recording)}
 if(voice)voice.classList.toggle('composer-action-active',!hasText||recording);
}
function updateCommunityComposerControls(){const input=$('communityComposer'),send=$('communitySend'),voice=$('communityVoiceBtn');if(!input||!send||!voice)return;const hasText=!!input.value.trim(),recording=recorderInstance?.state==='recording'&&recorderTarget?.type==='community'&&String(recorderTarget.id)===String(activeCommunity?.id);send.dataset.empty=hasText?'0':'1';send.classList.toggle('composer-action-active',hasText&&!recording);voice.classList.toggle('composer-action-active',!hasText||recording)}
function renderPinnedMessage(containerId,key,rows){
 const bar=$(containerId);if(!bar)return;
 const pinnedId=settings.pinnedMessages?.[key];
 const item=(rows||[]).find(m=>String(m.id)===String(pinnedId));
 if(!item){bar.classList.add('hidden');bar.innerHTML='';updateConversationGeometry();return}
 const text=item.deleted?'Сообщение удалено':messagePreviewText(item);
  const albumItem=item.kind==='album'?(parseAlbumPayload(item.body)?.items||[]).find(file=>/^(image|video)\//i.test(String(file.type||''))&&httpUrl(file.url)):null;
  const mediaKind=albumItem?(String(albumItem.type).toLowerCase().startsWith('video/')?'video':'image'):item.kind;
  const safeMediaUrl=item.deleted?'':httpUrl(albumItem?.url||item.file_url),media=safeMediaUrl&&['image','gif'].includes(mediaKind)?'<img class="pin-thumb" src="'+esc(safeMediaUrl)+'" alt="">':safeMediaUrl&&mediaKind==='video'?'<video class="pin-thumb" src="'+esc(safeMediaUrl)+'" muted playsinline preload="metadata"></video>':'';
 bar.innerHTML=media+'<span class="pin-mark">'+icon('pin')+'</span><span class="pin-copy"><b>Закреплённое сообщение</b><small>'+esc(String(text).slice(0,100))+'</small></span><button class="pin-jump" type="button" data-jump-pin="'+esc(item.id)+'" aria-label="Перейти к сообщению">'+icon('next')+'</button><button class="pin-remove" type="button" data-unpin-key="'+esc(key)+'" aria-label="Открепить">'+icon('close')+'</button>';
 bar.classList.remove('hidden');updateConversationGeometry();
}
function purgeRecentMessagesLocally(){
 const cutoff=Date.now()-5*60*1000,keep=m=>!(String(m.sender)===String(user?.id)&&Date.parse(m.created_at||'')>=cutoff);
  for(const [key,rows] of messageCache){for(const m of rows)if(!keep(m))recordDirectMessageChange(m,true);messageCache.set(key,rows.filter(keep));messageCacheAt.set(key,String(current?.id)===key?Date.now():0)}
  for(const m of messages)if(!keep(m))recordDirectMessageChange(m,true);messages=messages.filter(keep);if(current)cacheDirectMessages(current.id,messages);communityPosts=communityPosts.filter(keep);for(const [key,last] of communityLastMessages){if(!communityPosts.some(m=>String(m.id)===String(last.id))&&String(activeCommunity?.id)===key){const latest=communityPosts.filter(m=>String(m.community_id)===key).at(-1);if(latest)communityLastMessages.set(key,latest);else communityLastMessages.delete(key)}}
 document.querySelectorAll('[data-community-message]').forEach(el=>{const id=el.dataset.communityMessage;if(!communityPosts.some(m=>String(m.id)===String(id)))el.remove()});
 if(current)renderMessages();if(activeCommunity)renderPinnedMessage('communityPinned','community:'+String(activeCommunity.id),communityPosts);
 void loadConversations();
}
async function deleteMessagePermanently(m){
 if(!m?.id)return false;
  let error;try{const result=await sb.from('messages').delete().eq('id',m.id).select('id').maybeSingle();error=result.error;if(!error&&!result.data)error=new Error('Message was already deleted or deletion is not allowed.')}catch(e){error=e}
  if(error){console.error('Message deletion failed:',error);toast(friendlyUserError(error,'удалить сообщение'));return false}
  recordDirectMessageChange(m,true);messages=messages.filter(x=>String(x.id)!==String(m.id));if(current)cacheDirectMessages(current.id,messages);
 for(const [key,rows] of messageCache){messageCache.set(key,rows.filter(x=>String(x.id)!==String(m.id)));messageCacheAt.set(key,String(current?.id)===key?Date.now():0)}
  removeCommunityPost(m.id);
  if(current){renderMessages();if(String(current.id)===String(m.conversation_id)){const latest=messages.filter(x=>!x.pinnedContext).slice().reverse().find(x=>String(x.conversation_id)===String(current.id));setConversationLast(current.id,latest)}}
 if(activeCommunity)renderPinnedMessage('communityPinned','community:'+String(activeCommunity.id),communityPosts);
 const pinned={...(settings.pinnedMessages||{})};let changed=false;for(const [key,id] of Object.entries(pinned))if(String(id)===String(m.id)){delete pinned[key];changed=true}if(changed){settings.pinnedMessages=pinned;void saveSettings()}
 return true;
}
const pinLoadVersions=new Map(),pendingPinWrites=new Set();
async function loadPinnedMessage(key){
 const rawKey=String(key||'');if(!rawKey||!user?.id)return false;
 if(pendingPinWrites.has(rawKey))return false;
 const version=pinLoadVersions.get(rawKey)||0;
 const isCommunity=rawKey.startsWith('community:'),field=isCommunity?'community_id':'conversation_id',targetId=isCommunity?rawKey.slice('community:'.length):rawKey;
 try{
  const {data,error}=await sb.from('message_pins').select('message_id').eq(field,targetId).maybeSingle();
  if(error)throw error;
  if(version!==(pinLoadVersions.get(rawKey)||0)||pendingPinWrites.has(rawKey))return false;
  const pins={...(settings.pinnedMessages||{})};
  if(data?.message_id!==undefined&&data?.message_id!==null)pins[rawKey]=String(data.message_id);
  else delete pins[rawKey];
  settings.pinnedMessages=pins;
  return true;
 }catch(error){console.warn('Pinned message load failed:',error?.message||error);return false}
}
async function setPinnedMessage(key,id){
 const rawKey=String(key||'');if(!rawKey||!user?.id)return false;
 if(pendingPinWrites.has(rawKey))return false;
 pendingPinWrites.add(rawKey);pinLoadVersions.set(rawKey,(pinLoadVersions.get(rawKey)||0)+1);
 const isCommunity=rawKey.startsWith('community:'),field=isCommunity?'community_id':'conversation_id',targetId=isCommunity?rawKey.slice('community:'.length):rawKey;
 const wanted=id===null||id===undefined?null:String(id);
 try{
  if(wanted===null){
   const {error}=await sb.from('message_pins').delete().eq(field,targetId);
   if(error)throw error;
  }else{
   const row={conversation_id:null,community_id:null,message_id:wanted,pinned_by:user.id};row[field]=targetId;
   // A single upsert avoids the gap/race created by deleting and reinserting a pin.
   const {error}=await sb.from('message_pins').upsert(row,{onConflict:field});
   if(error)throw error;
  }
  const pins={...(settings.pinnedMessages||{})};
  if(wanted===null)delete pins[rawKey];else pins[rawKey]=wanted;
  settings.pinnedMessages=pins;
  return true;
 }catch(error){console.error('Pin save failed:',error);toast(friendlyUserError(error,'закрепить сообщение'));return false}
 finally{pendingPinWrites.delete(rawKey)}
}
function renderDirectPoll(m){
 let payload={};try{payload=JSON.parse(m.body||'{}')}catch(_){}
 const options=Array.isArray(payload.options)?payload.options:[];
 const closed=!!payload.closed;
 const votes=m.reactions||{};
 const total=options.reduce((n,_,i)=>n+(votes['opt'+i]||[]).length,0);
   return '<div class="direct-poll">'+(String(m.sender)===String(user?.id)&&!closed?'<button type="button" class="community-poll-close" data-close-direct-poll="'+esc(m.id)+'" aria-label="Закрыть опрос">'+icon('close',16)+'</button>':'')+'<div class="direct-poll-kicker">ОПРОС'+(closed?' · ЗАКРЫТ':'')+'</div><b>'+esc(payload.question||'Опрос')+'</b>'+
   options.map((o,i)=>{const voters=votes['opt'+i]||[],pct=total?Math.round(voters.length/total*100):0;return '<button type="button" class="direct-poll-option '+(voters.includes(user.id)?'voted':'')+'" data-direct-poll="'+m.id+'" data-option="'+i+'" '+(closed?'disabled':'')+'><span>'+esc(o)+'</span><span class="poll-result"><i style="width:'+pct+'%"></i></span><small>'+voters.length+' · '+pct+'%</small></button>'}).join('')+
   '<div class="direct-poll-foot">'+total+' голосов · '+(closed?'голосование завершено':payload.multiple?'можно выбрать несколько':'один вариант')+'</div></div>';
}
async function closeDirectPoll(m){
 if(!m||String(m.sender)!==String(user?.id))return false;
 let payload={};try{payload=JSON.parse(m.body||'{}')}catch(_){ }
 if(payload.closed)return true;payload.closed=true;
 const {data,error}=await sb.from('messages').update({body:JSON.stringify(payload)}).eq('id',m.id).select('body,edited_at').single();
 if(error){toast('Не удалось закрыть опрос: '+error.message);return false}
  Object.assign(m,data);recordDirectMessageChange(m);if(current)cacheDirectMessages(current.id,messages);renderMessages();toast('Опрос закрыт. Результаты сохранены.');return true;
}
function mediaTime(value){
 const n=Math.max(0,Math.floor(Number(value)||0)),m=Math.floor(n/60),sec=n%60;
 return m+':'+String(sec).padStart(2,'0');
}
function renderCustomAudio(m,label){
 const id=String(m.id),title=m.file_name||label,url=httpUrl(m.file_url);if(!url)return '<div class="muted">Аудиофайл недоступен</div>';
 return '<div class="custom-audio-player" data-player-type="audio" data-player-id="'+esc(id)+'">'+
  '<audio preload="metadata" src="'+esc(url)+'"></audio>'+
   '<button class="custom-player-play" type="button" data-player-play aria-label="Воспроизвести">'+icon('play')+'</button>'+
  '<div class="custom-player-main"><div class="custom-player-top"><b>'+esc(title)+'</b><small data-player-clock>0:00 / 0:00</small></div>'+
  '<input type="range" min="0" max="100" value="0" step="0.1" data-player-seek aria-label="Позиция аудио">'+
  '<small class="custom-player-label">'+esc(label)+'</small></div></div>';
}
function renderCustomVideo(m){
 const url=httpUrl(m.file_url);if(!url)return '<div class="muted">Видео недоступно</div>';
 return '<div class="custom-video-player" data-player-type="video" data-player-id="'+esc(m.id)+'">'+
  '<video playsinline preload="metadata" src="'+esc(url)+'"></video>'+
   '<div class="custom-video-controls"><button type="button" class="custom-player-play" data-player-play aria-label="Воспроизвести">'+icon('play')+'</button>'+
  '<input type="range" min="0" max="100" value="0" step="0.1" data-player-seek aria-label="Позиция видео">'+
  '<small data-player-clock>0:00 / 0:00</small></div></div>';
}
function bindCustomMediaPlayers(root){
 if(!root)return;
 root.querySelectorAll('[data-player-type]').forEach(wrap=>{
  if(wrap.dataset.bound==='1')return;wrap.dataset.bound='1';
  const media=wrap.querySelector('audio,video'),button=wrap.querySelector('[data-player-play]'),seek=wrap.querySelector('[data-player-seek]'),clock=wrap.querySelector('[data-player-clock]');
  if(!media||!button||!seek)return;
  const update=()=>{
   const duration=Number.isFinite(media.duration)?media.duration:0,now=media.currentTime||0;
   seek.value=duration?String(now/duration*100):'0';
   if(clock)clock.textContent=mediaTime(now)+' / '+mediaTime(duration);
    button.innerHTML=icon(media.paused?'play':'pause');
   wrap.classList.toggle('is-playing',!media.paused);
  };
  button.onclick=async()=>{try{if(media.paused)await media.play();else media.pause()}catch(_){toast('Не удалось воспроизвести файл.')}update()};
  media.addEventListener('play',update);media.addEventListener('pause',update);media.addEventListener('timeupdate',update);media.addEventListener('loadedmetadata',update);media.addEventListener('ended',()=>{media.currentTime=0;update()});
  seek.oninput=()=>{if(media.duration)media.currentTime=media.duration*Number(seek.value)/100;update()};
  if(media.tagName==='VIDEO')media.onclick=()=>button.click();
  update();
 });
}
function renderBody(m){
 const mediaUrl=httpUrl(m.file_url);
 if(m.kind==='poll')return renderDirectPoll(m);
 if(m.kind==='album'){
  const album=parseAlbumPayload(m.body),items=(album?.items||[]).slice(0,9);
  if(!items.length)return mediaUrl?'<img src="'+esc(mediaUrl)+'" alt="Фото">':'<div class="muted">Альбом недоступен</div>';
  const tiles=items.map((item,index)=>{const url=httpUrl(item.url);if(!url)return '<div class="media-album-item media-album-missing">Медиа недоступно</div>';const type=String(item.type||'').toLowerCase();return '<div class="media-album-item">'+(type.startsWith('video/')?'<video src="'+esc(url)+'" controls playsinline preload="metadata"></video><button type="button" class="album-open-video" data-album-open="'+index+'" aria-label="Открыть видео">↗</button>':'<button type="button" data-album-open="'+index+'" aria-label="Открыть фото '+(index+1)+'"><img src="'+esc(url)+'" alt="'+esc(item.name||'Фото '+(index+1))+'" loading="lazy"></button>')+'</div>'}).join('');
  const voiceUrl=httpUrl(album?.voice?.url);
  return '<div class="media-album media-album-'+items.length+'">'+tiles+'</div>'+(album?.caption?'<div class="body">'+esc(album.caption)+'</div>':'')+(voiceUrl?'<audio class="album-voice" controls preload="none" src="'+esc(voiceUrl)+'"></audio>':'');
 }
 if(m.kind==='contact'){
  let p={};try{p=JSON.parse(m.body||'{}')}catch(_){}
  return '<button type="button" class="contact-share" data-open-contact="'+esc(p.id||'')+'"><span class="contact-share-avatar">'+(httpUrl(p.avatar)?'<img src="'+esc(httpUrl(p.avatar))+'" alt="">':'🐶')+'</span><span class="contact-share-label"><b>'+esc(p.name||'Контакт')+'</b>'+(p.username?'<small>@'+esc(p.username)+'</small>':'')+'<small>Открыть профиль</small></span></button>';
 }
 if(m.kind==='music')return renderCustomAudio(m,'Музыка');
 if(m.kind==='audio'||m.kind==='voice')return renderCustomAudio(m,m.kind==='voice'?'Голосовое сообщение':'Аудио');
 if(m.kind==='video'||m.kind==='circle')return renderCustomVideo(m);
 if(m.kind==='image'||m.kind==='gif')return mediaUrl?'<img src="'+esc(mediaUrl)+'" alt="Изображение">'+(m.body?'<div class="body">'+esc(m.body)+'</div>':''):'<div class="muted">Изображение недоступно</div>';
  if(m.kind==='document')return mediaUrl?'<a class="document-message" href="'+esc(mediaUrl)+'" target="_blank" rel="noopener noreferrer"><span>'+icon('file')+'</span><span><b>'+esc(m.file_name||'Документ')+'</b><small>Открыть файл</small></span></a>':'<div class="muted">Файл недоступен</div>';
 if(m.kind==='sticker')return '<div class="sticker-message">'+esc(m.body||'🐶')+'</div>';
 return '<div class="body">'+esc(m.body||'')+'</div>';
}
function renderMessages(){
 const box=$('messages');if(!box)return;
 const wasNearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<120;
 const selectionBar=$('messageSelectionBar');
 box.dataset.wallpaper=settings.wallpaper||'bobik-night';
 const key=current?.id;
 renderPinnedMessage('pinnedBar',String(key||''),messages);
 let lastDay='';const rows=messages.filter(m=>!m.pinnedContext).map(m=>{
  const label=messageDateLabel(m.created_at),separator=label!==lastDay?'<div class="day glass-date">'+esc(label)+'</div>':'';lastDay=label;
  const mine=String(m.sender)===String(user.id),content=m.deleted?'<span class="muted">Сообщение удалено</span>':renderBody(m),reactions=m.reactions||{},unread=String(m.id)===String(unreadBoundaryId),scope='chat:'+String(key||''),isSelected=selectedMessageScope===scope&&selectedMessageIds.has(String(m.id));
  return separator+(unread?'<div class="unread-divider"><span>Непрочитанные сообщения</span></div>':'')+'<article class="bubble '+(mine?'mine ':'')+(m.deleted?'deleted':'')+(m.animateIn?' is-entering':'')+(isSelected?' is-selected':'')+'" data-id="'+esc(m.id)+'">'+
      messageReplyMarkup(m,messages)+content+'<div class="meta">'+(m.edited_at?'<span class="edited-label">изменено</span>':'')+(m.forwarded_from?'<span class="forwarded-label">Переслано</span>':'')+'<span>'+time(m.created_at)+'</span>'+(m.failed?'<button type="button" class="message-retry" data-retry-message="'+esc(m.id)+'">Не отправлено · Повторить</button>':m.pending?'<span class="message-sending">Отправляется…</span>':mine?'<span class="ticks">'+icon(m.read_at?'checkDouble':'check',14)+'</span>':'')+'</div>'+
   '<div class="reactions">'+Object.entries(reactions).filter(([k,v])=>Array.isArray(v)&&v.length).map(([k,v])=>'<button class="reaction" type="button" data-react="'+esc(k)+'">'+esc(k)+' '+v.length+'</button>').join('')+'</div></article>';
 }).join('');
 const firstUnread=messages.find(m=>String(m.id)===String(unreadBoundaryId)),unreadCount=firstUnread?messages.filter(m=>!m.pinnedContext&&String(m.sender)!==String(user.id)&&Date.parse(m.created_at||'')>=Date.parse(firstUnread.created_at||'')).length:0;
 box.innerHTML=(hasMoreMessages?'<button class="load-older" id="loadOlderMessages" type="button">Загрузить предыдущие сообщения</button>':'')+(unreadBoundaryId?'<button class="unread-jump" type="button" data-jump-unread="'+esc(unreadBoundaryId)+'">↓ К непрочитанным · '+unreadCount+'</button>':'')+rows+(hasNewerMessages?'<button class="load-older" type="button" data-load-newer>Следующие сообщения ↓</button>':'');updateConversationGeometry();
 if(current?.id!==undefined){const visible=messages.slice(-250),pinnedContext=messages.find(m=>m.pinnedContext);messageCache.set(String(current.id),pinnedContext&&!visible.some(m=>String(m.id)===String(pinnedContext.id))?[pinnedContext,...visible]:visible)}
 if(selectionBar)renderMessageSelectionBar(selectionBar,messages,'chat:'+String(key||''));updateSelectionComposerState();
 if(wasNearBottom)box.scrollTop=box.scrollHeight;
 bindCustomMediaPlayers(box);
 messages.filter(m=>m.animateIn).forEach(m=>setTimeout(()=>{m.animateIn=false;box.querySelector('.bubble[data-id="'+CSS.escape(String(m.id))+'"]')?.classList.remove('is-entering')},480));
 updateComposerControls();
}
function openCustomConfirm(title,description,yes='Продолжить'){
 return new Promise(resolve=>{
   openModal('<div class="custom-dialog"><div class="dialog-symbol">'+icon('help')+'</div><h3>'+esc(title)+'</h3><p>'+esc(description)+'</p><div class="row"><button type="button" class="btn" id="customCancel">Отмена</button><button type="button" class="btn danger" id="customConfirm">'+esc(yes)+'</button></div></div>');
  $('customCancel').onclick=()=>{closeModal();resolve(false)};
  $('customConfirm').onclick=()=>{closeModal();resolve(true)};
 });
}
function openCustomText(title,description,value='',placeholder='Текст'){
 return new Promise(resolve=>{
  openModal('<div class="custom-dialog"><h3>'+esc(title)+'</h3><p>'+esc(description)+'</p><textarea class="field custom-dialog-input" id="customTextValue" placeholder="'+esc(placeholder)+'">'+esc(value)+'</textarea><div class="row"><button type="button" class="btn" id="customTextCancel">Отмена</button><button type="button" class="btn primary" id="customTextSave">Готово</button></div></div>');
  $('customTextCancel').onclick=()=>{closeModal();resolve(null)};
  $('customTextSave').onclick=()=>{const v=$('customTextValue').value;closeModal();resolve(v)};
 });
}
function openAttachmentMenu(context='chat'){
 const community=context==='community',comments=context==='comments',kind=comments?'comments':community?'community':'chat';
 openModal('<div class="attachment-sheet"><div class="dialog-head"><div><span class="eyebrow">ПРИКРЕПИТЬ</span><h3>Что отправим?</h3></div><button class="iconbtn" id="attachmentClose" aria-label="Закрыть">×</button></div>'+
 '<div class="attachment-options">'+
  '<button type="button" data-attachment="media"><span>'+icon('image')+'</span><b>Медиа</b><small>Фото и видео</small></button>'+
  '<button type="button" data-attachment="music"><span>'+icon('music')+'</span><b>Музыка</b><small>Аудиофайл</small></button>'+
  (comments?'':'<button type="button" data-attachment="poll"><span>'+icon('poll')+'</span><b>Опрос</b><small>Голосование</small></button>')+
  '<button type="button" data-attachment="document"><span>'+icon('file')+'</span><b>Документ</b><small>Файлы</small></button>'+
  (comments?'':'<button type="button" data-attachment="person"><span>'+icon('profile')+'</span><b>Человек</b><small>Поделиться контактом</small></button>')+'</div></div>');
 $('modalContent').classList.add('attachment-dialog');
 $('attachmentClose').onclick=closeModal;
 $('modalContent').querySelectorAll('[data-attachment]').forEach(btn=>btn.onclick=()=>{
  const key=btn.dataset.attachment;closeModal();
  if(key==='media')openMediaChooser(kind);
  else if(key==='music')$(comments?'commentFile':community?'communityMusicInput':'musicInput')?.click();
  else if(key==='document')$(comments?'commentFile':community?'communityDocumentInput':'documentInput')?.click();
  else if(key==='poll'){if(community)createCommunityPoll(activeCommunity.id);else createDirectPoll()}
  else if(key==='person')openContactPicker(kind);
 });
}
function openMediaChooser(context='chat'){
 const community=context==='community',comments=context==='comments',source=community?communityPosts:comments?[]:messages;
 const recentSource=[];for(const message of [...(source||[])].reverse()){if(message.deleted)continue;if(message.kind==='album'){for(const item of [...(parseAlbumPayload(message.body)?.items||[])].reverse())recentSource.push({id:String(message.id)+':'+String(item.path||item.url),file_url:item.url,kind:String(item.type||'').startsWith('video/')?'video':'image',file_name:item.name,file_mime:item.type,file_size:item.size})}else if(message.file_url&&['image','video','gif'].includes(message.kind))recentSource.push(message)}const recent=window.BobikMessengerModel.uniqueRecentMedia(recentSource,item=>{const ref=parseStorageObjectRef(item.file_url);if(item.file_name&&item.file_size)return item.file_name+'|'+item.file_size;return ref?ref.bucket+'/'+ref.path:String(item.file_url||'').split('?')[0]}).slice(0,12);
 const tiles=recent.map(m=>'<button type="button" class="recent-media-tile" data-recent-media="'+esc(m.id)+'">'+(m.kind==='video'?'<video src="'+esc(m.file_url)+'" muted playsinline preload="metadata"></video>':'<img src="'+esc(m.file_url)+'" alt="">')+'<span class="recent-media-check">'+icon('check',16)+'</span></button>').join('');
 openModal('<div class="media-chooser"><div class="dialog-head"><div><span class="eyebrow">МЕДИА</span><h3>Фото и видео</h3></div><button class="iconbtn" id="mediaChooserClose" aria-label="Закрыть">×</button></div>'+
  '<div class="camera-launch-card"><span class="camera-launch-icon">'+icon('camera')+'</span><div><b>Сделать снимок</b><small>Камера с собственным предпросмотром</small></div><button type="button" class="btn primary" id="cameraLaunch">Камера</button></div>'+
  '<button class="media-gallery-action" type="button" id="galleryLaunch"><span>'+icon('image')+'</span><span><b>Галерея телефона</b><small>Можно выбрать до 9 файлов</small></span><span>'+icon('next')+'</span></button>'+
  (recent.length?'<div class="recent-media-head"><b>Недавние в этом разговоре</b><small>Выбери до 9 файлов для одного альбома</small></div><div class="recent-media-grid" id="recentMediaGrid">'+tiles+'</div><div class="recent-media-footer"><span id="recentMediaCount">Ничего не выбрано</span><button type="button" class="btn primary" id="recentMediaSend" disabled>Далее</button></div>':'<div class="recent-media-empty">Недавние фото и видео появятся здесь.</div>')+'</div>');
 $('modalContent').classList.add('media-chooser-dialog');$('mediaChooserClose').onclick=closeModal;
 $('galleryLaunch').onclick=()=>{closeModal();$(comments?'commentFile':community?'communityFile':'fileInput')?.click()};$('cameraLaunch').onclick=()=>openCameraCapture(context);
 const selected=new Set();
 if($('recentMediaGrid')){
  $('recentMediaGrid').onclick=e=>{const tile=e.target.closest('[data-recent-media]');if(!tile)return;const id=String(tile.dataset.recentMedia);if(selected.has(id)){selected.delete(id);tile.classList.remove('selected')}else if(selected.size<9){selected.add(id);tile.classList.add('selected')}else toast('В одном альбоме максимум 9 файлов.');$('recentMediaCount').textContent=selected.size?('Выбрано: '+selected.size):'Ничего не выбрано';$('recentMediaSend').disabled=!selected.size};
  $('recentMediaSend').onclick=()=>{
   const chosen=recent.filter(m=>selected.has(String(m.id)));if(!chosen.length)return;
   const items=chosen.map(m=>{const ref=parseStorageObjectRef(m.file_url);return {url:m.file_url,name:m.file_name||'Медиа',type:m.file_mime||(m.kind==='video'?'video/mp4':'image/*'),size:Number(m.file_size)||0,bucket:ref?.bucket||null,path:ref?.path||null}});
   closeModal();openMediaPreview([],context,null,items);
  };
 }
}
let mediaPreviewUrls=[],dialogPreviewUrls=[],dismissMediaPreview=null;function createDialogPreviewUrl(file){const url=URL.createObjectURL(file);dialogPreviewUrls.push(url);return url}function releaseDialogPreviewUrls(){dialogPreviewUrls.forEach(url=>URL.revokeObjectURL(url));dialogPreviewUrls=[]}const closeModalBaseMedia=closeModal;closeModal=function(){const dismiss=dismissMediaPreview;dismissMediaPreview=null;dismiss?.();mediaPreviewUrls.forEach(url=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url)});mediaPreviewUrls=[];releaseDialogPreviewUrls();$('modalContent')?.classList.remove('media-preview-dialog','media-chooser-dialog');return closeModalBaseMedia()};
async function compressPhotoForSending(file){
 if(!['image/jpeg','image/webp'].includes(file.type)||file.size<1024*1024)return file;
 let bitmap;
 try{
  if(typeof createImageBitmap!=='function')return file;
  bitmap=await createImageBitmap(file);
  const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d');if(!ctx)return file;
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,file.type,.84));
  return blob&&blob.size<file.size?new File([blob],file.name,{type:blob.type,lastModified:file.lastModified}):file;
 }catch(_){return file}finally{bitmap?.close?.()}
}
function parseStorageObjectRef(url){
 try{const parsed=new URL(url,location.origin),match=parsed.pathname.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/([^/]+)\/(.+)$/);if(!match)return null;return {bucket:match[1],path:decodeURIComponent(match[2])}}catch(_){return null}
}
async function preparePhotoUpload(file,bucket,scopeId){
 const prepared=await compressPhotoForSending(file);
 const name=file.name.replace(/[\/\\]/g,'_').slice(0,120),path=scopeId+'/'+user.id+'/'+crypto.randomUUID()+'-'+name,storage=sb.storage.from(bucket);
 const {error}=await storage.upload(path,prepared,{contentType:prepared.type||'application/octet-stream'});if(error)throw error;
 try{
  const {data,error:signError}=await storage.createSignedUrl(path,86400);
  if(signError||!data?.signedUrl)throw signError||new Error('Не удалось подготовить ссылку.');
  return {url:data.signedUrl,name:file.name,type:prepared.type,size:prepared.size,bucket,path,cleanup:()=>storage.remove([path])};
 }catch(error){await storage.remove([path]);throw error}
}
function openMediaPreview(fileList,context='chat',forcedKind=null,existingItems=null){
 const model=window.BobikMessengerModel;
 let files=existingItems?existingItems.map(item=>({...item,existing:true})):model.uniqueFiles([...(fileList||[])].filter(f=>f instanceof File)).map(file=>file.type?file:new File([file],file.name,{type:model.mediaType(file),lastModified:file.lastModified}));if(!files.length)return;
 if(files.length>9){files=files.slice(0,9);toast('За один раз можно отправить не больше 9 файлов.')}
 const mediaOnly=context!=='comments'&&!['music','document'].includes(forcedKind)&&files.every(file=>String(file.type||'').startsWith('image/')||String(file.type||'').startsWith('video/'));
 mediaPreviewUrls=files.map(f=>f.existing?f.url:URL.createObjectURL(f));
 const mediaMarkup=(file,index)=>file.type.startsWith('image/')?'<img src="'+esc(mediaPreviewUrls[index])+'" alt="">':file.type.startsWith('video/')?'<video src="'+esc(mediaPreviewUrls[index])+'" controls playsinline></video>':'<span>'+icon(file.type.startsWith('audio/')?'music':'file',32)+'</span>';
 const thumbs=files.map((f,i)=>'<button type="button" class="media-preview-thumb'+(i===0?' active':'')+'" data-media-index="'+i+'" aria-label="Медиа '+(i+1)+'">'+(f.type.startsWith('video/')?'<video src="'+esc(mediaPreviewUrls[i])+'" muted playsinline preload="metadata"></video>':mediaMarkup(f,i))+'</button>').join('');
 openModal('<div class="media-preview-screen"><header class="media-preview-top"><button type="button" class="media-preview-round" id="mediaPreviewClose" aria-label="Назад">'+icon('back',22)+'</button><span class="media-preview-counter" id="mediaPreviewCounter">1 / '+files.length+'</span><button type="button" class="media-preview-round" id="mediaPreviewMore" aria-label="Дополнительно">'+icon('more',22)+'</button></header><main class="media-preview-stage"><button type="button" class="media-preview-arrow" id="mediaPreviewPrev" aria-label="Предыдущее">'+icon('back',20)+'</button><div class="media-preview-current" id="mediaPreviewCurrent">'+mediaMarkup(files[0],0)+'</div><button type="button" class="media-preview-arrow" id="mediaPreviewNext" aria-label="Следующее">'+icon('next',20)+'</button></main>'+(files.length>1?'<div class="media-preview-thumbs" id="mediaPreviewThumbs">'+thumbs+'</div>':'')+'<footer class="media-preview-bottom"><div class="media-preview-caption-wrap"><textarea class="media-preview-caption" id="mediaCaption" maxlength="2000" rows="2" placeholder="Добавить подпись…"></textarea><button type="button" class="media-preview-voice" id="mediaPreviewVoice" aria-label="Отправить голосовое вместо текста" ><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V22M9 22h6"/></svg></button><button type="button" class="media-preview-send" id="mediaPreviewSend" aria-label="Отправить медиа">'+icon('send',20)+'</button></div><div class="media-preview-feedback" id="mediaPreviewFeedback" hidden><progress class="media-queue-progress" id="mediaQueueProgress" max="'+files.length+'" value="0"></progress><span id="mediaSendProgress" role="status"></span></div></footer></div>');
 $('modalContent').classList.add('media-preview-dialog');
 let activeIndex=0;const current=$('mediaPreviewCurrent'),counter=$('mediaPreviewCounter'),prev=$('mediaPreviewPrev'),next=$('mediaPreviewNext');
 const showMedia=index=>{activeIndex=(index+files.length)%files.length;current.innerHTML=mediaMarkup(files[activeIndex],activeIndex);counter.textContent=(activeIndex+1)+' / '+files.length;$('mediaPreviewThumbs')?.querySelectorAll('[data-media-index]').forEach((button,i)=>button.classList.toggle('active',i===activeIndex));prev.disabled=next.disabled=files.length<2};
 showMedia(0);prev.onclick=()=>showMedia(activeIndex-1);next.onclick=()=>showMedia(activeIndex+1);
 $('mediaPreviewThumbs')?.addEventListener('click',e=>{const button=e.target.closest('[data-media-index]');if(button)showMedia(Number(button.dataset.mediaIndex))});
 $('mediaPreviewMore').onclick=()=>openGlassPopover($('mediaPreviewMore'),'<button type="button" data-pop-action="remove">Убрать выбранный файл</button><button type="button" data-pop-action="details">Информация о файле</button>',key=>{if(key==='remove'){if(files.length===1){closeModal();return}if(mediaPreviewUrls[activeIndex]?.startsWith('blob:'))URL.revokeObjectURL(mediaPreviewUrls[activeIndex]);files.splice(activeIndex,1);mediaPreviewUrls.splice(activeIndex,1);showMedia(Math.min(activeIndex,files.length-1));$('mediaPreviewThumbs').innerHTML=files.map((f,i)=>'<button type="button" class="media-preview-thumb'+(i===activeIndex?' active':'')+'" data-media-index="'+i+'">'+mediaMarkup(f,i)+'</button>').join('');$('mediaQueueProgress').max=files.length}if(key==='details')toast(files[activeIndex].name+' · '+Math.max(1,Math.round(files[activeIndex].size/1024))+' КБ')});
  let voiceFile=null,voiceUrl='',recorder=null,stream=null,chunks=[],closed=false,starting=false;
 const voiceButton=$('mediaPreviewVoice'),note=document.createElement('div');
 note.className='media-preview-voice-note';note.hidden=true;voiceButton.closest('.media-preview-caption-wrap').after(note);
 const stop=()=>{if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());stream=null};
 const releaseVoice=()=>{closed=true;stop();if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceUrl=''};
 const draw=()=>{
  note.replaceChildren();note.hidden=!voiceFile;if(!voiceFile)return;
  const audio=document.createElement('audio');audio.controls=true;audio.src=voiceUrl;
  const remove=document.createElement('button');remove.type='button';remove.textContent='Убрать запись';remove.onclick=()=>{voiceFile=null;if(voiceUrl)URL.revokeObjectURL(voiceUrl);voiceUrl='';draw()};
  note.append(audio,remove);
 };
 if(context==='comments'||!mediaOnly)voiceButton.hidden=true;
 voiceButton.onclick=async()=>{
  if(recorder?.state==='recording'){voiceButton.disabled=true;recorder.stop();return}
  if(starting)return;
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){toast('Запись голоса недоступна в этом браузере.');return}
  starting=true;voiceButton.disabled=true;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(closed){stop();return}
   const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(t=>MediaRecorder.isTypeSupported?.(t));
   chunks=[];recorder=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
   recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
   recorder.onstop=()=>{
    const blob=new Blob(chunks,{type:recorder?.mimeType||'audio/webm'});stream?.getTracks().forEach(t=>t.stop());stream=null;recorder=null;
    if(closed)return;
    voiceButton.classList.remove('recording');voiceButton.setAttribute('aria-label','Записать голосовую подпись');voiceButton.disabled=false;$('mediaPreviewSend').disabled=false;
    if(blob.size<900){toast('Запись слишком короткая.');return}
    if(voiceUrl)URL.revokeObjectURL(voiceUrl);
    voiceFile=new File([blob],'voice.'+(blob.type.includes('mp4')?'m4a':'webm'),{type:blob.type});voiceUrl=URL.createObjectURL(voiceFile);draw();
   };
   recorder.start();voiceButton.classList.add('recording');voiceButton.setAttribute('aria-label','Остановить запись');$('mediaPreviewSend').disabled=true;
  }catch(error){stop();toast(error.name==='NotAllowedError'?'Разреши доступ к микрофону.':'Не удалось начать запись.')}
  finally{starting=false;voiceButton.disabled=false}
 };
 dismissMediaPreview=releaseVoice;
 let cursor=0,cancelRequested=false;const sendButton=$('mediaPreviewSend'),status=$('mediaSendProgress'),progress=$('mediaQueueProgress'),prepared=sendButton.preparedUploads||(sendButton.preparedUploads=new Map());
 const cleanupPrepared=()=>{for(const item of prepared.values())void item.cleanup();prepared.clear()};
 const releaseUrls=()=>mediaPreviewUrls.forEach(url=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url)});
 $('mediaPreviewClose').onclick=()=>{if(sendButton.disabled){cancelRequested=true;status.textContent='Останавливаем отправку…'}else{releaseUrls();closeModal()}};
 sendButton.onclick=async()=>{
  $('mediaPreviewFeedback').hidden=false;const caption=$('mediaCaption')?.value.trim()||'',targetId=context==='community'?String(activeCommunity?.id||''):String(current?.id||''),canPrepare=context!=='comments'&&!!targetId,useAlbum=mediaOnly&&(files.length>1||!!voiceFile);
  dismissMediaPreview=()=>{cancelRequested=true;releaseVoice();if(!sendButton.disabled)cleanupPrepared()};sendButton.disabled=true;
  if(canPrepare){
   for(let index=0;index<files.length;index++){const file=files[index];if(file.existing&&!prepared.has(index))prepared.set(index,{...file,cleanup:()=>Promise.resolve()})}
   let nextIndex=0,ready=files.filter((_,index)=>prepared.has(index)).length;
   const updateProgress=()=>{progress.value=ready;if(!cancelRequested)status.textContent='Подготовлено '+ready+' из '+files.length+' файлов…'};
   const worker=async()=>{while(nextIndex<files.length&&!cancelRequested){const index=nextIndex++,file=files[index];if(prepared.has(index))continue;try{const item=await preparePhotoUpload(file,context==='community'?'community-media':'chat-media',targetId);if(cancelRequested)void item.cleanup();else{prepared.set(index,item);ready++;updateProgress()}}catch(error){console.warn('Media preparation failed:',error)}}};
   updateProgress();await Promise.all(Array.from({length:Math.min(3,files.length)},worker))
  }
  if(cancelRequested){cleanupPrepared();releaseUrls();closeModal();toast('Отправка остановлена.');return}
  if(useAlbum&&canPrepare){try{
   const sameTarget=context==='community'?String(activeCommunity?.id||'')===targetId:String(current?.id||'')===targetId;if(!sameTarget)throw new Error('Разговор уже закрыт.');
   const items=files.map((file,index)=>{const item=prepared.get(index);if(!item)throw new Error('Не удалось загрузить '+file.name+'. Повтори попытку.');return {url:item.url,name:item.name,type:item.type,size:item.size,bucket:item.bucket,path:item.path}});
   let voice=null;
    if(voiceFile){
     if(!prepared.has(-1))prepared.set(-1,await preparePhotoUpload(voiceFile,context==='community'?'community-media':'chat-media',targetId));
     const item=prepared.get(-1);voice={url:item.url,name:item.name,type:item.type,size:item.size,bucket:item.bucket,path:item.path};
    }
    if(cancelRequested){cleanupPrepared();return}const album={__bobikAlbum:1,caption,items,...(voice?{voice}:{})},first=items[0],total=items.reduce((sum,item)=>sum+(Number(item.size)||0),Number(voice?.size)||0);let ok=false;status.textContent='Отправляем альбом из '+items.length+' файлов…';
   if(context==='community'){const c=activeCommunity,{data,error}=await sb.from('messages').insert({community_id:targetId,sender:user.id,body:JSON.stringify(album),kind:'album',file_url:first.url,file_name:first.name,file_mime:'application/x-bobikgram-album',file_size:total,author_mode:c.kind==='channel'?'community':'user'}).select('*').single();if(error||!data)throw error||new Error('Альбом не сохранился.');if(data.deleted){purgeRecentMessagesLocally();throw new Error('Отправка временно ограничена.')}upsertCommunityPost(data,c);ok=true}
   else ok=await sendMessage(JSON.stringify(album),'album',{url:first.url,name:first.name,type:'application/x-bobikgram-album',size:total});
   if(!ok)throw new Error('Не удалось отправить альбом. Можно повторить попытку.');prepared.clear();releaseVoice();dismissMediaPreview=null;releaseUrls();closeModal();toast('Альбом отправлен одним сообщением');return;
  }catch(error){if(cancelRequested){cleanupPrepared();closeModal();return}toast(friendlyUserError(error,'отправить альбом'));sendButton.disabled=false;status.textContent='Не получилось отправить. Нажми ещё раз, чтобы повторить.';return}}
  while(cursor<files.length&&!cancelRequested){const file=files[cursor],kind=forcedKind||(file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'document');status.textContent='Отправляем '+(cursor+1)+' из '+files.length+' · '+file.name;let ok=false;
   try{if(canPrepare){const item=prepared.get(cursor),sameTarget=context==='community'?String(activeCommunity?.id||'')===targetId:String(current?.id||'')===targetId;if(!sameTarget)throw new Error('Разговор уже закрыт.');if(!item)throw new Error('Не удалось загрузить файл. Повтори попытку.');
    if(context==='community'){const c=activeCommunity,{data,error}=await sb.from('messages').insert({community_id:targetId,sender:user.id,body:cursor===0?caption:'',kind,file_url:item.url,file_name:item.name,file_mime:item.type,file_size:item.size,author_mode:c.kind==='channel'?'community':'user'}).select('*').single();if(error||!data)throw error||new Error('Сообщение не сохранилось.');if(data.deleted){purgeRecentMessagesLocally();throw new Error('Отправка временно ограничена.')}upsertCommunityPost(data,c);ok=true}else ok=await sendMessage(cursor===0?caption:'',kind,item);if(ok)prepared.delete(cursor);
   }else ok=await activeCommentMediaSender?.(file,kind,cursor===0?caption:'')}catch(error){toast(friendlyUserError(error,'отправить файл'))}
   if(!ok){if(cancelRequested){cleanupPrepared();return}sendButton.disabled=false;status.textContent='Не получилось отправить. Нажми ещё раз, чтобы продолжить очередь.';return}cursor++;progress.value=cursor}
  if(cancelRequested){cleanupPrepared();closeModal();toast('Очередь остановлена. Отправленные файлы сохранены.');return}releaseVoice();dismissMediaPreview=null;releaseUrls();closeModal();toast('Вложения отправлены');
 };
}
async function openCameraCapture(context='chat'){
 const community=context==='community';
 openModal('<div class="camera-viewer"><div class="dialog-head"><div><span class="eyebrow">КАМЕРА</span><h3>Новый снимок</h3></div><button class="iconbtn" id="cameraClose" aria-label="Закрыть">×</button></div><div class="camera-stage"><video id="cameraVideo" autoplay playsinline muted></video><div class="camera-placeholder" id="cameraPlaceholder">Камера готовится…</div></div><div class="camera-actions"><button type="button" class="btn" id="cameraFlip">Переключить камеру</button><button type="button" class="btn primary" id="cameraCapture">Снять фото</button></div></div>');
 $('modalContent').classList.add('camera-dialog');
 let facing='environment';
 const stop=()=>{stopCameraStream();};
 $('cameraClose').onclick=()=>{stop();closeModal()};
 async function start(){
  stop();$('cameraPlaceholder').textContent='Запрашиваем доступ к камере…';
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw new Error('Браузер не поддерживает доступ к камере.');
   cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280},height:{ideal:1280}},audio:false});
   const video=$('cameraVideo');video.srcObject=cameraStream;await video.play();$('cameraPlaceholder').classList.add('hidden');
  }catch(e){$('cameraPlaceholder').classList.remove('hidden');$('cameraPlaceholder').textContent=e.name==='NotAllowedError'?'Разреши доступ к камере в настройках браузера.':e.message||'Не удалось открыть камеру.'}
 }
 $('cameraFlip').onclick=()=>{facing=facing==='environment'?'user':'environment';start()};
 $('cameraCapture').onclick=async()=>{
  const video=$('cameraVideo');if(!video.videoWidth||!video.videoHeight){toast('Камера ещё не готова');return}
  const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));if(!blob){toast('Не удалось сделать снимок');return}
   const file=new File([blob],'bobikgram-camera-'+Date.now()+'.jpg',{type:'image/jpeg'});stop();closeModal();openMediaPreview([file],context,'image');
 };
 $('cameraClose').onclick=()=>{stop();closeModal()};
 await start();
}
function openContactPicker(context='chat'){
 const render=q=>{
  const list=people.filter(p=>matchesPersonSearch(p,q)).slice(0,50);
  $('contactPickerResults').innerHTML=list.map(p=>'<button class="person" type="button" data-share-contact="'+p.id+'"><span class="avatar">'+avatar(p.avatar_url,p.name)+'</span><span class="grow"><b>'+esc(p.name)+' '+esc(p.badge||'')+'</b><small class="muted">@'+esc(p.username)+'</small></span><span>'+icon('plus',16)+'</span></button>').join('')||'<div class="editor-empty">Контакты не найдены.</div>';
 };
 openModal('<div class="dialog-head"><div><span class="eyebrow">КОНТАКТЫ</span><h3>Поделиться человеком</h3></div><button class="iconbtn" id="contactPickerClose">×</button></div><input class="field" id="contactPickerSearch" placeholder="Поиск по имени или @username"><div class="contact-picker-results" id="contactPickerResults"></div>');
 $('contactPickerClose').onclick=closeModal;$('contactPickerSearch').oninput=e=>render(e.target.value);
 $('contactPickerResults').onclick=async e=>{const b=e.target.closest('[data-share-contact]');if(!b)return;const p=people.find(x=>String(x.id)===String(b.dataset.shareContact));if(!p)return;closeModal();const body=JSON.stringify({id:p.id,name:p.name,username:p.username,avatar:p.avatar_url});if(context==='community'&&activeCommunity){const c=activeCommunity;const {error}=await sb.from('messages').insert({community_id:c.id,sender:user.id,body,kind:'contact',author_mode:c.kind==='channel'?'community':'user'});if(error)toast(error.message);else await openCommunity(c.id)}else sendMessage(body,'contact')};
 render('');
}
function installPollOptionsEditor(textarea){
 if(!textarea)return;
 const host=document.createElement('div'),list=document.createElement('div'),add=document.createElement('button');
 host.className='poll-options-editor';list.className='poll-options-list';add.type='button';add.className='btn ghost';add.textContent='Добавить вариант';
 textarea.before(host);host.append(list,add,textarea);textarea.hidden=true;
 const sync=()=>{
  const inputs=[...list.querySelectorAll('input')];textarea.value=inputs.map(i=>i.value).join('\n');
  inputs.forEach((input,i)=>{input.placeholder='Вариант '+(i+1);input.setAttribute('aria-label','Вариант '+(i+1))});
  list.querySelectorAll('button').forEach(b=>b.disabled=inputs.length<=2);add.disabled=inputs.length>=10;
 };
 const row=(value='')=>{
  const line=document.createElement('div'),input=document.createElement('input'),remove=document.createElement('button');
  line.className='poll-option-row';input.className='field';input.maxLength=Number(textarea.dataset.optionMax)||120;input.value=value;
  remove.type='button';remove.className='iconbtn';remove.setAttribute('aria-label','Удалить вариант');remove.innerHTML=icon('close',17);
  input.oninput=sync;remove.onclick=()=>{line.remove();sync()};line.append(input,remove);list.append(line);
 };
 const initial=textarea.value.split('\n').filter(Boolean);for(const value of initial.length?initial:['',''])row(value);
 add.onclick=()=>{if(list.children.length<10){row();sync();list.lastElementChild.querySelector('input').focus()}};
 sync();
}
function createDirectPoll(){
 openModal('<div class="dialog-head"><div><span class="eyebrow">ГОЛОСОВАНИЕ</span><h3>Новый опрос</h3></div><button class="iconbtn" id="directPollClose">×</button></div><div class="stack"><label class="editor-field"><span>Вопрос</span><input class="field" id="directPollQuestion" maxlength="240" placeholder="Что спросим?"></label><label class="editor-field"><span>Варианты — каждый с новой строки</span><textarea class="field" id="directPollOptions" rows="4" placeholder="Первый вариант&#10;Второй вариант"></textarea></label><label class="custom-check"><input type="checkbox" id="directPollMulti"> <span>Можно выбрать несколько вариантов</span></label><button class="btn primary" id="directPollCreate">Создать опрос</button></div>');
 $('directPollOptions').dataset.optionMax='80';installPollOptionsEditor($('directPollOptions'));
 $('directPollClose').onclick=closeModal;
 $('directPollCreate').onclick=async()=>{
  const question=$('directPollQuestion').value.trim(),options=[...new Set($('directPollOptions').value.split('\n').map(x=>x.trim()).filter(Boolean))];
  if(question.length<2||options.length<2||options.length>10||options.some(x=>x.length>80)){toast('Нужен вопрос и от 2 до 10 коротких вариантов.');return}
   const poll={question,options,multiple:$('directPollMulti').checked};closeModal();await sendMessage(JSON.stringify(poll),'poll');
 };
}
const directPollVotesPending=new Set(),communityPollVotesPending=new Set();
async function voteDirectPoll(messageId,option){
 const m=messages.find(x=>String(x.id)===String(messageId)),key=String(messageId),chatId=String(current?.id||'');
 if(!m||directPollVotesPending.has(key))return;
 let payload={};try{payload=JSON.parse(m.body||'{}')}catch(_){}
 if(payload.closed){toast('Опрос уже закрыт.');return}
 if(!Number.isInteger(option)||option<0||option>=(payload.options||[]).length)return;
 directPollVotesPending.add(key);
 const before=m.reactions||{},votes={...before},selected='opt'+option;
 for(let i=0;i<(payload.options||[]).length;i++){
  const k='opt'+i;votes[k]=Array.isArray(votes[k])?[...votes[k]]:[];
  if(!payload.multiple&&k!==selected)votes[k]=votes[k].filter(id=>String(id)!==String(user.id));
 }
 votes[selected]=votes[selected].some(id=>String(id)===String(user.id))?votes[selected].filter(id=>String(id)!==String(user.id)):[...votes[selected],user.id];
 for(const k of Object.keys(votes))if(!votes[k].length)delete votes[k];
 const update=value=>{m.reactions=value;recordDirectMessageChange(m);const cached=messageCache.get(chatId),item=cached?.find(row=>String(row.id)===key);if(item)item.reactions=value;if(String(current?.id)===chatId)renderMessages()};
 update(votes);
 try{
  const {data,error}=await sb.rpc('vote_direct_poll',{p_message_id:messageId,p_option:option});if(error)throw error;
  if(data&&typeof data==='object')update(data);
 }catch(error){update(before);toast(friendlyUserError(error,'сохранить голос'))}
 finally{directPollVotesPending.delete(key)}
}
async function voteCommunityPoll(pollId,option){
 const key=String(pollId);if(communityPollVotesPending.has(key))return;
 communityPollVotesPending.add(key);
 try{
  const {error}=await sb.rpc('cast_community_vote',{p_poll:pollId,p_option:option});if(error)throw error;
  await refreshCommunityPoll(pollId);
  void Promise.resolve(communityPresenceChannel?.send?.({type:'broadcast',event:'poll-vote',payload:{poll_id:pollId}})).catch(()=>{});
 }catch(error){toast(friendlyUserError(error,'сохранить голос'))}
 finally{communityPollVotesPending.delete(key)}
}
async function sendDirectFile(file,forcedKind=null,caption=''){
 const target=current;if(!target||!file)return false;
 const clean=file.name.replace(/[\/\\]/g,'_').slice(0,120),path=target.id+'/'+user.id+'/'+crypto.randomUUID()+'-'+clean;
  let stored=false;
 try{
   const {error}=await sb.storage.from('chat-media').upload(path,file,{contentType:file.type||'application/octet-stream'});if(error)throw error;stored=true;
  const {data,error:signedError}=await sb.storage.from('chat-media').createSignedUrl(path,604800);if(signedError||!data?.signedUrl)throw signedError||new Error('Не удалось подготовить ссылку.');
  if(current?.id!==target.id){await sb.storage.from('chat-media').remove([path]);toast('Чат уже закрыт.');return}
  const kind=forcedKind||(file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'document');
    if(await sendMessage(caption,kind,{url:data.signedUrl,name:file.name,type:file.type,size:file.size})){stored=false;return true}
   }catch(e){toast('Не удалось отправить файл: '+(e.message||e))}
   finally{if(stored)void sb.storage.from('chat-media').remove([path])}
 return false;
}
async function sendCommunityFile(file,communityId,forcedKind=null,caption=''){
 if(!file||!communityId)return false;
 const clean=file.name.replace(/[\/\\]/g,'_').slice(0,120),path=communityId+'/'+user.id+'/'+crypto.randomUUID()+'-'+clean;
  let stored=false;
 try{
   const {error}=await sb.storage.from('community-media').upload(path,file,{contentType:file.type||'application/octet-stream'});if(error)throw error;stored=true;
  const {data,error:signedError}=await sb.storage.from('community-media').createSignedUrl(path,604800);if(signedError||!data?.signedUrl)throw signedError||new Error('Не удалось подготовить ссылку.');
   const c=activeCommunity;if(!c||String(c.id)!==String(communityId)){toast('Сообщество уже закрыто.');return}
  const kind=forcedKind||(file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':'document');
   const {data:message,error:insertError}=await sb.from('messages').insert({community_id:communityId,sender:user.id,body:caption||'',kind,file_url:data.signedUrl,file_name:file.name,file_mime:file.type,file_size:file.size,author_mode:c.kind==='channel'?'community':'user'}).select('*').single();
    if(insertError)throw insertError;if(!message)throw new Error('Сервер не вернул отправленный файл.');stored=false;if(message.deleted){purgeRecentMessagesLocally();toast('Сообщения за последние 5 минут удалены. Отправка временно ограничена на 5 минут.');return false}else upsertCommunityPost(message,c);return true;
  }catch(e){console.error('Community file send failed:',e);toast(friendlyUserError(e,'отправить файл'))}
  finally{if(stored)void sb.storage.from('community-media').remove([path])}
 return false;
}
async function sendCommunityText(){
  const c=activeCommunity,input=$('communityComposer'),button=$('communitySend');if(!c||!input||!button||!user)return false;const senderId=String(user.id);
 const replyScope='community:'+String(c.id),replyId=messageReplyTargets.get(replyScope)?.id||null;
 const body=input.value.trim();if(!body||button.disabled)return false;const previous=input.value;input.value='';BobikDrafts.write(senderId,replyScope,'');communityComposerDraft='';communityDraftCommunityId=String(c.id);button.disabled=true;updateCommunityComposerControls();
 const tempId='pending-community-'+crypto.randomUUID(),pending={id:tempId,community_id:c.id,sender:user.id,body,kind:'text',reply_to:replyId,author_mode:c.kind==='channel'?'community':'user',created_at:new Date().toISOString(),reactions:{},pending:true};upsertCommunityPost(pending,c);
 try{
  const {data,error}=await sb.from('messages').insert({community_id:c.id,sender:user.id,body,kind:'text',...(replyId?{reply_to:replyId}:{}),author_mode:c.kind==='channel'?'community':'user'}).select('*').single();
   if(String(user?.id)!==senderId)return false;
    if(error)throw error;if(!data)throw new Error('Сервер не вернул отправленное сообщение.');
   if(data.deleted){purgeRecentMessagesLocally();if(String(activeCommunity?.id)===String(c.id)&&$('communityComposer')===input){if(!input.value)input.value=previous;BobikDrafts.write(senderId,replyScope,input.value);communityComposerDraft=input.value;communityDraftCommunityId=String(c.id);updateCommunityComposerControls()}else BobikDrafts.merge(senderId,replyScope,previous);toast('Сообщения за последние 5 минут удалены. Отправка временно ограничена на 5 минут.');return false}
   upsertCommunityPost(data,c,tempId);clearSentReply(replyScope,replyId);return true;
  }catch(e){if(String(user?.id)!==senderId)return false;console.error('Community message send failed:',e);if(String(activeCommunity?.id)===String(c.id)&&$('communityComposer')===input){removeCommunityPost(tempId);restoreMessageDraft(input,previous);BobikDrafts.write(senderId,replyScope,input.value);communityComposerDraft=input.value;communityDraftCommunityId=String(c.id);updateCommunityComposerControls()}else BobikDrafts.merge(senderId,replyScope,previous);toast(friendlyUserError(e,'отправить сообщение'));return false}
 finally{button.disabled=false}
}
async function toggleVoiceRecording(context='chat'){
 const btn=context==='chat'?$('voiceBtn'):$('communityVoiceBtn');
 if(recorderInstance&&recorderInstance.state==='recording'){
  btn?.classList.add('stopping');btn&&(btn.textContent='Сохраняем…');recorderInstance.stop();return;
 }
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){toast('Запись голосовых сообщений не поддерживается этим браузером.');return}
 const target=context==='chat'?{type:'chat',id:current?.id}:{type:'community',id:activeCommunity?.id};
 if(!target.id){toast('Сначала открой чат.');return}
 try{
  recorderStream=await navigator.mediaDevices.getUserMedia({audio:true});
  recorderChunks=[];
  const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(x=>MediaRecorder.isTypeSupported?.(x));
  recorderInstance=mime?new MediaRecorder(recorderStream,{mimeType:mime}):new MediaRecorder(recorderStream);
  recorderTarget=target;
  recorderInstance.ondataavailable=e=>{if(e.data?.size)recorderChunks.push(e.data)};
  recorderInstance.onstop=async()=>{
   const blob=new Blob(recorderChunks,{type:recorderInstance?.mimeType||'audio/webm'});
   const ext=blob.type.includes('mp4')?'m4a':'webm',file=new File([blob],'voice-'+Date.now()+'.'+ext,{type:blob.type||'audio/webm'});
   recorderStream?.getTracks().forEach(t=>t.stop());recorderStream=null;
   const to=recorderTarget;recorderInstance=null;recorderTarget=null;recorderChunks=[];
   if(btn){btn.classList.remove('recording','stopping');btn.innerHTML='<svg viewBox="0 0 24 24"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V22M9 22h6"/></svg>';btn.setAttribute('aria-label','Записать голосовое сообщение')}
   if(to?.type==='chat')updateComposerControls();else if(to?.type==='community')updateCommunityComposerControls();
   if(file.size<900){toast('Запись слишком короткая.');return}
   if(to?.type==='chat'&&String(current?.id)===String(to.id))await sendDirectFile(file,'voice');
   else if(to?.type==='community'&&String(activeCommunity?.id)===String(to.id))await sendCommunityFile(file,to.id,'voice');
  };
  recorderInstance.start();btn?.classList.add('recording');if(btn){btn.innerHTML=icon('stop');btn.setAttribute('aria-label','Остановить запись')}
  toast('Запись началась. Нажми ещё раз, чтобы отправить.');
 }catch(e){recorderStream?.getTracks().forEach(t=>t.stop());recorderStream=null;recorderInstance=null;toast(e.name==='NotAllowedError'?'Разреши доступ к микрофону.':'Не удалось начать запись: '+(e.message||e))}
}
$('attachBtn').onclick=()=>openAttachmentMenu('chat');
$('sendBtn').onclick=()=>{const v=$('messageInput').value.trim();if(v)sendMessage(v)};
$('voiceBtn').onclick=()=>toggleVoiceRecording('chat');
$('messageInput').oninput=updateComposerControls;
$('fileInput').onchange=()=>{openMediaPreview([...($('fileInput').files||[])],'chat');$('fileInput').value=''};
$('musicInput').onchange=()=>{openMediaPreview([...($('musicInput').files||[])],'chat','music');$('musicInput').value=''};
$('documentInput').onchange=()=>{openMediaPreview([...($('documentInput').files||[])],'chat','document');$('documentInput').value=''};
if($('emojiBtn')){$('emojiBtn').onclick=null;$('emojiBtn').style.display='none'}
$('modalContent').onclick=null;
$('messages').onclick=async e=>{
 const reply=e.target.closest('[data-reply-jump]');if(reply){void revealChatMessage(reply.dataset.replyJump,'chat');return}
 if(e.target.closest('[data-chat-retry]')){void loadMessages();return}
 if(e.target.closest('#loadOlderMessages')){await loadOlderMessages();return}
 if(e.target.closest('[data-load-newer]')){await loadNewerMessages();return}
 const retry=e.target.closest('[data-retry-message]');
 if(retry){const failed=messages.find(item=>String(item.id)===String(retry.dataset.retryMessage)&&item.failed);if(failed){retry.disabled=true;const file=failed.file_url?{url:failed.file_url,name:failed.file_name||'Вложение',type:failed.file_mime||'',size:failed.file_size||0}:null;await sendMessage(failed.body||'',failed.kind||'text',file,failed)}return}
 const jumpUnread=e.target.closest('[data-jump-unread]');if(jumpUnread){document.querySelector('.bubble[data-id="'+CSS.escape(String(jumpUnread.dataset.jumpUnread))+'"]')?.scrollIntoView({behavior:'smooth',block:'center'});return}
 const jump=e.target.closest('[data-jump-pin]');if(jump){void revealChatMessage(jump.dataset.jumpPin,'chat');return}
 const unpin=e.target.closest('[data-unpin-key]');if(unpin){await setPinnedMessage(unpin.dataset.unpinKey,null);renderMessages();return}
 const closePoll=e.target.closest('[data-close-direct-poll]');
 if(closePoll){const m=messages.find(x=>String(x.id)===String(closePoll.dataset.closeDirectPoll));if(m&&await openCustomConfirm('Закрыть опрос?','Участники больше не смогут голосовать. Результаты останутся в чате.','Закрыть'))await closeDirectPoll(m);return}
 const poll=e.target.closest('[data-direct-poll]');if(poll){await voteDirectPoll(poll.dataset.directPoll,Number(poll.dataset.option));return}
 const art=e.target.closest('.bubble');if(!art)return;
 const m=messages.find(x=>String(x.id)===String(art.dataset.id));if(!m)return;
 const contact=e.target.closest('[data-open-contact]');if(contact){await openSharedContactMessage(contact,m);return}
 const react=e.target.closest('[data-react]');if(react){await toggleReaction(m,react.dataset.react);return}
 if(e.target.closest('button,a,input,textarea,select,audio,video,[data-player-play],[data-player-seek],[data-direct-poll]'))return;
 const scope='chat:'+String(current?.id||'');
 if(selectedMessageScope===scope&&selectedMessageIds.size){toggleScopedMessageSelection(m.id,scope);return}
 openMessageActionBubble(m,art);
};

$('messageSelectionBar').onclick=async e=>{await handleMessageSelectionAction(e,'chat:'+String(current?.id||''),messages)};
updateComposerControls();


/* Communities become first-class conversations instead of a separate post wall. */
let communityProfileMap={};
function communityMemberName(uid){
 if(String(uid)===String(user.id))return profile?.name||'Ты';
 const p=communityProfileMap[String(uid)]||people.find(x=>String(x.id)===String(uid));
 return p?.name||'Участник';
}
function communityPostHtml(m,c,options={}){
 const mine=String(m.sender)===String(user.id),author=m.author_mode==='community'?c.title:communityMemberName(m.sender),authorProfile=communityProfileMap[String(m.sender)]||(mine?profile:null),scope='community:'+String(c.id),selected=selectedMessageScope===scope&&selectedMessageIds.has(String(m.id));
 const avatarHtml=m.author_mode==='community'?(c.avatar_url?avatar(c.avatar_url,c.title):icon(c.kind==='channel'?'channel':'group')):(authorProfile?avatar(authorProfile.avatar_url,author):'<span class="dog-avatar">'+dogFace()+'</span>');
 const content=m.deleted?'<span class="muted">Сообщение удалено</span>':renderBody(m);
 const allowedReactions=communityAllowedReactions(c),reactions=Object.entries(m.reactions||{}).filter(([emoji,ids])=>allowedReactions.includes(emoji)&&Array.isArray(ids)&&ids.length).map(([em,ids])=>'<button type="button" class="reaction'+(ids.map(String).includes(String(user.id))?' is-own':'')+'" data-post-react="'+esc(m.id)+'" data-emoji="'+esc(em)+'" aria-pressed="'+ids.map(String).includes(String(user.id))+'">'+esc(em)+' '+ids.length+'</button>').join(''),comments=options.showComments===false?'':c.kind==='channel'&&c.comments_enabled?'<button type="button" class="community-comment-link" data-comments="'+esc(m.id)+'">Комментарии</button>':'';
 const viewCount=Number(m.views??m.view_count),views=Number.isFinite(viewCount)&&viewCount>=0?'<span class="community-post-views">'+viewCount.toLocaleString('ru-RU')+' просмотров</span>':'';
 return '<article class="community-message '+(c.kind==='group'&&mine?'mine ':'')+(c.kind==='channel'?'channel-post':'group-message')+(m.pending?' pending':'')+(selected?' is-selected':'')+'" data-community-message="'+esc(m.id)+'">'+(c.kind==='group'&&!mine?'<div class="community-message-avatar">'+avatarHtml+'</div>':'')+'<div class="community-message-main"><div class="community-message-author">'+(c.kind==='channel'?'<span class="channel-author-mark">'+icon('channel',14)+'</span>':'')+esc(author)+(authorProfile?.badge?' '+esc(authorProfile.badge):'')+'</div><div class="community-message-content">'+messageReplyMarkup(m,communityPosts)+content+'</div><div class="community-message-meta">'+(m.edited_at?'<span class="edited-label">изменено</span>':'')+(m.forwarded_from?'<span class="forwarded-label">Переслано</span>':'')+'<time>'+time(m.created_at)+'</time>'+views+'</div><div class="community-message-tools">'+reactions+comments+'</div></div></article>';
}

function updateCommunityPostViewCount(m,count,root=document){
 const parsed=Number(count);if(!Number.isFinite(parsed)||parsed<0)return;m.views=Math.max(Number(m.views)||0,parsed);
 const selector='[data-community-message="'+CSS.escape(String(m.id))+'"]',card=root.querySelector?.(selector)||document.querySelector(selector),meta=card?.querySelector('.community-message-meta');if(!meta)return;
 let label=meta.querySelector('.community-post-views');if(!label){label=document.createElement('span');label.className='community-post-views';meta.append(label)}label.textContent=m.views.toLocaleString('ru-RU')+' просмотров';
}
function observeCommunityPostViews(root,c,request=communityOpenSeq){
 communityPostViewObserver?.disconnect();communityPostViewObserver=null;if(c?.kind!=='channel'||!root)return;
 const messages=[...root.querySelectorAll('[data-community-message]')];if(!messages.length)return;
 const mark=async element=>{
  const id=element.dataset.communityMessage;if(!id)return;const message=communityPosts.find(item=>String(item.id)===String(id));if(!message)return;
  try{const {data,error}=await sb.rpc('record_community_post_view',{p_message_id:String(id)});if(error)throw error;if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(c.id))return;updateCommunityPostViewCount(message,data,root)}catch(error){console.warn('Post view recording failed:',error?.message||error)}
 };
 if(typeof IntersectionObserver!=='function'){const bounds=root.getBoundingClientRect();messages.filter(node=>{const r=node.getBoundingClientRect();return r.bottom>bounds.top&&r.top<bounds.bottom}).slice(0,1).forEach(node=>void mark(node));return}
 communityPostViewObserver=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&entry.intersectionRatio>=.5){communityPostViewObserver?.unobserve(entry.target);void mark(entry.target)}},{root,threshold:[.5]});messages.forEach(node=>communityPostViewObserver.observe(node));
}
async function loadCommunityPostViewCounts(c,rows,request=communityOpenSeq,root=document){
 if(c?.kind!=='channel'||!rows?.length)return;
 try{const ids=[...new Set(rows.map(m=>String(m.id)))],{data,error}=await sb.rpc('get_community_post_view_counts',{p_community_id:c.id,p_message_ids:ids});if(error)throw error;if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(c.id))return;const counts=new Map((data||[]).map(row=>[String(row.message_id),Number(row.views)||0]));for(const message of rows)updateCommunityPostViewCount(message,counts.get(String(message.id))||0,root)}catch(error){console.warn('Post view counts failed:',error?.message||error)}
}
function refreshCommunityPost(m,c){const i=communityPosts.findIndex(x=>String(x.id)===String(m.id));if(i>=0)communityPosts[i]=m;const old=document.querySelector('[data-community-message="'+CSS.escape(String(m.id))+'"]');if(old)old.outerHTML=communityPostHtml(m,c,old.closest('.comments-page')?{showComments:false}:{});const now=document.querySelector('[data-community-message="'+CSS.escape(String(m.id))+'"]');if(now){bindCustomMediaPlayers(now);const root=now.closest('.comments-page')?.querySelector('.comments-page-list')||document.getElementById('communityTimeline');if(root&&c.kind==='channel')observeCommunityPostViews(root,c,communityOpenSeq)}}
function upsertCommunityPost(m,c,replaceId=null){
 if(String(activeCommunity?.id)!==String(c.id))return;
 communityPosts=communityPosts.filter(x=>String(x.id)!==String(replaceId??m.id));communityPosts.push(m);
 const communityKey=String(c.id),previousLast=communityLastMessages.get(communityKey),isLatest=!previousLast||Date.parse(m.created_at||0)>=Date.parse(previousLast.created_at||0);if(isLatest)communityLastMessages.set(communityKey,m);if(activeTab==='chats')renderLists();
 const timeline=$('communityTimeline');if(!timeline)return;
 const oldHeight=timeline.scrollHeight,wasNearBottom=oldHeight-timeline.scrollTop-timeline.clientHeight<120,viewportTop=timeline.getBoundingClientRect().top;
 const anchor=[...timeline.querySelectorAll('[data-community-message]')].find(node=>node.getBoundingClientRect().bottom>viewportTop+1),anchorId=anchor?.dataset.communityMessage,anchorTop=anchor?.getBoundingClientRect().top;
 const old=replaceId!==null?timeline.querySelector('[data-community-message="'+CSS.escape(String(replaceId))+'"]'):timeline.querySelector('[data-community-message="'+CSS.escape(String(m.id))+'"]');
 timeline.querySelector('.community-empty-chat')?.remove();
 if(old)old.outerHTML=communityPostHtml(m,c);else timeline.insertAdjacentHTML('beforeend',communityPostHtml(m,c));if(c.kind==='channel')observeCommunityPostViews(timeline,c,communityOpenSeq);
 if(wasNearBottom&&isLatest&&!old)timeline.scrollTop=timeline.scrollHeight;
 else if(anchorId&&anchorTop!==undefined){const nextAnchor=timeline.querySelector('[data-community-message="'+CSS.escape(String(anchorId))+'"]');if(nextAnchor)timeline.scrollTop+=nextAnchor.getBoundingClientRect().top-anchorTop}
}
function removeCommunityPost(id){const removed=communityPosts.find(x=>String(x.id)===String(id));communityPosts=communityPosts.filter(x=>String(x.id)!==String(id));document.querySelector('[data-community-message="'+CSS.escape(String(id))+'"]')?.remove();const key=String(removed?.community_id||activeCommunity?.id||'');if(key&&String(communityLastMessages.get(key)?.id)===String(id)){const latest=communityPosts.filter(x=>String(x.community_id)===key).slice().sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)).at(-1);if(latest)communityLastMessages.set(key,latest);else communityLastMessages.delete(key);if(activeTab==='chats')renderLists()}}
function renderCommunities(){
 $('screen').classList.remove('community-screen');
  $('screen').innerHTML='<div class="community-page"><div class="community-page-head"><div><span class="eyebrow">BOBIKGRAM</span><h2>Сообщества</h2></div><div class="row"><button class="btn" id="joinInvite">По ссылке</button><button class="btn primary" id="createCommunity">'+icon('plus')+' Создать</button></div></div>'+
 '<div class="community-search-row"><label class="community-search"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 4.2 4.2"/></svg><input id="communitySearch" placeholder="Найти канал или группу" autocomplete="off"></label></div>'+
 '<div class="community-filter-row" id="communityFilters" role="tablist" aria-label="Фильтр сообществ"><span class="community-filter-bubble" aria-hidden="true"></span><button type="button" class="active" data-ct="all" role="tab" aria-selected="true">Все</button><button type="button" data-ct="mine" role="tab" aria-selected="false">Мои</button><button type="button" data-ct="channels" role="tab" aria-selected="false">Каналы</button><button type="button" data-ct="groups" role="tab" aria-selected="false">Группы</button></div>'+
 '<div id="communityContent"><div class="community-loading">Загружаем сообщества…</div></div></div>';
 $('createCommunity').onclick=createCommunityDialog;
 $('joinInvite').onclick=async()=>{const token=await openCustomText('Войти по ссылке','Вставь приглашение или код сообщества.','','https://… или код');if(token){const m=token.match(/[?&]invite=([a-f0-9]+)/i);await joinInvite(m?m[1]:token.trim())}};
 $('communityFilters').onclick=e=>{const b=e.target.closest('[data-ct]');if(!b)return;setCommunityFilter(b.dataset.ct);drawCommunityList(b.dataset.ct)};requestAnimationFrame(()=>setCommunityFilter('all'));
 $('communitySearch').oninput=()=>drawCommunityList($('communityFilters').querySelector('[data-ct].active')?.dataset.ct||'all');
  void loadCommunities().then(ok=>{if(activeTab!=='communities')return;if(ok)drawCommunityList('all');else showCommunityListLoadError()}).catch(error=>{console.error('Community list load failed:',error);showCommunityListLoadError()});
}
function showCommunityListLoadError(){const host=$('communityContent');if(!host)return;host.innerHTML='<div class="community-empty"><div>'+icon('group')+'</div><b>Не удалось загрузить сообщества</b><small>Проверь соединение и попробуй ещё раз.</small><button type="button" class="btn primary" id="communityListRetry">Повторить</button></div>';const retry=$('communityListRetry');if(retry)retry.onclick=async()=>{host.innerHTML='<div class="community-loading">Загружаем сообщества…</div>';if(await loadCommunities(true))drawCommunityList('all');else showCommunityListLoadError()}}
function drawCommunityList(filter='all'){
 const q=($('communitySearch')?.value||'').trim().toLowerCase();
 const list=myCommunities.filter(c=>(filter==='mine'?!!c.myRole:filter==='channels'?c.kind==='channel':filter==='groups'?c.kind==='group':true)&&(!q||(c.title+' '+(c.username||'')+' '+(c.description||'')).toLowerCase().includes(q)));
 $('communityContent').innerHTML=list.length?'<div class="community-list">'+list.map(c=>{
  const cover=c.avatar_url?avatar(c.avatar_url,c.title):'<span>'+icon(c.kind==='channel'?'channel':'group')+'</span>';
  return '<article class="community-list-row '+(c.kind==='channel'?'is-channel':'is-group')+'" data-open-community="'+c.id+'" data-kind="'+c.kind+'">'+
   '<div class="community-list-thumb">'+cover+'</div>'+
   '<div class="community-list-info"><div class="community-list-meta"><span class="eyebrow">'+(c.kind==='channel'?'КАНАЛ':'ГРУППА')+'</span><span class="community-access">'+(c.is_public?'Публичное':'Приватное')+'</span></div>'+
   '<b class="community-list-title">'+esc(c.title)+'</b><div class="community-handle">@'+esc(c.username||'юзернейм не задан')+'</div>'+
   '<div class="community-list-foot">'+(c.myRole==='owner'?'Владелец':c.myRole==='admin'?'Админ':c.myRole?'Участник':'Новое сообщество')+'</div></div>'+
   '<div class="community-list-actions"><button class="btn primary" data-open-community="'+c.id+'">'+(c.myRole?'Открыть':'Посмотреть')+'</button></div></article>';
  }).join('')+'</div>':'<div class="community-empty"><div>'+icon('group')+'</div><b>Пока ничего нет</b><small>Создай своё сообщество или попробуй другой поиск.</small><button class="btn primary" id="emptyCreate">'+icon('plus')+' Создать</button></div>';
 $('communityContent').onclick=async e=>{
  const open=e.target.closest('[data-open-community]'),join=e.target.closest('[data-join-community]');
  if(open){await openCommunity(open.dataset.openCommunity);return}
  if(join){const {error}=await sb.rpc('join_community',{p_community:join.dataset.joinCommunity});if(error)toast(friendlyUserError(error,'вступить в сообщество'));else{await loadCommunities(true);await openCommunity(join.dataset.joinCommunity)}}
 };
 if($('emptyCreate'))$('emptyCreate').onclick=createCommunityDialog;
}
function createCommunityDialog(options={}){
 openFullPage('community-create','Новое сообщество','<div class="dialog-head"><div><span class="eyebrow">СООБЩЕСТВА</span><h3>Создать</h3></div></div>'+
 '<div class="stack community-create-form"><label class="editor-field"><span>Тип</span><select class="field" id="cKind"><option value="group">Группа</option><option value="channel">Канал</option></select></label>'+
 '<label class="editor-field"><span>Название</span><input class="field" id="cTitle" maxlength="64" placeholder="Название"></label>'+
 '<label class="editor-field"><span>Юзернейм</span><div class="username-entry"><span class="username-at">@</span><input id="cUsername" maxlength="32" placeholder="username"></div></label>'+
 '<label class="editor-field"><span>Описание</span><textarea class="field" id="cDescription" maxlength="300" placeholder="Коротко о сообществе"></textarea></label>'+
 '<div class="community-create-media"><div class="community-create-media-row"><div class="community-create-avatar" id="cAvatarPreview">🐶</div><label class="file-pick">Аватар группы<input id="cAvatarFile" type="file" accept="image/*"></label></div><div class="community-create-banner" id="cBannerPreview">Баннер необязателен</div><label class="file-pick">Добавить баннер<input id="cBannerFile" type="file" accept="image/*"></label></div>'+
 '<label class="editor-field"><span>Доступ</span><select class="field" id="cPublic"><option value="true">Публичное</option><option value="false">Приватное</option></select></label>'+
 '<button class="btn primary" id="cCreateNow">Создать сообщество</button></div>',{...options,onClose:releaseDialogPreviewUrls});
 let communityAvatarFile=null,communityBannerFile=null;
 $('cAvatarFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{communityAvatarFile=await cropImageFile(file,1,'Аватар группы');if(communityAvatarFile)$('cAvatarPreview').innerHTML='<img src="'+createDialogPreviewUrl(communityAvatarFile)+'" alt="">'}catch(err){toast(err.message)}};
 $('cBannerFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{communityBannerFile=await cropImageFile(file,3.2,'Баннер группы');if(communityBannerFile)$('cBannerPreview').innerHTML='<img src="'+createDialogPreviewUrl(communityBannerFile)+'" alt="">'}catch(err){toast(err.message)}};

 $('cCreateNow').onclick=async()=>{
  const kind=$('cKind').value,title=$('cTitle').value.trim(),username=$('cUsername').value.trim().toLowerCase(),description=$('cDescription').value.trim(),is_public=$('cPublic').value==='true';
  if(title.length<2){toast('Добавь название');return}
  if(username.length<5||!/^[a-z0-9_]{5,32}$/.test(username)){toast('Юзернейм: 5–32 символа, латиница, цифры или _');return}
  const btn=$('cCreateNow');btn.disabled=true;btn.textContent='Создаём…';if(fullPage)fullPage.submitting=true;
  try{
   const {data,error}=await sb.rpc('create_community',{p_kind:kind,p_title:title,p_username:username,p_description:description,p_public:is_public});
   if(error)throw error;
   let avatarUrl=null,bannerUrl=null;
   if(communityAvatarFile){avatarUrl=await uploadCommunityImage(communityAvatarFile,data);if(!avatarUrl){finishFullPage();await loadCommunities(true);await openCommunity(data);return}}
   if(communityBannerFile){bannerUrl=await uploadCommunityImage(communityBannerFile,data);if(!bannerUrl){finishFullPage();await loadCommunities(true);await openCommunity(data);return}}
   const mediaPatch={};if(avatarUrl)mediaPatch.avatar_url=avatarUrl;if(bannerUrl)mediaPatch.banner_url=bannerUrl;
   if(Object.keys(mediaPatch).length){try{const {error:mediaError}=await sb.from('communities').update(mediaPatch).eq('id',data);if(mediaError)toast('Сообщество создано, но фото не сохранилось: '+mediaError.message)}catch(mediaError){toast('Сообщество создано, но фото не сохранилось: '+friendlyUserError(mediaError,'сохранить фото'))}}
   finishFullPage();await loadCommunities(true);await openCommunity(data);
  }catch(error){toast(error?.code==='23505'?'Этот юзернейм уже занят.':friendlyUserError(error,'создать сообщество'))}
  finally{if(fullPage?.route==='community-create')fullPage.submitting=false;if($('cCreateNow')){btn.disabled=false;btn.textContent='Создать сообщество'}}
 };
}
async function joinInvite(token){
 const {data,error}=await sb.rpc('join_community_invite',{p_token:token});
 if(error){toast(error.message);return}
 await loadCommunities(true);toast('Ты вступил(а) в сообщество');await openCommunity(data);
}
function communityPollHtml(p,results){
 const total=(results||[]).reduce((n,o)=>n+Number(o.vote_count||0),0),closed=!!p.closes_at&&Date.parse(p.closes_at)<=Date.now();
 const mine=String(p.created_by)===String(user?.id),author=mine?profile:communityProfileMap[String(p.created_by)];
 const canClose=(mine||communityMembers.some(m=>String(m.user_id)===String(user?.id)&&['owner','admin'].includes(m.role)))&&!closed;
 return '<article class="community-poll '+(mine?'poll-mine':'')+'" data-community-poll="'+esc(p.id)+'">'+
  '<div class="community-poll-author"><span class="avatar">'+avatar(author?.avatar_url,author?.name||'Участник')+'</span><b>'+esc(author?.name||'Участник')+'</b></div>'+
  (canClose?'<button type="button" class="community-poll-close" data-close-community-poll="'+esc(p.id)+'" aria-label="Закрыть опрос">'+icon('close',16)+'</button>':'')+
  '<div class="poll-kicker">ОПРОС'+(closed?' · ЗАКРЫТ':'')+'</div><b>'+esc(p.question)+'</b>'+
  (results||[]).map(o=>'<button type="button" class="poll-option '+(o.voted_by_me?'voted':'')+'" data-vote="'+esc(o.option_id)+'" data-poll="'+esc(p.id)+'" '+(closed?'disabled':'')+'><span>'+esc(o.label)+'</span><span class="poll-bar"><i style="width:'+(total?Math.round(Number(o.vote_count||0)/total*100):0)+'%"></i></span><small>'+Number(o.vote_count||0)+'</small></button>').join('')+
  '<div class="community-poll-foot">'+total+' голосов'+(p.multiple_answers?' · несколько вариантов':'')+(p.anonymous?' · анонимно':'')+' · '+time(p.created_at)+'</div></article>';
}
async function refreshCommunityPoll(pollId,force=false){const p=communityPolls.find(x=>String(x.id)===String(pollId)),host=document.querySelector('[data-community-poll="'+CSS.escape(String(pollId))+'"]');if(!p||!host)return;const {data,error}=await sb.rpc('community_poll_results',{p_poll:p.id});if(error){toast(error.message);return}const previous=communityPollResultCache.get(String(pollId))?.data;communityPollResultCache.set(String(pollId),{at:Date.now(),data:data||[]});if(force||JSON.stringify(previous)!==JSON.stringify(data||[]))host.outerHTML=communityPollHtml(p,data||[])}
async function revealChatMessage(id,scope){
 const community=scope.startsWith('community:'),target=community?String(activeCommunity?.id):String(current?.id);
 const root=community?$('communityTimeline'):$('messages');
 if(!target||!root)return;
 const selector=community?'[data-community-message="'+CSS.escape(String(id))+'"]':'.bubble[data-id="'+CSS.escape(String(id))+'"]';
 let node=root.querySelector(selector);
 if(!node){
  try{
   const {data,error}=await sb.from('messages').select('*').eq('id',id).eq(community?'community_id':'conversation_id',target).maybeSingle();
   if(error||!data)throw error||new Error('Сообщение недоступно');
   if(target!==String(community?activeCommunity?.id:current?.id))return;
   const rows=community?communityPosts:messages;
   const existing=rows.findIndex(m=>String(m.id)===String(id));
   if(existing>=0)rows[existing]={...rows[existing],...data,pinnedContext:false};else rows.push(data);
   rows.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at));
   if(community){
    let lastDay='';root.innerHTML=rows.filter(m=>!m.pinnedContext).map(m=>{const day=messageDateLabel(m.created_at),sep=day!==lastDay?'<div class="day glass-date">'+esc(day)+'</div>':'';lastDay=day;return sep+communityPostHtml(m,activeCommunity)}).join('');
   }else renderMessages();
   node=root.querySelector(selector);
   void refreshSignedMediaUrls([data]).catch(()=>{});
  }catch(error){toast(friendlyUserError(error,'открыть сообщение'));return}
 }
 node?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
}
async function refreshCommunityPinnedContext(id,request){
 const key='community:'+String(id);
 await loadPinnedMessage(key);
 if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(id))return;
 const pinnedId=settings.pinnedMessages?.[key];
 if(pinnedId&&!communityPosts.some(m=>String(m.id)===String(pinnedId))){
  try{
   const {data,error}=await sb.from('messages').select('*').eq('id',pinnedId).eq('community_id',id).maybeSingle();
   if(error)throw error;
   if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(id)||String(settings.pinnedMessages?.[key])!==String(pinnedId))return;
   if(data){
    // Historical pins are available to the banner without changing the visible timeline.
    const context={...data,pinnedContext:true};communityPosts.unshift(context);
    void refreshSignedMediaUrls([context]).catch(error=>console.warn('Pinned media refresh failed:',error?.message||error));
   }
  }catch(error){console.warn('Pinned community message unavailable:',error?.message||error)}
 }
 if(request===communityOpenSeq&&String(activeCommunity?.id)===String(id))renderPinnedMessage('communityPinned',key,communityPosts);
}
function showCommunityOpenError(id,message){
 $('screen').classList.remove('community-screen');
 $('screen').innerHTML='<div class="community-preview-page"><div class="community-details-head"><button class="iconbtn" id="communityBack" aria-label="Назад">'+icon('back')+'</button><b>Не удалось открыть сообщество</b></div><div class="card stack"><p class="muted">'+esc(message||'Не удалось загрузить данные.')+'</p><button type="button" class="btn primary" id="communityRetry">Повторить</button></div></div>';
 $('communityBack').onclick=returnFromCommunity;
 $('communityRetry').onclick=()=>void openCommunity(id);
}
function returnFromCommunity(){if(activeCommunity?.id&&$('communityComposer'))BobikDrafts.write(user?.id,'community:'+activeCommunity.id,$('communityComposer').value);stopCommunityPresence();activeCommunity=null;showTab(communityReturnTab==='chats'?'chats':communityReturnTab==='profile'?'profile':'communities')}
let communityHasNewer=false,communityHasOlder=false,communityPageBusy=false;
async function loadCommunityTimelinePage(id){
 const read=communityReadAt.get(String(id)),last=communityLastMessages.get(String(id));
 let fromRead=!!read&&Date.parse(last?.created_at||'')>Date.parse(read);
 const query=()=>sb.from('messages').select('*').eq('community_id',id);
 let result=await (fromRead?query().gt('created_at',read):query()).order('created_at',{ascending:fromRead}).order('id',{ascending:fromRead}).limit(250);
 if(fromRead&&!result.error&&!result.data?.length){
  fromRead=false;result=await query().order('created_at',{ascending:false}).order('id',{ascending:false}).limit(250);
 }
 return {...result,fromRead};
}
function communityPageRows(){
 const messages=communityPosts.filter(m=>!m.pinnedContext).map(m=>({type:'message',value:m,at:m.created_at}));
 const first=messages[0]?.at,last=messages.at(-1)?.at;
 const polls=communityPolls.filter(p=>(!communityHasOlder||!first||Date.parse(p.created_at)>=Date.parse(first))&&(!communityHasNewer||!last||Date.parse(p.created_at)<=Date.parse(last))).map(p=>({type:'poll',value:p,at:p.created_at}));
 let lastDay='';return [...messages,...polls].sort((a,b)=>Date.parse(a.at||'')-Date.parse(b.at||'')).map(item=>{
  const label=messageDateLabel(item.at),day=label!==lastDay?'<div class="day glass-date">'+esc(label)+'</div>':'';
  lastDay=label;return day+(item.type==='message'?communityPostHtml(item.value,activeCommunity):communityPollHtml(item.value,communityPollResultCache.get(String(item.value.id))?.data||[]));
 }).join('');
}
function redrawCommunityTimeline(){
 const root=$('communityTimeline');if(!root)return;
 const top=root.scrollTop,near=root.scrollHeight-top-root.clientHeight<120;
 root.querySelectorAll(':scope > .day,:scope > [data-community-message],:scope > [data-community-poll],:scope > [data-community-page],:scope > .community-empty-chat').forEach(el=>el.remove());
 root.insertAdjacentHTML('beforeend',communityPageButtons('older')+communityPageRows()+communityPageButtons('newer'));
 root.scrollTop=near?root.scrollHeight:top;
 document.dispatchEvent(new Event('bg-community-timeline-changed'));
}
async function loadCommunityPage(direction){
 const c=activeCommunity,root=$('communityTimeline'),rows=communityPosts.filter(m=>!m.pinnedContext);
 if(!c||!root||!rows.length||communityPageBusy)return;
 const edge=direction==='older'?rows[0]:rows.at(-1),request=communityOpenSeq,ascending=direction!=='older';
 communityPageBusy=true;
 try{
  const op=ascending?'gt':'lt',filter='created_at.'+op+'.'+edge.created_at+',and(created_at.eq.'+edge.created_at+',id.'+op+'.'+edge.id+')';
  const {data,error}=await sb.from('messages').select('*').eq('community_id',c.id).or(filter).order('created_at',{ascending}).order('id',{ascending}).limit(250);
  if(error)throw error;if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(c.id))return;
  const before=root.scrollHeight,top=root.scrollTop,byId=new Map(communityPosts.map(m=>[String(m.id),m]));
  for(const m of data||[])byId.set(String(m.id),m);
  communityPosts=[...byId.values()].sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||String(a.id).localeCompare(String(b.id),undefined,{numeric:true}));
  if(ascending)communityHasNewer=(data||[]).length===250;else communityHasOlder=(data||[]).length===250;
  root.querySelectorAll(':scope > .day,:scope > [data-community-message],:scope > [data-community-poll],:scope > [data-community-page],:scope > .community-empty-chat').forEach(el=>el.remove());
  root.insertAdjacentHTML('beforeend',communityPageButtons('older')+communityPageRows()+communityPageButtons('newer'));
  root.scrollTop=ascending?top:top+root.scrollHeight-before;
  void refreshSignedMediaUrls(data||[]).catch(()=>{});
  document.dispatchEvent(new Event('bg-community-timeline-changed'));
 }catch(error){toast(friendlyUserError(error,'загрузить сообщения'))}
 finally{communityPageBusy=false}
}
function communityPageButtons(direction){
 const show=direction==='older'?communityHasOlder:communityHasNewer;
 return show?'<button type="button" class="load-older" data-community-page="'+direction+'">'+(direction==='older'?'Предыдущие сообщения':'Следующие сообщения ↓')+'</button>':'';
}
async function openCommunity(id){
 communityPostViewObserver?.disconnect();communityPostViewObserver=null;activeCommentMediaSender=null;
  if(activeTab!=='communities'){activeTab='communities';document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab==='communities'));$('layout').classList.add('hidden');$('screen').classList.remove('hidden');if(typeof moveNavBubble==='function')moveNavBubble('communities')}
  $('app').classList.add('conversation-mode');
  communityCommentsSeq++;
  const sameCommunity=String(activeCommunity?.id)===String(id);
  if(selectedMessageScope&&selectedMessageScope!=='community:'+String(id)){selectedMessageIds.clear();selectedMessageScope=''}
  if(activeCommunity?.id&&$('communityComposer'))BobikDrafts.write(user?.id,'community:'+activeCommunity.id,$('communityComposer').value);
  const sameDraft=String(communityDraftCommunityId)===String(id),request=++communityOpenSeq,draft=sameDraft?($('communityComposer')?.value??BobikDrafts.read(user?.id,'community:'+id)):BobikDrafts.read(user?.id,'community:'+id);
  if(!sameCommunity)stopCommunityPresence();
  if(!sameDraft){communityComposerDraft='';communityDraftCommunityId=String(id)}
  $('screen').classList.add('community-screen');$('screen').innerHTML='<div class="loading-row"><i></i><span>Открываем сообщество</span></div>';
  let communityResult,memberResult,postResult,pollResult;
  try{
   if(sameCommunity){communityResult={data:activeCommunity,error:null};memberResult={data:communityMembers,error:null};postResult={data:communityPosts.slice().reverse(),error:null};pollResult={data:communityPolls,error:null}}
   else [communityResult,memberResult,postResult,pollResult]=await Promise.all([
    sb.from('communities').select('*').eq('id',id).single(),
    sb.from('community_members').select('user_id,role,muted_until,notifications_muted_until,banned').eq('community_id',id),
    loadCommunityTimelinePage(id),
    Promise.resolve(sb.from('community_polls').select('*').eq('community_id',id).order('created_at',{ascending:false}))
      .catch(error=>({data:[],error}))
   ]);
  }catch(error){if(request!==communityOpenSeq)return;const message=friendlyUserError(error,'загрузить сообщество');console.error('Community open failed:',error);toast(message);showCommunityOpenError(id,message);return}
  if(request!==communityOpenSeq)return;
  if(communityResult.error){const message=friendlyUserError(communityResult.error,'загрузить сообщество');toast(message);showCommunityOpenError(id,message);return}
 let c=sameCommunity?activeCommunity:communityResult.data;if(!sameCommunity){try{c=await signCommunityAssets(c)}catch(error){console.warn('Community image signing failed:',error?.message||error)}}if(request!==communityOpenSeq)return;activeCommunity=c;
  if(memberResult.error){const message=friendlyUserError(memberResult.error,'загрузить участников');toast(message);showCommunityOpenError(id,message);return}
  if(postResult.error){const message=friendlyUserError(postResult.error,'загрузить сообщения');toast(message);showCommunityOpenError(id,message);return}
  if(pollResult.error){console.warn('Community polls unavailable:',pollResult.error?.message||pollResult.error);pollResult={data:[],error:null}}
  communityMembers=(memberResult.data||[]).filter(m=>!m.banned);
 const my=communityMembers.find(m=>String(m.user_id)===String(user.id)),joined=!!my&&!my.banned,admin=['owner','admin'].includes(my?.role);
 if(!sameCommunity){
  communityHasOlder=!!postResult.fromRead||(postResult.data||[]).length===250;
  const latest=communityLastMessages.get(String(id)),edge=postResult.data?.at(-1);
  communityHasNewer=!!postResult.fromRead&&(postResult.data||[]).length===250&&Date.parse(edge?.created_at||'')<Date.parse(latest?.created_at||'');
 }
 communityPosts=postResult.fromRead?(postResult.data||[]):(postResult.data||[]).reverse();const mediaRefresh=refreshSignedMediaUrls(communityPosts);communityPolls=pollResult.data||[];
  const memberIds=[...new Set(communityMembers.map(m=>m.user_id))];
 if(!sameCommunity||!memberIds.length)communityProfileMap={};
 const memberProfilesPromise=memberIds.length&&!sameCommunity?(async()=>{
  try{
   const {data,error}=await sb.from('public_profiles').select('id,name,username,avatar_url,badge').in('id',memberIds);if(error)throw error;
   return await signProfileRows(data||[]);
  }catch(error){console.warn('Community member profiles unavailable:',error?.message||error);return []}
 })():Promise.resolve([]);
 const pollResultsPromise=loadCommunityPollResults(communityPolls);
 const canWrite=joined&&(c.kind==='group'||admin),key='community:'+String(id);
const pollHtml='',postsHtml=communityPageRows();
 if(!joined){
  $('screen').classList.remove('community-screen');
 $('screen').innerHTML='<div class="community-preview-page"><button class="btn ghost" id="communityBack"></button><div class="community-preview-card"><div class="community-preview-cover">'+(c.banner_url?'<img src="'+esc(httpUrl(c.banner_url))+'" alt="">':'')+'</div><div class="community-preview-avatar">'+(c.avatar_url?avatar(c.avatar_url,c.title):icon(c.kind==='channel'?'channel':'group'))+'</div><div class="community-preview-info"><span class="eyebrow">'+(c.kind==='channel'?'КАНАЛ':'ГРУППА')+' · '+(c.is_public?'ПУБЛИЧНОЕ':'ПРИВАТНОЕ')+'</span><h2>'+esc(c.title)+'</h2>'+usernameCard(c.username)+descriptionMarkup(c.description,'Описание пока не добавлено')+'<small>'+bgMembers(communityMembers.length)+'</small><button type="button" class="btn primary community-join-centered" id="communityJoin">Вступить</button></div></div></div>';
   $('communityBack').innerHTML=icon('back')+' '+(communityReturnTab==='chats'?'Чаты':communityReturnTab==='profile'?'Профиль':'Сообщества');if(!c.avatar_url){const previewAvatar=$('screen').querySelector('.community-preview-avatar');if(previewAvatar)previewAvatar.innerHTML=icon(c.kind==='channel'?'channel':'group')}$('communityBack').onclick=returnFromCommunity;
  $('communityJoin').onclick=async()=>{const {error}=await sb.rpc('join_community',{p_community:id});if(error)toast(error.message);else await openCommunity(id)};
  return;
 }
 $('screen').classList.add('community-screen');
 $('screen').innerHTML='<div class="community-conversation '+(c.kind==='channel'?'channel-view':'group-view')+'">'+
  '<header class="community-chat-header"><button class="iconbtn mobileBack" id="communityBack" aria-label="Назад">'+icon('back')+'</button><button type="button" class="community-chat-main" id="communityMain"><span class="community-chat-avatar">'+(c.avatar_url?avatar(c.avatar_url,c.title):avatar('builtin:dog',c.title))+'</span><span class="community-chat-title"><b>'+esc(c.title)+'</b><small>'+(c.kind==='channel'?'Канал':bgMembers(communityMembers.length))+'</small></span></button><button type="button" class="iconbtn community-more" id="communityMore" aria-label="Меню">'+icon('more')+'</button></header>'+
  '<div class="community-chat-subline"><span class="community-kind-tag">'+(c.kind==='channel'?'КАНАЛ':'ГРУППА')+'</span><span>'+esc(c.username?'@'+c.username:'')+'</span></div>'+
  '<div class="pinned-message hidden" id="communityPinned"></div>'+
  '<div class="community-timeline" id="communityTimeline">'+
   (c.kind==='channel'?'<div class="channel-welcome">':'<div class="group-welcome">')+(c.banner_url?'<img src="'+esc(httpUrl(c.banner_url))+'" alt="">':'')+'<b>'+esc(c.title)+'</b><small>'+(c.kind==='channel'?'Публикации канала':'История беседы')+'</small></div>'+
   communityPageButtons('older')+postsHtml+communityPageButtons('newer')+(postsHtml||pollHtml?'':'<div class="community-empty-chat"><span>🐶</span><b>Пока тихо</b><small>Начни разговор первым.</small></div>')+
  '</div>'+
  '<div class="message-selection-bar hidden" id="communityMessageSelectionBar"></div>'+
  (canWrite?'<div class="community-composer">'+
   '<div class="composebox"><button type="button" class="attach composer-attach" id="communityAttach" aria-label="Вложения"><svg viewBox="0 0 24 24"><path d="m9 12.5 6.2-6.2a3.5 3.5 0 0 1 5 5L10 21.5a5.5 5.5 0 0 1-7.8-7.8L12.8 3.1"/></svg></button><textarea id="communityComposer" rows="1" placeholder="'+(c.kind==='channel'?'Написать публикацию…':'Сообщение…')+'"></textarea><span class="compose-action-slot"><button type="button" class="btn primary community-send compose-send-action" id="communitySend" aria-label="Отправить">'+icon('send')+'</button><button type="button" class="voice-button compose-voice-action" id="communityVoiceBtn" aria-label="Записать голосовое сообщение"><svg viewBox="0 0 24 24"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V22M9 22h6"/></svg></button></span></div>'+
   '<input type="file" id="communityFile" hidden multiple accept="image/*,video/*"><input type="file" id="communityMusicInput" hidden multiple accept="audio/*"><input type="file" id="communityDocumentInput" hidden multiple>'+
  '</div>':'')+
 '</div>';
 renderPinnedMessage('communityPinned',key,communityPosts);renderCommunitySelectionUI();renderReplyComposer(key);
 void memberProfilesPromise.then(rows=>{
  if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(id)||!rows.length)return;
  for(const p of rows)communityProfileMap[String(p.id)]=p;
  for(const p of communityPolls){const node=document.querySelector('[data-community-poll="'+CSS.escape(String(p.id))+'"]');if(node)node.outerHTML=communityPollHtml(p,communityPollResultCache.get(String(p.id))?.data||[])}
  for(const m of communityPosts)if(m.author_mode!=='community')refreshCommunityPost(m,c);
 });
 if(joined)void refreshCommunityPinnedContext(id,request);
 $('communityMessageSelectionBar').onclick=async e=>{await handleMessageSelectionAction(e,key,communityPosts)};
 void pollResultsPromise.then(results=>{if(request!==communityOpenSeq||String(activeCommunity?.id)!==String(id))return;communityPolls.forEach((p,index)=>{const card=document.querySelector('[data-community-poll="'+CSS.escape(String(p.id))+'"]');if(card)card.outerHTML=communityPollHtml(p,results[index]?.data||[])})}).catch(error=>{if(request===communityOpenSeq)toast(friendlyUserError(error,'загрузить результаты опроса'))});
 $('communityBack').onclick=returnFromCommunity;
 $('communityMore').onclick=()=>openCommunityMenu(c,admin,joined);
 if($('communityEdit')){$('communityEdit').classList.toggle('hidden',!admin);$('communityEdit').onclick=()=>manageCommunityDialog(c,communityMembers)}
 const openInfo=()=>openCommunityProfile(c,communityMembers,admin);
 const infoTitle=$('communityMain');if(infoTitle)infoTitle.onclick=openInfo;
 if(canWrite){
  $('communityAttach').onclick=()=>openAttachmentMenu('community');
  $('communitySend').onclick=sendCommunityText;
  $('communityComposer').value=draft;communityComposerDraft=draft;communityDraftCommunityId=String(id);const updateCommunityComposerControls=()=>{communityComposerDraft=$('communityComposer').value;communityDraftCommunityId=String(id);const hasText=!!communityComposerDraft.trim(),send=$('communitySend'),voice=$('communityVoiceBtn'),recording=recorderInstance?.state==='recording'&&recorderTarget?.type==='community'&&String(recorderTarget.id)===String(id);send.dataset.empty=hasText?'0':'1';send.classList.toggle('composer-action-active',hasText&&!recording);voice.classList.toggle('composer-action-active',!hasText||recording)};$('communityComposer').oninput=updateCommunityComposerControls;updateCommunityComposerControls();
  $('communityComposer').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendCommunityText()}});$('communityComposer').addEventListener('input',publishCommunityTyping);
  $('communityVoiceBtn').onclick=()=>toggleVoiceRecording('community');
  $('communityFile').onchange=()=>{openMediaPreview([...$('communityFile').files],'community');$('communityFile').value=''};
  $('communityMusicInput').onchange=()=>{openMediaPreview([...$('communityMusicInput').files],'community','music');$('communityMusicInput').value=''};
  $('communityDocumentInput').onchange=()=>{openMediaPreview([...$('communityDocumentInput').files],'community','document');$('communityDocumentInput').value=''};
 }
 $('screen').onclick=async e=>{
  const page=e.target.closest('[data-community-page]');if(page){await loadCommunityPage(page.dataset.communityPage);return}const reply=e.target.closest('[data-reply-jump]');if(reply){void revealChatMessage(reply.dataset.replyJump,'community');return}
  const jump=e.target.closest('[data-jump-pin]');if(jump){void revealChatMessage(jump.dataset.jumpPin,'community');return}
   const unpin=e.target.closest('[data-unpin-key]');if(unpin){await setPinnedMessage(key,null);renderPinnedMessage('communityPinned',key,communityPosts);return}
   const closePoll=e.target.closest('[data-close-community-poll]');if(closePoll){const poll=communityPolls.find(x=>String(x.id)===String(closePoll.dataset.closeCommunityPoll));if(!poll)return;closePoll.disabled=true;const {data:closedAt,error}=await sb.rpc('close_community_poll',{p_poll:poll.id});if(error||!closedAt){closePoll.disabled=false;toast(friendlyUserError(error||new Error('Сервер не подтвердил закрытие опроса.'),'закрыть опрос'));return}poll.closes_at=closedAt;await refreshCommunityPoll(poll.id,true);return}
  const vote=e.target.closest('[data-vote]');if(vote){await voteCommunityPoll(vote.dataset.poll,vote.dataset.vote);return}
  const comments=e.target.closest('[data-comments]');if(comments){await openComments(id,Number(comments.dataset.comments));return}
  const postMenu=e.target.closest('[data-community-post-menu]');
  if(postMenu){const m=communityPosts.find(x=>String(x.id)===String(postMenu.dataset.communityPostMenu));if(m)openCommunityMessageActions(m,c,admin,id);return}
   const react=e.target.closest('[data-post-react]');if(react){const m=communityPosts.find(x=>String(x.id)===String(react.dataset.postReact));if(!m)return;await saveReactionToggle(m,react.dataset.emoji,()=>refreshCommunityPost(m,c));return}
  const contactButton=e.target.closest('[data-open-contact]');if(contactButton){const node=contactButton.closest('[data-community-message]'),message=communityPosts.find(item=>String(item.id)===String(node?.dataset.communityMessage));await openSharedContactMessage(contactButton,message);return}
  const messageNode=e.target.closest('[data-community-message]');
  if(messageNode&&!e.target.closest('button,a,input,textarea,select,audio,video')){
   const m=communityPosts.find(item=>String(item.id)===String(messageNode.dataset.communityMessage));if(!m)return;
   if(selectedMessageScope===key&&selectedMessageIds.size)toggleScopedMessageSelection(m.id,key);else openCommunityMessageActions(m,c,admin,id,messageNode);
   return;
  }
  const act=e.target.closest('[data-community-act]');if(!act)return;
  const m=communityPosts.find(x=>String(x.id)===String(act.dataset.postId));if(!m)return;
  if(act.dataset.communityAct==='pin'){await setPinnedMessage(key,m.id);renderPinnedMessage('communityPinned',key,communityPosts);return}
   if(act.dataset.communityAct==='edit'){const body=await openCustomText('Изменить сообщение','Обновлённый текст увидят участники.',m.body||'','Текст сообщения');if(body!==null){const {data,error}=await sb.from('messages').update({body}).eq('id',m.id).select('*').single();if(error)toast(error.message);else refreshCommunityPost(data,c)}return}
   if(act.dataset.communityAct==='delete'){if(await openCustomConfirm('Удалить сообщение?','Сообщение и вложение будут удалены из истории.','Удалить'))await deleteMessagePermanently(m);return}
 };
 connectCommunityPresence(id,c,communityMembers);const timeline=$('communityTimeline');if(timeline){timeline.dataset.wallpaper=settings.wallpaper||'bobik';document.dispatchEvent(new Event('bg-community-timeline-ready'));observeCommunityPostViews(timeline,c,request);void loadCommunityPostViewCounts(c,communityPosts.slice(),request,timeline)}bindCustomMediaPlayers(timeline);observeConversationGeometry();void mediaRefresh.then(()=>{if(activeCommunity?.id!==id)return;for(const m of communityPosts){const media=document.querySelector('[data-community-message="'+CSS.escape(String(m.id))+'"] img,[data-community-message="'+CSS.escape(String(m.id))+'"] video,[data-community-message="'+CSS.escape(String(m.id))+'"] audio');if(media&&m.file_url&&media.src!==m.file_url)media.src=m.file_url}}).catch(error=>console.warn('Community media refresh failed:',error?.message||error));
}


function openCommunityMessageActions(m,c,admin,communityId,anchorTarget=null){
 const mine=String(m.sender)===String(user.id),anchor=anchorTarget?.closest('[data-community-message]')||document.querySelector('[data-community-message="'+CSS.escape(String(m.id))+'"]');if(!anchor)return;
 const reactions=communityAllowedReactions(c).map(x=>'<button type="button" data-pop-action="react" data-value="'+esc(x)+'">'+esc(x)+'</button>').join('');
 const action=(key,label,ic)=>'<button type="button" data-pop-action="'+key+'">'+icon(ic)+' '+label+'</button>';
 const isPinned=String(settings.pinnedMessages?.['community:'+String(communityId)]||'')===String(m.id);
  openGlassPopover(anchor,'<div class="popover-reactions">'+reactions+'</div>'+action('reply','Ответить','chat')+action('pin',isPinned?'Открепить':'Закрепить',isPinned?'pinFilled':'pin')+action('copy','Копировать','text')+action('forward','Переслать','send')+(mine?action('edit','Изменить','edit')+action('delete','Удалить','close'):''),async(key,value)=>{
   if(key==='react'){await saveReactionToggle(m,value,()=>refreshCommunityPost(m,c));return}
   if(key==='reply'){beginMessageReply(m,'community:'+String(communityId));return}
  if(key==='pin'){const key='community:'+String(communityId);await setPinnedMessage(key,isPinned?null:m.id);renderPinnedMessage('communityPinned',key,communityPosts);return}
  if(key==='copy'){const copied=await copyTextWithFallback(messageCopyText(m));toast(copied?'Скопировано':'Не удалось скопировать');return}
   if(key==='forward'){openForwardChooser(m);return}
   if(key==='edit'&&mine){const body=await openCustomText('Изменить публикацию','Обновлённый текст увидят участники.',m.body||'','Текст');if(body!==null){const {data,error}=await sb.from('messages').update({body}).eq('id',m.id).select('*').single();if(error)toast(error.message);else refreshCommunityPost(data,c)}return}
   if(key==='delete'&&(mine||admin)&&await openCustomConfirm('Удалить публикацию?','Публикация и вложение будут удалены из истории.','Удалить'))await deleteMessagePermanently(m)
 });
}

function openCommunityProfile(c,members,admin,options={}){
 const banner=httpUrl(c.banner_url),rows=(members||[]).map(m=>{
  const p=communityProfileMap[String(m.user_id)]||(String(m.user_id)===String(user.id)?profile:null),name=String(m.user_id)===String(user.id)?'Ты':p?.name||'Участник';
  return '<button type="button" class="community-profile-member" data-profile-member="'+esc(m.user_id)+'"><span class="avatar">'+avatar(p?.avatar_url,name)+'</span><span><b>'+esc(name)+'</b><small>'+esc(m.role==='owner'?'Владелец':m.role==='admin'?'Администратор':'Участник')+'</small></span></button>';
 }).join('');
 const html='<section class="direct-info-card"><div class="direct-info-hero person-profile-hero"><div class="person-profile-banner">'+(banner?'<img src="'+esc(banner)+'" alt="Баннер сообщества">':'')+'</div><div class="person-profile-identity"><div class="direct-info-avatar">'+avatar(c.avatar_url,c.title)+'</div><h2>'+esc(c.title)+'</h2><small>'+esc((c.kind==='channel'?'Канал':'Группа')+' · '+bgMembers(members.length))+'</small>'+usernameCard(c.username)+descriptionMarkup(c.description,'Описание пока не добавлено')+'</div></div></section>'+
  '<div class="community-profile-section"><b>Участники</b><span>'+members.length+'</span></div><div class="community-profile-members">'+rows+'</div>'+(admin?'<button class="btn" id="communityDetailsEdit">'+icon('edit')+' Настроить сообщество</button>':'');
 const content=openFullPage('community-profile-'+c.id,'Информация о сообществе',html,options);if(!content)return;
 const menu=document.createElement('button');menu.type='button';menu.className='iconbtn';menu.id='communityDetailsMenu';menu.setAttribute('aria-label','Меню');menu.innerHTML=icon('more');
 content.parentElement.querySelector('.full-page-header').append(menu);menu.onclick=()=>openCommunityMenu(c,admin,true);
 if($('communityDetailsEdit'))$('communityDetailsEdit').onclick=()=>manageCommunityDialog(c,members);
 content.querySelectorAll('[data-profile-member]').forEach(el=>el.onclick=()=>void openPublicProfileCard(el.dataset.profileMember));
}

function openCommunityMenu(c,admin,joined){
 const self=communityMembers.find(m=>String(m.user_id)===String(user.id)),muted=!!self?.notifications_muted_until&&new Date(self.notifications_muted_until)>new Date(),anchor=$('communityDetailsMenu')||$('communityMore');
 const action=(key,label,ic,cls='')=>'<button class="'+cls+'" type="button" data-pop-action="'+key+'">'+icon(ic)+' '+label+'</button>';
  let html=joined?action('notifications','Уведомления','bell')+action('search','Найти сообщение','search')+action('leave','Покинуть сообщество','close','danger'):action('join','Вступить','group');
 if(admin)html+=action('invite','Создать ссылку приглашения','send')+action('manage','Настроить сообщество','settings');
 if(c.myRole==='owner')html+=action('delete','Удалить сообщество','close','danger');
 openGlassPopover(anchor,html,async(key)=>{
   if(key==='notifications'){openCommunityNotificationSettings(c,self,muted);return}
  if(key==='search'){const q=await openCustomText('Поиск сообщений','Найти текст в загруженной истории.','','Слово или фраза');if(q){const found=communityPosts.find(m=>(m.body||'').toLowerCase().includes(q.toLowerCase()));if(found)document.querySelector('[data-community-message="'+CSS.escape(String(found.id))+'"]')?.scrollIntoView({behavior:'smooth',block:'center'});else toast('В загруженной истории ничего не найдено')}return}
  if(key==='delete'&&c.myRole==='owner'&&await openCustomConfirm('Удалить сообщество?','Сообщество будет удалено у всех участников.','Удалить')){const {data:removed,error}=await sb.from('communities').delete().eq('id',c.id).select('id').maybeSingle();if(error||!removed)toast(friendlyUserError(error||new Error('Сообщество не удалено: возможно, нет прав владельца.'),'удалить сообщество'));else{activeCommunity=null;await loadCommunities(true);renderCommunities()}return}
  if(key==='manage'){manageCommunityDialog(c,communityMembers);return}
  if(key==='invite'){await createCommunityInvite(c);return}
  if(key==='leave'&&await openCustomConfirm('Покинуть сообщество?','Ты сможешь вернуться по приглашению.','Покинуть')){const {data:removed,error}=await sb.from('community_members').delete().eq('community_id',c.id).eq('user_id',user.id).select('user_id').maybeSingle();if(error||!removed)toast(friendlyUserError(error||new Error('Не удалось покинуть сообщество: участие уже изменилось.'),'покинуть сообщество'));else{activeCommunity=null;await loadCommunities(true);renderCommunities()}return}
  if(key==='join'){const {error}=await sb.rpc('join_community',{p_community:c.id});if(error)toast(friendlyUserError(error,'вступить в сообщество'));else{await loadCommunities(true);activeCommunity=null;await openCommunity(c.id)}}
 });
}
function openCommunityNotificationSettings(c,self,muted){
 const options=[['on','Включены',null],['1','На 1 час',1],['8','На 8 часов',8],['24','На сутки',24],['forever','Пока не включу',87600]],active=!muted?'on':(new Date(self.notifications_muted_until)-Date.now()>3000*86400000?'forever':'');
 openModal('<div class="dialog-head"><div><span class="eyebrow">УВЕДОМЛЕНИЯ</span><h3>'+esc(c.title)+'</h3></div><button class="iconbtn" id="communityNotifyClose" aria-label="Закрыть">'+icon('close')+'</button></div><p class="muted small">Настройка действует только для этого чата.</p><div class="notification-options">'+options.map(([key,label])=>'<button type="button" class="notification-option '+(key===active?'selected':'')+'" data-notify-hours="'+key+'"><span>'+esc(label)+'</span>'+icon(key===active?'check':'next',16)+'</button>').join('')+'</div>');
 $('communityNotifyClose').onclick=closeModal;$('modalContent').onclick=async e=>{const button=e.target.closest('[data-notify-hours]');if(!button)return;button.disabled=true;const value=button.dataset.notifyHours,hours=options.find(x=>x[0]===value)?.[2],until=hours===null?null:new Date(Date.now()+hours*3600000).toISOString(),{data:savedUntil,error}=await sb.rpc('set_community_notification_mute',{p_community_id:c.id,p_muted_until:until});if(error){button.disabled=false;toast(friendlyUserError(error,'изменить уведомления'));return}if(self)self.notifications_muted_until=savedUntil;closeModal();toast(savedUntil?'Уведомления временно выключены':'Уведомления включены')};
}
async function createCommunityInvite(c){
 const value=await openCustomText('Срок приглашения','Укажи число дней. 0 — без срока.','7','Число дней');
 if(value===null)return;const days=Number(value);if(!Number.isInteger(days)||days<0||days>3650){toast('Укажи число от 0 до 3650.');return}
 const {data,error}=await sb.from('community_invites').insert({community_id:c.id,created_by:user.id,expires_at:days>0?new Date(Date.now()+days*86400000).toISOString():null}).select('token').single();
 if(error){toast(error.message);return}
 const link=location.origin+location.pathname+'?invite='+data.token;
 try{await navigator.clipboard.writeText(link);toast('Приглашение скопировано')}catch(_){openModal('<div class="dialog-head"><h3>Ссылка-приглашение</h3><button class="iconbtn" id="inviteLinkClose">×</button></div><input class="field" readonly value="'+esc(link)+'">');$('inviteLinkClose').onclick=closeModal}
}

async function openPublicProfileCard(uid,options={}){
 const id=String(uid||'');if(!id)return;
 const content=openFullPage('public-profile-'+id,'Профиль','<div class="chat-loading"><span></span><b>Загружаем профиль…</b></div>',options);
 if(!content)return;
 const render=person=>{
  if(!content.isConnected||fullPage?.content!==content)return;
  const own=id===String(user?.id);
  content.innerHTML='<section class="direct-info-card">'+personProfileHero(person)+'<div class="direct-info-actions"><button class="btn primary" data-profile-message>'+icon(own?'edit':'chat')+(own?' Редактировать профиль':' Написать')+'</button></div></section>';
  content.querySelector('[data-profile-message]').onclick=()=>{finishFullPage();if(own)void editProfile();else void startChat(id)};
 };
 const cached=(id===String(user?.id)?profile:null)||communityProfileMap[id]||people.find(p=>String(p.id)===id);
 if(cached)render(cached);
 try{
  const {data,error}=await sb.from('public_profiles').select('id,name,username,bio,avatar_url,banner_url,badge,channel').eq('id',id).maybeSingle();
  if(error||!data)throw error||new Error('Профиль не найден');
  render(await signProfileMedia(data));
 }catch(error){
  if(!cached&&content.isConnected)content.innerHTML='<div class="chat-loading"><b>Профиль недоступен</b><button class="btn" type="button" data-profile-retry>Повторить</button></div>';
  content.querySelector('[data-profile-retry]')?.addEventListener('click',()=>{finishFullPage();void openPublicProfileCard(id)});
 }
}
async function openComments(id,post){
 const request=++communityCommentsSeq;
 let postData=communityPosts.find(m=>String(m.id)===String(post));const community=activeCommunity;
 const screen=$('screen'),communityView=screen.firstElementChild;
 if(communityView?.classList.contains('community-conversation')){communityCommentReturnState={id:String(id),node:communityView,onClick:screen.onclick,scrollTop:$('communityTimeline')?.scrollTop||0};communityView.remove()}
  const restoreCommunity=()=>{const state=communityCommentReturnState;if(state&&state.id===String(id)&&String(activeCommunity?.id)===String(id)){communityCommentsSeq++;activeCommentMediaSender=null;screen.replaceChildren(state.node);screen.onclick=state.onClick;screen.classList.add('community-screen');renderPinnedMessage('communityPinned','community:'+String(id),communityPosts);const timeline=$('communityTimeline');if(timeline){for(const message of communityPosts){const old=timeline.querySelector('[data-community-message="'+CSS.escape(String(message.id))+'"]');if(old)old.outerHTML=communityPostHtml(message,activeCommunity)}bindCustomMediaPlayers(timeline);timeline.scrollTop=state.scrollTop;observeCommunityPostViews(timeline,activeCommunity,communityOpenSeq);void loadCommunityPostViewCounts(activeCommunity,communityPosts.slice(),communityOpenSeq,timeline)}communityCommentReturnState=null;observeConversationGeometry()}else void openCommunity(id)};
 screen.classList.add('community-screen');
 $('screen').innerHTML='<div class="comments-page"><header class="comments-page-head"><button class="iconbtn" id="commentsBack" aria-label="Назад">'+icon('back')+'</button><div><b>Комментарии</b><small>Загружаем…</small></div></header><div class="comments-page-list"><div class="loading-row"><i></i><span>Загружаем обсуждение</span></div></div><button class="comments-jump hidden" type="button" data-comments-jump aria-label="К новым комментариям">'+icon('chevronDown')+'</button><div class="comments-page-compose"><div class="comments-reply-bar hidden" id="commentReplyBar"></div><div class="comments-compose-row"><button type="button" class="iconbtn" id="commentAttach" aria-label="Прикрепить файл">'+icon('plus')+'</button><textarea class="field" id="commentText" rows="1" placeholder="Написать комментарий…"></textarea><button class="btn primary" id="sendComment" aria-label="Отправить">'+icon('send')+'</button></div><input type="file" id="commentFile" hidden multiple></div></div>';
 $('commentsBack').onclick=restoreCommunity;observeConversationGeometry();
 if(!postData){try{const result=await sb.from('messages').select('*').eq('id',post).eq('community_id',id).maybeSingle();if(request!==communityCommentsSeq||String(activeCommunity?.id)!==String(id))return;if(!result.error&&result.data){postData=result.data;communityPosts.push(postData);communityPosts.sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||String(a.id).localeCompare(String(b.id)))}}catch(error){console.warn('Channel post load for comments failed:',error?.message||error)}}
 const postMediaPromise=postData?.file_url?refreshSignedMediaUrls([postData]).catch(error=>console.warn('Channel post media refresh failed:',error?.message||error)):Promise.resolve();
 if(request!==communityCommentsSeq||String(activeCommunity?.id)!==String(id))return;
  const cacheKey=String(id)+':'+String(post),cached=communityCommentCache.get(cacheKey);let data,profiles,replyToComment=null;
  const showCommentLoadError=error=>{const list=document.querySelector('.comments-page-list');if(list){list.innerHTML='<div class="editor-empty"><b>Не удалось загрузить обсуждение</b><button class="btn" type="button" id="commentsRetry">Повторить</button></div>';const retry=$('commentsRetry');if(retry)retry.onclick=()=>void openComments(id,post)}toast(friendlyUserError(error,'загрузить комментарии'))};
 if(cached&&Date.now()-cached.at<30000){data=cached.data;profiles=cached.profiles}
 else{
   let result;try{result=await sb.from('community_comments').select('id,community_id,post_id,sender,body,created_at,deleted,kind,file_url,file_name,file_mime,file_size,file_path,reactions,edited_at,reply_to').eq('community_id',id).eq('post_id',post).order('created_at').limit(250)}catch(error){if(request===communityCommentsSeq&&String(activeCommunity?.id)===String(id))showCommentLoadError(error);return}
  if(request!==communityCommentsSeq||String(activeCommunity?.id)!==String(id))return;
   if(result.error){showCommentLoadError(result.error);return}data=result.data||[];try{await refreshSignedMediaUrls(data)}catch(error){console.warn('Comment media signing failed:',error?.message||error)}const ids=[...new Set(data.map(c=>c.sender))];profiles={};
    if(ids.length){let profileResult;try{profileResult=await sb.from('public_profiles').select('id,name,username,avatar_url,badge').in('id',ids)}catch(error){if(request===communityCommentsSeq&&String(activeCommunity?.id)===String(id))showCommentLoadError(error);return}const {data:rows,error:profileError}=profileResult;if(request!==communityCommentsSeq||String(activeCommunity?.id)!==String(id))return;if(profileError){showCommentLoadError(profileError);return}try{for(const p of await signProfileRows(rows||[]))profiles[String(p.id)]=p}catch(error){console.warn('Comment avatar signing failed:',error?.message||error);for(const p of rows||[])profiles[String(p.id)]=p}}
  communityCommentCache.set(cacheKey,{at:Date.now(),data,profiles});
 }
 if(request!==communityCommentsSeq||String(activeCommunity?.id)!==String(id))return;
 const rowHtml=c=>{const own=String(c.sender)===String(user.id),p=profiles[String(c.sender)]||{},name=own?profile?.name||'Ты':p.name||'Участник',pic=own?profile?.avatar_url:p.avatar_url,parent=(data||[]).find(item=>String(item.id)===String(c.reply_to)),content=c.deleted?'<span class="muted">Комментарий удалён</span>':renderBody(c),allowedReactions=communityAllowedReactions(community),reactions=Object.entries(c.reactions||{}).filter(([emoji,ids])=>allowedReactions.includes(emoji)&&Array.isArray(ids)&&ids.length).map(([emoji,ids])=>'<button type="button" class="reaction'+(ids.map(String).includes(String(user.id))?' is-own':'')+'" data-comment-react="'+esc(c.id)+'" data-emoji="'+esc(emoji)+'" aria-pressed="'+ids.map(String).includes(String(user.id))+'">'+esc(emoji)+' '+ids.length+'</button>').join('');return '<article class="comment-page-row'+(own?' is-own':'')+(c.deleted?' is-deleted':'')+'" data-comment-id="'+esc(c.id)+'">'+(!own?'<button type="button" class="comment-avatar" data-comment-user="'+esc(c.sender)+'" aria-label="Профиль '+esc(name)+'">'+avatar(pic,name)+'</button>':'')+'<div class="comment-page-bubble"><div class="comment-page-head"><button type="button" class="comment-author" data-comment-user="'+esc(c.sender)+'"><b>'+esc(name)+' '+esc(p.badge||'')+'</b>'+(p.username?'<small>@'+esc(p.username)+'</small>':'')+'</button><button type="button" class="comment-more" data-comment-menu="'+esc(c.id)+'" aria-label="Действия с комментарием">'+icon('more',16)+'</button></div>'+(parent?'<button type="button" class="comment-reply-quote" data-comment-jump="'+esc(parent.id)+'"><b>'+esc(profiles[String(parent.sender)]?.name||'Ответ')+'</b><span>'+esc(parent.body||kindLabel(parent.kind))+'</span></button>':'')+'<div class="comment-page-content">'+content+'</div><div class="comment-page-meta">'+(c.edited_at?'<span class="edited-label">изменено</span>':'')+'<time>'+time(c.created_at)+'</time></div>'+(reactions?'<div class="comment-reactions">'+reactions+'</div>':'')+'</div></article>'};
 let lastCommentDay=postData?.created_at?messageDateLabel(postData.created_at):'';const postLabel=postData?.created_at?messageDateLabel(postData.created_at):'';
 const postHtml=postData?'<div class="day glass-date">'+esc(postLabel)+'</div>'+communityPostHtml(postData,community,{showComments:false}):'<div class="comments-post-unavailable">Публикация канала больше недоступна.</div>';
 const rowsHtml=(data||[]).map(comment=>{const label=messageDateLabel(comment.created_at),separator=label!==lastCommentDay?'<div class="day glass-date">'+esc(label)+'</div>':'';lastCommentDay=label;return separator+rowHtml(comment)}).join('')||'<div class="editor-empty">Комментариев пока нет. Начни обсуждение первым!</div>';
  $('screen').innerHTML='<div class="comments-page"><header class="comments-page-head"><button class="iconbtn" id="commentsBack" aria-label="Назад">'+icon('back')+'</button><div><b>Комментарии</b><small>'+(data||[]).length+' сообщений</small></div></header>'+
 '<div class="comments-page-list wallpaper">'+postHtml+rowsHtml+'</div><button class="comments-jump hidden" type="button" data-comments-jump aria-label="К новым комментариям">'+icon('chevronDown')+'</button>'+
  '<div class="comments-page-compose"><div class="comments-reply-bar hidden" id="commentReplyBar"></div><div class="comments-compose-row"><button type="button" class="iconbtn" id="commentAttach" aria-label="Прикрепить файл">'+icon('plus')+'</button><textarea class="field" id="commentText" rows="1" placeholder="Написать комментарий…"></textarea><button class="btn primary" id="sendComment" aria-label="Отправить">'+icon('send')+'</button></div><input type="file" id="commentFile" hidden multiple></div></div>';
 $('commentsBack').onclick=restoreCommunity;observeConversationGeometry();
 bindCustomMediaPlayers($('screen'));const commentsTimeline=$('screen').querySelector('.comments-page-list');if(commentsTimeline&&community){observeCommunityPostViews(commentsTimeline,community,communityOpenSeq);void loadCommunityPostViewCounts(community,communityPosts.slice(),communityOpenSeq,commentsTimeline)}void postMediaPromise.then(()=>{if(request!==communityCommentsSeq||!postData?.file_url)return;const article=document.querySelector('[data-community-message="'+CSS.escape(String(postData.id))+'"]');if(!article)return;if(article.querySelector('.community-media-placeholder')){refreshCommunityPost(postData,community);return}article.querySelectorAll('.community-message-content img,.community-message-content video,.community-message-content audio').forEach(media=>{if(media.src!==postData.file_url)media.src=postData.file_url})});
 const refreshComment=message=>{const old=document.querySelector('[data-comment-id="'+CSS.escape(String(message.id))+'"]');if(old)old.outerHTML=rowHtml(message);bindCustomMediaPlayers(commentsTimeline)};
 const setReply=message=>{replyToComment=message;const bar=$('commentReplyBar');bar.classList.remove('hidden');bar.innerHTML='<span><b>Ответ '+esc(profiles[String(message.sender)]?.name||'участнику')+'</b><small>'+esc(message.body||kindLabel(message.kind))+'</small></span><button type="button" class="iconbtn" data-comment-reply-close aria-label="Отменить ответ">'+icon('close',16)+'</button>';$('commentText').focus({preventScroll:true})};
 const appendComment=async payload=>{const input=$('commentText'),button=$('sendComment'),list=$('screen').querySelector('.comments-page-list'),body=payload.body||'',local={id:'pending-comment-'+crypto.randomUUID(),community_id:id,post_id:post,sender:user.id,created_at:new Date().toISOString(),deleted:false,reactions:{},...payload};list.querySelector('.editor-empty')?.remove();const lastComment=(data||[]).at(-1),day=messageDateLabel(local.created_at),lastDay=lastComment?messageDateLabel(lastComment.created_at):postLabel,separator=day!==lastDay?'<div class="day glass-date">'+esc(day)+'</div>':'';button.disabled=true;if(body)input.value='';list.insertAdjacentHTML('beforeend',separator+rowHtml(local).replace('class="comment-page-row is-own"','class="comment-page-row is-own is-entering"'));list.scrollTop=list.scrollHeight;$('screen').querySelector('[data-comments-jump]')?.classList.add('hidden');let sent,error;try{({data:sent,error}=await sb.from('community_comments').insert({community_id:id,post_id:post,sender:user.id,body,kind:local.kind||'text',file_url:local.file_url||null,file_name:local.file_name||null,file_mime:local.file_mime||null,file_size:local.file_size||null,file_path:local.file_path||null,reply_to:local.reply_to||null}).select('id,community_id,post_id,sender,body,created_at,deleted,kind,file_url,file_name,file_mime,file_size,file_path,reactions,edited_at,reply_to').single())}catch(e){error=e}const pending=list.querySelector('[data-comment-id="'+CSS.escape(String(local.id))+'"]');if(error||!sent){pending?.remove();if(separator&&!list.querySelector('.comment-page-row'))list.querySelector('.day.glass-date:last-of-type')?.remove();if(body)input.value=input.value.trim()?body+'\n'+input.value:body;button.disabled=false;toast(friendlyUserError(error||new Error('Комментарий не сохранился'),'отправить комментарий'));return false}if(pending)pending.outerHTML=rowHtml(sent);data.push(sent);communityCommentCache.set(cacheKey,{at:Date.now(),data,profiles});const count=$('screen').querySelector('.comments-page-head small');if(count)count.textContent=data.length+' сообщений';replyToComment=null;$('commentReplyBar')?.classList.add('hidden');button.disabled=false;bindCustomMediaPlayers(list);return true};
 const uploadCommentFile=async(file,kind,caption)=>{if(!file||String(activeCommunity?.id)!==String(id))return false;const clean=file.name.replace(/[\/\\]/g,'_').slice(0,120),path=String(id)+'/'+user.id+'/'+crypto.randomUUID()+'-'+clean,storage=sb.storage.from('community-media');let stored=false;try{const {error}=await storage.upload(path,file,{contentType:file.type||'application/octet-stream'});if(error)throw error;stored=true;const {data:signed,error:signError}=await storage.createSignedUrl(path,604800);if(signError||!signed?.signedUrl)throw signError||new Error('Не удалось подготовить ссылку на вложение.');const ok=await appendComment({kind,file_url:signed.signedUrl,file_path:path,file_name:file.name,file_mime:file.type,file_size:file.size,reply_to:replyToComment?.id||null,body:caption});if(ok)stored=false;return ok}catch(error){toast(friendlyUserError(error,'отправить вложение'));return false}finally{if(stored)void storage.remove([path])}};
 activeCommentMediaSender=uploadCommentFile;
 const saveCommentReaction=async(message,emoji)=>{const before=JSON.parse(JSON.stringify(message.reactions||{}));message.reactions=reactionToggleValue(before,emoji);refreshComment(message);const {data:reactions,error}=await sb.rpc('toggle_community_comment_reaction',{p_comment_id:message.id,p_emoji:emoji});if(error){message.reactions=before;refreshComment(message);toast(friendlyUserError(error,'обновить реакцию'));return}if(reactions&&typeof reactions==='object')message.reactions=reactions;refreshComment(message);communityCommentCache.set(cacheKey,{at:Date.now(),data,profiles})};
 const openCommentActions=message=>{const anchor=$('screen').querySelector('[data-comment-id="'+CSS.escape(String(message.id))+'"] [data-comment-menu]');if(!anchor)return;const own=String(message.sender)===String(user.id),self=communityMembers.find(m=>String(m.user_id)===String(user.id)),admin=['owner','admin'].includes(self?.role),reactions=communityAllowedReactions(community).map(emoji=>'<button type="button" data-pop-action="react" data-value="'+esc(emoji)+'">'+esc(emoji)+'</button>').join(''),action=(key,label,ic)=>'<button type="button" data-pop-action="'+key+'">'+icon(ic)+' '+label+'</button>';openGlassPopover(anchor,'<div class="popover-reactions">'+reactions+'</div>'+action('reply','Ответить','chat')+action('copy','Копировать','text')+(own?action('edit','Изменить','edit'):'')+((own||admin)?action('delete','Удалить','close'):'') ,async(key,value)=>{if(key==='react'){await saveCommentReaction(message,value);return}if(key==='reply'){setReply(message);return}if(key==='copy'){const copied=await copyTextWithFallback(message.body||message.file_url||'');toast(copied?'Скопировано':'Не удалось скопировать');return}if(key==='edit'&&own){const body=await openCustomText('Изменить комментарий','Изменённый текст увидят участники обсуждения.',message.body||'','Комментарий');if(body===null)return;const {data:updated,error}=await sb.from('community_comments').update({body,edited_at:new Date().toISOString()}).eq('id',message.id).eq('sender',user.id).select('*').single();if(error){toast(friendlyUserError(error,'изменить комментарий'));return}Object.assign(message,updated);refreshComment(message);communityCommentCache.set(cacheKey,{at:Date.now(),data,profiles});return}if(key==='delete'&&(own||admin)&&await openCustomConfirm('Удалить комментарий?','Комментарий исчезнет из обсуждения.','Удалить')){const {data:deleted,error}=await sb.from('community_comments').delete().eq('id',message.id).select('id').maybeSingle();if(error||!deleted){toast(friendlyUserError(error||new Error('Комментарий уже удалён или нет прав на удаление.'),'удалить комментарий'));return}const old=$('screen').querySelector('[data-comment-id="'+CSS.escape(String(message.id))+'"]')?.closest('.comment-page-row');old?.remove();if(message.file_path)void sb.storage.from('community-media').remove([message.file_path]);data=data.filter(item=>String(item.id)!==String(message.id));communityCommentCache.set(cacheKey,{at:Date.now(),data,profiles});const count=$('screen').querySelector('.comments-page-head small');if(count)count.textContent=data.length+' сообщений'}})};
 $('commentAttach').onclick=()=>openAttachmentMenu('comments');$('commentFile').onchange=()=>{openMediaPreview([...$('commentFile').files],'comments');$('commentFile').value=''};
 $('screen').onclick=async e=>{const jumpDown=e.target.closest('[data-comments-jump]');if(jumpDown){commentsTimeline.scrollTo({top:commentsTimeline.scrollHeight,behavior:'smooth'});return}if(e.target.closest('[data-comment-reply-close]')){replyToComment=null;$('commentReplyBar').classList.add('hidden');return}const postReact=e.target.closest('[data-post-react]');if(postReact){const target=communityPosts.find(m=>String(m.id)===String(postReact.dataset.postReact));if(target)await saveReactionToggle(target,postReact.dataset.emoji,()=>refreshCommunityPost(target,community));return}const postMenu=e.target.closest('[data-community-post-menu]');if(postMenu){const target=communityPosts.find(m=>String(m.id)===String(postMenu.dataset.communityPostMenu)),self=communityMembers.find(m=>String(m.user_id)===String(user.id));if(target)openCommunityMessageActions(target,community,['owner','admin'].includes(self?.role),id);return}const commentReact=e.target.closest('[data-comment-react]');if(commentReact){const target=data.find(m=>String(m.id)===String(commentReact.dataset.commentReact));if(target)await saveCommentReaction(target,commentReact.dataset.emoji);return}const commentMenu=e.target.closest('[data-comment-menu]');if(commentMenu){const target=data.find(m=>String(m.id)===String(commentMenu.dataset.commentMenu));if(target)openCommentActions(target);return}const quote=e.target.closest('[data-comment-jump]');if(quote){const target=$('screen').querySelector('[data-comment-id="'+CSS.escape(String(quote.dataset.commentJump))+'"]');if(target)target.scrollIntoView({behavior:'smooth',block:'center'});else toast('Исходный комментарий уже недоступен');return}const b=e.target.closest('[data-comment-user]');if(b)await openPublicProfileCard(b.dataset.commentUser)};
 commentsTimeline.addEventListener('scroll',()=>{$('screen').querySelector('[data-comments-jump]')?.classList.toggle('hidden',commentsTimeline.scrollHeight-commentsTimeline.scrollTop-commentsTimeline.clientHeight<220)},{passive:true});
 const resizeCommentInput=()=>{const input=$('commentText');if(!input)return;input.style.height='auto';input.style.height=Math.min(input.scrollHeight,120)+'px'};$('commentText').addEventListener('input',resizeCommentInput);
 const sendComment=async()=>{const body=$('commentText').value.trim();if(!body)return;await appendComment({body,kind:'text',reply_to:replyToComment?.id||null});resizeCommentInput()};$('sendComment').onclick=sendComment;$('commentText').addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void sendComment()}});
}

async function restoreCommunityEditPage(parent,restoreToken){
 const id=parent?.communityId;if(!id){toast('Не удалось восстановить сообщество для настроек.');clearFullPageRoute();return}
 try{
  if(String(activeCommunity?.id)!==String(id))await openCommunity(id);
  if(restoreToken!==fullPageRouteRestoreSeq)return;
  const community=activeCommunity;if(!community||String(community.id)!==String(id)){toast('Сообщество больше недоступно.');clearFullPageRoute();return}
  const {data,error}=await sb.from('community_members').select('user_id,role,muted_until,banned').eq('community_id',id);
  if(restoreToken!==fullPageRouteRestoreSeq)return;
  if(error)throw error;
  const members=(data||[]).filter(member=>!member.banned),myRole=members.find(member=>String(member.user_id)===String(user?.id))?.role;
  if(!['owner','admin'].includes(myRole)){toast('Нет прав для настройки этого сообщества.');clearFullPageRoute();return}
  manageCommunityDialog(community,members,{restore:true,parent});
 }catch(error){if(restoreToken!==fullPageRouteRestoreSeq)return;toast(friendlyUserError(error,'открыть настройки сообщества'));clearFullPageRoute()}
}
function manageCommunityDialog(c,members,options={}){
 const renderMemberRows=(query='')=>members.filter(m=>{const p=communityProfileMap[String(m.user_id)]||{},name=String(m.user_id)===String(user.id)?'Ты':p.name||'Участник';return (name+' '+(p.username||'')+' '+m.role).toLowerCase().includes(query.trim().toLowerCase())}).slice(0,100).map(m=>{const p=communityProfileMap[String(m.user_id)]||{},self=String(m.user_id)===String(user.id),owner=m.role==='owner',name=self?'Ты':p.name||'Участник',muted=!!m.muted_until&&Date.parse(m.muted_until)>Date.now();return '<div class="manage-member"><span class="avatar">'+avatar(p.avatar_url,name)+'</span><span class="manage-member-name"><b>'+esc(name)+'</b><small>'+esc(m.role==='owner'?'Владелец':m.role==='admin'?'Администратор':'Участник')+'</small></span>'+(self||owner?'<span class="small muted">'+(owner?'Создатель':'Ты')+'</span>':'<button type="button" class="btn ghost" data-mute="'+esc(m.user_id)+'" data-muted="'+muted+'">'+(muted?'Снять мут':'Мут на час')+'</button><button type="button" class="btn ghost" data-admin="'+esc(m.user_id)+'" data-role="'+(m.role==='admin'?'member':'admin')+'">'+(m.role==='admin'?'Снять админа':'Админ')+'</button><button type="button" class="btn danger" data-ban="'+esc(m.user_id)+'">Блок</button>')+'</div>'}).join('')||'<p class="small muted">Участники не найдены.</p>';
 openFullPage('community-edit','Настройки сообщества','<div class="community-manage-dialog"><div class="community-manage-intro"><span class="eyebrow">'+(c.kind==='channel'?'КАНАЛ':'ГРУППА')+'</span><h2>'+esc(c.title)+'</h2><p>Измени оформление и доступ. Управление участниками находится ниже.</p></div>'+
 '<div class="community-manage-media"><div class="community-manage-avatar" id="manageAvatarPreview">'+avatar(c.avatar_url,c.title)+'</div><label class="file-pick">Изменить фото<input id="manageAvatarFile" type="file" accept="image/*"></label><div class="community-manage-banner" id="manageBannerPreview">'+(c.banner_url?'<img src="'+esc(httpUrl(c.banner_url))+'" alt="">':'Баннер необязателен')+'</div><label class="file-pick">Изменить баннер<input id="manageBannerFile" type="file" accept="image/*"></label></div>'+
 '<label class="editor-field"><span>Название</span><input class="field" id="commTitle" maxlength="64" value="'+esc(c.title)+'"></label>'+
 '<label class="editor-field"><span>Описание</span><textarea class="field" id="commDesc" maxlength="300">'+esc(c.description||'')+'</textarea></label>'+
 '<label class="custom-check"><input type="checkbox" id="commPublic" '+(c.is_public?'checked':'')+'><span>Публичное сообщество</span></label>'+
 (c.kind==='channel'?'<label class="custom-check"><input type="checkbox" id="commComments" '+(c.comments_enabled?'checked':'')+'><span>Разрешить комментарии</span></label>':'')+
 '<button class="btn primary" id="saveCommunity">Сохранить изменения</button><div class="manage-members-heading">Участники · '+members.length+'</div><input class="field manage-member-search" id="manageMemberSearch" data-page-nodirty placeholder="Найти участника" autocomplete="off"><div class="manage-members-list" id="manageMembersList">'+renderMemberRows()+'</div></div>',{...options,onClose:releaseDialogPreviewUrls});
 $('manageMemberSearch').oninput=e=>{$('manageMembersList').innerHTML=renderMemberRows(e.target.value)};
 let avatarFile=null,bannerFile=null;
 $('manageAvatarFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{avatarFile=await cropImageFile(file,1,'Аватар сообщества');if(avatarFile)$('manageAvatarPreview').innerHTML='<img src="'+createDialogPreviewUrl(avatarFile)+'" alt="">'}catch(err){toast(err.message)}};
 $('manageBannerFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;try{bannerFile=await cropImageFile(file,3.2,'Баннер сообщества');if(bannerFile)$('manageBannerPreview').innerHTML='<img src="'+createDialogPreviewUrl(bannerFile)+'" alt="">'}catch(err){toast(err.message)}};
 $('saveCommunity').onclick=async()=>{
  const patch={title:$('commTitle').value.trim(),description:$('commDesc').value.trim(),is_public:$('commPublic').checked};if(c.kind==='channel')patch.comments_enabled=$('commComments').checked
  if(patch.title.length<2){toast('Название слишком короткое');return}
  const button=$('saveCommunity');button.disabled=true;button.textContent='Сохраняем…';if(fullPage)fullPage.submitting=true;
  try{
   if(avatarFile){const url=await uploadCommunityImage(avatarFile,c.id);if(!url)return;patch.avatar_url=url}
   if(bannerFile){const url=await uploadCommunityImage(bannerFile,c.id);if(!url)return;patch.banner_url=url}
   const {data:updated,error}=await sb.from('communities').update(patch).eq('id',c.id).select('id').maybeSingle();if(error)throw error;if(!updated)throw new Error('Настройки не сохранены: возможно, у тебя больше нет прав администратора.');
   Object.assign(c,patch);const localCommunity=myCommunities.find(x=>String(x.id)===String(c.id));if(localCommunity)Object.assign(localCommunity,patch);finishFullPage();renderLists();await openCommunity(c.id);
  }catch(error){toast(friendlyUserError(error,'сохранить настройки сообщества'))}
  finally{if(fullPage?.route==='community-edit')fullPage.submitting=false;if($('saveCommunity')){button.disabled=false;button.textContent='Сохранить изменения'}}
 };
 fullPageContent().onclick=async e=>{
  const button=e.target.closest('[data-mute],[data-admin],[data-ban]');if(!button)return;
  const uid=button.dataset.mute||button.dataset.admin||button.dataset.ban,target=members.find(x=>String(x.user_id)===String(uid));if(!target)return;
  button.disabled=true;if(fullPage)fullPage.submitting=true;
  const role=button.dataset.admin?(button.dataset.role||target.role):target.role,muted=button.dataset.mute?(button.dataset.muted==='true'?null:new Date(Date.now()+3600000).toISOString()):(target.muted_until||null),banned=button.dataset.ban?true:!!target.banned;
  try{
   const {error}=await sb.rpc('set_community_member',{p_community:c.id,p_user:uid,p_role:role,p_muted_until:muted,p_banned:banned});if(error)throw error;
   target.role=role;target.muted_until=muted;target.banned=banned;members=members.filter(x=>String(x.user_id)!==String(uid)||!banned);communityMembers=communityMembers.filter(x=>String(x.user_id)!==String(uid)||!banned);
   $('manageMembersList').innerHTML=renderMemberRows($('manageMemberSearch').value);const heading=fullPageContent().querySelector('.manage-members-heading');if(heading)heading.textContent='Участники · '+members.length;toast('Настройки участника обновлены');
  }catch(error){button.disabled=false;toast(friendlyUserError(error,'обновить участника'))}
  finally{if(fullPage?.route==='community-edit')fullPage.submitting=false}
 };
}


/* Search opens from the BobikGram mark and uses the whole title bar. */
function setHeaderSearch(open){
 const top=$('appTop');if(!top)return;
 top.classList.toggle('searching',!!open);
 $('searchOpenBtn')?.setAttribute('aria-expanded',String(!!open));$('topSearch')?.setAttribute('aria-hidden',String(!open));
 if(open){globalSearchScope='all';requestAnimationFrame(()=>setTimeout(()=>{$('chatSearch')?.focus({preventScroll:true});$('chatSearch')?.select()},190))}
 else{clearTimeout(globalSearchTimer);globalSearchSeq++;closeGlobalSearchResults();$('chatSearch').value='';$('chatSearch').blur();renderLists();if(document.activeElement!==$('searchOpenBtn'))$('searchOpenBtn')?.focus({preventScroll:true})}
}
$('topSearchClose').onclick=()=>setHeaderSearch(false);
$('searchOpenBtn').onclick=()=>setHeaderSearch(true);
$('globalSearchResults').onclick=async e=>{const scope=e.target.closest('[data-search-scope]');if(scope){globalSearchScope=scope.dataset.searchScope;runGlobalSearch($('chatSearch').value);return}const message=e.target.closest('[data-search-message]'),p=e.target.closest('[data-search-person]'),community=e.target.closest('[data-search-community]'),chat=e.target.closest('[data-search-chat]');if(message){await openSearchedMessage(message.dataset.searchMessage,message.dataset.searchConversation,message.dataset.messageCommunity);return}if(p){closeGlobalSearchResults();setHeaderSearch(false);await startChat(p.dataset.searchPerson)}else if(community){closeGlobalSearchResults();setHeaderSearch(false);await openCommunity(community.dataset.searchCommunity)}else if(chat){const c=conversations.find(x=>String(x.id)===String(chat.dataset.searchChat));if(c){closeGlobalSearchResults();setHeaderSearch(false);showTab('chats');await openChat(c)}}};
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#appTop')&&!e.target.closest('#globalSearchResults'))closeGlobalSearchResults()});

$('chatSearch').oninput=()=>{renderLists();clearTimeout(globalSearchTimer);globalSearchTimer=setTimeout(()=>runGlobalSearch($('chatSearch').value),170);if(typeof drawCommunityList==='function'&&activeTab==='communities')drawCommunityList()};
function showDiscover(){showTab('chats');$('peopleSection')?.classList.remove('hidden');$('suggestions')?.classList.remove('hidden');setHeaderSearch(true);$('suggestions')?.scrollIntoView({behavior:'smooth',block:'nearest'})}
function openNewChatPicker(){
 const render=(q='')=>{
  const list=people.filter(p=>matchesPersonSearch(p,q)).slice(0,60);
   $('newChatResults').innerHTML=list.map(p=>'<button class="person new-chat-person" type="button" data-new-person="'+p.id+'"><span class="avatar">'+avatar(p.avatar_url,p.name)+'</span><span class="grow"><b>'+esc(p.name)+' '+esc(p.badge||'')+'</b><small class="muted">@'+esc(p.username)+'</small></span><span class="new-chat-arrow">'+icon('next')+'</span></button>').join('')||'<div class="empty-state">Никого не нашли. Попробуй другой запрос.</div>';
 };
 openModal('<div class="dialog-head"><div><span class="eyebrow">BOBIKGRAM</span><h3>Новое сообщение</h3></div><button class="iconbtn" id="newChatClose" aria-label="Закрыть">×</button></div><input class="field" id="newChatSearch" placeholder="Имя или @юзернейм" autocomplete="off"><div class="new-chat-results" id="newChatResults"></div>');
 $('newChatClose').onclick=closeModal;$('newChatSearch').oninput=e=>render(e.target.value);$('newChatResults').onclick=async e=>{const b=e.target.closest('[data-new-person]');if(!b)return;closeModal();await startChat(b.dataset.newPerson)};
 render();
}


/* BobikGram dropdowns: keep form choices inside the app's visual language. */
let customSelectsReady=false;
function syncCustomSelect(select){
 if(!select)return;
 const wrapper=select.nextElementSibling;
 if(!wrapper?.classList.contains('bg-select'))return;
 const current=select.options[select.selectedIndex];
 const button=wrapper.querySelector('.bg-select-trigger');
 if(button)button.querySelector('span').textContent=current?.textContent||'Выбрать';
 wrapper.querySelectorAll('[data-custom-option]').forEach(option=>option.classList.toggle('selected',option.dataset.customOption===select.value));
}
function enhanceSelectInputs(root){
 if(!root)return;
 root.querySelectorAll('select:not([data-custom-select-ready])').forEach(select=>{
  select.dataset.customSelectReady='1';
  const wrapper=document.createElement('div');wrapper.className='bg-select';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='bg-select-trigger';
  trigger.innerHTML='<span></span>'+icon('chevronDown',16);
  const menu=document.createElement('div');menu.className='bg-select-menu';menu.setAttribute('role','listbox');
  const updateOptions=()=>{
   menu.innerHTML=[...select.options].map(option=>'<button type="button" role="option" data-custom-option="'+esc(option.value)+'" aria-selected="'+(option.value===select.value?'true':'false')+'">'+esc(option.textContent)+'</button>').join('');
   syncCustomSelect(select);
  };
  wrapper.append(trigger,menu);
  select.insertAdjacentElement('afterend',wrapper);
  select.classList.add('bg-select-source');
  updateOptions();
  trigger.onclick=e=>{
   e.preventDefault();e.stopPropagation();
   const wasOpen=wrapper.classList.contains('open');
   document.querySelectorAll('.bg-select.open').forEach(x=>x.classList.remove('open'));
   wrapper.classList.toggle('open',!wasOpen);
  };
  menu.onclick=e=>{
   const option=e.target.closest('[data-custom-option]');if(!option)return;
   select.value=option.dataset.customOption;
   select.dispatchEvent(new Event('change',{bubbles:true}));
   wrapper.classList.remove('open');
  };
  select.addEventListener('change',()=>{updateOptions();wrapper.classList.remove('open')});
 });
 if(!customSelectsReady){
  document.addEventListener('click',e=>{if(!e.target.closest('.bg-select'))document.querySelectorAll('.bg-select.open').forEach(x=>x.classList.remove('open'))});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.querySelector('.bg-select.open')){e.preventDefault();e.stopPropagation();document.querySelectorAll('.bg-select.open').forEach(x=>x.classList.remove('open'))}});
  customSelectsReady=true;
 }
}
const openModalBaseWithSelects=openModal;
openModal=function(html){openModalBaseWithSelects(html);enhanceSelectInputs($('modalContent'))};


/* Full-screen conversation mode on mobile. */
const openChatBaseForMode=openChat;
let chatBackPending=false;
openChat=async function(c){chatBackPending=false;$('chatScreen').classList.remove('is-leaving');$('app').classList.add('conversation-mode');const pending=openChatBaseForMode(c);try{applyWallpaperSettings()}catch(error){console.warn('Chat wallpaper:',error?.message||error)}await pending;try{applyWallpaperSettings()}catch(error){console.warn('Chat wallpaper:',error?.message||error)}};
const directBackBase=$('back').onclick;
  $('back').onclick=async function(e){if(chatBackPending)return;chatBackPending=true;const view=$('chatScreen'),animation=view&&!view.classList.contains('hidden')?view.animate?.([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX(22px)'}],{duration:145,easing:'cubic-bezier(.2,.8,.25,1)'}):null;if(animation)await animation.finished.catch(()=>{});if(directBackBase)await directBackBase.call(this,e);$('app').classList.remove('conversation-mode');renderLists();applyWallpaperSettings();chatBackPending=false};

const openCommunityBaseForMode=openCommunity;
 openCommunity=async function(id){if(String(activeCommunity?.id)!==String(id))communityReturnTab=activeTab==='chats'?'chats':activeTab==='profile'?'profile':'communities';$('app').classList.add('conversation-mode');await openCommunityBaseForMode(id);applyWallpaperSettings()};
const originalShowTab=showTab;
function moveNavBubble(tab,instant=false){
 const nav=document.querySelector('.nav');if(!nav)return;
 const button=nav.querySelector('[data-tab="'+tab+'"]');if(!button)return;
 const indicatorWidth=(nav.clientWidth-21)/4;
 const x=button.offsetLeft-nav.clientLeft-6+(button.offsetWidth-indicatorWidth)/2;
 nav.style.setProperty('--nav-x',Math.max(0,x)+'px');
 if(instant)nav.classList.add('nav-ready');else requestAnimationFrame(()=>nav.classList.add('nav-ready'));
}
 showTab=function(tab){communityOpenSeq++;communityCommentsSeq++;communityPostViewObserver?.disconnect();communityPostViewObserver=null;communityCommentReturnState=null;activeCommentMediaSender=null;if(tab!=='communities')stopCommunityPresence();if(tab==='chats'){$('layout').classList.remove('inchat');$('chatScreen').classList.add('hidden');$('welcome').classList.remove('hidden')}$('app').classList.remove('conversation-mode');$('app').classList.toggle('tab-chats',tab==='chats');originalShowTab(tab);if(tab==='chats')renderLists();moveNavBubble(tab)};
moveNavBubble(activeTab,true);
window.addEventListener('resize',()=>moveNavBubble(activeTab,true));

// Subscribe before session restoration so OAuth callback events cannot be missed.
sb.auth.onAuthStateChange((event,session)=>{
 if(session?.user&&['INITIAL_SESSION','SIGNED_IN','TOKEN_REFRESHED','USER_UPDATED'].includes(event)){
  void bootOnce(session.user).catch(e=>{
   console.error('Auth bootstrap:',e);
   $('authStatus').textContent='Не удалось открыть аккаунт. Обнови страницу и попробуй снова.';
  });
 }
 if(event==='SIGNED_OUT'){
  bootedUserId=null;bootingUserId=null;bootingPromise=null;
   clearSignedInState();showAuth();renderAuthForm();
 }
});

(async()=>{
 try{
  const params=new URLSearchParams(location.search);
  const oauthError=params.get('error')||params.get('error_code');
  if(oauthError){
   const oauthErrorCode=(params.get('error_code')||'').toLowerCase();
   const oauthDescription=(params.get('error_description')||'').toLowerCase();
   const wasCancel=['access_denied','user_cancelled','user_canceled'].includes(oauthError.toLowerCase());
   const wasExpired=['bad_oauth_state','flow_state_expired'].includes(oauthErrorCode)||oauthDescription.includes('state has expired');
   const expiredMessage='Время входа через Google истекло. Нажми «Продолжить с Google» и заверши вход сразу, не обновляя страницу.';
   history.replaceState({},'',location.pathname);
    const {data:{session:previousSession}}=await sb.auth.getSession().catch(()=>({data:{session:null}}));
    if(previousSession?.user){await bootOnce(previousSession.user);toast(wasCancel?'Вход отменён. Текущая сессия сохранена.':wasExpired?'Время входа истекло. Текущая сессия сохранена.':'Не удалось войти через Google. Текущая сессия сохранена.')}
    else{showAuth();renderAuthForm();$('authStatus').textContent=wasCancel?'Вход отменён. Выбери Google-аккаунт ещё раз.':wasExpired?expiredMessage:'Не удалось войти через Google. Выбери аккаунт и попробуй снова.'}
    googleRedirectPending=false;
    const b=$('googleSignIn');if(b)b.disabled=false;
   return;
  }
   const session=await restoreSessionWithRetry();
  if(session?.user){await bootOnce(session.user)}else{showAuth();renderAuthForm()}
 }catch(e){
   console.error('Session restore:',e);
   if(user?.id){showApp();toast('Сеть временно недоступна. Вход сохранён, приложение попробует продолжить работу.')}
   else{showAuth();renderAuthForm();$('authStatus').textContent='Не удалось проверить сохранённый вход. Текущая сессия не очищена; обнови страницу или повтори вход позже.'}
 }
})();
window.addEventListener('pageshow',()=>{
 googleRedirectPending=false;
 const b=$('googleSignIn');if(b){b.disabled=false;b.removeAttribute('aria-busy')}
});

const createCommunityPollWithClose=createCommunityPoll;createCommunityPoll=function(id){createCommunityPollWithClose(id);const title=$('modalContent').querySelector('h3');if(!title)return;const head=document.createElement('div'),close=document.createElement('button');head.className='dialog-head';close.type='button';close.className='iconbtn';close.setAttribute('aria-label','Закрыть опрос');close.innerHTML=icon('close');close.onclick=closeModal;title.parentNode.insertBefore(head,title);head.append(title,close)};
/* ===== BobikGram v2: удобства ===== */
(function(){try{
const $=id=>document.getElementById(id),mi=$('messageInput'),sb=$('sendBtn'),box=$('messages'),cs=$('chatScreen');
if(!mi||!sb||!box||!cs)return;
const grow=!(window.CSS&&CSS.supports&&CSS.supports('field-sizing','content'));
const sync=()=>{sb.dataset.empty=mi.value.trim()?'0':'1';if(grow){mi.style.height='auto';mi.style.height=Math.min(mi.scrollHeight,160)+'px'}};
['input','change','keyup'].forEach(e=>mi.addEventListener(e,sync));
sb.addEventListener('click',()=>setTimeout(sync,150));sync();
const tb=document.createElement('button');tb.type='button';tb.className='to-bottom';tb.setAttribute('aria-label','Вниз');tb.title='К новым сообщениям';
tb.innerHTML='<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';cs.appendChild(tb);
tb.onclick=()=>box.scrollTo({top:box.scrollHeight,behavior:'smooth'});
box.addEventListener('scroll',()=>tb.classList.toggle('show',box.scrollHeight-box.scrollTop-box.clientHeight>260),{passive:true});
addEventListener('keydown',e=>{
 const a=document.activeElement,typing=!!a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
 if((e.key==='k'&&(e.ctrlKey||e.metaKey))||(e.key==='/'&&!typing)){const s=$('chatSearch');if(s&&s.offsetParent){e.preventDefault();s.focus();s.select()}return}
 if(e.key!=='Escape'||e.defaultPrevented)return;
 const lb=document.querySelector('.image-lightbox .lightbox-close');if(lb){lb.click();return}
 const m=$('modal');if(m&&!m.classList.contains('hidden')){if(typeof closeModal==='function')closeModal();return}
 const searchResults=$('globalSearchResults');if(searchResults?.classList.contains('open')){closeGlobalSearchResults();e.preventDefault();return}
 if(a&&a.id==='chatSearch'){a.blur();return}
 if(!cs.classList.contains('hidden')&&!(a===mi&&mi.value)){const b=$('back');if(b)b.click()}
});
if(typeof openChat==='function'){const o=openChat;openChat=async function(...x){const r=await o.apply(this,x);if(matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)').matches)mi.focus({preventScroll:true});return r}}
}catch(err){console.warn('BobikGram skin:',err)}})();
