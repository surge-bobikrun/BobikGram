// Счётчики непрочитанных, открытие на первом непрочитанном и стрелка вниз (личные чаты).
(()=>{
const css=document.createElement('style');
css.textContent=`#chatList .chatrow{position:relative}#chatList .chatrow.bg-has-badge .chatmeta{padding-right:54px}
.bg-badges{position:absolute;right:12px;bottom:10px;display:flex;gap:4px;pointer-events:none}
.bg-badge{min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#2ea6ff;color:#fff;font:700 12px/20px system-ui;text-align:center;box-sizing:border-box}
#bgDown{position:fixed;z-index:30;width:44px;height:44px;padding:0;border-radius:50%;border:1px solid rgba(218,237,247,.22);background:rgba(46,66,81,.55);color:#fff;backdrop-filter:blur(13px) saturate(120%);-webkit-backdrop-filter:blur(13px) saturate(120%);font-size:20px}
#bgDown[hidden]{display:none}#bgDown .bg-badge{position:absolute;top:-8px;right:-4px}.unread-jump{display:none!important}`;
document.head.append(css);
let counts=new Map(),channel=null,owner=null,timer=null,jumped='',chat=null,seenAt=0;
const down=document.createElement('button');
down.id='bgDown';down.type='button';down.hidden=true;down.setAttribute('aria-label','Вниз к новым сообщениям');
document.body.append(down);
function paint(){
 document.querySelectorAll('#chatList [data-chat]').forEach(row=>{
  const id=row.dataset.chat,c=current?.id===id?null:counts.get(id);
  const html=c?(c.mention?'<span class="bg-badge">@</span>':'')+'<span class="bg-badge">'+(c.n>99?'99+':c.n)+'</span>':'';
  let box=row.querySelector('.bg-badges');
  if(!html){box?.remove();row.classList.remove('bg-has-badge');return}
  if(!box){box=document.createElement('span');box.className='bg-badges';row.append(box)}
  if(box.dataset.v!==html){box.dataset.v=html;box.innerHTML=html}
  row.classList.add('bg-has-badge');
 });
}
async function refresh(){
 if(!user?.id)return;
 const me=user.id,{data,error}=await sb.from('messages').select('conversation_id,body,kind').not('conversation_id','is',null).neq('sender',me).is('read_at',null).eq('deleted',false).limit(1000);
 if(error||user?.id!==me)return;
 const name=profile?.username,mine=name?new RegExp('(^|[^\\w@])@'+name.replace(/\W/g,'\\$&')+'(?!\\w)','i'):null;
 counts=new Map();
 for(const m of data||[]){const c=counts.get(m.conversation_id)||{n:0,mention:false};c.n++;if(mine&&m.kind==='text'&&mine.test(m.body||''))c.mention=true;counts.set(m.conversation_id,c)}
 paint();
}
const later=()=>{clearTimeout(timer);timer=setTimeout(refresh,300)};
function tick(){
 if((user?.id||null)!==owner){
  if(channel)sb.removeChannel(channel);
  channel=null;counts=new Map();owner=user?.id||null;
  if(owner){channel=sb.channel('bg-unread-'+owner).on('postgres_changes',{event:'*',schema:'public',table:'messages'},later).subscribe();later()}
 }
 const box=document.getElementById('messages'),r=box?.getBoundingClientRect();
 const open=owner&&current?.id&&r?.width&&box.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
 if(!open){down.hidden=true;if(!current?.id){chat=null;jumped=''}return}
 if(chat!==current.id){chat=current.id;seenAt=0;jumped=''}
 const divider=box.querySelector('.unread-divider'),key=chat+':'+unreadBoundaryId;
 if(divider&&unreadBoundaryId&&jumped!==key){
  jumped=key;divider.scrollIntoView({block:'start'});
  const first=messages.find(m=>String(m.id)===String(unreadBoundaryId));
  if(first)seenAt=Date.parse(first.created_at)-1;
 }
 const away=box.scrollHeight-box.scrollTop-box.clientHeight>160;
 if(!away)seenAt=Date.parse(messages.at(-1)?.created_at||0)||0;
 down.hidden=!away;
 if(!away)return;
 const n=seenAt?messages.filter(m=>String(m.sender)!==String(owner)&&Date.parse(m.created_at)>seenAt).length:0;
 const html='↓'+(n?'<span class="bg-badge">'+n+'</span>':'');
 if(down.dataset.v!==html){down.dataset.v=html;down.innerHTML=html}
 down.style.left=(r.right-56)+'px';down.style.top=(r.bottom-56)+'px';
}
down.onclick=()=>{const box=document.getElementById('messages');box.scrollTo({top:box.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
new MutationObserver(paint).observe(document.getElementById('chatList'),{childList:true,subtree:true});
setInterval(tick,300);
})();
