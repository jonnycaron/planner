-- Voice recordings storage bucket + RLS
-- Run this in the Supabase SQL Editor.
--
-- The bucket is PRIVATE (public = false).  All access goes through RLS.
-- Path convention used by the client: {userId}/{timestamp}-{fieldKey}.{ext}
-- RLS checks that the first path segment matches auth.uid(), so each user
-- can only read, write, and delete their own files.
--
-- After running this SQL, you do NOT need to do anything else in the dashboard —
-- the bucket and all policies are created here.

-- 1. Create the bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'voice-recordings',
  'voice-recordings',
  false,
  26214400,    -- 25 MB hard cap at the storage layer
  ARRAY['audio/mp4', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/mpeg']
)
ON CONFLICT (id) DO NOTHING;

-- 2. Allow authenticated users to upload to their own folder
CREATE POLICY "voice_recordings: owner insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'voice-recordings'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Allow authenticated users to read their own files
CREATE POLICY "voice_recordings: owner select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'voice-recordings'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 4. Allow authenticated users to delete their own files
--    (client deletes after successful transcription)
CREATE POLICY "voice_recordings: owner delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'voice-recordings'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
