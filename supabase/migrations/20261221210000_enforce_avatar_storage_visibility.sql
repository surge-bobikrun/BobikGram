-- Аватары в приватном бакете должны подчиняться visibility профиля.
-- Раньше достаточно было наличия строки profile_avatars, поэтому любой
-- вошедший пользователь мог подписать URL чужого скрытого аватара.
-- Собственник всегда сохраняет доступ к своим файлам.
-- Повторный запуск безопасен: политика пересоздаётся.

DROP POLICY IF EXISTS avatars_private_read ON storage.objects;

CREATE POLICY avatars_private_read
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'avatars'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR EXISTS (
      SELECT 1
      FROM public.profile_avatars pa
      WHERE pa.user_id::text = (storage.foldername(objects.name))[1]
        AND (
          pa.visibility = 'all'
          OR (
            pa.visibility = 'contacts'
            AND EXISTS (
              SELECT 1
              FROM public.conversation_members mine
              JOIN public.conversation_members peer
                ON peer.conversation_id = mine.conversation_id
              WHERE mine.user_id = (SELECT auth.uid())
                AND peer.user_id = pa.user_id
            )
          )
        )
    )
  )
);
