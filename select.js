// Личные чаты: меню по нажатию на строку и режим выбора.
(()=>{
const box=document.getElementById('messages'),bar=document.getElementById('messageSelectionBar');
const css=document.createElement('style');
css.textContent=`body .composer.selection-lock{display:none!important}
#messages.bg-selecting .bubble[data-id]{position:relative;overflow:visible!important;cursor:pointer}
#messages.bg-selecting .bubble[data-id]::before{content:'';position:absolute;bottom:6px;right:-30px;width:22px;height:22px;box-sizing:border-box;border:2px solid #8aa8bb;border-radius:50%;color:#fff;font:700 13px/18px system-ui;text-align:center}
#messages.bg-selecting .bubble.mine[data-id]::before{right:auto;left:-30px}
#messages.bg-selecting .bubble.is-selected[data-id]::before{content:'✓';background:#2ea6ff;border-color:#2ea6ff}`;
document.head.append(css);
const scope=()=>'chat:'+String(current?.id||'');
const selecting=()=>selectedMessageScope===scope()&&selectedMessageIds.size>0;
const byId=id=>messages.find(m=>String(m.id)===String(id));
const atRow=y=>[...box.querySelectorAll('.bubble[data-id]')].find(el=>{const r=el.getBoundingClientRect();return y>=r.top&&y<=r.bottom});
let hadMenu=false,timer=null,start=null,held=0;
window.addEventListener('pointerdown',()=>{hadMenu=!!document.querySelector('.glass-popover:not(.is-closing)')},true);
box.addEventListener('click',e=>{
 if(e.target!==box||Date.now()<held)return;
 const el=atRow(e.clientY),m=el&&byId(el.dataset.id);if(!m)return;
 if(selecting())toggleScopedMessageSelection(m.id,scope());
 else if(!hadMenu)openMessageActionBubble(m,el);
});
const stop=()=>{clearTimeout(timer);start=null};
box.addEventListener('pointerdown',e=>{
 stop();if(e.target!==box||e.button)return;
 const el=atRow(e.clientY);if(!el)return;
 start={x:e.clientX,y:e.clientY};
 timer=setTimeout(()=>{held=Date.now()+850;selectMessageOnLongPress(el.dataset.id,scope())},480);
});
box.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>12)stop()});
['pointerup','pointercancel','scroll'].forEach(type=>box.addEventListener(type,stop));
box.addEventListener('contextmenu',e=>{
 if(!matchMedia('(pointer:fine)').matches||selecting()||e.target.closest('a,input,textarea'))return;
 const el=e.target.closest('.bubble[data-id]')||atRow(e.clientY),m=el&&byId(el.dataset.id);
 if(m){e.preventDefault();openMessageActionBubble(m,el)}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selecting()){selectedMessageIds.clear();selectedMessageScope='';updateSelectionView(scope())}});
function sync(){
 const on=selecting();box.classList.toggle('bg-selecting',on);
 if(!on||selectedMessageIds.size!==1||bar.querySelector('[data-bg-pin]'))return;
 const b=document.createElement('button');b.type='button';b.dataset.bgPin='';
 const id=[...selectedMessageIds][0],pinned=String(settings.pinnedMessages?.[String(current.id)]||'')===id;
 b.textContent=pinned?'Открепить':'Закрепить';
 b.onclick=async e=>{e.stopPropagation();const chat=String(current.id),s=scope();await setPinnedMessage(chat,pinned?null:byId(id)?.id);selectedMessageIds.clear();selectedMessageScope='';updateSelectionView(s)};
 bar.append(b);
}
new MutationObserver(sync).observe(bar,{childList:true,attributes:true});
})();
