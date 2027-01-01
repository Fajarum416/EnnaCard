-- ==========================================================
-- Migrasi Leaderboard v4 (Finalisasi Keadilan XP, Kuota Terpisah, Ruangan Senin & Anti-Backdate):
-- 1. Anti-Backdate & Integritas DB (100% aman untuk data live):
--    - Kolom `synced_at` (backfill = started_at) pada 3 tabel sesi.
--    - Sesi dengan `synced_at - started_at > 48 jam` tetap masuk Total XP,
--      tetapi tidak dihitung untuk Liga & Minggu Ini.
--    - CHECK constraint (`total_cards <= 200`, `correct_cards <= total_cards`) dengan NOT VALID.
--    - Trigger rate-limit maks. 15 sesi / menit per user.
-- 2. Kuota XP Harian Terpisah (WIB):
--    - Quiz & Ketik Kana: 1–50 benar = 100%, 51–100 benar = 30%, 101+ = 0 XP.
--    - Flashcard FSRS   : Kuota terpisah maks. 20 XP/hari (1 XP/kartu ingat, tanpa bonus akurasi),
--                         TIDAK memotong kuota 50/100 milik Quiz/Kana.
-- 3. Bonus Nilai per 10 Soal (5x10 = 1x50):
--    - Unit bonus = FLOOR(total_cards / 10), dibatasi sisa kuota 5 unit/hari.
--    - Hanya untuk Quiz & Ketik Kana, minimal 10 soal, akurasi >= 90%,
--      dan dimulai di dalam kuota 100 (prev_quiz_correct < 100).
--    - Untuk Kosakata & Kanji: maks. 1 sesi penerima bonus per bab per hari (level, chapter).
-- 4. Bonus Hadir & Bonus Tepat Waktu FSRS Terkunci:
--    - Bonus hadir harian (+10 XP): wajib min. 1 sesi valid >= 10 soal (akurasi >= 50%).
--    - Bonus tepat waktu (+15 XP/minggu): disimpan permanen di `leaderboard_weekly_bonuses`
--      begitu siswa mengulang >= 10 kartu minggu ini & mencapai 0 tunggakan FSRS.
-- 5. Pembagian Ruangan Liga Senin & Peserta Absen Turun Liga:
--    - Setiap Senin, bagi ruangan dari peserta minggu lalu (target 20/ruang, maks. 25, round-robin).
--    - Siswa susulan masuk ruangan paling sepi (< 25).
--    - Peserta minggu lalu yang absen (0 XP) tetap di ruangan & otomatis turun jika masuk 20% terbawah.
-- 6. Tie-Breaker Identik (Tampilan Live & Settlement Senin):
--    - XP tertinggi -> akurasi minggu ini -> yang lebih dulu mencapai skor tersebut.
-- ==========================================================

-- ----------------------------------------------------------
-- 1. Anti-Backdate (`synced_at`), Constraint Kewajaran & Trigger Rate-Limit
-- ----------------------------------------------------------
ALTER TABLE public.study_sessions ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ;
UPDATE public.study_sessions SET synced_at = started_at WHERE synced_at IS NULL;
ALTER TABLE public.study_sessions ALTER COLUMN synced_at SET DEFAULT now();

ALTER TABLE public.vocab_sessions ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ;
UPDATE public.vocab_sessions SET synced_at = started_at WHERE synced_at IS NULL;
ALTER TABLE public.vocab_sessions ALTER COLUMN synced_at SET DEFAULT now();

ALTER TABLE public.kanji_sessions ADD COLUMN IF NOT EXISTS synced_at TIMESTAMPTZ;
UPDATE public.kanji_sessions SET synced_at = started_at WHERE synced_at IS NULL;
ALTER TABLE public.kanji_sessions ALTER COLUMN synced_at SET DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'study_sessions_bounds_chk') THEN
    ALTER TABLE public.study_sessions
      ADD CONSTRAINT study_sessions_bounds_chk
      CHECK (total_cards >= 0 AND total_cards <= 200 AND correct_cards >= 0 AND correct_cards <= total_cards) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vocab_sessions_bounds_chk') THEN
    ALTER TABLE public.vocab_sessions
      ADD CONSTRAINT vocab_sessions_bounds_chk
      CHECK (total_cards >= 0 AND total_cards <= 200 AND correct_cards >= 0 AND correct_cards <= total_cards) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'kanji_sessions_bounds_chk') THEN
    ALTER TABLE public.kanji_sessions
      ADD CONSTRAINT kanji_sessions_bounds_chk
      CHECK (total_cards >= 0 AND total_cards <= 200 AND correct_cards >= 0 AND correct_cards <= total_cards) NOT VALID;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public._guard_session_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent_cnt INT := 0;
BEGIN
  NEW.synced_at := now();

  IF TG_TABLE_NAME = 'study_sessions' THEN
    SELECT COUNT(*)::int INTO v_recent_cnt FROM public.study_sessions
    WHERE user_id = NEW.user_id AND synced_at >= now() - interval '60 seconds';
  ELSIF TG_TABLE_NAME = 'vocab_sessions' THEN
    SELECT COUNT(*)::int INTO v_recent_cnt FROM public.vocab_sessions
    WHERE user_id = NEW.user_id AND synced_at >= now() - interval '60 seconds';
  ELSIF TG_TABLE_NAME = 'kanji_sessions' THEN
    SELECT COUNT(*)::int INTO v_recent_cnt FROM public.kanji_sessions
    WHERE user_id = NEW.user_id AND synced_at >= now() - interval '60 seconds';
  END IF;

  IF v_recent_cnt >= 15 THEN
    RAISE EXCEPTION 'rate_limit_exceeded' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_study_sessions ON public.study_sessions;
CREATE TRIGGER trg_guard_study_sessions
  BEFORE INSERT ON public.study_sessions
  FOR EACH ROW EXECUTE FUNCTION public._guard_session_insert();

DROP TRIGGER IF EXISTS trg_guard_vocab_sessions ON public.vocab_sessions;
CREATE TRIGGER trg_guard_vocab_sessions
  BEFORE INSERT ON public.vocab_sessions
  FOR EACH ROW EXECUTE FUNCTION public._guard_session_insert();

