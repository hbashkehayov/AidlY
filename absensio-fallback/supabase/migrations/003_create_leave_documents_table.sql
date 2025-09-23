-- Migration to create leave_documents table following sick_notes pattern
-- This extends the existing pattern to handle all leave document types

-- Create leave_documents table similar to sick_notes
CREATE TABLE IF NOT EXISTS leave_documents (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  leave_request_id UUID NULL REFERENCES leave_requests(id) ON DELETE CASCADE,
  file_url TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('sick', 'maternity', 'paternity', 'emergency')),
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Add indexes for better performance
CREATE INDEX IF NOT EXISTS idx_leave_documents_user_id ON leave_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_leave_documents_leave_request_id ON leave_documents(leave_request_id);
CREATE INDEX IF NOT EXISTS idx_leave_documents_leave_type ON leave_documents(leave_type);
CREATE INDEX IF NOT EXISTS idx_leave_documents_created_at ON leave_documents(created_at);

-- Add RLS policies
ALTER TABLE leave_documents ENABLE ROW LEVEL SECURITY;

-- Users can view their own documents
CREATE POLICY "Users can view their own leave documents"
ON leave_documents FOR SELECT
USING (auth.uid() = user_id);

-- Users can insert their own documents
CREATE POLICY "Users can insert their own leave documents"
ON leave_documents FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Users can update their own documents
CREATE POLICY "Users can update their own leave documents"
ON leave_documents FOR UPDATE
USING (auth.uid() = user_id);

-- Users can delete their own documents
CREATE POLICY "Users can delete their own leave documents"
ON leave_documents FOR DELETE
USING (auth.uid() = user_id);

-- Only admins and accountants can view all documents
CREATE POLICY "Admins and accountants can view all leave documents"
ON leave_documents FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role IN ('admin', 'accountant')
  )
);

-- Only admins can manage (update/delete) any documents
CREATE POLICY "Admins can update any leave documents"
ON leave_documents FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);

CREATE POLICY "Admins can delete any leave documents"
ON leave_documents FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'admin'
  )
);

-- Add comments for documentation
COMMENT ON TABLE leave_documents IS 'Stores file attachments for leave requests (sick, maternity, paternity, emergency)';
COMMENT ON COLUMN leave_documents.leave_request_id IS 'References the associated leave request';
COMMENT ON COLUMN leave_documents.file_url IS 'URL to the stored file in Supabase Storage';
COMMENT ON COLUMN leave_documents.original_filename IS 'Original filename as uploaded by user';
COMMENT ON COLUMN leave_documents.leave_type IS 'Type of leave this document supports';
COMMENT ON COLUMN leave_documents.metadata IS 'Additional metadata about the document';

-- Create trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_leave_documents_updated_at
  BEFORE UPDATE ON leave_documents
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();