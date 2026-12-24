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
    const describeTarget=e=>{const el=e.target&&e.target.closest&&e.target.closest('#googleSignIn');return el||null};
    const logButtonEvent=(kind,e)=>{const target=describeTarget(e);if(target)add(kind,'Событие дошло до кнопки. disabled='+target.disabled+'; type='+target.type+'; isTrusted='+e.isTrusted)};
    document.addEventListener('pointerdown',e=>logButtonEvent('Касание (pointerdown)',e),true);
    document.addEventListener('touchstart',e=>logButtonEvent('Касание (touchstart)',e),{capture:true,passive:true});
    document.addEventListener('click',e=>logButtonEvent('Клик по Google',e),true);
    const status=document.getElementById('authStatus');
    if(status){
      new MutationObserver(()=>add('Статус авторизации',status.textContent||'(пусто)')).observe(status,{childList:true,subtree:true,characterData:true});
    }
    setTimeout(()=>{
      const b=document.getElementById('googleSignIn');
      add('Состояние кнопки','Найдена: '+!!b+'; disabled: '+(b?b.disabled:'—')+'; статус: '+(document.getElementById('authStatus')?.textContent||'(пусто)'));
      if(b){b.addEventListener('pointerdown',e=>add('Касание самой кнопки','pointerdown; disabled='+b.disabled+'; isTrusted='+e.isTrusted),true);b.addEventListener('click',e=>add('Обработчик самой кнопки','click; disabled='+b.disabled+'; isTrusted='+e.isTrusted),true)}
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