DROP TRIGGER IF EXISTS trg_guard_kanji_sessions ON public.kanji_sessions;
CREATE TRIGGER trg_guard_kanji_sessions
  BEFORE INSERT ON public.kanji_sessions
  FOR EACH ROW EXECUTE FUNCTION public._guard_session_insert();

-- ----------------------------------------------------------
-- 2. Kolom Override Level (Admin) & Tabel Liga + Bonus Terkunci Mingguan
-- ----------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS leaderboard_level_override TEXT
  CHECK (leaderboard_level_override IN ('beginner', 'n5', 'n4', 'jft'));

CREATE TABLE IF NOT EXISTS public.leaderboard_league_state (
  user_id            UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  tier               TEXT NOT NULL DEFAULT 'bronze' CHECK (tier IN ('bronze', 'silver', 'gold', 'diamond')),
  highest_tier       TEXT NOT NULL DEFAULT 'bronze' CHECK (highest_tier IN ('bronze', 'silver', 'gold', 'diamond')),
  last_settled_week  DATE,
  last_outcome       TEXT CHECK (last_outcome IN ('promoted', 'stayed', 'demoted')),
  last_rank          INT,
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.leaderboard_league_rooms (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start   DATE NOT NULL,
  tier         TEXT NOT NULL CHECK (tier IN ('bronze', 'silver', 'gold', 'diamond')),
  room_number  INT  NOT NULL DEFAULT 1,
  settled_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (week_start, tier, room_number)
);

CREATE TABLE IF NOT EXISTS public.leaderboard_league_members (
  room_id      UUID NOT NULL REFERENCES public.leaderboard_league_rooms(id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_start   DATE NOT NULL,
  tier         TEXT NOT NULL CHECK (tier IN ('bronze', 'silver', 'gold', 'diamond')),
  final_rank   INT,
  final_score  INT,
  outcome      TEXT CHECK (outcome IN ('promoted', 'stayed', 'demoted')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id),
  UNIQUE (week_start, user_id)
);

CREATE TABLE IF NOT EXISTS public.leaderboard_weekly_bonuses (
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  week_start  DATE NOT NULL,
  bonus_type  TEXT NOT NULL,
  xp_amount   INT  NOT NULL DEFAULT 15,
  awarded_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, week_start, bonus_type)
);

CREATE INDEX IF NOT EXISTS idx_league_rooms_week_tier
  ON public.leaderboard_league_rooms (week_start, tier, room_number);

CREATE INDEX IF NOT EXISTS idx_league_members_week_tier
  ON public.leaderboard_league_members (week_start, tier, room_id);

CREATE INDEX IF NOT EXISTS idx_league_members_user_week
  ON public.leaderboard_league_members (user_id, week_start DESC);

CREATE INDEX IF NOT EXISTS idx_weekly_bonuses_week
  ON public.leaderboard_weekly_bonuses (week_start, user_id);

ALTER TABLE public.leaderboard_league_state   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_league_rooms   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_league_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_weekly_bonuses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "league_state_select_own" ON public.leaderboard_league_state;
CREATE POLICY "league_state_select_own"
  ON public.leaderboard_league_state FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "league_members_select_own" ON public.leaderboard_league_members;
CREATE POLICY "league_members_select_own"
  ON public.leaderboard_league_members FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "league_rooms_select_auth" ON public.leaderboard_league_rooms;
CREATE POLICY "league_rooms_select_auth"
  ON public.leaderboard_league_rooms FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "weekly_bonuses_select_own" ON public.leaderboard_weekly_bonuses;
CREATE POLICY "weekly_bonuses_select_own"
  ON public.leaderboard_weekly_bonuses FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- ----------------------------------------------------------
-- 3. Helper Urutan Tier Liga & Kunci Bonus Tepat Waktu FSRS (+15 XP/minggu)
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public._league_tier_rank(p_tier TEXT)
RETURNS INT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_tier WHEN 'diamond' THEN 4 WHEN 'gold' THEN 3 WHEN 'silver' THEN 2 ELSE 1 END;
$$;

CREATE OR REPLACE FUNCTION public._league_tier_from_rank(p_rank INT)
RETURNS TEXT LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_rank >= 4 THEN 'diamond' WHEN p_rank = 3 THEN 'gold' WHEN p_rank = 2 THEN 'silver' ELSE 'bronze' END;
$$;

CREATE OR REPLACE FUNCTION public.sync_weekly_on_time_bonuses(p_user_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_start_ts   TIMESTAMPTZ := date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_week_start_date DATE        := (v_week_start_ts AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  WITH weekly_cards AS (
    SELECT user_id, SUM(total_cards)::int AS cards_cnt
    FROM (
      SELECT user_id, total_cards FROM public.study_sessions
      WHERE started_at >= v_week_start_ts AND (p_user_id IS NULL OR user_id = p_user_id)
        AND total_cards > 0 AND correct_cards >= 0 AND (LEAST(correct_cards, total_cards) * 2) >= total_cards
      UNION ALL
      SELECT user_id, total_cards FROM public.vocab_sessions
      WHERE started_at >= v_week_start_ts AND (p_user_id IS NULL OR user_id = p_user_id)
        AND total_cards > 0 AND correct_cards >= 0 AND (LEAST(correct_cards, total_cards) * 2) >= total_cards
      UNION ALL
      SELECT user_id, total_cards FROM public.kanji_sessions
      WHERE started_at >= v_week_start_ts AND (p_user_id IS NULL OR user_id = p_user_id)
        AND total_cards > 0 AND correct_cards >= 0 AND (LEAST(correct_cards, total_cards) * 2) >= total_cards
    ) s
    GROUP BY user_id
    HAVING SUM(total_cards) >= 10
  ),
  progress_check AS (
    SELECT
      wc.user_id,
      (
        COALESCE((SELECT COUNT(*) FROM public.card_progress  cp WHERE cp.user_id = wc.user_id), 0)
        + COALESCE((SELECT COUNT(*) FROM public.vocab_progress vp WHERE vp.user_id = wc.user_id), 0)
        + COALESCE((SELECT COUNT(*) FROM public.kanji_progress kp WHERE kp.user_id = wc.user_id), 0)
      ) AS learned_cnt,
      (
        COALESCE((SELECT COUNT(*) FROM public.card_progress  cp WHERE cp.user_id = wc.user_id AND cp.due_at IS NOT NULL AND cp.due_at <= now()), 0)
        + COALESCE((SELECT COUNT(*) FROM public.vocab_progress vp WHERE vp.user_id = wc.user_id AND vp.due_at IS NOT NULL AND vp.due_at <= now()), 0)
        + COALESCE((SELECT COUNT(*) FROM public.kanji_progress kp WHERE kp.user_id = wc.user_id AND kp.due_at IS NOT NULL AND kp.due_at <= now()), 0)
      ) AS due_cnt
    FROM weekly_cards wc
    JOIN public.profiles p ON p.id = wc.user_id
    WHERE p.role <> 'admin' AND p.disabled = false
  )
  INSERT INTO public.leaderboard_weekly_bonuses (user_id, week_start, bonus_type, xp_amount)
  SELECT pc.user_id, v_week_start_date, 'fsrs_on_time', 15
  FROM progress_check pc
  WHERE pc.learned_cnt > 0 AND pc.due_cnt = 0
  ON CONFLICT (user_id, week_start, bonus_type) DO NOTHING;
END $$;

REVOKE ALL ON FUNCTION public.sync_weekly_on_time_bonuses(UUID) FROM public, anon, authenticated;

-- ----------------------------------------------------------
-- 4. Fungsi Perhitungan XP Terpusat v4 (Single Source of Truth)
-- ----------------------------------------------------------
DROP FUNCTION IF EXISTS public._calc_leaderboard_xp(TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID);
DROP FUNCTION IF EXISTS public._calc_leaderboard_xp(TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID, BOOLEAN);
DROP FUNCTION IF EXISTS public._calc_leaderboard_xp(TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID, BOOLEAN, TIMESTAMPTZ);

CREATE OR REPLACE FUNCTION public._calc_leaderboard_xp(
  p_since               TIMESTAMPTZ DEFAULT NULL,
  p_until               TIMESTAMPTZ DEFAULT NULL,
  p_module              TEXT        DEFAULT 'all',
  p_user_id             UUID        DEFAULT NULL,
  p_enforce_sync_window BOOLEAN     DEFAULT false,
  p_synced_before       TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  user_id             UUID,
  session_xp          INT,
  active_days         INT,
  on_time_bonus_xp    INT,
  total_xp            INT,
  sessions_cnt        INT,
  total_cards_sum     INT,
  correct_cards_sum   INT,
  weekly_accuracy_pct INT,
  last_score_at       TIMESTAMPTZ,
  today_quiz_correct  INT,
  today_flashcard_xp  INT,
  today_bonuses       INT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH today_ref AS (
    SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date AS today_wib
  ),
  raw_all AS (
    SELECT
      s.user_id,
      'kana'::text AS mod_name,
      ('kana:' || s.script || ':' || s.mode)::text AS chapter_key,
      false AS is_flashcard,
      s.started_at,
      s.id::text AS tie_id,
      (s.started_at AT TIME ZONE 'Asia/Jakarta')::date AS session_day,
      GREATEST(COALESCE(s.total_cards, 0), 0) AS total_cards,
      LEAST(GREATEST(COALESCE(s.correct_cards, 0), 0), GREATEST(COALESCE(s.total_cards, 0), 0)) AS safe_correct,
      (
        COALESCE(s.total_cards, 0) > 0
        AND COALESCE(s.correct_cards, 0) >= 0
        AND (LEAST(COALESCE(s.correct_cards, 0), COALESCE(s.total_cards, 0)) * 2) >= COALESCE(s.total_cards, 0)
        AND s.started_at <= now() + interval '5 minutes'
        AND (NOT p_enforce_sync_window OR (COALESCE(s.synced_at, s.started_at) - s.started_at) <= interval '48 hours')
        AND (p_synced_before IS NULL OR COALESCE(s.synced_at, s.started_at) < p_synced_before)
        AND NOT (s.duration_sec IS NOT NULL AND s.duration_sec > 0 AND s.total_cards >= 10 AND (s.duration_sec * 2) < s.total_cards)
      ) AS is_valid
    FROM public.study_sessions s
    WHERE (p_user_id IS NULL OR s.user_id = p_user_id)
      AND (p_since IS NULL OR s.started_at >= p_since)
      AND (p_until IS NULL OR s.started_at <  p_until)

    UNION ALL

    SELECT
      s.user_id,
      'vocab'::text AS mod_name,
      ('vocab:' || lower(COALESCE(s.level, 'n5')) || ':' || COALESCE(s.chapter, 1)::text)::text AS chapter_key,
      (COALESCE(s.details->>'mode', 'quiz') = 'flashcard') AS is_flashcard,
      s.started_at,
      s.id::text AS tie_id,
      (s.started_at AT TIME ZONE 'Asia/Jakarta')::date AS session_day,
      GREATEST(COALESCE(s.total_cards, 0), 0) AS total_cards,
      LEAST(GREATEST(COALESCE(s.correct_cards, 0), 0), GREATEST(COALESCE(s.total_cards, 0), 0)) AS safe_correct,
      (
        COALESCE(s.total_cards, 0) > 0
        AND COALESCE(s.correct_cards, 0) >= 0
        AND (LEAST(COALESCE(s.correct_cards, 0), COALESCE(s.total_cards, 0)) * 2) >= COALESCE(s.total_cards, 0)
        AND s.started_at <= now() + interval '5 minutes'
        AND (NOT p_enforce_sync_window OR (COALESCE(s.synced_at, s.started_at) - s.started_at) <= interval '48 hours')
        AND (p_synced_before IS NULL OR COALESCE(s.synced_at, s.started_at) < p_synced_before)
        AND NOT (s.duration_sec IS NOT NULL AND s.duration_sec > 0 AND s.total_cards >= 10 AND (s.duration_sec * 2) < s.total_cards)
      ) AS is_valid
    FROM public.vocab_sessions s
    WHERE (p_user_id IS NULL OR s.user_id = p_user_id)
      AND (p_since IS NULL OR s.started_at >= p_since)
      AND (p_until IS NULL OR s.started_at <  p_until)

    UNION ALL

    SELECT
      s.user_id,
      'kanji'::text AS mod_name,
      ('kanji:' || lower(COALESCE(s.level, 'n5')) || ':' || COALESCE(s.chapter, 1)::text)::text AS chapter_key,
      (COALESCE(s.details->>'mode', 'quiz') = 'flashcard') AS is_flashcard,
      s.started_at,
      s.id::text AS tie_id,
      (s.started_at AT TIME ZONE 'Asia/Jakarta')::date AS session_day,
      GREATEST(COALESCE(s.total_cards, 0), 0) AS total_cards,
      LEAST(GREATEST(COALESCE(s.correct_cards, 0), 0), GREATEST(COALESCE(s.total_cards, 0), 0)) AS safe_correct,
      (
        COALESCE(s.total_cards, 0) > 0
        AND COALESCE(s.correct_cards, 0) >= 0
        AND (LEAST(COALESCE(s.correct_cards, 0), COALESCE(s.total_cards, 0)) * 2) >= COALESCE(s.total_cards, 0)
        AND s.started_at <= now() + interval '5 minutes'
        AND (NOT p_enforce_sync_window OR (COALESCE(s.synced_at, s.started_at) - s.started_at) <= interval '48 hours')
        AND (p_synced_before IS NULL OR COALESCE(s.synced_at, s.started_at) < p_synced_before)
        AND NOT (s.duration_sec IS NOT NULL AND s.duration_sec > 0 AND s.total_cards >= 10 AND (s.duration_sec * 2) < s.total_cards)
      ) AS is_valid
    FROM public.kanji_sessions s
    WHERE (p_user_id IS NULL OR s.user_id = p_user_id)
      AND (p_since IS NULL OR s.started_at >= p_since)
      AND (p_until IS NULL OR s.started_at <  p_until)
  ),
  with_weights AS (
    SELECT
      r.*,
      CASE WHEN r.is_flashcard THEN 1 WHEN r.mod_name = 'kanji' THEN 3 ELSE 2 END AS weight,
      CASE
        WHEN r.is_valid AND NOT r.is_flashcard AND r.total_cards >= 10 THEN
          CASE
            WHEN r.safe_correct >= r.total_cards THEN
              CASE r.mod_name WHEN 'kanji' THEN 15 WHEN 'vocab' THEN 12 ELSE 10 END
            WHEN (r.safe_correct * 10) >= (r.total_cards * 9) THEN
              CASE r.mod_name WHEN 'kanji' THEN 8 WHEN 'vocab' THEN 6 ELSE 5 END
            ELSE 0
          END
        ELSE 0
      END AS unit_bonus,
      FLOOR(r.total_cards / 10.0)::int AS raw_bonus_units,
      (
        r.is_valid
        AND NOT r.is_flashcard
        AND r.total_cards >= 10
        AND (r.safe_correct * 10) >= (r.total_cards * 9)
      ) AS is_raw_bonus_eligible,
      -- Total benar valid SEBELUM sesi ini untuk Quiz/Kana (terpisah dari Flashcard)
      CASE
        WHEN r.is_valid AND NOT r.is_flashcard THEN COALESCE(
          SUM(CASE WHEN r.is_valid AND NOT r.is_flashcard THEN r.safe_correct ELSE 0 END) OVER (
            PARTITION BY r.user_id, r.session_day
            ORDER BY r.started_at ASC, r.tie_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
          ),
          0
        )::int
        ELSE 0
      END AS prev_quiz_correct,
      -- Total benar valid SEBELUM sesi ini khusus Flashcard (kuota terpisah maks. 20 XP/hari)
      CASE
        WHEN r.is_valid AND r.is_flashcard THEN COALESCE(
          SUM(CASE WHEN r.is_valid AND r.is_flashcard THEN r.safe_correct ELSE 0 END) OVER (
            PARTITION BY r.user_id, r.session_day
            ORDER BY r.started_at ASC, r.tie_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
          ),
          0
        )::int
        ELSE 0
      END AS prev_fc_correct
    FROM raw_all r
  ),
  with_chapter_gate AS (
    SELECT
      w.*,
      -- Untuk Vocab & Kanji: maks. 1 sesi penerima bonus per bab per hari (cegah ulang Bab 1 berulang)
      CASE
        WHEN w.is_raw_bonus_eligible AND w.prev_quiz_correct < 100 AND w.mod_name IN ('vocab', 'kanji') THEN
          ROW_NUMBER() OVER (
            PARTITION BY w.user_id, w.session_day, w.chapter_key, (w.is_raw_bonus_eligible AND w.prev_quiz_correct < 100)
            ORDER BY w.started_at ASC, w.tie_id ASC
          )::int
        ELSE 1
      END AS chapter_bonus_rn
    FROM with_weights w
  ),
  with_bonus_seq AS (
    SELECT
      g.*,
      (g.is_raw_bonus_eligible AND g.prev_quiz_correct < 100 AND g.chapter_bonus_rn = 1) AS is_bonus_eligible,
      CASE
        WHEN g.is_raw_bonus_eligible AND g.prev_quiz_correct < 100 AND g.chapter_bonus_rn = 1 THEN COALESCE(
          SUM(
            CASE
              WHEN g.is_raw_bonus_eligible AND g.prev_quiz_correct < 100 AND g.chapter_bonus_rn = 1
              THEN g.raw_bonus_units ELSE 0
            END
          ) OVER (
            PARTITION BY g.user_id, g.session_day
            ORDER BY g.started_at ASC, g.tie_id ASC
            ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
          ),
          0
        )::int
        ELSE 0
      END AS prev_bonus_units
    FROM with_chapter_gate g
  ),
  scored AS (
    SELECT
      b.user_id,
      b.mod_name,
      b.is_flashcard,
      b.session_day,
      b.started_at,
      b.total_cards,
      b.safe_correct,
      b.is_valid,
      b.is_bonus_eligible,
      CASE
        WHEN NOT b.is_valid THEN 0
        WHEN b.is_flashcard THEN
          GREATEST(0, LEAST(b.prev_fc_correct + b.safe_correct, 20) - b.prev_fc_correct)
        ELSE
          (GREATEST(0, LEAST(b.prev_quiz_correct + b.safe_correct, 50) - b.prev_quiz_correct) * b.weight)
          + ROUND(
              GREATEST(0, LEAST(b.prev_quiz_correct + b.safe_correct, 100) - GREATEST(b.prev_quiz_correct, 50))
              * b.weight * 0.30
            )::int
      END AS base_xp,
      CASE
        WHEN b.is_bonus_eligible THEN
          GREATEST(0, LEAST(b.prev_bonus_units + b.raw_bonus_units, 5) - b.prev_bonus_units) * b.unit_bonus
        ELSE 0
      END AS bonus_xp,
      CASE
        WHEN b.is_bonus_eligible THEN
          GREATEST(0, LEAST(b.prev_bonus_units + b.raw_bonus_units, 5) - b.prev_bonus_units)
        ELSE 0
      END AS awarded_bonus_units
    FROM with_bonus_seq b
  ),
  session_agg AS (
    SELECT
      sc.user_id,
      COALESCE(SUM(sc.base_xp + sc.bonus_xp) FILTER (WHERE p_module = 'all' OR sc.mod_name = p_module), 0)::int AS session_xp,
      COALESCE(COUNT(DISTINCT sc.session_day) FILTER (WHERE sc.is_valid AND sc.total_cards >= 10 AND (p_module = 'all' OR sc.mod_name = p_module)), 0)::int AS active_days,
      COALESCE(COUNT(*) FILTER (WHERE p_module = 'all' OR sc.mod_name = p_module), 0)::int AS sessions_cnt,
      COALESCE(SUM(sc.total_cards) FILTER (WHERE p_module = 'all' OR sc.mod_name = p_module), 0)::int AS total_cards_sum,
      COALESCE(SUM(sc.safe_correct) FILTER (WHERE p_module = 'all' OR sc.mod_name = p_module), 0)::int AS correct_cards_sum,
      MAX(sc.started_at) FILTER (WHERE (sc.base_xp + sc.bonus_xp) > 0 AND (p_module = 'all' OR sc.mod_name = p_module)) AS last_score_at,
      COALESCE(SUM(sc.safe_correct) FILTER (WHERE sc.is_valid AND NOT sc.is_flashcard AND sc.session_day = tr.today_wib), 0)::int AS today_quiz_correct,
      COALESCE(SUM(sc.base_xp) FILTER (WHERE sc.is_valid AND sc.is_flashcard AND sc.session_day = tr.today_wib), 0)::int AS today_flashcard_xp,
      COALESCE(SUM(sc.awarded_bonus_units) FILTER (WHERE sc.session_day = tr.today_wib), 0)::int AS today_bonuses
    FROM scored sc
    CROSS JOIN today_ref tr
    GROUP BY sc.user_id
  ),
  bonus_agg AS (
    SELECT
      wb.user_id,
      COALESCE(SUM(wb.xp_amount), 0)::int AS on_time_bonus_xp
    FROM public.leaderboard_weekly_bonuses wb
    WHERE p_module = 'all'
      AND (p_user_id IS NULL OR wb.user_id = p_user_id)
      AND (p_since IS NULL OR wb.week_start >= (p_since AT TIME ZONE 'Asia/Jakarta')::date)
      AND (p_until IS NULL OR wb.week_start <  (p_until AT TIME ZONE 'Asia/Jakarta')::date)
    GROUP BY wb.user_id
  ),
  all_uids AS (
    SELECT user_id FROM session_agg
    UNION
    SELECT user_id FROM bonus_agg
  )
  SELECT
    au.user_id,
    COALESCE(sa.session_xp, 0)::int AS session_xp,
    COALESCE(sa.active_days, 0)::int AS active_days,
    COALESCE(ba.on_time_bonus_xp, 0)::int AS on_time_bonus_xp,
    (COALESCE(sa.session_xp, 0) + COALESCE(sa.active_days, 0) * 10 + COALESCE(ba.on_time_bonus_xp, 0))::int AS total_xp,
    COALESCE(sa.sessions_cnt, 0)::int AS sessions_cnt,
    COALESCE(sa.total_cards_sum, 0)::int AS total_cards_sum,
    COALESCE(sa.correct_cards_sum, 0)::int AS correct_cards_sum,
    CASE WHEN COALESCE(sa.total_cards_sum, 0) > 0
         THEN ROUND((sa.correct_cards_sum::numeric * 100.0) / sa.total_cards_sum::numeric)::int
         ELSE 0 END AS weekly_accuracy_pct,
    sa.last_score_at,
    COALESCE(sa.today_quiz_correct, 0)::int AS today_quiz_correct,
    LEAST(COALESCE(sa.today_flashcard_xp, 0), 20)::int AS today_flashcard_xp,
    LEAST(COALESCE(sa.today_bonuses, 0), 5)::int AS today_bonuses
  FROM all_uids au
  LEFT JOIN session_agg sa ON sa.user_id = au.user_id
  LEFT JOIN bonus_agg   ba ON ba.user_id = au.user_id;
$$;

REVOKE ALL ON FUNCTION public._calc_leaderboard_xp(TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID, BOOLEAN, TIMESTAMPTZ) FROM public, anon, authenticated;

-- ----------------------------------------------------------
-- 5. RPC Ringan Status Kuota XP Harian User Saat Ini (untuk SessionXpBadge)
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_daily_xp_status()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid         UUID := auth.uid();
  v_today_start TIMESTAMPTZ := ((now() AT TIME ZONE 'Asia/Jakarta')::date::timestamp AT TIME ZONE 'Asia/Jakarta');
  v_quiz_ok     INT := 0;
  v_fc_xp       INT := 0;
  v_bonuses     INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(x.today_quiz_correct, 0), COALESCE(x.today_flashcard_xp, 0), COALESCE(x.today_bonuses, 0)
  INTO v_quiz_ok, v_fc_xp, v_bonuses
  FROM public._calc_leaderboard_xp(v_today_start, NULL, 'all', v_uid, true) x;

  RETURN jsonb_build_object(
    'today_quiz_correct', COALESCE(v_quiz_ok, 0),
    'today_flashcard_xp', LEAST(COALESCE(v_fc_xp, 0), 20),
    'today_bonuses', LEAST(COALESCE(v_bonuses, 0), 5)
  );
END $$;

REVOKE ALL ON FUNCTION public.get_my_daily_xp_status() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_daily_xp_status() TO authenticated;

-- ----------------------------------------------------------
-- 6. Self-Settling & Pembagian Ruangan Senin (Target 20/ruang, maks. 25, absen turun liga)
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_and_sync_leagues(p_uid UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_week_start_ts   TIMESTAMPTZ := date_trunc('week', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
  v_week_start_date DATE        := (v_week_start_ts AT TIME ZONE 'Asia/Jakarta')::date;
  v_prev_week_date  DATE        := v_week_start_date - 7;
  v_room            RECORD;
  v_member          RECORD;
  v_room_size       INT;
  v_promote_cnt     INT;
  v_demote_cnt      INT;
  v_new_tier        TEXT;
  v_outcome         TEXT;
  v_tier            TEXT;
  v_pending_count   INT;
  v_existing_rooms  INT;
  v_num_rooms       INT;
  v_i               INT;
  v_room_id         UUID;
  v_idx             INT;
  v_target_room_num INT;
  v_user            RECORD;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ennacard_league_sync'));
  PERFORM public.sync_weekly_on_time_bonuses(NULL);

  -- A. Selesaikan ruangan minggu-minggu sebelumnya yang belum settled
  FOR v_room IN
    SELECT r.id, r.week_start, r.tier
    FROM public.leaderboard_league_rooms r
    WHERE r.week_start < v_week_start_date
      AND r.settled_at IS NULL
    ORDER BY r.week_start ASC, r.tier ASC, r.room_number ASC
  LOOP
    SELECT COUNT(*)::int INTO v_room_size
    FROM public.leaderboard_league_members
    WHERE room_id = v_room.id;

    IF v_room_size = 0 THEN
      UPDATE public.leaderboard_league_rooms SET settled_at = now() WHERE id = v_room.id;
      CONTINUE;
    END IF;

    IF v_room_size < 5 THEN
      v_promote_cnt := 0;
      v_demote_cnt  := 0;
    ELSE
      v_promote_cnt := CASE WHEN v_room.tier = 'diamond' THEN 0 ELSE GREATEST(1, FLOOR(v_room_size * 0.20)::int) END;
      v_demote_cnt  := CASE WHEN v_room.tier = 'bronze'  THEN 0 ELSE GREATEST(1, FLOOR(v_room_size * 0.20)::int) END;
    END IF;

    FOR v_member IN
      WITH room_users AS (
        SELECT user_id FROM public.leaderboard_league_members WHERE room_id = v_room.id
      ),
      xp_scores AS (
        SELECT user_id, total_xp, weekly_accuracy_pct, last_score_at
        FROM public._calc_leaderboard_xp(
          (v_room.week_start::timestamp AT TIME ZONE 'Asia/Jakarta'),
          ((v_room.week_start + 7)::timestamp AT TIME ZONE 'Asia/Jakarta'),
          'all',
          NULL,
          true,
          ((v_room.week_start + 7)::timestamp AT TIME ZONE 'Asia/Jakarta')
        )
      ),
      ranked_room AS (
        SELECT
          ru.user_id,
          COALESCE(xs.total_xp, 0)::int AS score,
          ROW_NUMBER() OVER (
            ORDER BY
              COALESCE(xs.total_xp, 0) DESC,
              COALESCE(xs.weekly_accuracy_pct, 0) DESC,
              xs.last_score_at ASC NULLS LAST,
              ru.user_id ASC
          )::int AS rnk
        FROM room_users ru
        LEFT JOIN xp_scores xs ON xs.user_id = ru.user_id
      )
      SELECT user_id, score, rnk FROM ranked_room
    LOOP
      IF v_room_size < 5 THEN
        IF v_room.tier <> 'diamond' AND v_member.score >= 300 THEN
          v_outcome  := 'promoted';
          v_new_tier := public._league_tier_from_rank(public._league_tier_rank(v_room.tier) + 1);
        ELSIF v_room.tier <> 'bronze' AND v_member.score = 0 THEN
          v_outcome  := 'demoted';
          v_new_tier := public._league_tier_from_rank(public._league_tier_rank(v_room.tier) - 1);
        ELSE
          v_outcome  := 'stayed';
          v_new_tier := v_room.tier;
        END IF;
      ELSE
        IF v_promote_cnt > 0 AND v_member.rnk <= v_promote_cnt AND v_member.score >= 150 THEN
          v_outcome  := 'promoted';
          v_new_tier := public._league_tier_from_rank(public._league_tier_rank(v_room.tier) + 1);
        ELSIF v_room.tier <> 'bronze' AND (
          v_member.score = 0
          OR (v_demote_cnt > 0 AND v_member.rnk > (v_room_size - v_demote_cnt))
        ) THEN
          v_outcome  := 'demoted';
          v_new_tier := public._league_tier_from_rank(public._league_tier_rank(v_room.tier) - 1);
        ELSE
          v_outcome  := 'stayed';
          v_new_tier := v_room.tier;
        END IF;
      END IF;

      UPDATE public.leaderboard_league_members
      SET final_rank = v_member.rnk, final_score = v_member.score, outcome = v_outcome
      WHERE room_id = v_room.id AND user_id = v_member.user_id;

      INSERT INTO public.leaderboard_league_state (
        user_id, tier, highest_tier, last_settled_week, last_outcome, last_rank, updated_at
      )
      VALUES (
        v_member.user_id, v_new_tier, v_new_tier, v_room.week_start, v_outcome, v_member.rnk, now()
      )
      ON CONFLICT (user_id) DO UPDATE SET
        tier = EXCLUDED.tier,
        highest_tier = CASE
          WHEN public._league_tier_rank(EXCLUDED.highest_tier) > public._league_tier_rank(public.leaderboard_league_state.highest_tier)
          THEN EXCLUDED.highest_tier
          ELSE public.leaderboard_league_state.highest_tier
        END,
        last_settled_week = EXCLUDED.last_settled_week,
        last_outcome = EXCLUDED.last_outcome,
        last_rank = EXCLUDED.last_rank,
        updated_at = now();
    END LOOP;

    UPDATE public.leaderboard_league_rooms SET settled_at = now() WHERE id = v_room.id;
  END LOOP;

  -- B. Peserta = anggota minggu lalu (absen tetap ikut & bisa turun liga) + aktif minggu ini + p_uid
  WITH seed_ids AS (
    SELECT DISTINCT m.user_id
    FROM public.leaderboard_league_members m
    LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = m.user_id
    WHERE m.week_start = v_prev_week_date
      AND (COALESCE(m.final_score, 0) > 0 OR COALESCE(ls.tier, 'bronze') <> 'bronze')
    UNION
    SELECT DISTINCT s.user_id FROM public.study_sessions s WHERE s.started_at >= v_week_start_ts
    UNION
    SELECT DISTINCT s.user_id FROM public.vocab_sessions s WHERE s.started_at >= v_week_start_ts
    UNION
    SELECT DISTINCT s.user_id FROM public.kanji_sessions s WHERE s.started_at >= v_week_start_ts
    UNION
    SELECT p_uid AS user_id WHERE p_uid IS NOT NULL
  )
  INSERT INTO public.leaderboard_league_state (user_id, tier, highest_tier)
  SELECT p.id, 'bronze', 'bronze'
  FROM seed_ids a
  JOIN public.profiles p ON p.id = a.user_id
  WHERE p.role <> 'admin' AND p.disabled = false
  ON CONFLICT (user_id) DO NOTHING;

  -- C. Bagi ruangan MERATA per tier (target awal 20/ruang -> sisakan 5 kursi; susulan masuk paling sepi < 25)
  FOR v_tier IN SELECT unnest(ARRAY['bronze', 'silver', 'gold', 'diamond'])
  LOOP
    WITH seed_ids AS (
      SELECT DISTINCT m.user_id
    FROM public.leaderboard_league_members m
    LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = m.user_id
    WHERE m.week_start = v_prev_week_date
      AND (COALESCE(m.final_score, 0) > 0 OR COALESCE(ls.tier, 'bronze') <> 'bronze')
      UNION
      SELECT DISTINCT s.user_id FROM public.study_sessions s WHERE s.started_at >= v_week_start_ts
      UNION
      SELECT DISTINCT s.user_id FROM public.vocab_sessions s WHERE s.started_at >= v_week_start_ts
      UNION
      SELECT DISTINCT s.user_id FROM public.kanji_sessions s WHERE s.started_at >= v_week_start_ts
      UNION
      SELECT p_uid AS user_id WHERE p_uid IS NOT NULL
    )
    SELECT COUNT(*)::int INTO v_pending_count
    FROM seed_ids a
    JOIN public.profiles p ON p.id = a.user_id
    JOIN public.leaderboard_league_state ls ON ls.user_id = p.id
    LEFT JOIN public.leaderboard_league_members m
      ON m.user_id = p.id AND m.week_start = v_week_start_date
    WHERE p.role <> 'admin' AND p.disabled = false AND ls.tier = v_tier AND m.user_id IS NULL;

    IF COALESCE(v_pending_count, 0) = 0 THEN
      CONTINUE;
    END IF;

    SELECT COUNT(*)::int INTO v_existing_rooms
    FROM public.leaderboard_league_rooms
    WHERE week_start = v_week_start_date AND tier = v_tier AND settled_at IS NULL;

    IF v_existing_rooms = 0 THEN
      v_num_rooms := GREATEST(1, CEIL(v_pending_count / 25.0)::int);
      FOR v_i IN 1..v_num_rooms LOOP
        INSERT INTO public.leaderboard_league_rooms (week_start, tier, room_number)
        VALUES (v_week_start_date, v_tier, v_i)
        ON CONFLICT (week_start, tier, room_number) DO NOTHING;
      END LOOP;

      v_idx := 0;
      FOR v_user IN
        WITH seed_ids AS (
          SELECT DISTINCT m.user_id
    FROM public.leaderboard_league_members m
    LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = m.user_id
    WHERE m.week_start = v_prev_week_date
      AND (COALESCE(m.final_score, 0) > 0 OR COALESCE(ls.tier, 'bronze') <> 'bronze')
          UNION
          SELECT DISTINCT s.user_id FROM public.study_sessions s WHERE s.started_at >= v_week_start_ts
          UNION
          SELECT DISTINCT s.user_id FROM public.vocab_sessions s WHERE s.started_at >= v_week_start_ts
          UNION
          SELECT DISTINCT s.user_id FROM public.kanji_sessions s WHERE s.started_at >= v_week_start_ts
          UNION
          SELECT p_uid AS user_id WHERE p_uid IS NOT NULL
        )
        SELECT p.id AS user_id
        FROM seed_ids a
        JOIN public.profiles p ON p.id = a.user_id
        JOIN public.leaderboard_league_state ls ON ls.user_id = p.id
        LEFT JOIN public.leaderboard_league_members m
          ON m.user_id = p.id AND m.week_start = v_week_start_date
        WHERE p.role <> 'admin' AND p.disabled = false AND ls.tier = v_tier AND m.user_id IS NULL
        ORDER BY p.id
      LOOP
        v_idx := v_idx + 1;
        v_target_room_num := ((v_idx - 1) % v_num_rooms) + 1;
        SELECT id INTO v_room_id FROM public.leaderboard_league_rooms
        WHERE week_start = v_week_start_date AND tier = v_tier AND room_number = v_target_room_num LIMIT 1;
        INSERT INTO public.leaderboard_league_members (room_id, user_id, week_start, tier)
        VALUES (v_room_id, v_user.user_id, v_week_start_date, v_tier)
        ON CONFLICT (week_start, user_id) DO NOTHING;
      END LOOP;
    ELSE
      FOR v_user IN
        WITH seed_ids AS (
          SELECT DISTINCT m.user_id
    FROM public.leaderboard_league_members m
    LEFT JOIN public.leaderboard_league_state ls ON ls.user_id = m.user_id
    WHERE m.week_start = v_prev_week_date
      AND (COALESCE(m.final_score, 0) > 0 OR COALESCE(ls.tier, 'bronze') <> 'bronze')
          UNION
          SELECT DISTINCT s.user_id FROM public.study_sessions s WHERE s.started_at >= v_week_start_ts
          UNION
          SELECT DISTINCT s.user_id FROM public.vocab_sessions s WHERE s.started_at >= v_week_start_ts
          UNION
          SELECT DISTINCT s.user_id FROM public.kanji_sessions s WHERE s.started_at >= v_week_start_ts
          UNION
          SELECT p_uid AS user_id WHERE p_uid IS NOT NULL
        )
        SELECT p.id AS user_id
        FROM seed_ids a
        JOIN public.profiles p ON p.id = a.user_id
        JOIN public.leaderboard_league_state ls ON ls.user_id = p.id
        LEFT JOIN public.leaderboard_league_members m
          ON m.user_id = p.id AND m.week_start = v_week_start_date
        WHERE p.role <> 'admin' AND p.disabled = false AND ls.tier = v_tier AND m.user_id IS NULL
        ORDER BY p.id
      LOOP
        SELECT r.id INTO v_room_id
        FROM public.leaderboard_league_rooms r
        LEFT JOIN public.leaderboard_league_members m ON m.room_id = r.id
        WHERE r.week_start = v_week_start_date AND r.tier = v_tier AND r.settled_at IS NULL
        GROUP BY r.id, r.room_number
        HAVING COUNT(m.user_id) < 25
        ORDER BY COUNT(m.user_id) ASC, r.room_number ASC
        LIMIT 1;

        IF v_room_id IS NULL THEN
          SELECT COALESCE(MAX(room_number), 0) + 1 INTO v_target_room_num
          FROM public.leaderboard_league_rooms
          WHERE week_start = v_week_start_date AND tier = v_tier;
          INSERT INTO public.leaderboard_league_rooms (week_start, tier, room_number)
          VALUES (v_week_start_date, v_tier, v_target_room_num)
          RETURNING id INTO v_room_id;
        END IF;

        INSERT INTO public.leaderboard_league_members (room_id, user_id, week_start, tier)
        VALUES (v_room_id, v_user.user_id, v_week_start_date, v_tier)
        ON CONFLICT (week_start, user_id) DO NOTHING;
      END LOOP;
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.settle_and_sync_leagues(UUID) FROM public, anon, authenticated;

-- ----------------------------------------------------------
-- 7. RPC get_leaderboard (v4)
-- ----------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_leaderboard(TEXT, TEXT, INT);
DROP FUNCTION IF EXISTS public.get_leaderboard(TEXT, TEXT, INT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.get_leaderboard(TEXT, TEXT, INT, TEXT, TEXT, UUID);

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

    -- Ambil ruangan asli siswa (NULL untuk Admin atau siswa yang belum masuk ruangan)
    IF NOT v_is_admin THEN
      SELECT m.room_id INTO v_my_room_id
      FROM public.leaderboard_league_members m
      WHERE m.user_id = v_uid AND m.week_start = v_week_start_date
      LIMIT 1;
    END IF;

    -- Daftar seluruh ruangan aktif minggu ini (read-only, aman untuk semua pengguna login)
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

    -- Jika pengguna memilih ruangan tertentu untuk diintip (read-only)
    IF p_room_id IS NOT NULL THEN
      SELECT r.id, r.tier, r.room_number, COUNT(m.user_id)::int
      INTO v_room_id, v_room_tier, v_room_number, v_room_size
      FROM public.leaderboard_league_rooms r
      LEFT JOIN public.leaderboard_league_members m ON m.room_id = r.id
      WHERE r.week_start = v_week_start_date AND r.id = p_room_id
      GROUP BY r.id, r.tier, r.room_number
      LIMIT 1;
    END IF;

    -- Default: ruangan milik siswa sendiri (atau ruangan teratas untuk Admin/fallback)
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
-- 8. RPC get_leaderboard_profile (v4)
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
    COALESCE(p.learning_level, 'beginner'),
    COALESCE(ls.tier, 'bronze'),
    COALESCE(ls.highest_tier, 'bronze')
  INTO v_target_id, v_display_name, v_avatar_url, v_learning_level, v_league_tier, v_highest_league_tier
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

-- ----------------------------------------------------------
-- 9. RPC Admin: Override Level Leaderboard Siswa (NULL = Otomatis)
-- ----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_leaderboard_level(
  p_user  UUID,
  p_level TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := NULLIF(lower(trim(COALESCE(p_level, ''))), '');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF v_clean = 'auto' THEN
    v_clean := NULL;
  END IF;
  IF v_clean IS NOT NULL AND v_clean NOT IN ('beginner', 'n5', 'n4', 'jft') THEN
    RAISE EXCEPTION 'invalid_level' USING ERRCODE = '22023';
  END IF;
  UPDATE public.profiles
  SET leaderboard_level_override = v_clean,
      learning_level = COALESCE(v_clean, learning_level)
  WHERE id = p_user;
END $$;

REVOKE ALL ON FUNCTION public.admin_set_leaderboard_level(UUID, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_leaderboard_level(UUID, TEXT) TO authenticated;
