// Запускается после app.js: все функции и глобальные лексические переменные уже объявлены.
if (typeof supabaseDebugEnabled !== 'undefined' && supabaseDebugEnabled && typeof renderSupabaseDebugPanel === 'function') {
  renderSupabaseDebugPanel();
}
