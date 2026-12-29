// Дополнительные настройки и анимации переходов.
(()=>{
const KEY='bobikgram-plus';let opt={};try{opt=JSON.parse(localStorage.getItem(KEY))||{}}catch(_){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(opt))}catch(_){}};
const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||settings?.animations==='off';
const css=document.createElement('style');
css.textContent=`body.bg-noglass *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}
.bg-more-settings{display:grid;gap:2px;margin:14px 0 96px}.bg-more-settings label{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:13px 14px;background:var(--surface,#152230);border-radius:12px}
.bg-more-settings input{width:20px;height:20px;flex:none}
@media(prefers-reduced-motion:no-preference){
#screen>*,#modalContent{animation:bgUp .25s ease-out}.glass-popover{animation:bgPop .18s ease-out}#toast{animation:bgUp .2s ease-out}
button:active,.chatrow:active{transform:scale(.97)}button,.chatrow{transition:transform .12s}
::view-transition-old(root),::view-transition-new(root){animation-duration:.25s}
html[data-nav=fwd]::view-transition-new(root){animation-name:bgFromRight}
html[data-nav=back]::view-transition-old(root){animation-name:bgToRight;z-index:2}
html[data-nav=back]::view-transition-new(root){animation:none}}
@keyframes bgUp{from{opacity:0;transform:translateY(10px)}}@keyframes bgPop{from{opacity:0;transform:scale(.94)}}
@keyframes bgFromRight{from{transform:translateX(100%)}}@keyframes bgToRight{to{transform:translateX(100%)}}`;
document.head.append(css);
let replay=false;
function slide(dir,run){
 document.documentElement.dataset.nav=dir;
 document.startViewTransition(()=>{replay=true;try{run()}finally{replay=false}});
}
window.addEventListener('click',e=>{
 if(replay||!document.startViewTransition||still())return;
 const el=e.target.closest?.('button,[data-chat]');if(!el||el.closest('[data-pin-chat]'))return;
 const back=/назад/i.test(el.getAttribute('aria-label')||'')||/back/i.test(el.id+' '+el.className);
 if(!back&&!el.matches('[data-chat],[data-settings-category]'))return;
 e.preventDefault();e.stopImmediatePropagation();slide(back?'back':'fwd',()=>el.click());
},true);
window.addEventListener('popstate',e=>{
 if(replay||!document.startViewTransition||still())return;
 e.stopImmediatePropagation();const state=e.state;slide('back',()=>window.dispatchEvent(new PopStateEvent('popstate',{state})));
},true);
const items=[['hidden','Не показывать меня в списке людей'],['enter','Отправлять по Enter'],['sound','Звук новых сообщений'],['vibrate','Вибрация при выборе сообщений'],['noglass','Отключить эффект стекла']];
window.bgHidden=new Set();let owner=null,channel=null,audio=null;
async function loadHidden(){const {data,error}=await sb.from('people_hidden').select('user_id').limit(1000);if(error)return;window.bgHidden=new Set((data||[]).map(r=>String(r.user_id)));renderLists()}
function beep(){try{audio||=new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=660;g.gain.value=.05;o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.12)}catch(_){}}
function panel(){
 const list=document.querySelector('#screen .settings-category')?.parentElement;
 if(!list||document.querySelector('.bg-more-settings'))return;
 const box=document.createElement('div');box.className='bg-more-settings';
 for(const [key,title] of items){
  const row=document.createElement('label'),name=document.createElement('span'),input=document.createElement('input');
  name.textContent=title;input.type='checkbox';input.checked=key==='hidden'?window.bgHidden.has(String(user?.id)):!!opt[key];
  input.onchange=async()=>{
   if(key!=='hidden'){opt[key]=input.checked;save();apply();return}
   input.disabled=true;
   const table=sb.from('people_hidden'),{error}=input.checked?await table.insert({user_id:user.id}):await table.delete().eq('user_id',user.id);
   input.disabled=false;
   if(error){input.checked=!input.checked;toast('Не удалось сохранить настройку');return}
   loadHidden();
  };
  row.append(name,input);box.append(row);
 }
 list.after(box);
}
const apply=()=>document.body.classList.toggle('bg-noglass',!!opt.noglass);
apply();
new MutationObserver(panel).observe(document.getElementById('screen'),{childList:true,subtree:true});
document.addEventListener('keydown',e=>{
 if(!opt.enter||e.target.id!=='messageInput'||e.key!=='Enter'||e.shiftKey||e.isComposing)return;
 e.preventDefault();e.stopImmediatePropagation();document.getElementById('sendBtn')?.click();
},true);
const selection=document.getElementById('messageSelectionBar');let was=false;
new MutationObserver(()=>{const on=!selection.classList.contains('hidden');if(on&&!was&&opt.vibrate)navigator.vibrate?.(20);was=on}).observe(selection,{attributes:true});
setInterval(()=>{
 if((user?.id||null)===owner)return;
 if(channel)sb.removeChannel(channel);channel=null;owner=user?.id||null;
 if(!owner)return;
 loadHidden();
 channel=sb.channel('bg-plus-'+owner).on('postgres_changes',{event:'INSERT',schema:'public',table:'messages'},p=>{if(opt.sound&&String(p.new.sender)!==String(owner))beep()}).subscribe();
},1000);
})();
