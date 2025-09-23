-- Add metadata column to leave_requests table for archiving functionality
ALTER TABLE leave_requests 
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- Create an index on the metadata column for better query performance
CREATE INDEX IF NOT EXISTS idx_leave_requests_metadata_archived 
ON leave_requests ((metadata->>'archived'))
WHERE metadata->>'archived' = 'true';

-- Add comment to document the purpose
COMMENT ON COLUMN leave_requests.metadata IS 'Stores additional metadata including archive status';