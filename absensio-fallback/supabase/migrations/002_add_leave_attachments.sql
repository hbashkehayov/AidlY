-- Migration to add attachments support to leave_requests table
-- This migration adds support for file attachments to leave requests

-- Add attachments column to leave_requests table
ALTER TABLE leave_requests
ADD COLUMN attachments JSONB DEFAULT NULL;

-- Add comment for documentation
COMMENT ON COLUMN leave_requests.attachments IS 'JSON array of file attachments with metadata (originalName, fileName, url, size, type, uploadedAt)';

-- Create storage bucket for leave documents
-- Note: This should be run with proper admin privileges
DO $$
BEGIN
  -- Check if bucket exists
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'leave-documents') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'leave-documents',
      'leave-documents',
      true,
      5242880, -- 5MB limit
      ARRAY['image/png', 'image/jpeg', 'application/pdf', 'text/csv']
    );
  END IF;
END $$;

-- Create RLS policies for storage bucket
CREATE POLICY "Users can upload their own leave documents"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'leave-documents'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can view their own leave documents"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'leave-documents'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own leave documents"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'leave-documents'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow only admins and accountants to view all leave documents
CREATE POLICY "Admins and accountants can view all leave documents"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'leave-documents'
  AND EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role IN ('admin', 'accountant')
  )
);