-- ==========================================================
-- Migrasi Branch FSRS:
-- 1. Menambahkan kolom state FSRS-7 (`fsrs` JSONB) & `due_at` TIMESTAMPTZ
--    pada `card_progress`, `vocab_progress`, dan `kanji_progress`.
-- 2. Menambahkan kolom `details` JSONB pada `vocab_sessions` & `kanji_sessions`.
-- 3. Memperbarui RPC `record_answer`, `record_vocab_answer`, dan `record_kanji_answer`
--    agar menyimpan `fsrs`, `due_at`, dan `box` turunan FSRS secara sinkron lintas perangkat
--    (tetap kompatibel dengan pemanggilan lama berkat DEFAULT NULL).
-- 4. Memperbarui `admin_overview()` agar DAU & WAU mencakup latihan Kana, Kosakata, dan Kanji,
--    menambahkan RPC agregasi `admin_material_mastery()`, serta memastikan `admin_reset_progress`
--    menghapus penuh seluruh 6 tabel progres & riwayat sesi (Kana, Kosakata, Kanji).
-- ==========================================================

ALTER TABLE public.card_progress
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fsrs   JSONB;

ALTER TABLE public.vocab_progress
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fsrs   JSONB;

ALTER TABLE public.kanji_progress
  ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fsrs   JSONB;

CREATE INDEX IF NOT EXISTS card_progress_user_due_idx
  ON public.card_progress (user_id, due_at)
  WHERE due_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS vocab_progress_user_due_idx
  ON public.vocab_progress (user_id, due_at)
  WHERE due_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS kanji_progress_user_due_idx
  ON public.kanji_progress (user_id, due_at)
  WHERE due_at IS NOT NULL;

ALTER TABLE public.vocab_sessions
  ADD COLUMN IF NOT EXISTS details JSONB;

ALTER TABLE public.kanji_sessions
  ADD COLUMN IF NOT EXISTS details JSONB;

