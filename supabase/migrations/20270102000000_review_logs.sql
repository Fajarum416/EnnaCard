-- ==========================================================
-- Migrasi Log Review FSRS (Tugas 5):
-- 1. Membuat tabel `public.review_logs` untuk mencatat setiap jawaban
--    latihan (tahap awal: Kosakata Quiz & Flashcard) beserta kondisi kartu
--    sebelum pembaruan FSRS.
-- 2. Memperbarui `admin_reset_progress(p_user)` agar ikut menghapus
--    `review_logs` milik siswa tersebut.
-- ==========================================================

create table if not exists public.review_logs (
  id uuid primary key,                 -- dibuat di klien, agar kirim ulang tidak ganda
  user_id uuid not null references public.profiles(id) on delete cascade,
  module text not null check (module in ('kana','vocab','kanji')),
  item_id text not null,
  mode text not null check (mode in ('flashcard','quiz')),
  direction text,
  rating text not null check (rating in ('again','hard','good','easy')),
  is_correct boolean not null,
  dont_know boolean not null default false,
  response_ms integer,
  reviewed_at timestamptz not null,    -- waktu di perangkat
  synced_at timestamptz not null default now(),
  was_due boolean not null,
  schedule_updated boolean not null,
  state_before smallint,
  stability_before double precision,
  retrievability_before double precision
);

create index if not exists review_logs_user_item_idx
  on public.review_logs (user_id, module, item_id, reviewed_at);

alter table public.review_logs enable row level security;

drop policy if exists review_logs_insert_own on public.review_logs;
create policy review_logs_insert_own on public.review_logs
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists review_logs_select on public.review_logs;
create policy review_logs_select on public.review_logs
  for select to authenticated using (auth.uid() = user_id or public.is_admin());

grant select, insert on public.review_logs to authenticated;

-- Perbarui admin_reset_progress (salinan definisi terbaru dari 20261201000000_fsrs_state.sql
-- + penghapusan baris review_logs siswa tersebut)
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
  DELETE FROM public.review_logs    WHERE user_id = p_user;
END $$;

REVOKE ALL ON FUNCTION public.admin_reset_progress(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_progress(UUID) TO authenticated;
