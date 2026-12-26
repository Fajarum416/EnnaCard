-- ==========================================================
-- Migrasi Fitur Leaderboard Global (Sistem XP Universal + Bonus Konsistensi & Modal Profil)
-- - Tab 'weekly'   : Total XP sesi + bonus konsistensi sejak Senin 00:00 WIB (reset mingguan)
-- - Tab 'all_time' : Total akumulasi XP seluruh sesi + bonus konsistensi sejak awal
-- - RPC 'get_leaderboard_profile(p_entry_key)' : Detail performa publik siswa (tanpa email/UUID)
-- Mendukung filter modul: 'all' | 'kana' | 'vocab' | 'kanji'
-- Aman untuk data live (murni CREATE OR REPLACE FUNCTION STABLE / read-only).
-- Akun Admin (`role = 'admin'`) dan akun nonaktif (`disabled = true`) otomatis dikecualikan.
-- ==========================================================

CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_period TEXT DEFAULT 'weekly',
  p_module TEXT DEFAULT 'all',
  p_limit  INT  DEFAULT 50
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid         UUID := auth.uid();
  v_period      TEXT := CASE WHEN p_period = 'all_time' THEN 'all_time' ELSE 'weekly' END;
  v_module      TEXT := CASE WHEN p_module IN ('kana', 'vocab', 'kanji') THEN p_module ELSE 'all' END;
  v_limit       INT  := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_week_start  TIMESTAMPTZ := date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_week_end    TIMESTAMPTZ := v_week_start + interval '7 days';
  v_is_admin    BOOLEAN := public.is_admin();
  v_entries     JSONB;
  v_me          JSONB;
  v_total       INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  WITH eligible_users AS (
    SELECT
      p.id,
      COALESCE(NULLIF(trim(p.display_name), ''), 'Pelajar') AS display_name,
      p.avatar_url,
      COALESCE(p.learning_level, 'beginner') AS learning_level
    FROM public.profiles p
    WHERE p.role <> 'admin'
      AND p.disabled = false
  ),
  all_sessions AS (
    SELECT
      s.user_id,
      s.started_at,
      (s.total_cards > 0 AND (s.correct_cards * 2) >= s.total_cards) AS is_valid,
      CASE
        WHEN s.total_cards <= 0 OR (s.correct_cards * 2) < s.total_cards THEN 0
        ELSE
          LEAST(GREATEST(s.correct_cards, 0), 60) * 1
          + CASE
              WHEN s.total_cards >= 5 AND s.correct_cards >= s.total_cards THEN 10
              WHEN s.total_cards >= 5 AND (s.correct_cards * 10) >= (s.total_cards * 9) THEN 5
              ELSE 0
            END
      END AS xp
    FROM public.study_sessions s
    WHERE (v_period = 'all_time' OR s.started_at >= v_week_start)
      AND v_module IN ('all', 'kana')

    UNION ALL

    SELECT
      s.user_id,
      s.started_at,
      (s.total_cards > 0 AND (s.correct_cards * 2) >= s.total_cards) AS is_valid,
      CASE
        WHEN s.total_cards <= 0 OR (s.correct_cards * 2) < s.total_cards THEN 0
        ELSE
          LEAST(GREATEST(s.correct_cards, 0), 60) * 2
          + CASE
              WHEN s.total_cards >= 5 AND s.correct_cards >= s.total_cards THEN 15
              WHEN s.total_cards >= 5 AND (s.correct_cards * 10) >= (s.total_cards * 9) THEN 8
              ELSE 0
            END
      END AS xp
    FROM public.vocab_sessions s
    WHERE (v_period = 'all_time' OR s.started_at >= v_week_start)
      AND v_module IN ('all', 'vocab')

    UNION ALL

    SELECT
      s.user_id,
      s.started_at,
      (s.total_cards > 0 AND (s.correct_cards * 2) >= s.total_cards) AS is_valid,
      CASE
        WHEN s.total_cards <= 0 OR (s.correct_cards * 2) < s.total_cards THEN 0
        ELSE
          LEAST(GREATEST(s.correct_cards, 0), 60) * 3
          + CASE
              WHEN s.total_cards >= 5 AND s.correct_cards >= s.total_cards THEN 20
              WHEN s.total_cards >= 5 AND (s.correct_cards * 10) >= (s.total_cards * 9) THEN 10
              ELSE 0
            END
      END AS xp
    FROM public.kanji_sessions s
    WHERE (v_period = 'all_time' OR s.started_at >= v_week_start)
      AND v_module IN ('all', 'kanji')
  ),
  session_stats AS (
    SELECT
      s.user_id,
      SUM(s.xp)::int AS session_xp,
      COUNT(*)::int AS sessions_cnt,
      (COUNT(DISTINCT (s.started_at AT TIME ZONE 'Asia/Jakarta')::date) FILTER (WHERE s.is_valid))::int AS active_days,
      BOOL_OR(s.is_valid AND s.started_at >= v_week_start) AS active_this_week
    FROM all_sessions s
    GROUP BY s.user_id
  ),
  progress_stats AS (
    SELECT
      user_id,
      SUM(mastered_cnt)::int AS mastered_cnt,
      SUM(learned_cnt)::int AS learned_cnt,
      SUM(due_cnt)::int AS due_cnt
    FROM (
      SELECT
        cp.user_id,
        COUNT(*) FILTER (WHERE cp.box >= 4)::int AS mastered_cnt,
        COUNT(*)::int AS learned_cnt,
        COUNT(*) FILTER (WHERE cp.due_at IS NOT NULL AND cp.due_at <= now())::int AS due_cnt
      FROM public.card_progress cp
      WHERE v_module IN ('all', 'kana')
      GROUP BY cp.user_id

      UNION ALL

      SELECT
        vp.user_id,
        COUNT(*) FILTER (WHERE vp.box >= 4)::int AS mastered_cnt,
        COUNT(*)::int AS learned_cnt,
        COUNT(*) FILTER (WHERE vp.due_at IS NOT NULL AND vp.due_at <= now())::int AS due_cnt
      FROM public.vocab_progress vp
      WHERE v_module IN ('all', 'vocab')
      GROUP BY vp.user_id

      UNION ALL

      SELECT
        kp.user_id,
        COUNT(*) FILTER (WHERE kp.box >= 4)::int AS mastered_cnt,
        COUNT(*)::int AS learned_cnt,
        COUNT(*) FILTER (WHERE kp.due_at IS NOT NULL AND kp.due_at <= now())::int AS due_cnt
      FROM public.kanji_progress kp
      WHERE v_module IN ('all', 'kanji')
      GROUP BY kp.user_id
    ) p
    GROUP BY user_id
  ),
  combined AS (
    SELECT
      u.id,
      u.display_name,
      u.avatar_url,
      u.learning_level,
      (
        COALESCE(ss.session_xp, 0)
        + COALESCE(ss.active_days, 0) * 10
        + CASE
            WHEN COALESCE(ss.active_this_week, false)
             AND COALESCE(ps.learned_cnt, 0) > 0
             AND COALESCE(ps.due_cnt, 0) = 0
            THEN 15
            ELSE 0
          END
      )::int AS score,
      COALESCE(ps.mastered_cnt, 0)::int AS mastered_count,
      COALESCE(ss.sessions_cnt, 0)::int AS sessions_count
    FROM eligible_users u
    LEFT JOIN session_stats  ss ON ss.user_id = u.id
    LEFT JOIN progress_stats ps ON ps.user_id = u.id
  ),
  ranked AS (
    SELECT
      c.*,
      ROW_NUMBER() OVER (
        ORDER BY c.score DESC, c.mastered_count DESC, c.sessions_count DESC, c.display_name ASC, c.id ASC
      )::int AS rank,
      LAG(c.score) OVER (
        ORDER BY c.score DESC, c.mastered_count DESC, c.sessions_count DESC, c.display_name ASC, c.id ASC
      )::int AS prev_score
    FROM combined c
    WHERE c.score > 0
  )
  SELECT
    (SELECT COUNT(*)::int FROM ranked),
    (
      SELECT COALESCE(jsonb_agg(row_json ORDER BY r.rank), '[]'::jsonb)
      FROM (
        SELECT
          r.rank,
          jsonb_build_object(
            'entry_key', left(md5(r.id::text), 12),
            'rank', r.rank,
            'display_name', r.display_name,
            'avatar_url', r.avatar_url,
            'learning_level', r.learning_level,
            'score', r.score,
            'mastered_count', r.mastered_count,
            'sessions_count', r.sessions_count,
            'is_me', (r.id = v_uid)
          ) AS row_json
        FROM ranked r
        ORDER BY r.rank
        LIMIT v_limit
      ) r
    ),
    CASE
      WHEN v_is_admin THEN
        jsonb_build_object(
          'is_admin_viewer', true,
          'rank', NULL,
          'score', 0,
          'mastered_count', 0,
          'sessions_count', 0,
          'points_to_next', NULL
        )
      ELSE (
        SELECT COALESCE(
          (
            SELECT jsonb_build_object(
              'is_admin_viewer', false,
              'rank', r.rank,
              'display_name', r.display_name,
              'avatar_url', r.avatar_url,
              'learning_level', r.learning_level,
              'score', r.score,
              'mastered_count', r.mastered_count,
              'sessions_count', r.sessions_count,
              'points_to_next', CASE WHEN r.prev_score IS NOT NULL THEN GREATEST(r.prev_score - r.score + 1, 1) ELSE NULL END
            )
            FROM ranked r
            WHERE r.id = v_uid
          ),
          (
            SELECT jsonb_build_object(
              'is_admin_viewer', false,
              'rank', NULL,
              'display_name', u.display_name,
              'avatar_url', u.avatar_url,
              'learning_level', u.learning_level,
              'score', 0,
              'mastered_count', COALESCE((SELECT mastered_cnt FROM progress_stats WHERE user_id = u.id), 0),
              'sessions_count', 0,
              'points_to_next', NULL
            )
            FROM eligible_users u
            WHERE u.id = v_uid
          )
        )
      )
    END
  INTO v_total, v_entries, v_me;

  RETURN jsonb_build_object(
    'period', v_period,
    'module', v_module,
    'week_starts_at', v_week_start,
    'week_ends_at', v_week_end,
    'total_ranked', COALESCE(v_total, 0),
    'entries', COALESCE(v_entries, '[]'::jsonb),
    'me', v_me
  );
