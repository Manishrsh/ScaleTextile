DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.settings
    GROUP BY factory_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot add unique index on settings(factory_id): duplicate factory_id values exist';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS settings_factory_id_key
  ON public.settings (factory_id);