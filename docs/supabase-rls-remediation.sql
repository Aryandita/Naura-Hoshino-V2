-- ==============================================================================
-- Naura Hoshino V2 - Supabase Security Advisor Remediation Script
-- Berkas: docs/supabase-rls-remediation.sql
-- Tujuan: Menutup celah keamanan pada fungsi event trigger public.rls_auto_enable()
--         yang terdeteksi oleh Supabase Security Advisor / Database Linter.
--
-- Temuan Supabase Security Advisor:
-- 1. WARN (public_executable_function): Fungsi dalam skema public memiliki izin
--    EXECUTE untuk PUBLIC, anon, dan authenticated, sehingga PostgREST memaparkan
--    endpoint RPC 'POST /rest/v1/rpc/rls_auto_enable'.
-- 2. WARN (function_search_path_mutable): Fungsi event trigger tidak mengunci
--    search_path, berpotensi terhadap risiko search_path hijacking / injection.
--
-- Analisis Dampak Operasional:
-- - Bot Naura Hoshino V2 terhubung secara langsung via TCP pool (Sequelize)
--   sebagai user 'postgres' (super/service role dengan BYPASSRLS).
-- - Bot TIDAK PERNAH memanggil rls_auto_enable() melalui PostgREST REST/RPC.
-- - Event trigger ddl_command_end tetap berfungsi secara normal saat DDL
--   dijalankan oleh owner/superuser.
-- - Pencabutan hak eksekusi ini 100% aman dan tidak mengganggu fungsionalitas bot.
-- ==============================================================================

BEGIN;

-- ------------------------------------------------------------------------------
-- 1. Cabut hak eksekusi dari PUBLIC, anon, dan authenticated
-- ------------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM anon;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM authenticated;

-- Pastikan izin eksekusi hanya dimiliki oleh postgres dan service_role
GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO postgres;
GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO service_role;

-- ------------------------------------------------------------------------------
-- 2. Kunci search_path fungsi ke pg_catalog dan public untuk mencegah search_path hijacking
-- ------------------------------------------------------------------------------
ALTER FUNCTION public.rls_auto_enable() SET search_path = pg_catalog, public;

COMMIT;

-- ==============================================================================
-- VERIFIKASI REMEDIASI
-- Jalankan kueri di bawah ini pada SQL Editor Supabase untuk memastikan hasil:
-- ==============================================================================

-- A. Periksa apakah anon, authenticated, atau public masih memiliki hak EXECUTE:
--    Ekspektasi: seluruh hasil bernilai FALSE.
SELECT
    'anon' AS role_name,
    has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE') AS can_execute
UNION ALL
SELECT
    'authenticated' AS role_name,
    has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE') AS can_execute
UNION ALL
SELECT
    'public' AS role_name,
    has_function_privilege('public', 'public.rls_auto_enable()', 'EXECUTE') AS can_execute;

-- B. Periksa konfigurasi search_path pada fungsi:
--    Ekspektasi: kolom proconfig memuat {"search_path=pg_catalog, public"}.
SELECT
    proname,
    prosecdef,
    proconfig
FROM pg_proc
WHERE pronamespace = 'public'::regnamespace
  AND proname = 'rls_auto_enable';
