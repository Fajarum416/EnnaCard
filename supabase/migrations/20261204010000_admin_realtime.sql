-- ==========================================================
-- Mengaktifkan Supabase Realtime untuk tabel progres belajar
-- agar Dashboard Admin (Overview, Users, UserDetail) menerima
-- pembaruan live saat siswa mengerjakan latihan/quiz.
-- Menggunakan blok DO agar idempotent (aman dijalankan ulang).
-- ==========================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['card_progress', 'vocab_progress', 'kanji_progress']
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
END $$;
