// Независимая диагностика: должна работать даже если app.js завершился с ошибкой.
(function(){
  let enabled=false;
  try{enabled=new URLSearchParams(location.search).get('debug')==='1'}catch(_){}
  if(!enabled)return;
  function start(){
    let panel=document.getElementById('supabaseDebugPanel');
    if(!panel){
      panel=document.createElement('section');
      panel.id='supabaseDebugPanel';
      panel.className='supabase-debug-panel';
      panel.innerHTML='<header><b>Диагностика BobikGram</b><button type="button" data-debug-copy>Копировать</button><button type="button" data-debug-close>×</button></header><pre></pre>';
      (document.body||document.documentElement).appendChild(panel);
    }
    const pre=panel.querySelector('pre');
    const entries=[];
    const add=(kind,message)=>{entries.push(new Date().toLocaleTimeString('ru-RU')+' · '+kind+'\n'+String(message&&message.stack||message||'Неизвестная ошибка'));pre.textContent=entries.slice(-15).join('\n\n')};
    add('Диагностика запущена','Диагностический скрипт загрузился. Адрес: '+location.href);
    window.addEventListener('error',e=>add('JavaScript error',(e.message||'Ошибка')+' ('+(e.filename||'')+':'+(e.lineno||'')+')'));
    document.addEventListener('click',e=>{
      const target=e.target&&e.target.closest&&e.target.closest('#googleSignIn');
      if(target)add('Клик по Google','Клик дошёл до страницы. disabled='+target.disabled+'; type='+target.type);
    },true);
    const status=document.getElementById('authStatus');
    if(status){
      new MutationObserver(()=>add('Статус авторизации',status.textContent||'(пусто)')).observe(status,{childList:true,subtree:true,characterData:true});
    }
    setTimeout(()=>{
      const b=document.getElementById('googleSignIn');
      add('Состояние кнопки','Найдена: '+!!b+'; disabled: '+(b?b.disabled:'—')+'; статус: '+(document.getElementById('authStatus')?.textContent||'(пусто)'));
    },2500);
    window.addEventListener('unhandledrejection',e=>add('Promise rejection',e.reason));
    panel.addEventListener('click',async e=>{
      if(e.target.closest('[data-debug-close]')){panel.classList.add('is-collapsed');return}
      if(e.target.closest('[data-debug-copy]')){
        try{await navigator.clipboard.writeText(pre.textContent);e.target.textContent='Скопировано'}
        catch(_){add('Копирование','Не удалось скопировать автоматически — сделай скриншот')}
      }
    });
    setTimeout(()=>add('Проверка загрузки','app.js: '+(typeof window.supabase!=='undefined'?'Supabase SDK доступен':'Supabase SDK не найден')+'; кнопка Google: '+(document.getElementById('googleSignIn')?'найдена':'не найдена')),1200);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();