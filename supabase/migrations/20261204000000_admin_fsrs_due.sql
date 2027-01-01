-- ==========================================================
-- Migrasi Ringkasan Jatuh Tempo FSRS untuk Dashboard Admin:
-- Menambahkan RPC `admin_due_summary()` agar admin dapat memantau
-- jumlah kartu jatuh tempo (Kana, Kosakata, Kanji) serta waktu
-- jatuh tempo terlama & berikutnya untuk setiap pengguna.
-- ==========================================================

CREATE OR REPLACE FUNCTION public.admin_due_summary()
RETURNS TABLE (
  user_id       UUID,
  kana_due      INT,
  vocab_due     INT,
  kanji_due     INT,
  total_due     INT,
  oldest_due_at TIMESTAMPTZ,
  next_due_at   TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH combined AS (
    SELECT cp.user_id, 'kana'::text AS kind, cp.due_at
    FROM public.card_progress cp
    WHERE cp.due_at IS NOT NULL
    UNION ALL
    SELECT vp.user_id, 'vocab'::text AS kind, vp.due_at
    FROM public.vocab_progress vp
    WHERE vp.due_at IS NOT NULL
    UNION ALL
    SELECT kp.user_id, 'kanji'::text AS kind, kp.due_at
    FROM public.kanji_progress kp
    WHERE kp.due_at IS NOT NULL
  ),
  agg AS (
    SELECT
      c.user_id,
      COUNT(*) FILTER (WHERE c.kind = 'kana'  AND c.due_at <= now())::int AS kana_due,
      COUNT(*) FILTER (WHERE c.kind = 'vocab' AND c.due_at <= now())::int AS vocab_due,
      COUNT(*) FILTER (WHERE c.kind = 'kanji' AND c.due_at <= now())::int AS kanji_due,
      COUNT(*) FILTER (WHERE c.due_at <= now())::int                      AS total_due,
      MIN(c.due_at) FILTER (WHERE c.due_at <= now())                      AS oldest_due_at,
      MIN(c.due_at) FILTER (WHERE c.due_at > now())                       AS next_due_at
    FROM combined c
    GROUP BY c.user_id
  )
  SELECT
    p.id AS user_id,
    COALESCE(a.kana_due, 0)::int  AS kana_due,
    COALESCE(a.vocab_due, 0)::int AS vocab_due,
    COALESCE(a.kanji_due, 0)::int AS kanji_due,
    COALESCE(a.total_due, 0)::int AS total_due,
    a.oldest_due_at,
    a.next_due_at
  FROM public.profiles p
  LEFT JOIN agg a ON a.user_id = p.id;
END $$;

REVOKE ALL ON FUNCTION public.admin_due_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_due_summary() TO authenticated;
