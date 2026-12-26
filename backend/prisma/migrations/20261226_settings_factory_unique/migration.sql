-- Prisma's schema declares settings.factory_id as @unique and settings updates
-- use an upsert, which needs a matching unique index for ON CONFLICT.
-- Existing databases created before the constraint existed only have a primary key.

-- Keep the most recently updated row when a factory has duplicates.
DELETE FROM public.settings a
USING public.settings b
WHERE a.factory_id = b.factory_id
  AND (
    COALESCE(a.updated_at, 'epoch'::timestamptz) < COALESCE(b.updated_at, 'epoch'::timestamptz)
    OR (
      COALESCE(a.updated_at, 'epoch'::timestamptz) = COALESCE(b.updated_at, 'epoch'::timestamptz)
      AND a.id < b.id
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS settings_factory_id_key ON public.settings (factory_id);
