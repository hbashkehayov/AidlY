-- Optional cleanup migration to remove unused cancellation elements
-- Only run this if you want to clean up unused columns and functions

-- Drop the unused cancellation function
DROP FUNCTION IF EXISTS cancel_leave_request(UUID, UUID, TEXT);

-- Drop unused cancellation columns
ALTER TABLE leave_requests
DROP COLUMN IF EXISTS cancelled_at,
DROP COLUMN IF EXISTS cancelled_by,
DROP COLUMN IF EXISTS cancellation_reason;

-- The rest (check_leave_balance function, view, constraints, indexes) are still useful and should be kept