END $$;

REVOKE ALL ON FUNCTION public.get_leaderboard(TEXT, TEXT, INT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(TEXT, TEXT, INT) TO authenticated;

-- ==========================================================
-- RPC Profil Performa Publik Siswa pada Papan Peringkat
-- Hanya mengembalikan metrik belajar publik berdasarkan entry_key (tanpa email/UUID).
-- ==========================================================
CREATE OR REPLACE FUNCTION public.get_leaderboard_profile(
  p_entry_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid             UUID := auth.uid();
  v_target_id       UUID;
  v_display_name    TEXT;
  v_avatar_url      TEXT;
  v_learning_level  TEXT;
  v_week_start      TIMESTAMPTZ := date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_week_start_date DATE := (v_week_start AT TIME ZONE 'Asia/Jakarta')::date;
  v_today_wib       DATE := (now() AT TIME ZONE 'Asia/Jakarta')::date;

  v_weekly_session_xp     INT := 0;
  v_all_time_session_xp   INT := 0;
  v_weekly_active_days    INT := 0;
  v_all_time_active_days  INT := 0;
  v_total_sessions        INT := 0;
  v_weekly_sessions       INT := 0;
  v_avg_accuracy_pct      INT := 0;
  v_streak_days           INT := 0;
  v_active_days_week      JSONB := '[]'::jsonb;

  v_hiragana_mastered     INT := 0;
  v_hiragana_learned      INT := 0;
  v_katakana_mastered     INT := 0;
  v_katakana_learned      INT := 0;
  v_vocab_mastered        INT := 0;
  v_vocab_learned         INT := 0;
  v_kanji_mastered        INT := 0;
  v_kanji_learned         INT := 0;

  v_kana_due              INT := 0;
  v_vocab_due             INT := 0;
  v_kanji_due             INT := 0;
  v_total_due             INT := 0;
  v_total_learned         INT := 0;
  v_is_on_time            BOOLEAN := false;
  v_on_time_bonus_xp      INT := 0;
  v_weekly_consistency_xp INT := 0;
  v_all_consistency_xp    INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT
    p.id,
    COALESCE(NULLIF(trim(p.display_name), ''), 'Pelajar'),
    p.avatar_url,
    COALESCE(p.learning_level, 'beginner')
  INTO v_target_id, v_display_name, v_avatar_url, v_learning_level
  FROM public.profiles p
  WHERE p.role <> 'admin'
    AND p.disabled = false
    AND left(md5(p.id::text), 12) = p_entry_key
  LIMIT 1;

  IF v_target_id IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- 1. Agregasi sesi belajar, XP, akurasi, hari aktif, dan streak (WIB)
  WITH user_sessions AS (
    SELECT
      s.started_at,
      s.total_cards,
      s.correct_cards,
      (s.total_cards > 0 AND (s.correct_cards * 2) >= s.total_cards) AS is_valid,
      CASE
        WHEN s.total_cards <= 0 OR (s.correct_cards * 2) < s.total_cards THEN 0
        ELSE
          LEAST(GREATEST(s.correct_cards, 0), 60) * 1
          + CASE
              WHEN s.total_cards >= 5 AND s.correct_cards >= s.total_cards THEN 10
              WHEN s.total_cards >= 5 AND (s.correct_cards * 10) >= (s.total_cards * 9) THEN 5
              ELSE 0
            END
      END AS xp
    FROM public.study_sessions s
    WHERE s.user_id = v_target_id

    UNION ALL

    SELECT
      s.started_at,
      s.total_cards,
      s.correct_cards,
      (s.total_cards > 0 AND (s.correct_cards * 2) >= s.total_cards) AS is_valid,
      CASE
        WHEN s.total_cards <= 0 OR (s.correct_cards * 2) < s.total_cards THEN 0
        ELSE
          LEAST(GREATEST(s.correct_cards, 0), 60) * 2
          + CASE
              WHEN s.total_cards >= 5 AND s.correct_cards >= s.total_cards THEN 15
              WHEN s.total_cards >= 5 AND (s.correct_cards * 10) >= (s.total_cards * 9) THEN 8
              ELSE 0
            END
      END AS xp
    FROM public.vocab_sessions s
    WHERE s.user_id = v_target_id

    UNION ALL

    SELECT
      s.started_at,
      s.total_cards,
      s.correct_cards,
      (s.total_cards > 0 AND (s.correct_cards * 2) >= s.total_cards) AS is_valid,
      CASE
        WHEN s.total_cards <= 0 OR (s.correct_cards * 2) < s.total_cards THEN 0
        ELSE
          LEAST(GREATEST(s.correct_cards, 0), 60) * 3
          + CASE
              WHEN s.total_cards >= 5 AND s.correct_cards >= s.total_cards THEN 20
              WHEN s.total_cards >= 5 AND (s.correct_cards * 10) >= (s.total_cards * 9) THEN 10
              ELSE 0
            END
      END AS xp
    FROM public.kanji_sessions s
    WHERE s.user_id = v_target_id
  ),
  valid_days AS (
    SELECT DISTINCT (started_at AT TIME ZONE 'Asia/Jakarta')::date AS d
    FROM user_sessions
    WHERE is_valid
  ),
  streak_anchor AS (
    SELECT CASE
      WHEN EXISTS (SELECT 1 FROM valid_days WHERE d = v_today_wib) THEN v_today_wib
      WHEN EXISTS (SELECT 1 FROM valid_days WHERE d = v_today_wib - 1) THEN v_today_wib - 1
      ELSE NULL
    END AS anchor_day
  ),
  streak_calc AS (
    SELECT
      vd.d,
      (sa.anchor_day - vd.d)::int AS diff,
      (ROW_NUMBER() OVER (ORDER BY vd.d DESC) - 1)::int AS rn
    FROM valid_days vd
    CROSS JOIN streak_anchor sa
    WHERE sa.anchor_day IS NOT NULL
      AND vd.d <= sa.anchor_day
  )
  SELECT
    COALESCE(SUM(us.xp) FILTER (WHERE us.started_at >= v_week_start), 0)::int,
    COALESCE(SUM(us.xp), 0)::int,
    COALESCE((SELECT COUNT(*)::int FROM valid_days WHERE d >= v_week_start_date), 0),
    COALESCE((SELECT COUNT(*)::int FROM valid_days), 0),
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE us.started_at >= v_week_start)::int,
    CASE
      WHEN COALESCE(SUM(us.total_cards), 0) > 0
      THEN ROUND((SUM(us.correct_cards)::numeric * 100.0) / SUM(us.total_cards)::numeric)::int
      ELSE 0
    END,
    COALESCE((SELECT COUNT(*)::int FROM streak_calc WHERE diff = rn), 0),
    COALESCE(
      (
        SELECT jsonb_agg(dow ORDER BY dow)
        FROM (
          SELECT DISTINCT EXTRACT(ISODOW FROM d)::int AS dow
          FROM valid_days
          WHERE d >= v_week_start_date AND d <= v_week_start_date + 6
        ) w
      ),
      '[]'::jsonb
    )
  INTO
    v_weekly_session_xp,
    v_all_time_session_xp,
    v_weekly_active_days,
    v_all_time_active_days,
    v_total_sessions,
    v_weekly_sessions,
    v_avg_accuracy_pct,
    v_streak_days,
    v_active_days_week
  FROM user_sessions us;

  -- 2. Rincian hafalan & jatuh tempo FSRS per modul
  SELECT
    COUNT(*) FILTER (WHERE kana_id LIKE 'hiragana:%' AND box >= 4)::int,
    COUNT(*) FILTER (WHERE kana_id LIKE 'hiragana:%')::int,
    COUNT(*) FILTER (WHERE kana_id LIKE 'katakana:%' AND box >= 4)::int,
    COUNT(*) FILTER (WHERE kana_id LIKE 'katakana:%')::int,
    COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at <= now())::int
  INTO
    v_hiragana_mastered,
    v_hiragana_learned,
    v_katakana_mastered,
    v_katakana_learned,
    v_kana_due
  FROM public.card_progress
  WHERE user_id = v_target_id;

  SELECT
    COUNT(*) FILTER (WHERE box >= 4)::int,
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at <= now())::int
  INTO v_vocab_mastered, v_vocab_learned, v_vocab_due
  FROM public.vocab_progress
  WHERE user_id = v_target_id;

  SELECT
    COUNT(*) FILTER (WHERE box >= 4)::int,
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at <= now())::int
  INTO v_kanji_mastered, v_kanji_learned, v_kanji_due
  FROM public.kanji_progress
  WHERE user_id = v_target_id;

  v_total_due := COALESCE(v_kana_due, 0) + COALESCE(v_vocab_due, 0) + COALESCE(v_kanji_due, 0);
  v_total_learned :=
    COALESCE(v_hiragana_learned, 0) + COALESCE(v_katakana_learned, 0)
    + COALESCE(v_vocab_learned, 0) + COALESCE(v_kanji_learned, 0);

  v_is_on_time := (v_total_due = 0 AND v_total_learned > 0);
  v_weekly_consistency_xp := COALESCE(v_weekly_active_days, 0) * 10;
  v_all_consistency_xp := COALESCE(v_all_time_active_days, 0) * 10;
  v_on_time_bonus_xp := CASE WHEN v_weekly_active_days > 0 AND v_is_on_time THEN 15 ELSE 0 END;

  RETURN jsonb_build_object(
    'entry_key', p_entry_key,
    'display_name', v_display_name,
    'avatar_url', v_avatar_url,
    'learning_level', v_learning_level,
    'is_me', (v_target_id = v_uid),
    'weekly_xp', v_weekly_session_xp + v_weekly_consistency_xp + v_on_time_bonus_xp,
    'all_time_xp', v_all_time_session_xp + v_all_consistency_xp + v_on_time_bonus_xp,
    'weekly_consistency_xp', v_weekly_consistency_xp,
    'weekly_on_time_bonus_xp', v_on_time_bonus_xp,
    'total_sessions', v_total_sessions,
    'weekly_sessions', v_weekly_sessions,
    'avg_accuracy_pct', v_avg_accuracy_pct,
    'streak_days', v_streak_days,
    'active_days_this_week', v_active_days_week,
    'today_isodow', EXTRACT(ISODOW FROM v_today_wib)::int,
    'mastery', jsonb_build_object(
      'hiragana_mastered', v_hiragana_mastered,
      'hiragana_learned', v_hiragana_learned,
      'katakana_mastered', v_katakana_mastered,
      'katakana_learned', v_katakana_learned,
      'vocab_mastered', v_vocab_mastered,
      'vocab_learned', v_vocab_learned,
      'kanji_mastered', v_kanji_mastered,
      'kanji_learned', v_kanji_learned
    ),
    'fsrs', jsonb_build_object(
      'total_due', v_total_due,
      'kana_due', v_kana_due,
      'vocab_due', v_vocab_due,
      'kanji_due', v_kanji_due,
      'is_on_time', v_is_on_time
    )
  );
END $$;

REVOKE ALL ON FUNCTION public.get_leaderboard_profile(TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_profile(TEXT) TO authenticated;
