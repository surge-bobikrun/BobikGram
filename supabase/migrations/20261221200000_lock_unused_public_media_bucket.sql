-- Старый бакет media не используется текущим клиентом BobikGram.
-- В проверенной базе он пустой. Не удаляем бакет и файлы:
-- только выключаем публичное чтение и задаём ограничения на случай будущей ошибки.
-- Повторный запуск безопасен.

UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 104857600,
  allowed_mime_types = ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
    'audio/mpeg',
    'audio/mp4',
    'audio/ogg',
    'audio/webm',
    'application/pdf',
    'text/plain',
    'application/zip'
  ]::text[]
WHERE id = 'media';
