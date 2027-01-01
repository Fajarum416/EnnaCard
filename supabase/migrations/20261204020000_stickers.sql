-- ==========================================================
-- Migrasi Sistem Sticker:
-- 1. Bucket Storage publik `stickers` untuk menyimpan gambar diam
--    maupun bergerak (GIF, animated WebP, APNG, PNG, JPG).
-- 2. Tabel `public.sticker_rules` untuk pengaturan slot Home siswa
--    (`home_no_due`, `home_due`) dan aturan skor Quiz (`quiz_result`).
-- ==========================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('stickers', 'stickers', true)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'stickers_public_read'
  ) THEN
    CREATE POLICY stickers_public_read ON storage.objects FOR SELECT
      USING (bucket_id = 'stickers');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'stickers_admin_write'
  ) THEN
    CREATE POLICY stickers_admin_write ON storage.objects FOR ALL
      USING (bucket_id = 'stickers' AND public.is_admin())
      WITH CHECK (bucket_id = 'stickers' AND public.is_admin());
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.sticker_rules (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slot         TEXT NOT NULL CHECK (slot IN ('home_no_due', 'home_due', 'quiz_result')),
  label        TEXT NOT NULL DEFAULT '',
  metric       TEXT CHECK (metric IN ('perfect', 'accuracy', 'wrong_count', 'correct_count')),
  min_value    INT,
  max_value    INT,
  sticker_urls JSONB NOT NULL DEFAULT '[]'::jsonb,
  enabled      BOOLEAN NOT NULL DEFAULT true,
  priority     INT NOT NULL DEFAULT 100,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sticker_rules_slot_priority_idx
  ON public.sticker_rules (slot, priority, created_at);

ALTER TABLE public.sticker_rules ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sticker_rules' AND policyname = 'sticker_rules_public_read'
  ) THEN
    CREATE POLICY sticker_rules_public_read ON public.sticker_rules FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sticker_rules' AND policyname = 'sticker_rules_admin_write'
  ) THEN
    CREATE POLICY sticker_rules_admin_write ON public.sticker_rules FOR ALL
      USING (public.is_admin())
      WITH CHECK (public.is_admin());
  END IF;
END $$;
