-- Create sick-notes storage bucket
INSERT INTO storage.buckets (id, name, public) 
VALUES ('sick-notes', 'sick-notes', false)
ON CONFLICT (id) DO NOTHING;

-- Add metadata column to sick_notes table for archiving functionality
ALTER TABLE sick_notes 
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Create an index on the metadata column for better query performance
CREATE INDEX IF NOT EXISTS idx_sick_notes_metadata_archived 
ON sick_notes ((metadata->>'archived'))
WHERE metadata->>'archived' = 'true';

-- Add comment to document the purpose
COMMENT ON COLUMN sick_notes.metadata IS 'Stores additional metadata including archive status';

-- Create RLS policies for sick-notes bucket

-- Policy for uploading files (employees, team leaders, admins)
CREATE POLICY "Employees can upload their own sick notes" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'sick-notes' AND
  auth.uid()::text = split_part(name, '_', 1)
);

-- Policy for admins and team leaders to upload for others
CREATE POLICY "Admins and team leaders can upload sick notes" ON storage.objects
FOR INSERT WITH CHECK (
  bucket_id = 'sick-notes' AND
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = auth.uid() 
    AND role IN ('admin', 'team_leader')
  )
);

-- Policy for viewing files (based on same permissions as sick_notes table)
CREATE POLICY "Users can view sick notes based on role" ON storage.objects
FOR SELECT USING (
  bucket_id = 'sick-notes' AND (
    -- User can view their own files
    auth.uid()::text = split_part(name, '_', 1) OR
    -- Admins can view all files
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE id = auth.uid() 
      AND role = 'admin'
    ) OR
    -- Accountants can view all files
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE id = auth.uid() 
      AND role = 'accountant'
    ) OR
    -- Team leaders can view files from their team members
    EXISTS (
      SELECT 1 FROM profiles p1
      JOIN profiles p2 ON p1.team_id = p2.team_id
      WHERE p1.id = auth.uid() 
      AND p1.role = 'team_leader'
      AND p2.id::text = split_part(name, '_', 1)
    )
  )
);

-- Policy for archiving files (admins and accountants only)
-- Note: We don't delete files, we archive them by updating metadata
CREATE POLICY "Admins and accountants can access sick note files for archiving" ON storage.objects
FOR SELECT USING (
  bucket_id = 'sick-notes' AND
  EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = auth.uid() 
    AND role IN ('admin', 'accountant')
  )
);