
-- First, let's create a security definer function to get user role safely
CREATE OR REPLACE FUNCTION public.get_current_user_role()
RETURNS TEXT AS $$
  SELECT role::text FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Drop existing policy if it exists
DROP POLICY IF EXISTS "Students can view meetings for their enrolled batches" ON public.zoom_meetings;

-- Create updated policy for students to view meetings for their enrolled batches
CREATE POLICY "Students can view meetings for their enrolled batches" 
ON public.zoom_meetings 
FOR SELECT 
USING (
  -- Allow if user is admin
  public.get_current_user_role() = 'admin'
  OR
  -- Allow if user is enrolled in the batch with approved status
  EXISTS (
    SELECT 1 FROM public.enrollments e
    WHERE e.student_id = auth.uid() 
    AND e.batch_id = zoom_meetings.batch_id 
    AND e.status IN ('Approved', 'active')
  )
);
