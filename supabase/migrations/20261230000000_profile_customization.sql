-- ==========================================================
-- Profile Customization (Banner 3:1, Card Frame, Motto)
-- Menambahkan kustomisasi tampilan profil untuk Kartu Profil,
-- Podium Top 3, daftar Papan Peringkat (#4+), dan Modal Profil Peserta.
-- ==========================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS banner TEXT,
  ADD COLUMN IF NOT EXISTS card_frame TEXT NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS motto TEXT;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_card_frame_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_card_frame_check
  CHECK (card_frame IN ('auto', 'none', 'primary', 'sakura', 'emerald', 'amber'));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_motto_len_check;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_motto_len_check
  CHECK (motto IS NULL OR char_length(motto) <= 80);

-- Izinkan user memperbarui kustomisasi profil miliknya sendiri (tetap lindungi role & disabled)
GRANT UPDATE (
  banner,
  card_frame,
  motto
) ON public.profiles TO authenticated;

-- ----------------------------------------------------------
-- Perbarui RPC get_leaderboard agar menyertakan banner, card_frame, motto
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_period  TEXT DEFAULT 'weekly',
  p_module  TEXT DEFAULT 'all',
  p_limit   INT  DEFAULT 50,
  p_level   TEXT DEFAULT 'all',
  p_scope   TEXT DEFAULT 'global',
  p_room_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid             UUID := auth.uid();
  v_scope           TEXT := CASE WHEN p_scope = 'league' THEN 'league' ELSE 'global' END;
  v_period          TEXT := CASE WHEN p_scope = 'league' THEN 'weekly' WHEN p_period = 'all_time' THEN 'all_time' ELSE 'weekly' END;
  v_module          TEXT := CASE WHEN p_scope = 'league' THEN 'all' WHEN p_module IN ('kana', 'vocab', 'kanji') THEN p_module ELSE 'all' END;
  v_level           TEXT := CASE WHEN p_scope = 'league' THEN 'all' WHEN p_level IN ('beginner', 'n5', 'n4', 'jft') THEN p_level ELSE 'all' END;
  v_limit           INT  := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
  v_week_start      TIMESTAMPTZ := date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_week_start_date DATE        := (v_week_start AT TIME ZONE 'Asia/Jakarta')::date;
  v_week_end        TIMESTAMPTZ := v_week_start + interval '7 days';
  v_since           TIMESTAMPTZ := CASE WHEN v_period = 'all_time' THEN NULL ELSE v_week_start END;
  v_enforce_sync    BOOLEAN     := (v_period = 'weekly');
  v_is_admin        BOOLEAN     := public.is_admin();

  v_room_id         UUID := NULL;
  v_my_room_id      UUID := NULL;
  v_room_tier       TEXT := 'bronze';
  v_room_number     INT  := 1;
  v_room_size       INT  := 0;
  v_promote_cnt     INT  := 0;
  v_demote_cnt      INT  := 0;
  v_min_promote_xp  INT  := 150;
  v_is_small_room   BOOLEAN := false;
  v_all_rooms       JSONB := '[]'::jsonb;
  v_league_meta     JSONB := NULL;

  v_entries         JSONB;
  v_me              JSONB;
  v_total           INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  PERFORM public.sync_weekly_on_time_bonuses(CASE WHEN v_is_admin THEN NULL ELSE v_uid END);

  IF v_scope = 'league' THEN
    PERFORM public.settle_and_sync_leagues(CASE WHEN v_is_admin THEN NULL ELSE v_uid END);

    IF NOT v_is_admin THEN
      SELECT m.room_id INTO v_my_room_id
      FROM public.leaderboard_league_members m
      WHERE m.user_id = v_uid AND m.week_start = v_week_start_date
      LIMIT 1;
    END IF;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', rm.id,
          'tier', rm.tier,
          'room_number', rm.room_number,
          'room_size', rm.cnt,
          'is_my_room', (rm.id = v_my_room_id)
        )
        ORDER BY public._league_tier_rank(rm.tier) DESC, rm.room_number ASC
      ),
      '[]'::jsonb
    )
    INTO v_all_rooms
    FROM (
      SELECT r.id, r.tier, r.room_number, COUNT(m.user_id)::int AS cnt
      FROM public.leaderboard_league_rooms r
      LEFT JOIN public.leaderboard_league_members m ON m.room_id = r.id
      WHERE r.week_start = v_week_start_date
      GROUP BY r.id, r.tier, r.room_number
    ) rm;

    IF p_room_id IS NOT NULL THEN
      SELECT r.id, r.tier, r.room_number, COUNT(m.user_id)::int
      INTO v_room_id, v_room_tier, v_room_number, v_room_size
      FROM public.leaderboard_league_rooms r
      LEFT JOIN public.leaderboard_league_members m ON m.room_id = r.id
      WHERE r.week_start = v_week_start_date AND r.id = p_room_id
      GROUP BY r.id, r.tier, r.room_number
      LIMIT 1;
    END IF;

    IF v_room_id IS NULL AND v_my_room_id IS NOT NULL THEN
      SELECT r.id, r.tier, r.room_number,
             (SELECT COUNT(*)::int FROM public.leaderboard_league_members mm WHERE mm.room_id = r.id)
      INTO v_room_id, v_room_tier, v_room_number, v_room_size
      FROM public.leaderboard_league_rooms r
      WHERE r.id = v_my_room_id
      LIMIT 1;
    END IF;

    IF v_room_id IS NULL THEN
      SELECT r.id, r.tier, r.room_number, COUNT(m.user_id)::int
      INTO v_room_id, v_room_tier, v_room_number, v_room_size
      FROM public.leaderboard_league_rooms r
      LEFT JOIN public.leaderboard_league_members m ON m.room_id = r.id
      WHERE r.week_start = v_week_start_date
      GROUP BY r.id, r.tier, r.room_number
      ORDER BY public._league_tier_rank(r.tier) DESC, COUNT(m.user_id) DESC, r.room_number ASC
      LIMIT 1;
    END IF;

    v_room_size     := COALESCE(v_room_size, 0);
    v_is_small_room := (v_room_size < 5);

    IF v_is_small_room THEN
      v_promote_cnt    := 0;
      v_demote_cnt     := 0;
      v_min_promote_xp := CASE WHEN v_room_tier = 'diamond' THEN 0 ELSE 300 END;
    ELSE
      v_promote_cnt    := CASE WHEN v_room_tier = 'diamond' THEN 0 ELSE GREATEST(1, FLOOR(v_room_size * 0.20)::int) END;
      v_demote_cnt     := CASE WHEN v_room_tier = 'bronze'  THEN 0 ELSE GREATEST(1, FLOOR(v_room_size * 0.20)::int) END;
      v_min_promote_xp := CASE WHEN v_room_tier = 'diamond' THEN 0 ELSE 150 END;
    END IF;

    SELECT jsonb_build_object(
      'room_id', v_room_id,
      'my_room_id', v_my_room_id,
      'is_viewing_own_room', (v_is_admin OR v_my_room_id IS NULL OR v_room_id = v_my_room_id),
      'tier', COALESCE(v_room_tier, 'bronze'),
      'highest_tier', COALESCE(ls.highest_tier, COALESCE(v_room_tier, 'bronze')),
      'room_number', COALESCE(v_room_number, 1),
      'room_size', v_room_size,
      'promote_count', v_promote_cnt,
      'demote_count', v_demote_cnt,
      'min_promote_xp', v_min_promote_xp,
      'is_small_room', v_is_small_room,
      'last_outcome', ls.last_outcome,
      'last_rank', ls.last_rank,
      'last_settled_week', ls.last_settled_week,
      'rooms', v_all_rooms,
      'admin_rooms', v_all_rooms
    )
    INTO v_league_meta
    FROM (SELECT 1) dummy
    LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = v_uid;
  END IF;

  WITH level_evidence AS (
    SELECT user_id, lower(level) AS lvl, 5 AS weight FROM public.vocab_sessions WHERE total_cards > 0 AND (correct_cards * 2) >= total_cards
    UNION ALL
    SELECT user_id, lower(level) AS lvl, 5 AS weight FROM public.kanji_sessions WHERE total_cards > 0 AND (correct_cards * 2) >= total_cards
    UNION ALL
    SELECT user_id, lower(level) AS lvl, 1 AS weight FROM public.vocab_progress
    UNION ALL
    SELECT user_id, lower(level) AS lvl, 1 AS weight FROM public.kanji_progress
  ),
  qualified_levels AS (
    SELECT user_id, lvl FROM level_evidence WHERE lvl IN ('n5', 'n4', 'jft') GROUP BY user_id, lvl HAVING SUM(weight) >= 5
  ),
  detected_levels AS (
    SELECT user_id, CASE WHEN BOOL_OR(lvl = 'jft') THEN 'jft' WHEN BOOL_OR(lvl = 'n4') THEN 'n4' WHEN BOOL_OR(lvl = 'n5') THEN 'n5' ELSE 'beginner' END AS effective_level
    FROM qualified_levels GROUP BY user_id
  ),
  eligible_users AS (
    SELECT
      p.id,
      COALESCE(NULLIF(trim(p.display_name), ''), 'Pelajar') AS display_name,
      p.avatar_url,
      p.banner,
      COALESCE(p.card_frame, 'auto') AS card_frame,
      p.motto,
      COALESCE(p.leaderboard_level_override, dl.effective_level, 'beginner') AS learning_level,
      COALESCE(ls.tier, 'bronze') AS league_tier
    FROM public.profiles p
    LEFT JOIN detected_levels dl ON dl.user_id = p.id
    LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = p.id
    WHERE p.role <> 'admin'
      AND p.disabled = false
      AND (v_level = 'all' OR COALESCE(p.leaderboard_level_override, dl.effective_level, 'beginner') = v_level)
      AND (v_scope <> 'league' OR (v_room_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.leaderboard_league_members m WHERE m.room_id = v_room_id AND m.user_id = p.id
      )))
  ),
  session_stats AS (
    SELECT * FROM public._calc_leaderboard_xp(v_since, NULL, v_module, NULL, v_enforce_sync)
  ),
  mastery_stats AS (
    SELECT user_id, SUM(mastered_cnt)::int AS mastered_cnt
    FROM (
      SELECT cp.user_id, COUNT(*) FILTER (WHERE cp.box >= 4)::int AS mastered_cnt FROM public.card_progress cp WHERE v_module IN ('all', 'kana') GROUP BY cp.user_id
      UNION ALL
      SELECT vp.user_id, COUNT(*) FILTER (WHERE vp.box >= 4)::int AS mastered_cnt FROM public.vocab_progress vp WHERE v_module IN ('all', 'vocab') GROUP BY vp.user_id
      UNION ALL
      SELECT kp.user_id, COUNT(*) FILTER (WHERE kp.box >= 4)::int AS mastered_cnt FROM public.kanji_progress kp WHERE v_module IN ('all', 'kanji') GROUP BY kp.user_id
    ) m
    GROUP BY user_id
  ),
  combined AS (
    SELECT
      u.id,
      u.display_name,
      u.avatar_url,
      u.banner,
      u.card_frame,
      u.motto,
      u.learning_level,
      u.league_tier,
      COALESCE(ss.total_xp, 0)::int AS score,
      COALESCE(ss.weekly_accuracy_pct, 0)::int AS accuracy_pct,
      ss.last_score_at,
      COALESCE(ms.mastered_cnt, 0)::int AS mastered_count,
      COALESCE(ss.sessions_cnt, 0)::int AS sessions_count
    FROM eligible_users u
    LEFT JOIN session_stats ss ON ss.user_id = u.id
    LEFT JOIN mastery_stats ms ON ms.user_id = u.id
  ),
  ranked AS (
    SELECT
      c.*,
      ROW_NUMBER() OVER (
        ORDER BY c.score DESC, c.accuracy_pct DESC, c.last_score_at ASC NULLS LAST, c.id ASC
      )::int AS rank,
      LAG(c.score) OVER (
        ORDER BY c.score DESC, c.accuracy_pct DESC, c.last_score_at ASC NULLS LAST, c.id ASC
      )::int AS prev_score
    FROM combined c
    WHERE (v_scope = 'league' OR c.score > 0)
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
            'banner', r.banner,
            'card_frame', r.card_frame,
            'motto', r.motto,
            'learning_level', r.learning_level,
            'league_tier', r.league_tier,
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
        jsonb_build_object('is_admin_viewer', true, 'rank', NULL, 'score', 0, 'mastered_count', 0, 'sessions_count', 0, 'points_to_next', NULL)
      ELSE (
        SELECT COALESCE(
          (
            SELECT jsonb_build_object(
              'is_admin_viewer', false,
              'rank', r.rank,
              'display_name', r.display_name,
              'avatar_url', r.avatar_url,
              'banner', r.banner,
              'card_frame', r.card_frame,
              'motto', r.motto,
              'learning_level', r.learning_level,
              'score', r.score,
              'mastered_count', r.mastered_count,
              'sessions_count', r.sessions_count,
              'points_to_next', CASE WHEN r.prev_score IS NOT NULL THEN GREATEST(r.prev_score - r.score + 1, 1) ELSE NULL END
            )
            FROM ranked r WHERE r.id = v_uid
          ),
          (
            SELECT jsonb_build_object(
              'is_admin_viewer', false,
              'rank', NULL,
              'display_name', u.display_name,
              'avatar_url', u.avatar_url,
              'banner', u.banner,
              'card_frame', u.card_frame,
              'motto', u.motto,
              'learning_level', u.learning_level,
              'score', 0,
              'mastered_count', COALESCE((SELECT mastered_cnt FROM mastery_stats WHERE user_id = u.id), 0),
              'sessions_count', 0,
              'points_to_next', NULL
            )
            FROM eligible_users u WHERE u.id = v_uid
          )
        )
      )
    END
  INTO v_total, v_entries, v_me;

  RETURN jsonb_build_object(
    'scope', v_scope,
    'period', v_period,
    'module', v_module,
    'level', v_level,
    'week_starts_at', v_week_start,
    'week_ends_at', v_week_end,
    'total_ranked', COALESCE(v_total, 0),
    'entries', COALESCE(v_entries, '[]'::jsonb),
    'me', v_me,
    'league', v_league_meta
  );
END $$;

REVOKE ALL ON FUNCTION public.get_leaderboard(TEXT, TEXT, INT, TEXT, TEXT, UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(TEXT, TEXT, INT, TEXT, TEXT, UUID) TO authenticated;

-- ----------------------------------------------------------
-- Perbarui RPC get_leaderboard_profile agar menyertakan banner, card_frame, motto, teacher_name
-- ----------------------------------------------------------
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
  v_uid                   UUID := auth.uid();
  v_target_id             UUID;
  v_display_name          TEXT;
  v_avatar_url            TEXT;
  v_banner                TEXT;
  v_card_frame            TEXT := 'auto';
  v_motto                 TEXT;
  v_teacher_name          TEXT;
  v_learning_level        TEXT;
  v_league_tier           TEXT := 'bronze';
  v_highest_league_tier   TEXT := 'bronze';
  v_week_start            TIMESTAMPTZ := date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_week_start_date       DATE := (v_week_start AT TIME ZONE 'Asia/Jakarta')::date;
  v_today_wib             DATE := (now() AT TIME ZONE 'Asia/Jakarta')::date;

  v_weekly_xp             INT := 0;
  v_all_time_xp           INT := 0;
  v_weekly_active_days    INT := 0;
  v_weekly_on_time_xp     INT := 0;
  v_weekly_sessions       INT := 0;
  v_total_sessions        INT := 0;
  v_avg_accuracy_pct      INT := 0;
  v_today_quiz_correct    INT := 0;
  v_today_flashcard_xp    INT := 0;
  v_today_bonuses         INT := 0;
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
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT
    p.id,
    COALESCE(NULLIF(trim(p.display_name), ''), 'Pelajar'),
    p.avatar_url,
    p.banner,
    COALESCE(p.card_frame, 'auto'),
    p.motto,
    p.teacher_name,
    COALESCE(p.learning_level, 'beginner'),
    COALESCE(ls.tier, 'bronze'),
    COALESCE(ls.highest_tier, 'bronze')
  INTO v_target_id, v_display_name, v_avatar_url, v_banner, v_card_frame, v_motto, v_teacher_name, v_learning_level, v_league_tier, v_highest_league_tier
  FROM public.profiles p
  LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = p.id
  WHERE p.role <> 'admin' AND p.disabled = false AND left(md5(p.id::text), 12) = p_entry_key
  LIMIT 1;

  IF v_target_id IS NULL THEN
    RAISE EXCEPTION 'profile_not_found' USING ERRCODE = 'P0002';
  END IF;

  WITH level_evidence AS (
    SELECT lower(level) AS lvl, 5 AS weight FROM public.vocab_sessions WHERE user_id = v_target_id AND total_cards > 0 AND (correct_cards * 2) >= total_cards
    UNION ALL
    SELECT lower(level) AS lvl, 5 AS weight FROM public.kanji_sessions WHERE user_id = v_target_id AND total_cards > 0 AND (correct_cards * 2) >= total_cards
    UNION ALL
    SELECT lower(level) AS lvl, 1 AS weight FROM public.vocab_progress WHERE user_id = v_target_id
    UNION ALL
    SELECT lower(level) AS lvl, 1 AS weight FROM public.kanji_progress WHERE user_id = v_target_id
  ),
  qualified_levels AS (
    SELECT lvl FROM level_evidence WHERE lvl IN ('n5', 'n4', 'jft') GROUP BY lvl HAVING SUM(weight) >= 5
  )
  SELECT COALESCE(
    (SELECT p.leaderboard_level_override FROM public.profiles p WHERE p.id = v_target_id AND p.leaderboard_level_override IN ('beginner', 'n5', 'n4', 'jft')),
    CASE WHEN BOOL_OR(lvl = 'jft') THEN 'jft' WHEN BOOL_OR(lvl = 'n4') THEN 'n4' WHEN BOOL_OR(lvl = 'n5') THEN 'n5' ELSE 'beginner' END,
    'beginner'
  )
  INTO v_learning_level
  FROM qualified_levels;

  SELECT COALESCE(total_xp, 0), COALESCE(active_days, 0), COALESCE(on_time_bonus_xp, 0), COALESCE(sessions_cnt, 0)
  INTO v_weekly_xp, v_weekly_active_days, v_weekly_on_time_xp, v_weekly_sessions
  FROM public._calc_leaderboard_xp(v_week_start, NULL, 'all', v_target_id, true);

  SELECT
    COALESCE(total_xp, 0),
    COALESCE(sessions_cnt, 0),
    CASE WHEN COALESCE(total_cards_sum, 0) > 0 THEN ROUND((correct_cards_sum::numeric * 100.0) / total_cards_sum::numeric)::int ELSE 0 END,
    COALESCE(today_quiz_correct, 0),
    LEAST(COALESCE(today_flashcard_xp, 0), 20),
    LEAST(COALESCE(today_bonuses, 0), 5)
  INTO v_all_time_xp, v_total_sessions, v_avg_accuracy_pct, v_today_quiz_correct, v_today_flashcard_xp, v_today_bonuses
  FROM public._calc_leaderboard_xp(NULL, NULL, 'all', v_target_id, false);

  WITH valid_days AS (
    SELECT DISTINCT (started_at AT TIME ZONE 'Asia/Jakarta')::date AS d
    FROM (
      SELECT started_at, total_cards, correct_cards FROM public.study_sessions WHERE user_id = v_target_id
      UNION ALL
      SELECT started_at, total_cards, correct_cards FROM public.vocab_sessions WHERE user_id = v_target_id
      UNION ALL
      SELECT started_at, total_cards, correct_cards FROM public.kanji_sessions WHERE user_id = v_target_id
    ) s
    WHERE total_cards >= 10 AND correct_cards >= 0 AND (LEAST(correct_cards, total_cards) * 2) >= total_cards AND started_at <= now() + interval '5 minutes'
  ),
  streak_anchor AS (
    SELECT CASE
      WHEN EXISTS (SELECT 1 FROM valid_days WHERE d = v_today_wib) THEN v_today_wib
      WHEN EXISTS (SELECT 1 FROM valid_days WHERE d = v_today_wib - 1) THEN v_today_wib - 1
      ELSE NULL
    END AS anchor_day
  ),
  streak_calc AS (
    SELECT vd.d, (sa.anchor_day - vd.d)::int AS diff, (ROW_NUMBER() OVER (ORDER BY vd.d DESC) - 1)::int AS rn
    FROM valid_days vd CROSS JOIN streak_anchor sa WHERE sa.anchor_day IS NOT NULL AND vd.d <= sa.anchor_day
  )
  SELECT
    COALESCE((SELECT COUNT(*)::int FROM streak_calc WHERE diff = rn), 0),
    COALESCE((SELECT jsonb_agg(dow ORDER BY dow) FROM (
      SELECT DISTINCT EXTRACT(ISODOW FROM d)::int AS dow FROM valid_days WHERE d >= v_week_start_date AND d <= v_week_start_date + 6
    ) w), '[]'::jsonb)
  INTO v_streak_days, v_active_days_week;

  SELECT
    COUNT(*) FILTER (WHERE kana_id LIKE 'hiragana:%' AND box >= 4)::int,
    COUNT(*) FILTER (WHERE kana_id LIKE 'hiragana:%')::int,
    COUNT(*) FILTER (WHERE kana_id LIKE 'katakana:%' AND box >= 4)::int,
    COUNT(*) FILTER (WHERE kana_id LIKE 'katakana:%')::int,
    COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at <= now())::int
  INTO v_hiragana_mastered, v_hiragana_learned, v_katakana_mastered, v_katakana_learned, v_kana_due
  FROM public.card_progress WHERE user_id = v_target_id;

  SELECT COUNT(*) FILTER (WHERE box >= 4)::int, COUNT(*)::int, COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at <= now())::int
  INTO v_vocab_mastered, v_vocab_learned, v_vocab_due
  FROM public.vocab_progress WHERE user_id = v_target_id;

  SELECT COUNT(*) FILTER (WHERE box >= 4)::int, COUNT(*)::int, COUNT(*) FILTER (WHERE due_at IS NOT NULL AND due_at <= now())::int
  INTO v_kanji_mastered, v_kanji_learned, v_kanji_due
  FROM public.kanji_progress WHERE user_id = v_target_id;

  v_total_due := COALESCE(v_kana_due, 0) + COALESCE(v_vocab_due, 0) + COALESCE(v_kanji_due, 0);
  v_total_learned := COALESCE(v_hiragana_learned, 0) + COALESCE(v_katakana_learned, 0) + COALESCE(v_vocab_learned, 0) + COALESCE(v_kanji_learned, 0);
  v_is_on_time := (v_total_due = 0 AND v_total_learned > 0) OR (v_weekly_on_time_xp > 0);

  RETURN jsonb_build_object(
    'entry_key', p_entry_key,
    'display_name', v_display_name,
    'avatar_url', v_avatar_url,
    'banner', v_banner,
    'card_frame', v_card_frame,
    'motto', v_motto,
    'teacher_name', v_teacher_name,
    'learning_level', v_learning_level,
    'league_tier', v_league_tier,
    'highest_league_tier', v_highest_league_tier,
    'is_me', (v_target_id = v_uid),
    'weekly_xp', v_weekly_xp,
    'all_time_xp', v_all_time_xp,
    'weekly_consistency_xp', COALESCE(v_weekly_active_days, 0) * 10,
    'weekly_on_time_bonus_xp', v_weekly_on_time_xp,
    'total_sessions', v_total_sessions,
    'weekly_sessions', v_weekly_sessions,
    'today_correct', v_today_quiz_correct,
    'today_flashcard_xp', v_today_flashcard_xp,
    'today_bonuses', v_today_bonuses,
    'today_valid_sessions', v_today_quiz_correct,
    'avg_accuracy_pct', v_avg_accuracy_pct,
    'streak_days', v_streak_days,
    'active_days_this_week', v_active_days_week,
    'today_isodow', EXTRACT(ISODOW FROM v_today_wib)::int,
    'mastery', jsonb_build_object(
      'hiragana_mastered', v_hiragana_mastered, 'hiragana_learned', v_hiragana_learned,
      'katakana_mastered', v_katakana_mastered, 'katakana_learned', v_katakana_learned,
      'vocab_mastered', v_vocab_mastered, 'vocab_learned', v_vocab_learned,
      'kanji_mastered', v_kanji_mastered, 'kanji_learned', v_kanji_learned
    ),
    'fsrs', jsonb_build_object(
      'total_due', v_total_due, 'kana_due', v_kana_due, 'vocab_due', v_vocab_due, 'kanji_due', v_kanji_due, 'is_on_time', v_is_on_time
    )
  );
END $$;

REVOKE ALL ON FUNCTION public.get_leaderboard_profile(TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard_profile(TEXT) TO authenticated;
