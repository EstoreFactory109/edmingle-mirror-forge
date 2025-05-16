
-- Add schedule column to batches table
ALTER TABLE public.batches ADD COLUMN IF NOT EXISTS schedule TEXT;
