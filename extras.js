// Ссылки и @упоминания, компактные реакции, карточка юзернейма.
(()=>{
const css=document.createElement('style');
css.textContent=`body .direct-info-card,body .direct-info-hero,body .profile-username-card{height:auto!important;max-height:none!important;overflow:visible!important;flex-shrink:0!important}
.bubble .body a,.community-message-content .body a{color:var(--accent,#4c9fff);text-decoration:underline;overflow-wrap:anywhere}
.popover-reactions{flex-wrap:wrap;max-width:264px}
.popover-reactions.bg-short [data-value]:nth-of-type(n+6){display:none}
.bg-more{transition:transform .2s}.popover-reactions:not(.bg-short) .bg-more{transform:rotate(180deg)}
.popover-reactions:not(.bg-short) [data-value]:nth-of-type(n+6){animation:bgIn .2s ease-out}
@keyframes bgIn{from{opacity:0;transform:scale(.6)}}
@media(prefers-reduced-motion:reduce){.bg-more,.popover-reactions [data-value]{animation:none!important;transition:none!important}}`;
document.head.append(css);
const token=/(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+)|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)|(?<![\w@])(@\w{3,32})|(\+\d[\d ()-]{8,16}\d)/g;
function link(el){
 if(el.dataset.bgText===el.textContent||el.children.length)return;
 const text=el.textContent,parts=document.createDocumentFragment();let last=0;
 for(const m of text.matchAll(token)){
  const value=m[1]?m[1].replace(/[.,!?;:)\]]+$/,''):m[0],a=document.createElement('a');
  a.textContent=value;
  if(m[1]){a.href=value.startsWith('www.')?'https://'+value:value;a.target='_blank';a.rel='noopener noreferrer'}
  else if(m[2])a.href='mailto:'+value;
  else if(m[3]){a.href='#';a.dataset.mention=value.slice(1)}
  else a.href='tel:'+value.replace(/[^+\d]/g,'');
  parts.append(text.slice(last,m.index),a);last=m.index+value.length;
 }
 if(!last)return;
 parts.append(text.slice(last));el.replaceChildren(parts);el.dataset.bgText=text;
}
function reactions(row){
 if(row.querySelector('.bg-more')||row.querySelectorAll('[data-value]').length<6)return;
 const more=document.createElement('button');more.type='button';more.className='bg-more';more.textContent='⌄';more.setAttribute('aria-label','Все реакции');
 more.onclick=e=>{e.stopPropagation();row.classList.toggle('bg-short');
  const pop=row.closest('.glass-popover'),over=pop.getBoundingClientRect().bottom-innerHeight+8;
  if(over>0)pop.style.top=(pop.offsetTop-over)+'px'};
 row.classList.add('bg-short');row.insertBefore(more,row.querySelectorAll('[data-value]')[5]);
}
new MutationObserver(records=>{
 for(const record of records)for(const node of record.addedNodes){
  if(!(node instanceof Element))continue;
  if(node.matches('.bubble .body,.community-message-content .body'))link(node);
  node.querySelectorAll('.bubble .body,.community-message-content .body').forEach(link);
  if(node.matches('.popover-reactions'))reactions(node);
  node.querySelectorAll('.popover-reactions').forEach(reactions);
 }
}).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',async e=>{
 const card=e.target.closest('.profile-username-card');
 if(card&&!e.target.closest('button')){card.querySelector('[data-copy-username]')?.click();return}
 const a=e.target.closest('a[data-mention]');if(!a)return;
 e.preventDefault();
 const {data,error}=await sb.from('public_profiles').select('id').ilike('username',a.dataset.mention.replace(/_/g,'\\_')).maybeSingle();
 if(error||!data){toast('Пользователь не найден');return}
 await openPublicProfileCard(data.id);
},true);
})();
