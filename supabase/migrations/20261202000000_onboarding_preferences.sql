-- ==========================================================
-- Migrasi Onboarding & Preferensi Belajar Siswa:
-- 1. Menambahkan kolom `teacher_name`, `learning_level`, `enabled_modules`,
--    dan `onboarding_completed` pada `public.profiles`.
-- 2. Menandai seluruh akun eksisting sebagai `onboarding_completed = true`
--    agar pengguna lama dilewati, sedangkan akun baru otomatis bernilai `false`.
-- 3. Memberi hak UPDATE kolom preferensi belajar untuk pengguna yang login.
-- ==========================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS teacher_name TEXT,
  ADD COLUMN IF NOT EXISTS learning_level TEXT NOT NULL DEFAULT 'beginner',
  ADD COLUMN IF NOT EXISTS enabled_modules TEXT[] NOT NULL DEFAULT ARRAY['hiragana', 'katakana', 'vocab', 'kanji'],
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_learning_level_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_learning_level_check
      CHECK (learning_level IN ('beginner', 'n5', 'n4', 'jft'));
  END IF;
END $$;

-- Seluruh akun yang sudah terdaftar sebelum migrasi ini langsung dilewati dari onboarding
UPDATE public.profiles
SET onboarding_completed = true
WHERE onboarding_completed = false;

-- Izinkan user memperbarui preferensi belajar miliknya sendiri (tetap lindungi role & disabled)
GRANT UPDATE (
  display_name,
  avatar_url,
  last_login_at,
  teacher_name,
  learning_level,
  enabled_modules,
  onboarding_completed
) ON public.profiles TO authenticated;