-- ========== 1. RPC Kana (record_answer) ==========
DROP FUNCTION IF EXISTS public.record_answer(TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.record_answer(
  p_kana_id TEXT,
  p_correct BOOLEAN,
  p_box     SMALLINT    DEFAULT NULL,
  p_fsrs    JSONB       DEFAULT NULL,
  p_due_at  TIMESTAMPTZ DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  INSERT INTO public.card_progress (user_id, kana_id, ok, no, box, last_reviewed_at, due_at, fsrs)
  VALUES (
    auth.uid(),
    p_kana_id,
    CASE WHEN p_correct THEN 1 ELSE 0 END,
    CASE WHEN p_correct THEN 0 ELSE 1 END,
    COALESCE(LEAST(GREATEST(p_box, 1), 5), CASE WHEN p_correct THEN 2 ELSE 1 END),
    now(),
    p_due_at,
    p_fsrs
  )
  ON CONFLICT (user_id, kana_id) DO UPDATE SET
    ok               = card_progress.ok + EXCLUDED.ok,
    no               = card_progress.no + EXCLUDED.no,
    box              = COALESCE(
                         LEAST(GREATEST(p_box, 1), 5),
                         CASE WHEN p_correct THEN LEAST(card_progress.box + 1, 5) ELSE 1 END
                       ),
    last_reviewed_at = now(),
    due_at           = COALESCE(p_due_at, card_progress.due_at),
    fsrs             = COALESCE(p_fsrs, card_progress.fsrs);
END;
$$;

REVOKE ALL ON FUNCTION public.record_answer(TEXT, BOOLEAN, SMALLINT, JSONB, TIMESTAMPTZ) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_answer(TEXT, BOOLEAN, SMALLINT, JSONB, TIMESTAMPTZ) TO authenticated;

-- ========== 2. RPC Kosakata (record_vocab_answer) ==========
DROP FUNCTION IF EXISTS public.record_vocab_answer(TEXT, TEXT, INT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.record_vocab_answer(
  p_word_id TEXT,
  p_level   TEXT,
  p_chapter INT,
  p_correct BOOLEAN,
  p_box     SMALLINT    DEFAULT NULL,
  p_fsrs    JSONB       DEFAULT NULL,
  p_due_at  TIMESTAMPTZ DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  INSERT INTO public.vocab_progress (user_id, word_id, level, chapter, ok, no, box, last_reviewed_at, due_at, fsrs)
  VALUES (
    auth.uid(),
    p_word_id,
    p_level,
    p_chapter,
    CASE WHEN p_correct THEN 1 ELSE 0 END,
    CASE WHEN p_correct THEN 0 ELSE 1 END,
    COALESCE(LEAST(GREATEST(p_box, 1), 5), CASE WHEN p_correct THEN 2 ELSE 1 END),
    now(),
    p_due_at,
    p_fsrs
  )
  ON CONFLICT (user_id, word_id) DO UPDATE SET
    level            = EXCLUDED.level,
    chapter          = EXCLUDED.chapter,
    ok               = vocab_progress.ok + EXCLUDED.ok,
    no               = vocab_progress.no + EXCLUDED.no,
    box              = CASE
                         WHEN p_box IS NOT NULL THEN LEAST(GREATEST(p_box, 1), 5)
                         WHEN NOT p_correct THEN 1
                         WHEN vocab_progress.last_reviewed_at + (
                           CASE vocab_progress.box
                             WHEN 1 THEN INTERVAL '0 days'
                             WHEN 2 THEN INTERVAL '1 day'
                             WHEN 3 THEN INTERVAL '3 days'
                             WHEN 4 THEN INTERVAL '7 days'
                             ELSE INTERVAL '14 days'
                           END
                         ) <= now() THEN LEAST(vocab_progress.box + 1, 5)
                         ELSE vocab_progress.box
                       END,
    last_reviewed_at = now(),
    due_at           = COALESCE(p_due_at, vocab_progress.due_at),
    fsrs             = COALESCE(p_fsrs, vocab_progress.fsrs);
END;
$$;

REVOKE ALL ON FUNCTION public.record_vocab_answer(TEXT, TEXT, INT, BOOLEAN, SMALLINT, JSONB, TIMESTAMPTZ) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_vocab_answer(TEXT, TEXT, INT, BOOLEAN, SMALLINT, JSONB, TIMESTAMPTZ) TO authenticated;

-- ========== 3. RPC Kanji (record_kanji_answer) ==========
DROP FUNCTION IF EXISTS public.record_kanji_answer(TEXT, TEXT, INT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.record_kanji_answer(
  p_kanji_id TEXT,
  p_level    TEXT,
  p_chapter  INT,
  p_correct  BOOLEAN,
  p_box      SMALLINT    DEFAULT NULL,
  p_fsrs     JSONB       DEFAULT NULL,
  p_due_at   TIMESTAMPTZ DEFAULT NULL
)
RETURNS VOID LANGUAGE plpgsql SECURITY INVOKER AS $$
BEGIN
  INSERT INTO public.kanji_progress (user_id, kanji_id, level, chapter, ok, no, box, last_reviewed_at, due_at, fsrs)
  VALUES (
    auth.uid(),
    p_kanji_id,
    p_level,
    p_chapter,
    CASE WHEN p_correct THEN 1 ELSE 0 END,
    CASE WHEN p_correct THEN 0 ELSE 1 END,
    COALESCE(LEAST(GREATEST(p_box, 1), 5), CASE WHEN p_correct THEN 2 ELSE 1 END),
    now(),
    p_due_at,
    p_fsrs
  )
  ON CONFLICT (user_id, kanji_id) DO UPDATE SET
    level            = EXCLUDED.level,
    chapter          = EXCLUDED.chapter,
    ok               = kanji_progress.ok + EXCLUDED.ok,
    no               = kanji_progress.no + EXCLUDED.no,
    box              = CASE
                         WHEN p_box IS NOT NULL THEN LEAST(GREATEST(p_box, 1), 5)
                         WHEN NOT p_correct THEN 1
                         WHEN kanji_progress.last_reviewed_at + (
                           CASE kanji_progress.box
                             WHEN 1 THEN INTERVAL '0 days'
                             WHEN 2 THEN INTERVAL '1 day'
                             WHEN 3 THEN INTERVAL '3 days'
                             WHEN 4 THEN INTERVAL '7 days'
                             ELSE INTERVAL '14 days'
                           END
                         ) <= now() THEN LEAST(kanji_progress.box + 1, 5)
                         ELSE kanji_progress.box
                       END,
    last_reviewed_at = now(),
    due_at           = COALESCE(p_due_at, kanji_progress.due_at),
    fsrs             = COALESCE(p_fsrs, kanji_progress.fsrs);
END;
$$;

REVOKE ALL ON FUNCTION public.record_kanji_answer(TEXT, TEXT, INT, BOOLEAN, SMALLINT, JSONB, TIMESTAMPTZ) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_kanji_answer(TEXT, TEXT, INT, BOOLEAN, SMALLINT, JSONB, TIMESTAMPTZ) TO authenticated;

-- ========== 4. Ringkasan Admin Lintas Modul (Kana + Kosakata + Kanji) ==========
CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS JSONB LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'total_users', (SELECT count(*) FROM public.profiles),
    'dau', (
      SELECT count(DISTINCT user_id) FROM (
        SELECT user_id FROM public.study_sessions WHERE started_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.vocab_sessions WHERE started_at > now() - interval '1 day'
        UNION
        SELECT user_id FROM public.kanji_sessions WHERE started_at > now() - interval '1 day'
      ) active_1d
    ),
    'wau', (
      SELECT count(DISTINCT user_id) FROM (
        SELECT user_id FROM public.study_sessions WHERE started_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.vocab_sessions WHERE started_at > now() - interval '7 days'
        UNION
        SELECT user_id FROM public.kanji_sessions WHERE started_at > now() - interval '7 days'
      ) active_7d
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
    )
  );
END $$;

REVOKE ALL ON FUNCTION public.admin_overview() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;

-- ========== 5. Agregasi Hafalan Kosakata & Kanji per Pengguna (Bebas Limit 1000 Baris) ==========
CREATE OR REPLACE FUNCTION public.admin_material_mastery()
RETURNS TABLE (
  user_id        UUID,
  vocab_mastered INT,
  kanji_mastered INT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT
    p.id AS user_id,
    COALESCE(v.cnt, 0)::int AS vocab_mastered,
    COALESCE(k.cnt, 0)::int AS kanji_mastered
  FROM public.profiles p
  LEFT JOIN (
    SELECT vp.user_id, count(*)::int AS cnt
    FROM public.vocab_progress vp
    WHERE vp.box >= 4
    GROUP BY vp.user_id
  ) v ON v.user_id = p.id
  LEFT JOIN (
    SELECT kp.user_id, count(*)::int AS cnt
    FROM public.kanji_progress kp
    WHERE kp.box >= 4
    GROUP BY kp.user_id
  ) k ON k.user_id = p.id;
END $$;

REVOKE ALL ON FUNCTION public.admin_material_mastery() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_material_mastery() TO authenticated;

-- ========== 6. Reset Penuh Progres & Riwayat Sesi 6 Tabel (Khusus Admin) ==========
CREATE OR REPLACE FUNCTION public.admin_reset_progress(p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.card_progress  WHERE user_id = p_user;
  DELETE FROM public.study_sessions WHERE user_id = p_user;
  DELETE FROM public.vocab_progress WHERE user_id = p_user;
  DELETE FROM public.vocab_sessions WHERE user_id = p_user;
  DELETE FROM public.kanji_progress WHERE user_id = p_user;
  DELETE FROM public.kanji_sessions WHERE user_id = p_user;
END $$;

REVOKE ALL ON FUNCTION public.admin_reset_progress(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_progress(UUID) TO authenticated;
