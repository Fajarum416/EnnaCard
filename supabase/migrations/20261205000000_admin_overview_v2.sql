-- ==========================================================
-- Migrasi Peningkatan Ringkasan Admin v2 (Kana + Kosakata + Kanji):
-- 1. Memperluas DAU (24j) & WAU (7h) agar menghitung aktivitas dari
--    gabungan tabel sesi (*_sessions.started_at) DAN aktivitas review
--    kartu langsung (*_progress.last_reviewed_at).
-- 2. Menambahkan `top_vocab_mistakes` (Top 10 Kosakata paling sering salah)
--    dan `top_kanji_mistakes` (Top 10 Kanji paling sering salah).
-- 3. Menambahkan `sessions_7d` (jumlah sesi selesai 7 hari terakhir per modul).
-- ==========================================================

CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'total_users', (SELECT count(*)::int FROM public.profiles),
    'dau', (
      SELECT count(DISTINCT user_id)::int FROM (
        SELECT user_id FROM public.study_sessions WHERE started_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.vocab_sessions WHERE started_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.kanji_sessions WHERE started_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.card_progress  WHERE last_reviewed_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.vocab_progress WHERE last_reviewed_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.kanji_progress WHERE last_reviewed_at > now() - interval '1 day'
      ) active_1d
    ),
    'wau', (
      SELECT count(DISTINCT user_id)::int FROM (
        SELECT user_id FROM public.study_sessions WHERE started_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.vocab_sessions WHERE started_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.kanji_sessions WHERE started_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.card_progress  WHERE last_reviewed_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.vocab_progress WHERE last_reviewed_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.kanji_progress WHERE last_reviewed_at > now() - interval '7 days'
      ) active_7d
    ),
    'sessions_7d', jsonb_build_object(
      'kana',  (SELECT count(*)::int FROM public.study_sessions WHERE started_at > now() - interval '7 days'),
      'vocab', (SELECT count(*)::int FROM public.vocab_sessions WHERE started_at > now() - interval '7 days'),
      'kanji', (SELECT count(*)::int FROM public.kanji_sessions WHERE started_at > now() - interval '7 days')
    ),
    'top_mistakes', (
      SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT kana_id, sum(no)::int AS wrong, sum(ok)::int AS correct
        FROM public.card_progress
        GROUP BY kana_id
        HAVING sum(no) > 0
        ORDER BY sum(no) DESC, kana_id
        LIMIT 10
      ) t
    ),
    'top_vocab_mistakes', (
      SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT
          word_id,
          max(level) AS level,
          max(chapter)::int AS chapter,
          sum(no)::int AS wrong,
          sum(ok)::int AS correct
        FROM public.vocab_progress
        GROUP BY word_id
        HAVING sum(no) > 0
        ORDER BY sum(no) DESC, word_id
        LIMIT 10
      ) t
    ),
    'top_kanji_mistakes', (
      SELECT coalesce(jsonb_agg(t), '[]'::jsonb) FROM (
        SELECT
          kanji_id,
          max(level) AS level,
          max(chapter)::int AS chapter,
          sum(no)::int AS wrong,
          sum(ok)::int AS correct
        FROM public.kanji_progress
        GROUP BY kanji_id
        HAVING sum(no) > 0
        ORDER BY sum(no) DESC, kanji_id
        LIMIT 10
      ) t
    )
  );
END $$;

REVOKE ALL ON FUNCTION public.admin_overview() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;
