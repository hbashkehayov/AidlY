-- Fix migration to allow leave_request_id to be NULL initially
-- This allows files to be uploaded before leave request is created

ALTER TABLE leave_documents ALTER COLUMN leave_request_id DROP NOT NULL;