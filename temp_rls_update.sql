
-- Fix the RLS policy for zoom_recordings to use only 'admin' role
DROP POLICY IF EXISTS "Admins can view all recordings" ON public.zoom_recordings;

CREATE POLICY "Admins can view all recordings"
  ON public.zoom_recordings
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );
