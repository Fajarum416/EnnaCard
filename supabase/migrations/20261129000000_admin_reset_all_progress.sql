-- Reset seluruh progres hafalan & riwayat sesi satu pengguna (Kana, Kosakata, Kanji)
create or replace function public.admin_reset_progress(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  delete from public.card_progress  where user_id = p_user;
  delete from public.study_sessions where user_id = p_user;
  delete from public.vocab_progress where user_id = p_user;
  delete from public.vocab_sessions where user_id = p_user;
  delete from public.kanji_progress where user_id = p_user;
  delete from public.kanji_sessions where user_id = p_user;
end $$;

revoke all on function public.admin_reset_progress(uuid) from public, anon;
grant execute on function public.admin_reset_progress(uuid) to authenticated;
