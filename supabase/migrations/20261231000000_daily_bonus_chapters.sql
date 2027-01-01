-- ============================================================
-- Menambahkan bonus_chapters_today ke get_my_daily_xp_status()
-- ------------------------------------------------------------
-- Aman untuk server live (non-breaking / additive):
-- - Signature fungsi, permission, dan semua field JSON lama tetap sama.
-- - Hanya menambahkan array string baru `bonus_chapters_today`
--   (format: "vocab:n5:1", "kanji:n4:2", dst.) agar tombol Quiz di
--   frontend tidak lagi menghitung bonus akurasi pada bab yang bonusnya
--   sudah terpakai hari ini (zona WIB).
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_my_daily_xp_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid                  UUID := auth.uid();
  v_today_start          TIMESTAMPTZ := ((now() AT TIME ZONE 'Asia/Jakarta')::date::timestamp AT TIME ZONE 'Asia/Jakarta');
  v_quiz_ok              INT := 0;
  v_fc_xp                INT := 0;
  v_bonuses              INT := 0;
  v_bonus_chapters_today JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(x.today_quiz_correct, 0), COALESCE(x.today_flashcard_xp, 0), COALESCE(x.today_bonuses, 0)
  INTO v_quiz_ok, v_fc_xp, v_bonuses
  FROM public._calc_leaderboard_xp(v_today_start, NULL, 'all', v_uid, true) x;

  SELECT COALESCE(jsonb_agg(DISTINCT ck ORDER BY ck), '[]'::jsonb)
  INTO v_bonus_chapters_today
  FROM (
    SELECT ('vocab:' || lower(COALESCE(s.level, 'n5')) || ':' || COALESCE(s.chapter, 1)::text) AS ck
    FROM public.vocab_sessions s
    WHERE s.user_id = v_uid
      AND s.started_at >= v_today_start
      AND COALESCE(s.details->>'mode', 'quiz') <> 'flashcard'
      AND COALESCE(s.total_cards, 0) >= 10
      AND (LEAST(GREATEST(COALESCE(s.correct_cards, 0), 0), s.total_cards) * 10) >= (s.total_cards * 9)
      AND s.started_at <= now() + interval '5 minutes'
      AND (COALESCE(s.synced_at, s.started_at) - s.started_at) <= interval '48 hours'
      AND NOT (s.duration_sec IS NOT NULL AND s.duration_sec > 0 AND (s.duration_sec * 2) < s.total_cards)

    UNION ALL

    SELECT ('kanji:' || lower(COALESCE(s.level, 'n5')) || ':' || COALESCE(s.chapter, 1)::text) AS ck
    FROM public.kanji_sessions s
    WHERE s.user_id = v_uid
      AND s.started_at >= v_today_start
      AND COALESCE(s.details->>'mode', 'quiz') <> 'flashcard'
      AND COALESCE(s.total_cards, 0) >= 10
      AND (LEAST(GREATEST(COALESCE(s.correct_cards, 0), 0), s.total_cards) * 10) >= (s.total_cards * 9)
      AND s.started_at <= now() + interval '5 minutes'
      AND (COALESCE(s.synced_at, s.started_at) - s.started_at) <= interval '48 hours'
      AND NOT (s.duration_sec IS NOT NULL AND s.duration_sec > 0 AND (s.duration_sec * 2) < s.total_cards)
  ) t;

  RETURN jsonb_build_object(
    'today_quiz_correct', COALESCE(v_quiz_ok, 0),
    'today_flashcard_xp', LEAST(COALESCE(v_fc_xp, 0), 20),
    'today_bonuses', LEAST(COALESCE(v_bonuses, 0), 5),
    'bonus_chapters_today', COALESCE(v_bonus_chapters_today, '[]'::jsonb)
  );
END $$;

REVOKE ALL ON FUNCTION public.get_my_daily_xp_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_daily_xp_status() TO authenticated;
