// Подтверждает, что UPDATE собственного профиля действительно изменил строку.
(function(){
 if(typeof sb==='undefined'||!sb||typeof sb.from!=='function')return;
 const originalFrom=sb.from.bind(sb);
 sb.from=function(table){
  const query=originalFrom(table);
  if(table!=='profiles')return query;
  const originalUpdate=query.update.bind(query);
  query.update=function(values,options){
   const builder=originalUpdate(values,options),originalEq=builder.eq.bind(builder);
   builder.eq=function(column,value){
    const filtered=originalEq(column,value);
    if(column!=='id'||!user?.id||String(value)!==String(user.id))return filtered;
    const selected=filtered.select('id'),originalThen=selected.then.bind(selected);
    selected.then=function(onFulfilled,onRejected){
     return originalThen(response=>{
      if(!response.error&&(!Array.isArray(response.data)||response.data.length===0)){
       response.error={code:'BG_ZERO_ROWS',message:'Профиль не изменён: база не вернула обновлённую строку.',details:'UPDATE затронул 0 строк. Проверь RLS и наличие собственного профиля.',hint:'Проверь auth.uid() и строку public.profiles.'};
       if(typeof recordSupabaseError==='function')recordSupabaseError('Сохранить профиль',response.error);
      }
      return typeof onFulfilled==='function'?onFulfilled(response):response;
     },onRejected);
    };
    return selected;
   };
   return builder;
  };
  return query;
 };
})();
