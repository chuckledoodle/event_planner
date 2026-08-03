-- ============================================================
-- Avatars bucket: server-side constraints on file size + MIME type
-- ============================================================
-- Enforced by Supabase Storage regardless of client. Matches the
-- limits the Next.js server action was enforcing client-side, but
-- now the constraint lives in the platform (survives the switch to
-- client-direct uploads on mobile).
-- ============================================================

update storage.buckets
set file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'avatars';
