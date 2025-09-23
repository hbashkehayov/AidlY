-- Migration to add additional leave types
-- This migration adds maternity, paternity, and emergency leave types to the existing ENUM type
-- Existing types (paid, unpaid, sick) are already in the database

-- Add new values to the existing leave_type ENUM
ALTER TYPE leave_type ADD VALUE IF NOT EXISTS 'maternity';
ALTER TYPE leave_type ADD VALUE IF NOT EXISTS 'paternity';
ALTER TYPE leave_type ADD VALUE IF NOT EXISTS 'emergency';

-- Add comment for documentation
COMMENT ON COLUMN leave_requests.type IS 'Leave type: paid, unpaid, sick, maternity, paternity, or emergency';f